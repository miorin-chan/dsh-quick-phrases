/** Scoped `.dqp-*` styles for the quiet corner waterdrop anchor, minimal popover, and native manager modal. */

export const ANCHOR_STYLES = `
.dqp-anchor-host {
  position: absolute;
  top: -10px;
  right: 16px;
  z-index: 18;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  pointer-events: none;
  -webkit-app-region: no-drag;
}

.dqp-anchor-host[data-hidden="true"] {
  display: none;
}

.dqp-drop {
  pointer-events: auto;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 20px;
  height: 20px;
  padding: 0 4px;
  border-radius: 999px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12));
  background: var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1, #ffffff));
  color: var(--dsw-alias-label-tertiary, #64748b);
  cursor: pointer;
  opacity: 0.34;
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
  transition: opacity 180ms ease, color 160ms ease, border-color 160ms ease, background-color 160ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.dqp-drop[data-applied="true"] {
  opacity: 0.88;
  padding: 0 6px 0 5px;
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 34%, var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12)));
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 8%, var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1, #ffffff)));
}

.dqp-drop[aria-expanded="true"] {
  opacity: 1;
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 42%, var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12)));
}

@media (hover: hover) {
  [data-composer-card]:hover .dqp-drop:not([data-applied="true"]):not([aria-expanded="true"]) {
    opacity: 0.56;
  }
  .dqp-drop:hover {
    opacity: 1;
    color: var(--dsw-alias-state-business-primary, #4D6BFE);
    border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 38%, var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12)));
    background: var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1, #ffffff));
    transform: translateY(-1px);
  }
}

.dqp-drop:active {
  transform: scale(0.95);
}

.dqp-drop:focus-visible {
  opacity: 1;
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4D6BFE));
  outline-offset: 2px;
}

.dqp-drop-count {
  font-size: 10.5px;
  line-height: 1;
}

.dqp-popover {
  pointer-events: auto;
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  width: max-content;
  min-width: 204px;
  max-width: min(380px, calc(100vw - 32px));
  padding: 10px 10px 8px;
  border: 0;
  border-radius: var(--dsw-radius-lg, 14px);
  background: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #ffffff));
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsw-elevation-prominent, 0 10px 26px rgba(15, 23, 42, 0.14));
  color: var(--dsw-alias-label-primary, #111827);
  z-index: 60;
  animation: dqp-pop-in 150ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.dqp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 184px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.dqp-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-height: 27px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12));
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #111827) 3%, transparent);
  color: var(--dsw-alias-label-primary, #111827);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 18px;
  font-weight: 450;
  cursor: pointer;
  text-align: left;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 140ms ease;
}

.dqp-chip-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dqp-chip[data-applied="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 44%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 11%, transparent);
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
  font-weight: 500;
}

.dqp-chip:disabled {
  opacity: 0.45;
  cursor: default;
}

@media (hover: hover) {
  .dqp-chip:not(:disabled):hover {
    background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.06));
    border-color: var(--dsw-alias-border-l3, rgba(15, 23, 42, 0.18));
  }
  .dqp-chip[data-applied="true"]:not(:disabled):hover {
    background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 16%, transparent);
    border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4D6BFE) 56%, transparent);
  }
}

.dqp-chip:not(:disabled):active {
  background: var(--dsw-alias-interactive-bg-active, rgba(15, 23, 42, 0.10));
}

.dqp-chip:focus-visible,
.dqp-foot-btn:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4D6BFE));
  outline-offset: 2px;
}

.dqp-empty-box {
  padding: 2px 2px 4px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #475569);
}

.dqp-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 8px;
  padding-top: 6px;
  border-top: 0.5px solid var(--dsw-alias-border-l1, rgba(15, 23, 42, 0.08));
}

.dqp-foot-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 7px;
  border: 0;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #64748b);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  font-weight: 450;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

@media (hover: hover) {
  .dqp-foot-btn:hover {
    background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.06));
    color: var(--dsw-alias-label-primary, #111827);
  }
}

.dqp-foot-btn:active {
  background: var(--dsw-alias-interactive-bg-active, rgba(15, 23, 42, 0.10));
}

.dqp-foot-primary {
  color: var(--dsw-alias-state-business-primary, #4D6BFE);
  margin-right: auto;
}

@keyframes dqp-pop-in {
  from { opacity: 0; transform: translateY(4px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@media (pointer: coarse) {
  .dqp-drop { min-width: 24px; height: 24px; top: -2px; }
  .dqp-chip { min-height: 32px; padding: 4px 12px; }
}

@media (prefers-reduced-motion: reduce) {
  .dqp-drop, .dqp-chip, .dqp-foot-btn { transition: none; }
  .dqp-popover { animation: none; }
}
`

