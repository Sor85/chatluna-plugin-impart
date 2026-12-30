import { loggerOf } from '@chatluna/utils'
import type { Context } from 'cordis'
import type {} from 'koishi'
import type {} from '@chatluna/permission'
import type {} from '@chatluna/ui-server'
import { Config } from './config'
import { defineModels } from './models'
import { Game } from './game'
import { registerCommands } from './commands'
import { registerWebUI } from './webui'
import { ImpartSettings } from './settings'

export const name = 'chatluna-impart'
export { Config }
export const inject = ['model', 'database', 'koishi', 'permissions', 'takumi']

export function apply(ctx: Context, config: Config) {
  defineModels(ctx)
  const lifetime = new AbortController()
  ctx.effect(() => () => lifetime.abort())
  const settings = new ImpartSettings(ctx, config)
  // With 按会话设置 on, the conversation fields move to 对话设置 → 插件; otherwise the plugin config holds them.
  if (config.enableConversationSettings) ctx.inject(['chatluna:routing'], (ctx) => settings.register(ctx))
  const game = new Game(ctx.database)
  game.migrate().catch((error) => loggerOf(ctx).warn('Data migration failed: %s', error))
  registerCommands(ctx, game, settings, lifetime.signal)
  ctx.inject(['chatluna:webui'], (ctx) => registerWebUI(ctx))
}
