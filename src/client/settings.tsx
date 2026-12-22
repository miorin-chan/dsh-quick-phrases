/** Detail-page settings panel (`plugins.bundle.config`, `view === 'page'`) using `@miorin/dsh-plugin-knobs-ui`. */

import { useId, useState, useSyncExternalStore } from 'react'
import {
  Button, IconEyeOutlineMedium, IconListPenOutlineMedium, IconPlusOutlineRegular, IconSparkleMedium,
  SegmentedControl, StateDot, Switch,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { KnobRow, KnobsPanel } from '@miorin/dsh-plugin-knobs-ui'
import { useQuickPhrasesForm } from './manager.js'
import {
  MAX_PHRASES, NS, PACKAGE_NAME, saveAppearance, saveHandoff, type QuickPhrasesAppearance, type SaveResult,
} from './phrases.js'
import type { QuickPhrasesController } from './store.js'
import { SETTINGS_EXTRA_STYLES } from './styles.js'

type Props = PropsRuntime<'plugins.bundle.config'> & PropsLocale<typeof NS> & {
  readonly controller: QuickPhrasesController
}

type FailureState = {
  readonly field: 'appearance' | 'handoff'
  readonly error: Exclude<SaveResult, 'ok'>
}

export function QuickPhrasesSettings({ t, controller }: Props) {
  const { status, writable, revision, phrases, appearance, handoffToWhalePost } = useQuickPhrasesForm(controller.form)
  const serviceState = useSyncExternalStore(controller.service.state.subscribe, controller.service.state.getSnapshot)
  const [pendingAppearance, setPendingAppearance] = useState<QuickPhrasesAppearance>()
  const [pendingHandoff, setPendingHandoff] = useState<boolean>()
  const [failure, setFailure] = useState<FailureState>()
  const id = useId()
  const handoffDescId = `${id}-handoff-desc`

  const locked = !writable || pendingAppearance !== undefined || pendingHandoff !== undefined
  const activeAppearance = pendingAppearance ?? appearance
  const checked = pendingHandoff ?? handoffToWhalePost
  const connected = serviceState.presenterCount > 0
  const hasPhrases = phrases.length > 0
  const heading = t('heading')
  const phrasesTitle = status !== 'ready'
    ? t('phrasesRow')
    : hasPhrases ? `${t('phrasesRow')} (${phrases.length})` : t('empty')
  const phrasesFeedback = status === 'loading'
    ? { text: t('loading'), tone: 'status' as const }
    : !writable ? { text: t('readOnly'), tone: 'status' as const } : undefined
  const appearanceHint = activeAppearance === 'luminous' ? t('appearanceHintLuminous') : t('appearanceHintSubtle')
  const handoffHint = !checked
    ? t('handoffHintOff')
    : connected ? t('handoffHintConnected') : t('handoffHintWaiting')

  async function selectAppearance(next: QuickPhrasesAppearance) {
    if (locked || next === activeAppearance) return
    setFailure(undefined)
    setPendingAppearance(next)
    try {
      const result = await saveAppearance(controller.form, next, revision)
      if (result !== 'ok') setFailure({ field: 'appearance', error: result })
    } finally {
      setPendingAppearance(undefined)
    }
  }

  async function toggleHandoff() {
    if (locked) return
    const next = !checked
    setFailure(undefined)
    setPendingHandoff(next)
    try {
      const result = await saveHandoff(controller.form, next, revision)
      if (result !== 'ok') setFailure({ field: 'handoff', error: result })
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
        data-dsh-quick-phrases-appearance=""
        icon={<IconEyeOutlineMedium size={16} />}
        title={t('appearanceTitle')}
        description={appearanceHint}
        wrap="wide"
        feedback={failure?.field === 'appearance' ? { text: t(failure.error), tone: 'alert' } : undefined}
        control={
          <SegmentedControl<QuickPhrasesAppearance>
            id={`${id}-appearance`}
            label={`${heading} · ${t('appearanceTitle')}`}
            value={activeAppearance}
            disabled={locked}
            onChange={next => { void selectAppearance(next) }}
            options={[
              { value: 'subtle', label: t('appearanceSubtle') },
              { value: 'luminous', label: t('appearanceLuminous') },
            ]}
          />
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
        feedback={failure?.field === 'handoff' ? { text: t(failure.error), tone: 'alert' } : undefined}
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
