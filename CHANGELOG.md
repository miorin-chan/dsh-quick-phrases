# Changelog

## 0.1.4 — 2026-12-30

- Support DSH 0.4.1 and align the installation range and build dependencies with this release line.

## 0.1.3 — 2026-12-29

- Keep quick phrase actions scoped to their composer.

## 0.1.2 — 2026-12-28

- Use shared drag controls to reorder phrases in the manager and minify the client bundle.

## 0.1.1 — 2026-12-26

- Support the DSH 0.4.0 release line.
- Made standalone corner open/close symmetric: bubbles glide back into the corner as soon
  as the pointer leaves a slightly padded geometric exit zone (without blocking clicks or scroll underneath),
  and left-clicking toggles open/closed without pinning while keeping the short hover-click grace guard.
- Undoing (`⌘Z`) an applied phrase
  while the standalone queue is closed now briefly opens the remaining `N - 1` bubbles first,
  then blooms the restored bubble back in before auto-retracting (or handing off seamlessly
  if the pointer enters the exit zone).
- Added an **Appearance** setting (`Subtle` / `Luminous`) and redesigned the default `Subtle` look
  with a dimmer neutral corner rim and calm matte bubbles while keeping the original `Luminous` style available.
- Sprayed the standalone corner bubbles diagonally out of the composer's rounded corner instead of a flat row,
  falling back to an arc above the composer when the right side has no room.
- Slimmed the glowing corner rim and kept its halo closer to the arc.
- Left-clicking the glowing corner now tucks the bubbles away or calls them back,
  and sends a handed-off whale under through the presenter's new optional `onDismiss()`.
- Deleting the whole draft by hand no longer closes the bubbles; only a send the host accepted does.
- Bubbles glide back into the corner instead of vanishing, and used phrases no longer flash back
  while a message is being sent or an input method is composing.
- Kept the corner glow while no phrase is saved, with a tooltip that says right-click opens the settings.
- Fixed the corner glow and bubbles staying on top of DSH's `/` and `@` menus.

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
