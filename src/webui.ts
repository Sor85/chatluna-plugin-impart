import type { Context } from 'cordis'
import type {} from '@chatluna/ui-server'

/** The client only adds the settings page's success-rate table. */
export function registerWebUI(ctx: Context) {
  ctx.chatluna_webui.addEntry({ baseUrl: import.meta.url, source: '../client/index.ts', bundle: '../dist/client.js' })
}
