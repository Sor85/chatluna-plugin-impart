import { loggerOf } from '@chatluna/utils'
import type { Context } from 'cordis'
import type { Schema } from '@chatluna/schema'
import type { Resolution } from '@chatluna/routing'
import type { Session } from '@satorijs/core'
import { type Config, type RouteSettings, routeSchema } from './config'

export const ROUTE_NAMESPACE = 'impart'

/**
 * Per-conversation settings: with 按会话设置 on, the routing rules' `impart` namespace over the plugin config,
 * whose conversation fields act as the namespace defaults; with it off, the plugin config for every conversation.
 */
export class ImpartSettings {
  readonly schema: Schema<RouteSettings>
  private readonly defaults: RouteSettings

  constructor(private readonly ctx: Context, readonly config: Config) {
    this.schema = routeSchema(config)
    // Parsing drops the switch and keys of removed options left in saved configs.
    this.defaults = this.schema.parse({ ...config })
  }

  /** Shows the namespace under 对话设置 → 插件; the owner's disposal removes it. */
  register(ctx: Context) {
    ctx.chatluna.routing.define(ROUTE_NAMESPACE, {
      schema: this.schema.label('银趴'),
      applies: 'live',
      ui: { tab: 'rules.plugins' }
    })
  }

  /** Read per command so rule edits apply without a reload. */
  of(session: Session): RouteSettings {
    // Rules only apply while 按会话设置 is on; values saved meanwhile stay in the rules for when it is turned back on.
    const routing = this.config.enableConversationSettings ? this.ctx.get('chatluna:routing') : undefined
    return this.resolve(routing?.resolve(routing.matchInput(session)))
  }

  private resolve(resolution: Resolution | undefined): RouteSettings {
    // `get` throws while the namespace is unregistered; read `values` so that window falls back to the plugin config.
    const values = resolution?.values[ROUTE_NAMESPACE]
    if (typeof values !== 'object' || values === null || Array.isArray(values)) return this.defaults
    // Parsing fills defaults into its input, and resolved values are frozen.
    const parsed = this.schema.safeParse(structuredClone(values))
    if (parsed.success) return parsed.data
    loggerOf(this.ctx).warn('Invalid impart rule values, using plugin settings: %s', parsed.error)
    return this.defaults
  }
}

declare module '@chatluna/routing' {
  interface RuleValueMap {
    impart: Partial<RouteSettings> | undefined
  }
}
