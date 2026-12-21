/** Detail-page settings panel (`plugins.bundle.config`, `view === 'page'`) using `@miorin/dsh-plugin-knobs-ui`. */

import { useId, useState, useSyncExternalStore } from 'react'
import {
  Button, IconListPenOutlineMedium, IconPlusOutlineRegular, IconSparkleMedium, StateDot, Switch,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { KnobRow, KnobsPanel } from '@miorin/dsh-plugin-knobs-ui'
import { useQuickPhrasesForm } from './manager.js'
import { MAX_PHRASES, NS, PACKAGE_NAME, saveHandoff, type SaveResult } from './phrases.js'
import type { QuickPhrasesController } from './store.js'
import { SETTINGS_EXTRA_STYLES } from './styles.js'

type Props = PropsRuntime<'plugins.bundle.config'> & PropsLocale<typeof NS> & {
  readonly controller: QuickPhrasesController
}

export function QuickPhrasesSettings(props: Props) {
  return props.view === 'page' ? <SettingsBody {...props} /> : null
}

function SettingsBody({ t, controller }: Props) {
  const { status, writable, revision, phrases, handoffToWhalePost } = useQuickPhrasesForm(controller.form)
  const serviceState = useSyncExternalStore(controller.service.state.subscribe, controller.service.state.getSnapshot)
  const [pendingHandoff, setPendingHandoff] = useState<boolean>()
  const [failure, setFailure] = useState<Exclude<SaveResult, 'ok'>>()
  const handoffDescId = useId()

  const locked = !writable || pendingHandoff !== undefined
  const checked = pendingHandoff ?? handoffToWhalePost
  const connected = serviceState.presenterCount > 0
  const hasPhrases = phrases.length > 0
  const heading = t('heading')
  const phrasesTitle = status !== 'ready'
    ? t('phrasesRow')
    : hasPhrases
      ? `${t('phrasesRow')} (${phrases.length})`
      : t('empty')
  const phrasesFeedback = status === 'loading'
    ? { text: t('loading'), tone: 'status' as const }
    : !writable
      ? { text: t('readOnly'), tone: 'status' as const }
      : undefined
  const handoffHint = !checked
    ? t('handoffHintOff')
    : connected
      ? t('handoffHintConnected')
      : t('handoffHintWaiting')

  async function toggleHandoff() {
    if (locked) return
    const next = !checked
    setFailure(undefined)
    setPendingHandoff(next)
    try {
      const result = await saveHandoff(controller.form, next, revision)
      if (result !== 'ok') setFailure(result)
    } catch {
      setFailure('saveFailed')
    } finally {
      setPendingHandoff(undefined)
    }
  }

  return (
    <KnobsPanel scope={PACKAGE_NAME} heading={heading} styles={SETTINGS_EXTRA_STYLES} data-dsh-quick-phrases-settings="">
      <KnobRow
        data-dsh-quick-phrases-list=""
        icon={<IconListPenOutlineMedium size={16} />}
        title={phrasesTitle}
        description={t('emptyHint')}
        feedback={phrasesFeedback}
        control={
          <div className="dqp-inline-controls">
            {hasPhrases && (
              <Button
                size="sm"
                variant="outline"
                disabled={status === 'loading'}
                onClick={() => controller.openManager({ start: 'list' })}
              >
                {t('manage')}
              </Button>
            )}
            {writable && (
              <Button
                size="sm"
                variant="outline"
                disabled={status === 'loading' || phrases.length >= MAX_PHRASES}
                title={t('addPhrase')}
                aria-label={t('addPhrase')}
                onClick={() => controller.openManager({ start: 'add' })}
              >
                <IconPlusOutlineRegular size={16} aria-hidden="true" />
                {!hasPhrases && t('addFirst')}
              </Button>
            )}
          </div>
        }
      />
      <KnobRow
        data-dsh-quick-phrases-handoff=""
        icon={<IconSparkleMedium size={16} />}
        title={t('handoffTitle')}
        indicator={checked && connected ? <StateDot state="done" size={8} /> : undefined}
        description={handoffHint}
        descriptionId={handoffDescId}
        onTitleClick={locked ? undefined : () => { void toggleHandoff() }}
        feedback={failure ? { text: t(failure), tone: 'alert' } : undefined}
        control={
          <Switch
            label={`${heading} · ${t('handoffTitle')}`}
            checked={checked}
            disabled={locked}
            describedBy={handoffDescId}
            onChange={() => { void toggleHandoff() }}
          />
        }
      />
    </KnobsPanel>
  )
}
