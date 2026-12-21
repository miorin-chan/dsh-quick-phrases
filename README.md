# Quick phrases (`@miorin/dsh-quick-phrases`)

[中文 README](README.zh.md) · [Design](DESIGN.md) · [Implementation & protocol](docs/README.md) ·
[Changelog](CHANGELOG.md)

**Quick phrases** keeps a whisper-quiet waterdrop anchor on the upper-right rim of the composer
so you can tack frequently used postscripts onto your draft right before sending —
and toggle them back off just as easily.

When **Whale post** (`@miorin/dsh-whale-post`) is also enabled, you can hand presentation off to it
so a small whale surfaces by the composer edge with your phrase bubbles right before you send,
keeping tool chrome to a minimum.

## Requirements

- DeepSeek Harness `0.3.0-rc.4` or newer (`<0.3.1-0`).
- Optional companion: `@miorin/dsh-whale-post` for organic pre-send whale breaching beside the composer.

## Usage

1. Click the faint waterdrop on the upper-right edge of the composer (or open **Plugins → Quick phrases**)
   to add phrases you often append before sending — for example, a reminder to review
   and keep the implementation concise.
2. Give a phrase an optional short label, or leave it blank to derive one from the opening text.
3. Click any phrase to append it cleanly to the end of your draft while keeping `@` references,
   quotes, focus, and `⌘Z` undo intact.
   Applied phrases light up with a check mark; click again to remove them cleanly without leaving spare blank lines.
4. When your current draft is worth reusing, click **Save draft** inside the popover to turn it into a reusable phrase.
5. Drag handles or press arrow keys inside the manager modal to reorder your list.

## Limits

- Phrases are saved globally across sessions and workspaces through DSH's native settings form;
  in read-only profiles, existing phrases can still be toggled in drafts while editing is disabled.
- Standalone mode never pops up automatically; automatic pre-send surfacing is delegated exclusively
  to Whale post when enabled.
- Phrases are always inserted visibly into the draft and never auto-sent.
