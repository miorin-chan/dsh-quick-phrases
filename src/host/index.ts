import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'
// Bundled schema constructors from @deepseek-ai/schemastery 3.20.1, src/index.ts.
import { disableAutoSettingsForm } from '@miorin/dsh-plugin-knobs-ui/host'
import Schema from '@deepseek-ai/schemastery'

const nonBlank = () => Schema.string().pattern(/\S/)

export const Config = Schema.object({
  phrases: Schema.array(Schema.object({
    id: nonBlank().max(64).required(),
    icon: Schema.string().max(32),
    label: Schema.string().max(48),
    text: nonBlank().max(2000).required(),
  })).default([]).volatile(),
  appearance: Schema.union([
    Schema.const('subtle'),
    Schema.const('luminous'),
  ]).default('subtle').volatile(),
  handoffToWhalePost: Schema.boolean().default(true).volatile(),
})

/** The corner glow anchor, manager modal, and detail page share one revisioned Settings form. */
export function apply(ctx: Pick<Context, 'fiber' | 'inject'>): void {
  disableAutoSettingsForm(ctx)
}
