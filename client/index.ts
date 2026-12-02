import type { Context } from 'cordis'
import { registerReactFormExtension } from '@chatluna/ui-schema-form/client'
import { RateTable } from './rate-table'

export default function apply(ctx: Context) {
  ctx.effect(() => registerReactFormExtension({ type: 'array', role: 'impart:rates', component: RateTable, priority: 30 }))
}
