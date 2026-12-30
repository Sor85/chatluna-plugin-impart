import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Context } from 'cordis'
import Fs from '@cordisjs/fs'
import NodeFs from '@cordisjs/fs-node'
import { installNamespace } from 'chatluna/namespace'
import Database from '@cordisjs/database'
import Sqlite from '@cordisjs/database-sqlite'
import { Config } from '../src/config'
import { Game } from '../src/game'
import { defineModels } from '../src/models'
import type { Actor } from '../src/types'

const actor: Actor = { platform: 'onebot', channelId: 'group-a', groupName: '测试群 A', userId: 'alice', name: '甲' }
const bob = { userId: 'bob', name: '乙' }
let ctx: Context
let now: number
let random: ReturnType<typeof vi.fn<() => number>>
let config: Config
let game: Game

beforeEach(async () => {
  ctx = installNamespace(new Context())
  await ctx.plugin(Fs)
  await ctx.plugin(NodeFs)
  await ctx.plugin(Database)
  await ctx.plugin(Sqlite, { path: ':memory:' })
  defineModels(ctx)
  now = 100_000
  random = vi.fn(() => 0.5)
  config = Config()
  game = new Game(ctx.database, random, () => now)
})
afterEach(async () => { await ctx.fiber.dispose() })

async function initialize() {
  const result = await game.play(actor, actor, 'train', config)
  now += 5000
  return result
}

