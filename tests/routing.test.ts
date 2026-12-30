import { afterEach, describe, expect, it } from 'vitest'
import { Context } from 'cordis'
import Fs from '@cordisjs/fs'
import NodeFs from '@cordisjs/fs-node'
import { installNamespace } from 'chatluna/namespace'
import { h, Session } from '@satorijs/core'
import Database from '@cordisjs/database'
import Sqlite from '@cordisjs/database-sqlite'
import Permissions from '@chatluna/permission'
import Routing from '@chatluna/routing'
import Koishi from 'koishi'
import Takumi, { Config as TakumiConfig } from 'chatluna-plugin-takumi'
import * as plugin from '../src'
import { Config } from '../src/config'
import { ImpartSettings } from '../src/settings'

const hosts: Context[] = []
afterEach(async () => {
  for (const ctx of hosts.splice(0)) await ctx.fiber.dispose()
})

function rule(id: string, guild: string | undefined, values: Record<string, unknown>) {
  return {
    id, enabled: true, revision: 1, createdAt: 0, updatedAt: 0,
    filter: guild === undefined ? { kind: 'true' } : { kind: 'scope', field: 'guild', values: [guild] },
    values: { impart: values }
  }
}

function parse(value: Partial<Config>) {
  const parsed = Config.safeParse(value)
  if (!parsed.success) throw parsed.error
  return parsed.data
}

function session(ctx: Context, content: string, channelId = '2000', userId = '1000', sent: string[] = []) {
  const bot = {
    ctx, platform: 'onebot', selfId: '9000',
    async sendMessage(_channelId: string, fragment: h.Fragment) {
      sent.push(h.normalize(fragment).join(''))
      return ['1']
    },
    async getGuild(id: string) { return { id, name: `群 ${id}` } }
  }
  // Only the transport boundary is replaced; Session, commands and routing remain real.
  const result: Session = Reflect.construct(Session, [bot, {
    type: 'message', platform: bot.platform, selfId: bot.selfId,
    user: { id: userId, name: `用户${userId}` },
    channel: { id: channelId, type: 0 },
    guild: { id: channelId },
    message: { id: String(Math.random()) }
  }])
  result.content = content
  return result
}

/** The whole plugin on a real database, permission, command bridge, Takumi and (optionally) routing host. */
async function setup(config: Partial<Config>, rules?: unknown[]) {
  const ctx = installNamespace(new Context())
  hosts.push(ctx)
  await ctx.plugin(Fs)
  await ctx.plugin(NodeFs)
  await ctx.plugin(Database)
  await ctx.plugin(Sqlite, { path: ':memory:' })
  await ctx.plugin(Permissions, {})
  await ctx.plugin(Koishi, { prefix: ['/'] })
  await ctx.plugin(Takumi, TakumiConfig.parse({}))
  if (rules) await ctx.plugin(Routing, { rules })
  const fiber = ctx.plugin(plugin, parse(config))
  await fiber
  const sent: string[] = []
  async function send(content: string, channelId?: string, userId?: string) {
    const before = sent.length
    const message = session(ctx, content, channelId, userId, sent)
    await ctx.parallel(message, 'message', message)
    return sent.slice(before).join('\n')
  }
  return { ctx, fiber, send }
}

describe('对话设置按会话覆盖', () => {
  it('注册到插件标签页，插件配置作为未设置时的默认值，卸载后移除', async () => {
    const host = await setup({ enableConversationSettings: true, cooldownSeconds: 30, rankingLimit: 3 }, [])
    const decl = host.ctx.chatluna.routing.namespace('impart')
    expect(decl).toMatchObject({ tab: 'rules.plugins', applies: 'live' })
    expect(decl?.schema.meta.label).toBe('银趴')
    expect(decl?.schema.parse({})).toMatchObject({ cooldownSeconds: 30, rankingLimit: 3, imageMode: true })
    expect(decl?.schema.parse({})).not.toHaveProperty('enableConversationSettings')
    await host.fiber.dispose()
    expect(host.ctx.chatluna.routing.namespace('impart')).toBeUndefined()
  })

  it('按会话设置关闭时不注册命名空间，所有群使用插件设置', async () => {
    const host = await setup({ cooldownSeconds: 0, imageMode: false }, [rule('slow', '2000', { cooldownSeconds: 600 })])
    expect(host.ctx.chatluna.routing.namespace('impart')).toBeUndefined()
    expect(await host.send('/打胶')).toContain('已初始化长度')
    expect(await host.send('/打胶')).toMatch(/打胶(成功|失败)/)
  })

  it('群规则覆盖插件设置，未匹配的群和规则未设置的字段沿用插件设置', async () => {
    const host = await setup({ enableConversationSettings: true, cooldownSeconds: 0, imageMode: false, rankingLimit: 1 }, [
      rule('slow', '2000', { cooldownSeconds: 600 }),
      rule('wide', '3000', { rankingLimit: 5 })
    ])
    expect(await host.send('/打胶', '2000')).toContain('已初始化长度')
    expect(await host.send('/打胶', '2000')).toContain('仍在冷却')
    expect(await host.send('/打胶', '3000', '2000')).toContain('已初始化长度')
    expect(await host.send('/打胶', '3000', '2000')).toMatch(/打胶(成功|失败)/)
    expect(await host.send('/打胶', '3000')).toMatch(/打胶(成功|失败)/)
    expect((await host.send('/牛牛排行榜', '3000')).match(/cm/g)).toHaveLength(2)
    expect((await host.send('/牛牛排行榜', '4000')).match(/cm/g) ?? []).toHaveLength(0)
    expect(await host.send('/牛牛排行榜', '2000')).not.toContain('图片')
  })

  it('规则修改即时生效，不在注册时缓存', async () => {
    const host = await setup({ enableConversationSettings: true, imageMode: false }, [rule('group', '2000', {})])
    const settings = new ImpartSettings(host.ctx, parse({ enableConversationSettings: true, imageMode: false }))
    expect(settings.of(session(host.ctx, '')).imageMode).toBe(false)
    await host.ctx.chatluna.routing.patch('group', 'impart', { imageMode: true, rankingLimit: 7 })
    expect(settings.of(session(host.ctx, ''))).toMatchObject({ imageMode: true, rankingLimit: 7 })
  })

  it('规则区间非法时警告并回退插件设置', async () => {
    const host = await setup({ enableConversationSettings: true, cooldownSeconds: 9 }, [])
    const settings = new ImpartSettings(host.ctx, parse({ enableConversationSettings: true, cooldownSeconds: 9 }))
    const resolve = host.ctx.chatluna.routing.resolve.bind(host.ctx.chatluna.routing)
    host.ctx.chatluna.routing.resolve = (input) => ({ ...resolve(input), values: { impart: { cooldownSeconds: 1, initialLengthMin: 50, initialLengthMax: 10 } } })
    expect(settings.of(session(host.ctx, ''))).toMatchObject({ cooldownSeconds: 9, initialLengthMin: 0 })
  })

  it('缺少路由服务时只用插件配置', async () => {
    const host = await setup({ enableConversationSettings: true, cooldownSeconds: 0, imageMode: false })
    expect(await host.send('/打胶')).toContain('已初始化长度')
    expect(await host.send('/打胶')).toMatch(/打胶(成功|失败)/)
  })
})
