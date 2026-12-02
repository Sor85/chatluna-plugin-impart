import type { Database } from '@cordisjs/plugin-database'
import type { RouteSettings } from './config'
import type { Actor, Group, Mode, PlayResult, Player, Ranking, RankingOrder, Target } from './types'
import { change, displayName } from './utils'
import type {} from './models'

type Field = 'length' | 'depth'

// 按玩法取长度或深度列，保留字面量键以通过数据库查询的类型检查。
function only<T>(field: Field, value: T): { length: T } | { depth: T } {
  return field === 'length' ? { length: value } : { depth: value }
}

export class Game {
  private pending = Promise.resolve()

  constructor(
    private database: Database,
    private random: () => number = Math.random,
    private now: () => number = Date.now
  ) {}

  private transact<T>(run: (tx: Database) => Promise<T>): Promise<T> {
    const result = this.pending.then(() => this.database.transact(run))
    this.pending = result.then(() => undefined, () => undefined)
    return result
  }

  private async group(tx: Database, actor: Actor): Promise<Group> {
    const id = JSON.stringify([actor.platform, actor.channelId])
    const name = displayName(actor.groupName, actor.channelId)
    const [group] = await tx.get('impart_groups', { id })
    if (!group) return tx.create('impart_groups', { id, platform: actor.platform, channelId: actor.channelId, name, enabled: true })
    // 群号只是取不到群名时的回退，不覆盖已记录的群名。
    if (name === actor.channelId || name === group.name) return group
    await tx.set('impart_groups', { id }, { name })
    return { ...group, name }
  }

  private async join(tx: Database, groupId: string, playerId: string, field: Field) {
    await tx.upsert('impart_memberships', [{ id: JSON.stringify([groupId, playerId]), groupId, playerId, ...only(field, true) }])
  }

  // 旧版本长度与深度共用系数、参与记录不分玩法：已有深度的玩家沿用旧系数作深度系数，
  // 只挖过矿的玩家清空长度系数，旧参与记录按玩家已初始化的数值标记玩法。
  migrate() {
    return this.transact(async (tx) => {
      await tx.set('impart_players', { depth: { $exists: true }, depthFactor: { $exists: false } }, (row) => ({ depthFactor: row.growthFactor }))
      await tx.set('impart_players', { length: { $exists: false }, growthFactor: { $exists: true } }, { growthFactor: null })
      const legacy = await tx.get('impart_memberships', { length: false, depth: false })
      if (!legacy.length) return
      const players = new Map((await tx.get('impart_players', { id: legacy.map((row) => row.playerId) })).map((player) => [player.id, player]))
      await tx.upsert('impart_memberships', legacy.map((row) => {
        const player = players.get(row.playerId)
        return { ...row, length: player?.length != null, depth: player?.depth != null }
      }))
    })
  }

  play(actor: Actor, target: Target, mode: Mode, settings: RouteSettings): Promise<PlayResult> {
    return this.transact(async (tx): Promise<PlayResult> => {
      const group = await this.group(tx, actor)
      if (!group.enabled) return { kind: 'closed' }
      const now = this.now()
      const train = mode === 'train'
      const field = train ? 'length' : 'depth'
      const targetKey = JSON.stringify([actor.platform, target.userId])
      const actorKey = JSON.stringify([actor.platform, actor.userId])
      const [targetPlayer] = await tx.get('impart_players', { id: targetKey })
      const [actorPlayer] = targetKey === actorKey ? [targetPlayer] : await tx.get('impart_players', { id: actorKey })
      const cooldown = (player: Player): PlayResult | undefined => {
        const remaining = player.lastActionAt + settings.cooldownSeconds * 1000 - now
        if (remaining > 0) return { kind: 'cooldown', userId: player.userId, seconds: Math.ceil(remaining / 1000) }
      }
      for (const [id, existing, identity] of [[targetKey, targetPlayer, target], [actorKey, actorPlayer, actor]] as const) {
        if (existing?.[field] != null) continue
        const waiting = existing && cooldown(existing)
        if (waiting) return waiting
        const [min, max] = train
          ? [settings.initialLengthMin, settings.initialLengthMax]
          : [settings.initialDepthMin, settings.initialDepthMax]
        const initial = Math.round((min + this.random() * (max - min)) * 100)
        const factor = this.random()
        const update = {
          name: displayName(identity.name, identity.userId),
          lastActionAt: now,
          ...(train ? { length: initial, growthFactor: factor } : { depth: initial, depthFactor: factor })
        }
        const player = existing
          ? { ...existing, ...update }
          : await tx.create('impart_players', { id, platform: actor.platform, userId: identity.userId, length: null, depth: null, growthFactor: null, depthFactor: null, ...update })
        if (existing) await tx.set('impart_players', { id }, update)
        await this.join(tx, group.id, id, field)
        return { kind: 'initialized', player, mode }
      }
      for (const player of [actorPlayer!, targetPlayer!]) {
        const waiting = cooldown(player)
        if (waiting) return waiting
      }
      const current = targetPlayer![field]!
      const { success, delta } = change(current, targetPlayer![train ? 'growthFactor' : 'depthFactor']!, mode, settings, this.random)
      const update = { name: displayName(target.name, target.userId), lastActionAt: now, ...(train ? { length: current + delta } : { depth: current + delta }) }
      const player: Player = { ...targetPlayer!, ...update }
      await tx.set('impart_players', { id: targetKey }, update)
      if (actorKey !== targetKey) {
        await tx.set('impart_players', { id: actorKey }, { name: displayName(actor.name, actor.userId), lastActionAt: now })
      }
      await this.join(tx, group.id, targetKey, field)
      if (actorKey !== targetKey) await this.join(tx, group.id, actorKey, field)
      return { kind: 'changed', player, delta, success, mode }
    })
  }

  profile(actor: Actor, userId: string) {
    return this.transact(async (tx) => {
      const group = await this.group(tx, actor)
      if (!group.enabled) return { kind: 'closed' }
      const [player] = await tx.get('impart_players', { id: JSON.stringify([actor.platform, userId]) })
      return { kind: 'profile', player }
    })
  }

  party(actor: Actor, enabled: boolean): Promise<Group> {
    return this.transact(async (tx) => {
      const group = await this.group(tx, actor)
      await tx.set('impart_groups', { id: group.id }, { enabled })
      return { ...group, enabled }
    })
  }

  private async ranked(tx: Database, group: Group, order: RankingOrder, settings: RouteSettings): Promise<Ranking> {
    const field = order === 'length' ? 'length' : 'depth'
    const members = settings.allChannels ? undefined : await tx.get('impart_memberships', { groupId: group.id, ...only(field, true) }, ['playerId'])
    const players = await tx.get('impart_players', {
      platform: group.platform,
      ...only(field, { $exists: true }),
      ...(members ? { id: members.map((member) => member.playerId) } : {})
    }, { sort: { ...(order === 'length' ? { length: 'desc' } : { depth: 'asc' }), id: 'asc' }, limit: settings.rankingLimit })
    return { group, order, players, allChannels: settings.allChannels }
  }

  ranking(actor: Actor, order: RankingOrder, settings: RouteSettings) {
    return this.transact(async (tx) => {
      const group = await this.group(tx, actor)
      if (!group.enabled) return undefined
      return this.ranked(tx, group, order, settings)
    })
  }
}