describe('真实 SQLite 游戏事务', () => {
  it('默认配置保留原始数值规则', () => {
    expect(config).toMatchObject({ enableConversationSettings: false, initialLengthMin: 0, initialLengthMax: 18, initialDepthMin: -18, initialDepthMax: 0, growth: 10, setback: 12, cooldownSeconds: 5, rankingLimit: 15 })
    expect(config).not.toHaveProperty('defaultEnabled')
    expect(config).not.toHaveProperty('dashboard')
    expect(() => Config({ ...config, cooldownSeconds: -1 })).toThrow()
    expect(() => Config({ ...config, rankingLimit: 100 })).toThrow()
    for (const enableConversationSettings of [false, true]) {
      expect(() => Config({ ...config, enableConversationSettings, initialLengthMin: 20 })).toThrow('初始长度')
      expect(() => Config({ ...config, enableConversationSettings, initialDepthMax: -20 })).toThrow('初始深度')
      expect(() => Config({ ...config, enableConversationSettings, rates: [{ min: 3, max: 2, rate: 80 }] })).toThrow('下限')
    }
  })

  it('首次仅初始化，查询不创建玩家，初始化有冷却', async () => {
    expect(await game.profile(actor, actor.userId)).toMatchObject({ kind: 'profile', player: undefined })
    expect(await ctx.database.get('impart_players', {})).toHaveLength(0)
    const initial = await game.play(actor, actor, 'mine', config)
    expect(initial).toMatchObject({ kind: 'initialized', mode: 'mine', player: { length: null, depth: -900, growthFactor: null, depthFactor: 0.5, lastActionAt: now } })
    expect(await game.play(actor, actor, 'train', config)).toMatchObject({ kind: 'cooldown', seconds: 5 })
  })

  it('打胶与挖矿分别初始化，初值取各自的下限到上限', async () => {
    random.mockReturnValueOnce(1)
    expect(await game.play(actor, actor, 'train', config)).toMatchObject({ kind: 'initialized', mode: 'train', player: { length: 1800, depth: null, growthFactor: 0.5, depthFactor: null } })
    now += 5000
    random.mockReturnValueOnce(0).mockReturnValueOnce(0.25)
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ kind: 'initialized', mode: 'mine', player: { length: 1800, depth: -1800, growthFactor: 0.5, depthFactor: 0.25 } })
    now += 5000
    random.mockReturnValueOnce(0)
    expect(await game.play(actor, bob, 'train', config)).toMatchObject({ kind: 'initialized', player: { userId: 'bob', length: 0, depth: null } })
    expect(await game.profile(actor, actor.userId)).toMatchObject({ player: { length: 1800, depth: -1800, lastActionAt: now - 5000 } })
    config = { ...config, initialLengthMin: 5, initialLengthMax: 25, initialDepthMin: -30, initialDepthMax: -10 }
    const carol = { userId: 'carol', name: '丙' }
    random.mockReturnValueOnce(0.25)
    expect(await game.play({ ...actor, ...carol }, carol, 'train', config)).toMatchObject({ player: { length: 1000 } })
    now += 5000
    random.mockReturnValueOnce(0)
    expect(await game.play({ ...actor, ...carol }, carol, 'mine', config)).toMatchObject({ player: { depth: -3000 } })
  })

  it('帮助他人时依次初始化目标和发起者', async () => {
    expect(await game.play(actor, bob, 'train', config)).toMatchObject({ kind: 'initialized', player: { userId: 'bob' } })
    expect(await ctx.database.get('impart_players', {})).toHaveLength(1)
    expect(await game.play(actor, bob, 'train', config)).toMatchObject({ kind: 'initialized', player: { userId: 'alice' } })
    expect(await game.play(actor, bob, 'train', config)).toMatchObject({ kind: 'cooldown' })
  })

  it('打胶只改长度，挖矿只改深度，已有长度的玩家首次挖矿仍需初始化', async () => {
    await initialize()
    expect(await game.play(actor, actor, 'train', config)).toMatchObject({ kind: 'changed', success: true, delta: 1500, player: { length: 2400, depth: null } })
    now += 5000
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ kind: 'initialized', player: { length: 2400, depth: -900 } })
    now += 5000
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ kind: 'changed', delta: -1500, player: { length: 2400, depth: -2400 } })
    now += 5000
    expect(await game.play(actor, actor, 'train', config)).toMatchObject({ player: { length: 3900, depth: -2400 } })
  })

  it('打胶与挖矿各用自己的生长系数', async () => {
    random.mockReturnValueOnce(0.5).mockReturnValueOnce(0)
    await initialize()
    random.mockReturnValueOnce(0.5).mockReturnValueOnce(0.9)
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ player: { growthFactor: 0, depthFactor: 0.9 } })
    now += 5000
    expect(await game.play(actor, actor, 'train', config)).toMatchObject({ kind: 'changed', delta: 1000, player: { length: 1900 } })
    now += 5000
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ kind: 'changed', delta: -1900, player: { depth: -2800 } })
  })

  it('失败反向变化且不乘系数，失败也消耗冷却', async () => {
    await initialize()
    random.mockReturnValueOnce(0.99)
    expect(await game.play(actor, actor, 'train', config)).toMatchObject({ success: false, delta: -1200, player: { length: -300 } })
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ kind: 'cooldown' })
    await ctx.database.set('impart_players', {}, { depth: -1800 })
    now += 5000
    random.mockReturnValueOnce(0.99)
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ success: false, delta: 1200, player: { length: -300, depth: -600 } })
  })

  it('帮助他人仅改目标长度，但双方共用跨群冷却', async () => {
    await game.play(actor, bob, 'train', config)
    await game.play(actor, bob, 'train', config)
    now += 5000
    expect(await game.play(actor, bob, 'train', config)).toMatchObject({ player: { userId: 'bob', length: 2400 } })
    expect(await game.profile(actor, actor.userId)).toMatchObject({ player: { length: 900, lastActionAt: now } })
    expect(await game.play({ ...actor, channelId: 'group-b' }, actor, 'mine', config)).toMatchObject({ kind: 'cooldown' })
    expect(await game.play({ ...actor, ...bob, channelId: 'group-b' }, bob, 'mine', config)).toMatchObject({ kind: 'cooldown' })
  })

  it('冷却向上取整，目标冷却也必须完成', async () => {
    await game.play(actor, actor, 'train', config)
    now += 4001
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ kind: 'cooldown', seconds: 1 })
    await game.play(actor, bob, 'train', config)
    now += 1000
    expect(await game.play(actor, bob, 'mine', config)).toMatchObject({ kind: 'cooldown', userId: 'bob', seconds: 4 })
  })

  it('并发交替操作不能绕过冷却', async () => {
    await initialize()
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => game.play(actor, actor, i % 2 ? 'mine' : 'train', config)))
    expect(results.filter((result) => result.kind === 'changed')).toHaveLength(1)
    expect(results.filter((result) => result.kind === 'cooldown')).toHaveLength(9)
  })

  it('零冷却并发操作无丢失更新', async () => {
    config = { ...config, cooldownSeconds: 0, rates: [{ min: -1e12, max: 1e12, rate: 100 }] }
    await initialize()
    await Promise.all(Array.from({ length: 20 }, () => game.play(actor, actor, 'train', config)))
    expect(await game.profile(actor, actor.userId)).toMatchObject({ player: { length: 30900 } })
  })

  it('同一平台跨群共享数值，不同平台互不串号', async () => {
    await initialize()
    const otherGroup = { ...actor, channelId: 'group-b' }
    expect(await game.play(otherGroup, actor, 'train', config)).toMatchObject({ kind: 'changed', player: { length: 2400 } })
    expect(await game.profile(actor, actor.userId)).toMatchObject({ player: { length: 2400 } })
    expect(await game.play({ ...actor, platform: 'telegram' }, actor, 'mine', config)).toMatchObject({ kind: 'initialized', player: { length: null, depth: -900 } })
    expect(await ctx.database.get('impart_players', {})).toHaveLength(2)
  })

  it('群开关幂等，关闭阻止操作和查询，不影响其他群和存量数据', async () => {
    await initialize()
    await game.party(actor, false)
    await game.party(actor, false)
    expect(await game.play(actor, actor, 'train', config)).toEqual({ kind: 'closed' })
    expect(await game.profile(actor, actor.userId)).toEqual({ kind: 'closed' })
    expect(await game.ranking(actor, 'length', config)).toBeUndefined()
    expect(await game.profile({ ...actor, channelId: 'group-b' }, actor.userId)).toMatchObject({ player: { length: 900 } })
    expect(await ctx.database.get('impart_groups', {}, { sort: { channelId: 'asc' } })).toMatchObject([{ channelId: 'group-a', enabled: false }, { channelId: 'group-b', enabled: true }])
    await game.party(actor, true)
    await game.party(actor, true)
    expect(await game.profile(actor, actor.userId)).toMatchObject({ player: { length: 900, lastActionAt: 100_000 } })
  })

  it('取到群名时更新记录，群号回退不覆盖已有群名', async () => {
    const unnamed = { ...actor, groupName: actor.channelId }
    await game.profile(unnamed, actor.userId)
    expect(await ctx.database.get('impart_groups', {})).toMatchObject([{ name: 'group-a' }])
    await game.profile(actor, actor.userId)
    expect(await ctx.database.get('impart_groups', {})).toMatchObject([{ name: '测试群 A' }])
    await game.party(unnamed, false)
    await game.play(unnamed, actor, 'train', config)
    expect(await ctx.database.get('impart_groups', {})).toMatchObject([{ name: '测试群 A', enabled: false }])
  })

  it('长度榜与深度榜各自只含本群该玩法的历史参与者', async () => {
    await initialize()
    await game.play(actor, bob, 'train', config)
    await ctx.database.set('impart_players', { userId: 'bob' }, { length: -2500 })
    await game.play({ ...actor, channelId: 'group-b', userId: 'carol', name: '丙' }, { userId: 'carol', name: '丙' }, 'train', config)
    await game.play({ ...actor, userId: 'dave', name: '丁' }, { userId: 'dave', name: '丁' }, 'mine', config)
    expect((await game.ranking(actor, 'mining', config))?.players.map((player) => player.userId)).toEqual(['dave'])
    await ctx.database.set('impart_players', { userId: 'alice' }, { depth: -100, depthFactor: 0.5 })
    await ctx.database.set('impart_players', { userId: 'bob' }, { depth: -3000, depthFactor: 0.5 })
    await ctx.database.set('impart_players', { userId: 'dave' }, { length: 5000, growthFactor: 0.5 })
    expect((await game.ranking(actor, 'length', config))?.players.map((player) => player.userId)).toEqual(['alice', 'bob'])
    expect((await game.ranking(actor, 'mining', config))?.players.map((player) => player.userId)).toEqual(['dave'])
    expect((await game.ranking({ ...actor, channelId: 'empty' }, 'length', config))?.players).toEqual([])
    now += 5000
    expect(await game.play(actor, actor, 'mine', config)).toMatchObject({ kind: 'changed', player: { depth: -1600 } })
    expect((await game.ranking(actor, 'mining', config))?.players.map((player) => player.userId)).toEqual(['alice', 'dave'])
  })

  it('迁移旧数据：深度沿用旧系数，参与记录按已初始化数值标记玩法', async () => {
    const legacy = { platform: 'onebot', name: '旧', lastActionAt: 0 }
    await ctx.database.upsert('impart_players', [
      { ...legacy, id: 'both', userId: 'both', length: 100, depth: -200, growthFactor: 0.7 },
      { ...legacy, id: 'miner', userId: 'miner', length: null, depth: -300, growthFactor: 0.3 },
      { ...legacy, id: 'trainer', userId: 'trainer', length: 400, depth: null, growthFactor: 0.1 }
    ])
    await ctx.database.upsert('impart_memberships', ['both', 'miner', 'trainer'].map((playerId) => ({ id: playerId, groupId: 'g', playerId })))
    await game.migrate()
    await game.migrate()
    const players = await ctx.database.get('impart_players', {}, { sort: { id: 'asc' } })
    expect(players.map(({ id, growthFactor, depthFactor }) => [id, growthFactor, depthFactor])).toEqual([
      ['both', 0.7, 0.7], ['miner', null, 0.3], ['trainer', 0.1, null]
    ])
    const memberships = await ctx.database.get('impart_memberships', {}, { sort: { id: 'asc' } })
    expect(memberships.map(({ id, length, depth }) => [id, length, depth])).toEqual([
      ['both', true, true], ['miner', false, true], ['trainer', true, false]
    ])
  })

  it('全平台榜遵守平台隔离及人数限制，不绕过当前群关闭', async () => {
    await initialize()
    await game.play({ ...actor, platform: 'telegram' }, actor, 'train', config)
    config = { ...config, allChannels: true, rankingLimit: 1 }
    expect((await game.ranking({ ...actor, channelId: 'new' }, 'length', config))?.players).toHaveLength(1)
    await game.party(actor, false)
    expect(await game.ranking(actor, 'length', config)).toBeUndefined()
  })

  it('事务错误回滚，队列失败后仍可继续操作', async () => {
    await initialize()
    game = new Game(ctx.database, () => 0, () => now)
    config = { ...config, rates: [{ min: -1e12, max: 1e12, rate: 100 }] }
    await ctx.database.set('impart_players', {}, { length: Number.MAX_SAFE_INTEGER })
    await expect(game.play(actor, actor, 'train', config)).rejects.toThrow('安全数值')
    expect(await game.profile(actor, actor.userId)).toMatchObject({ player: { length: Number.MAX_SAFE_INTEGER, lastActionAt: 100_000 } })
    await ctx.database.set('impart_players', {}, { length: 1800 })
    expect(await game.play(actor, actor, 'train', config)).toMatchObject({ kind: 'changed' })
  })

  it('重建业务实例保留长度、冷却与群状态', async () => {
    await game.play(actor, actor, 'train', config)
    const replacement = new Game(ctx.database, random, () => now)
    expect(await replacement.play(actor, actor, 'mine', config)).toMatchObject({ kind: 'cooldown' })
    await replacement.party(actor, false)
    expect(await new Game(ctx.database).profile(actor, actor.userId)).toEqual({ kind: 'closed' })
  })
})