export const MANAGER_STYLES = `
.dqp-manager[role=dialog] { width: min(460px, 100%); max-height: 100%; }
.dqp-manager .dqp-content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.dqp-body { position: relative; container-type: inline-size; min-width: 0; color: var(--dsw-alias-label-primary); }
.dqp-fields, .dqp-field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.dqp-field { gap: 5px; font-size: 13px; line-height: 20px; }
.dqp-field-hint { font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-tertiary); }
.dqp-textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 92px;
  max-height: 240px;
  resize: vertical;
  padding: 8px 10px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.6;
}
.dqp-textarea:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
.dqp-textarea::placeholder { color: var(--dsw-alias-label-tertiary); }
.dqp-textarea[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary); }
.dqp-body:has(.dqp-rows) {
  max-height: min(54dvh, 520px);
  overflow-y: auto;
  overscroll-behavior: contain;
  margin: -10px -20px;
  padding: 10px 12px;
  overflow-anchor: none;
}
.dqp-row {
  display: flex;
  position: relative;
  align-items: center;
  gap: 4px;
  padding-inline: 4px;
  border-radius: var(--dsw-radius-md);
  color: var(--dsw-alias-label-secondary);
}
.dqp-grip {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 36px;
  border-radius: var(--dsw-radius-sm);
  color: var(--dsw-alias-label-tertiary);
  touch-action: none;
  cursor: grab;
  user-select: none;
}
.dqp-grip[aria-disabled=true] { cursor: default; touch-action: auto; }
.dqp-edit {
  min-width: 0;
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 4px;
  background: transparent;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  text-align: start;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.dqp-edit:disabled { cursor: default; }
.dqp-edit svg { flex: none; }
.dqp-row .dqp-remove { flex: none; width: 28px; padding: 0; color: inherit; }
.dqp-grip:focus-visible, .dqp-edit:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
}
@media (hover: hover) and (pointer: fine) {
  .dqp-row:not(:hover, :focus-within) :is(.dqp-edit svg, .dqp-remove) { opacity: 0; }
  .dqp-rows:not(:has([data-dragging])) .dqp-row:has(.dqp-edit:enabled):hover { background: var(--dsw-alias-interactive-bg-hover); }
  .dqp-grip[aria-disabled=false]:hover { color: var(--dsw-alias-label-primary); }
  .dqp-row .dqp-remove:enabled:hover { color: var(--dsw-alias-state-error-primary); }
}
.dqp-row:has(.dqp-edit:enabled:active) { background: var(--dsw-alias-interactive-bg-active); }
.dqp-row[data-dragging] { z-index: 1; background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-prominent); }
.dqp-row[data-dragging] .dqp-grip { color: var(--dsw-alias-state-business-primary); cursor: grabbing; }
.dqp-rows:has([data-dragging]) :is(.dqp-edit svg, .dqp-remove) { opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .dqp-rows:has([data-dragging]) .dqp-row:not([data-dragging]) { transition: transform 145ms ease-out; }
}
.dqp-summary { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.dqp-summary-title {
  font-size: 13.5px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dqp-summary-text {
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.dqp-empty { color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 19px; overflow-wrap: anywhere; }
.dqp-issue { font-size: 12px; line-height: 18px; overflow-wrap: anywhere; color: var(--dsw-alias-state-error-primary); }
.dqp-modal-footer { width: 100%; display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 8px; }
.dqp-modal-footer .dqp-issue { width: 100%; }
.dqp-manager .dqp-danger {
  color: var(--dsw-alias-state-error-primary);
  --dsh-button-outline-color: color-mix(in srgb, currentColor 30%, transparent);
  --dsw-alias-interactive-bg-hover: color-mix(in srgb, currentColor 8%, transparent);
}
@media (pointer: coarse) {
  .dqp-grip, .dqp-row .dqp-remove { width: 36px; height: 40px; }
  .dqp-textarea, .dqp-manager input { font-size: 16px; }
}
`

export const SETTINGS_EXTRA_STYLES = `
[data-knobs-scope="@miorin/dsh-quick-phrases"] .dqp-inline-controls {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
`
