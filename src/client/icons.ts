/** Curated 12-icon dev-context glyph set (uniform 16×16 stroke paths) shared over `quickPhrases` v1. */

export const PHRASE_ICONS = [
  {
    id: 'sparkle',
    paths: ['M8 2.2L9.45 6.55L13.8 8L9.45 9.45L8 13.8L6.55 9.45L2.2 8L6.55 6.55Z'],
  },
  {
    id: 'test',
    paths: [
      'M6.2 2.5H9.8',
      'M6.8 2.5V6.2L3.6 11.7C3.2 12.4 3.7 13.3 4.5 13.3H11.5C12.3 13.3 12.8 12.4 12.4 11.7L9.2 6.2V2.5',
      'M5.2 9.8H10.8',
    ],
  },
  {
    id: 'search',
    paths: [
      'M7.2 11.8A4.6 4.6 0 1 0 7.2 2.6A4.6 4.6 0 1 0 7.2 11.8Z',
      'M10.6 10.6L13.6 13.6',
    ],
  },
  {
    id: 'plan',
    paths: [
      'M2.8 4.4L3.8 5.4L5.6 3.4',
      'M7.4 4.4H13.2',
      'M2.8 8.2L3.8 9.2L5.6 7.2',
      'M7.4 8.2H13.2',
      'M3.2 12H4.6',
      'M7.4 12H13.2',
    ],
  },
  {
    id: 'bulb',
    paths: [
      'M5.8 10.4C4.5 9.6 3.8 8.2 3.8 6.8A4.2 4.2 0 1 1 12.2 6.8C12.2 8.2 11.5 9.6 10.2 10.4',
      'M6.2 11.4H9.8',
      'M6.8 13.4H9.2',
    ],
  },
  {
    id: 'shield',
    paths: [
      'M8 2.2L12.8 4.1V7.7C12.8 10.7 10.7 12.8 8 13.8C5.3 12.8 3.2 10.7 3.2 7.7V4.1Z',
      'M6 8L7.4 9.4L10.3 6.5',
    ],
  },
  {
    id: 'bolt',
    paths: ['M8.8 2L3.6 8.8H7.8L7.2 14L12.4 7.2H8.2Z'],
  },
  {
    id: 'doc',
    paths: [
      'M4.2 2.4H9.4L12.2 5.2V13.6H4.2Z',
      'M9.4 2.4V5.2H12.2',
      'M6.2 8.2H10.2',
      'M6.2 10.8H9.2',
    ],
  },
  {
    id: 'git',
    paths: [
      'M5 3.4A1.3 1.3 0 1 0 5 6A1.3 1.3 0 1 0 5 3.4Z',
      'M5 10A1.3 1.3 0 1 0 5 12.6A1.3 1.3 0 1 0 5 10Z',
      'M11 4.4A1.3 1.3 0 1 0 11 7A1.3 1.3 0 1 0 11 4.4Z',
      'M5 6V10',
      'M11 7C11 9.2 9.4 10.6 6.3 11.1',
    ],
  },
  {
    id: 'target',
    paths: [
      'M8 13.4A5.4 5.4 0 1 0 8 2.6A5.4 5.4 0 1 0 8 13.4Z',
      'M8 10.6A2.6 2.6 0 1 0 8 5.4A2.6 2.6 0 1 0 8 10.6Z',
      'M8 8.4A0.4 0.4 0 1 0 8 7.6A0.4 0.4 0 1 0 8 8.4Z',
    ],
  },
  {
    id: 'compass',
    paths: [
      'M8 13.6A5.6 5.6 0 1 0 8 2.4A5.6 5.6 0 1 0 8 13.6Z',
      'M10.4 5.6L8.9 8.9L5.6 10.4L7.1 7.1Z',
    ],
  },
  {
    id: 'chat',
    paths: [
      'M4.4 2.8H11.6C12.4 2.8 13 3.4 13 4.2V9.4C13 10.2 12.4 10.8 11.6 10.8H6.5L3.6 13.1V10.8C3.2 10.6 3 10.1 3 9.4V4.2C3 3.4 3.6 2.8 4.4 2.8Z',
    ],
  },
] as const

export type PhraseIconId = (typeof PHRASE_ICONS)[number]['id']

const ICON_MAP = new Map<string, readonly string[]>(PHRASE_ICONS.map(item => [item.id, item.paths]))

export function isPhraseIconId(value: unknown): value is PhraseIconId {
  return typeof value === 'string' && ICON_MAP.has(value)
}

export function resolvePhraseIcon(raw: unknown, fallbackIndex = 0): PhraseIconId {
  if (isPhraseIconId(raw)) return raw
  return PHRASE_ICONS[Math.abs(fallbackIndex) % PHRASE_ICONS.length].id
}

export function phraseIconPaths(id: PhraseIconId): readonly string[] {
  return ICON_MAP.get(id) ?? PHRASE_ICONS[0].paths
}

export function pickDefaultIcon(existing: readonly { readonly icon?: string }[]): PhraseIconId {
  const used = new Set(existing.map(item => item.icon))
  return PHRASE_ICONS.find(item => !used.has(item.id))?.id
    ?? PHRASE_ICONS[existing.length % PHRASE_ICONS.length].id
}
