# Quick phrases (`@miorin/dsh-quick-phrases`)

[中文 README](README.zh.md) · [Design](DESIGN.md) · [Implementation & protocol](docs/README.md) ·
[Changelog](CHANGELOG.md)

**Quick phrases** marks the upper-right rounded corner of the composer with a quiet neutral rim
(or switch back to the breathing **Luminous** glow under **Appearance** in settings).
While your list is empty, hovering it shows how to open the settings.
Glide into that tiny corner arc to bloom 1–4 circular icon bubbles; click one to pop it into the end of your draft,
move outside the padded exit zone to let them tuck back in, or left-click the corner to toggle.

When **Whale post** (`@miorin/dsh-whale-post`) is also enabled,
grazing the upper-right corner summons a normal whale beside the corner under Whale post's shared whale cap instead —
she stays put across typing and sending until you left-click the corner or right-click her,
and hovering any normal whale on screen breathes out your circular icon bubbles.

## Requirements

- Optional companion: `@miorin/dsh-whale-post` for the persistent on-duty shore whale presentation.

## Usage

1. Right-click the upper-right corner, or open **Plugins → Quick phrases**, to add your first reusable phrases
   (for example, a reminder to review and keep the implementation concise) and bind each
   to an icon from the built-in dev-context icon set; when the phrase box is empty,
   press `Tab` to fill the selected icon's recommended phrase and short label directly.
2. You can store many phrases and drag handles or press arrow keys to reorder them;
   the first 4 appear as circular icon bubbles at the composer corner.
   Under **Appearance** in settings, choose between the quiet default **Subtle** style
   and the breathing blue-tinted **Luminous** style.
3. Left-click the upper-right corner of the composer to toggle the bubbles open or closed;
   right-click it to reopen the manager modal.
   In standalone mode, focus the corner and press `Enter` or `Space` to move to the first available bubble.
   Use the arrow keys to cycle through bubbles, `Home` or `End` to jump to either end,
   or `Tab` and `Shift+Tab` to move through and out of the group.
   Press `Esc` to close the bubbles and return to the corner.
4. Hover the corner to show 1–4 bubbles, then hover a bubble to preview its text.
   Click it to append the phrase to that draft, keeping `@` references, quotes, attachments, and focus intact.
   Press `⌘Z` or `Ctrl+Z` to undo the insertion in one step.
   If the bubbles have closed, the remaining bubbles briefly reopen and the restored bubble rejoins them.

## Limits

- Phrases are saved globally across sessions and workspaces through DSH's native settings form;
  in read-only profiles, existing phrases can still be applied to drafts while editing is disabled.
- With no phrases saved, the corner blooms no bubbles; clicking it opens the settings to add the first one.
- Clicking a bubble only edits the draft and never sends it.
  Switching sessions disables the previous corner's bubbles.
