# Changelog

## Unreleased

- Sprayed the standalone corner bubbles diagonally out of the composer's rounded corner instead of a flat row,
  falling back to an arc above the composer when the right side has no room.
- Slimmed the glowing corner rim and kept its halo closer to the arc.

## 0.1.0

- Initial release of `@miorin/dsh-quick-phrases` (常用附言):
  - Global volatile DSH configuration for icon-bound reusable phrases (12 curated dev-context icons)
    and Whale post handoff preference.
  - Luminous upper-right composer corner arc (only visible when at least one phrase is saved)
    with a tight corner-arc hitbox and discreet right-click manager shortcut.
  - Standalone mode blooms 1–4 buoyant circular icon bubbles on corner hover and keeps them afloat until send;
    clicking pops a bubble into the draft while keeping `@` references, quotes, focus,
    and single-step `⌘Z` undo (undoing naturally restores the bubble).
  - Shared DSH-native manager modal supporting icon binding, auto-growing phrase editor (no manual resize handle),
    `Tab` completion of icon-matched recommended phrases, add, edit, delete confirmation,
    and drag/keyboard reordering (first 4 appear at the corner).
  - Versioned `quickPhrases` v1 client service allowing optional companion presentation handoff
    to `@miorin/dsh-whale-post`.
