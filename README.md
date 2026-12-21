# Quick phrases (`@miorin/dsh-quick-phrases`)

[中文 README](README.zh.md) · [Design](DESIGN.md) · [Implementation & protocol](docs/README.md) ·
[Changelog](CHANGELOG.md)

**Quick phrases** illuminates the upper-right rounded corner of the composer
with a soft rim glow whenever you have saved phrases (and stays completely bare when your list is empty).
Glide into that tiny corner arc to bloom 1–4 buoyant circular icon bubbles; click one to pop it into the end
of your draft while the remaining bubbles stay floating until you send or left-click the corner to tuck them away.

When **Whale post** (`@miorin/dsh-whale-post`) is also enabled,
grazing the glowing corner summons a normal whale beside the corner under Whale post's shared whale cap instead —
she stays put across typing and sending until you left-click the corner or right-click her,
and hovering any normal whale on screen breathes out your circular icon bubbles.

## Requirements

- DeepSeek Harness `0.3.0-rc.4` or newer (`<0.3.1-0`).
- Optional companion: `@miorin/dsh-whale-post` for the persistent on-duty shore whale presentation.

## Usage

1. Open **Plugins → Quick phrases** to add your first reusable phrases (for example, a reminder to review
   and keep the implementation concise) and bind each to an icon from the built-in dev-context icon set;
   when the phrase box is empty, press `Tab` to fill the selected icon's recommended phrase and short label directly.
2. You can store many phrases and drag handles or press arrow keys to reorder them;
   the first 4 appear as circular icon bubbles at the composer corner.
3. Once at least one phrase is saved, the composer's upper-right rounded rim glows softly.
   Left-click that glowing corner to tuck the bubbles away or call them back;
   right-click it to reopen the manager modal.
4. Hover the glowing corner to bloom 1–4 circular bubbles (hover any bubble for its full text preview), then click
   to pop it onto the end of your draft while keeping `@` references, quotes, focus, and single-step `⌘Z` undo intact.
   Remaining bubbles stay afloat until you send, even if you delete the whole draft by hand;
   undoing with `⌘Z` naturally restores the popped bubble.

## Limits

- Phrases are saved globally across sessions and workspaces through DSH's native settings form;
  in read-only profiles, existing phrases can still be applied to drafts while editing is disabled.
- Zero phrases means zero corner glow or hit target; add the first phrase from the plugin detail page.
- Phrases are always inserted visibly into the draft and never auto-sent.
