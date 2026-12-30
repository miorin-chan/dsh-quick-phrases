import { createElement } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { ComposerAnchor } from './anchor.js'
import { LABELS, type LabelKey } from './locale.js'
import { QuickPhrasesOverlay } from './manager.js'
import { NS, PACKAGE_NAME, type QuickPhrasesConfig } from './phrases.js'
import { QUICK_PHRASES_SERVICE } from './protocol.js'
import { QuickPhrasesSettings } from './settings.js'
import { createQuickPhrasesController } from './store.js'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    'dsh-quick-phrases': LabelKey
  }
}

export const inject = ['locale', 'slots', 'configForms', 'sessions', 'conversation'] satisfies (keyof Context)[]
type PluginContext = Pick<Context, (typeof inject)[number] | 'effect' | 'provide'>

export function apply(ctx: PluginContext): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: locale`)

  const form = ctx.configForms.get<QuickPhrasesConfig>(NS)
  const controller = createQuickPhrasesController(form)
  ctx.effect(() => {
    const unprovide = ctx.provide(QUICK_PHRASES_SERVICE, controller.service)
    return () => {
      unprovide()
      controller.dispose()
    }
  }, `${NS}: service`)

  ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay',
    id: NS,
    locale: NS,
  }, ({ t }) => createElement(QuickPhrasesOverlay, { t, controller }))), `${NS}: manager overlay`)

  ctx.effect(() => ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name: 'conversation.input.overlay',
    id: NS,
    order: 20,
    locale: NS,
    inject: sessionId => ({
      focusComposer: () => {
        const binding = ctx.sessions.binding(sessionId)
        if (binding !== undefined) ctx.conversation.input.for(binding.ctx).focus()
      },
    }),
  }, props => createElement(ComposerAnchor, { ...props, key: props.sessionId, controller }))), `${NS}: composer anchor`)

  ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config',
    key: PACKAGE_NAME,
    locale: NS,
  }, props => (props.view === 'page' ? createElement(QuickPhrasesSettings, { ...props, controller }) : null))), `${NS}: settings`)
}

export * from './corner-spray.js'
export * from './icons.js'
export { LABELS } from './locale.js'
export * from './phrases.js'
export * from './protocol.js'
export { dragIntent, dragPlacement, rowOffset } from '@miorin/dsh-client-micro-ui/pointer-list-drag'
export * from './store.js'
