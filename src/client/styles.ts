/** Scoped `.dqp-*` styles for the upper-right corner arc (subtle default & luminous option), circular bubbles, and native manager modal. */

/** A bubble's spot along its own angle, kept upright; interpolates along the arc when angles change. */
const sprayTransform = (distance: number, scale: number) =>
  `rotate(var(--dqp-angle)) translateY(calc(var(--dqp-spray-r) * ${-distance})) rotate(calc(var(--dqp-angle) * -1)) scale(${scale})`

export const ANCHOR_STYLES = `
.dqp-anchor-host {
  position: absolute; top: 0; right: 0; width: 0; height: 0; z-index: 18;
  pointer-events: none; -webkit-app-region: no-drag;
  --dqp-brand: var(--dsw-alias-state-business-primary, #4D6BFE);
  --dqp-sky: color-mix(in srgb, var(--dqp-brand) 62%, #38bdf8);
  --dqp-border: var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.14));
  --dqp-surface: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #ffffff));
}
.dqp-anchor-host[data-hidden="true"] { opacity: 0; visibility: hidden; transition: opacity 200ms ease, visibility 0s 240ms; }
.dqp-anchor-host[data-hidden="true"] .dqp-corner { pointer-events: none; }

/* Tight interactive upper-right corner arc hugging the composer's border-radius */
.dqp-corner {
  pointer-events: auto; position: absolute; top: -2px; right: -2px;
  width: 24px; height: 24px; padding: 0; margin: 0; border: 0;
  border-top-right-radius: var(--dsw-radius-panel, 20px);
  background: transparent; cursor: pointer; outline: none; overflow: visible;
}
.dqp-corner::after {
  content: ""; position: absolute; top: 1.5px; right: 1.5px; width: 28px; height: 28px;
  box-sizing: border-box; pointer-events: none;
  border-top-right-radius: var(--dsw-radius-panel, 20px);
}
.dqp-corner:focus-visible {
  box-shadow: inset -2px 2px 0 0 var(--dsw-focus-ring-color, var(--dqp-brand));
}

/* Subtle appearance (default): quiet neutral hairline rim and recessed matte bubbles, still at rest */
.dqp-anchor-host[data-appearance="subtle"] {
  --dqp-rim: color-mix(in srgb, var(--dsw-alias-label-tertiary, #81858c) 50%, transparent);
  --dqp-rim-active: var(--dsw-alias-label-secondary, #61666b);
  --dqp-bubble-bg: var(--dsw-alias-card-fill, #fafafa);
  --dqp-bubble-bg-hover: var(--dsw-alias-button-floating-fill, #ffffff);
  --dqp-bubble-shadow: 0 1px 4px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03);
  --dqp-bubble-shadow-hover: 0 3px 10px rgba(15, 23, 42, 0.09);
}
body[data-ds-dark-theme] .dqp-anchor-host[data-appearance="subtle"] {
  --dqp-rim: color-mix(in srgb, var(--dsw-alias-label-tertiary, #adb2b8) 46%, transparent);
  --dqp-rim-active: var(--dsw-alias-label-secondary, #cfd3d6);
  --dqp-bubble-bg: var(--dsw-alias-bg-layer-1, #232324);
  --dqp-bubble-bg-hover: var(--dsw-alias-button-floating-hover, #353638);
  --dqp-bubble-shadow: 0 2px 6px rgba(0, 0, 0, 0.24);
  --dqp-bubble-shadow-hover: 0 4px 12px rgba(0, 0, 0, 0.34);
}
.dqp-anchor-host[data-appearance="subtle"] .dqp-corner::after {
  border-top: 1.25px solid var(--dqp-rim);
  border-right: 1.25px solid var(--dqp-rim);
  -webkit-mask-image: radial-gradient(circle at 100% 0%, #000 0%, rgba(0, 0, 0, 0.74) 28%, transparent 56%);
  mask-image: radial-gradient(circle at 100% 0%, #000 0%, rgba(0, 0, 0, 0.74) 28%, transparent 56%);
  opacity: 0.84;
  transition: opacity 180ms ease, border-color 180ms ease;
}
.dqp-anchor-host[data-appearance="subtle"] .dqp-corner[data-armed="true"]::after,
.dqp-anchor-host[data-appearance="subtle"] .dqp-corner:focus-visible::after {
  border-top-color: var(--dqp-rim-active);
  border-right-color: var(--dqp-rim-active);
  opacity: 0.94;
}
@media (hover: hover) {
  .dqp-anchor-host[data-appearance="subtle"] .dqp-corner:hover::after {
    border-top-color: var(--dqp-rim-active);
    border-right-color: var(--dqp-rim-active);
    opacity: 0.94;
  }
}

/* Luminous appearance: preserved breathing blue rim glow and buoyant glossy bubbles */
.dqp-anchor-host[data-appearance="luminous"] .dqp-corner::before {
  content: ""; position: absolute; top: -12px; right: -12px; width: 44px; height: 44px;
  pointer-events: none;
  background: radial-gradient(circle at 50% 50%,
    color-mix(in srgb, var(--dqp-sky) 28%, transparent) 0%,
    color-mix(in srgb, var(--dqp-brand) 10%, transparent) 24%,
    transparent 50%);
  opacity: 0.7;
  animation: dqp-rim-breathe 4.4s ease-in-out infinite;
  transition: opacity 200ms ease, transform 220ms ease;
}
.dqp-anchor-host[data-appearance="luminous"] .dqp-corner::after {
  border-top: 1.25px solid color-mix(in srgb, var(--dqp-sky) 86%, #ffffff 14%);
  border-right: 1.25px solid color-mix(in srgb, var(--dqp-sky) 86%, #ffffff 14%);
  -webkit-mask-image: radial-gradient(circle at 100% 0%, #000 0%, rgba(0, 0, 0, 0.8) 32%, transparent 64%);
  mask-image: radial-gradient(circle at 100% 0%, #000 0%, rgba(0, 0, 0, 0.8) 32%, transparent 64%);
  filter: drop-shadow(0 0 3px color-mix(in srgb, var(--dqp-sky) 50%, transparent));
  opacity: 0.86;
  animation: dqp-rim-breathe 4.4s ease-in-out infinite;
  transition: opacity 180ms ease, filter 180ms ease;
}
body[data-ds-dark-theme] .dqp-anchor-host[data-appearance="luminous"] .dqp-corner::before {
  background: radial-gradient(circle at 50% 50%,
    color-mix(in srgb, #7dd3fc 34%, transparent) 0%,
    color-mix(in srgb, var(--dqp-brand) 14%, transparent) 26%,
    transparent 50%);
}
body[data-ds-dark-theme] .dqp-anchor-host[data-appearance="luminous"] .dqp-corner::after {
  border-top-color: color-mix(in srgb, #7dd3fc 65%, var(--dqp-brand) 35%);
  border-right-color: color-mix(in srgb, #7dd3fc 65%, var(--dqp-brand) 35%);
}
.dqp-anchor-host[data-appearance="luminous"] .dqp-corner[data-armed="true"]::before,
.dqp-anchor-host[data-appearance="luminous"] .dqp-corner:focus-visible::before { opacity: 1; transform: scale(1.1); }
.dqp-anchor-host[data-appearance="luminous"] .dqp-corner[data-armed="true"]::after,
.dqp-anchor-host[data-appearance="luminous"] .dqp-corner:focus-visible::after {
  opacity: 1;
  filter: drop-shadow(0 0 4px color-mix(in srgb, var(--dqp-sky) 74%, transparent));
}
@media (hover: hover) {
  .dqp-anchor-host[data-appearance="luminous"] .dqp-corner:hover::before { opacity: 1; transform: scale(1.14); }
  .dqp-anchor-host[data-appearance="luminous"] .dqp-corner:hover::after {
    opacity: 1;
    filter: drop-shadow(0 0 4px color-mix(in srgb, var(--dqp-sky) 74%, transparent));
  }
}

/* 1–4 circular icon bubbles spraying out of the corner, centered on its arc */
.dqp-bubble-spray {
  --dqp-bubble: 32px; pointer-events: none; position: absolute; z-index: 40; width: 0; height: 0;
  left: calc(var(--dqp-corner-radius) * -1); top: var(--dqp-corner-radius);
}
.dqp-bubble-slot {
  pointer-events: auto; position: absolute; display: inline-flex;
  left: calc(var(--dqp-bubble) / -2); top: calc(var(--dqp-bubble) / -2);
  transform: ${sprayTransform(1, 1)};
  transition: transform 420ms cubic-bezier(0.3, 1.32, 0.5, 1) var(--dqp-stagger, 0ms), opacity 160ms ease var(--dqp-stagger, 0ms);
}
@starting-style {
  .dqp-bubble-slot { opacity: 0; transform: ${sprayTransform(0.42, 0.3)}; }
}
/* Tooltip measures its slot once on focus. Settle the entire spray before that read. */
.dqp-bubble-spray:focus-within .dqp-bubble-slot { transition: none; }
.dqp-bubble-spray[data-retracting="true"] .dqp-bubble-slot:not(:has(.dqp-bubble[data-popping="true"])) {
  pointer-events: none; opacity: 0; transform: ${sprayTransform(0.42, 0.3)};
  transition: transform 240ms cubic-bezier(0.5, 0, 0.8, 0.5), opacity 220ms ease-in;
}
.dqp-bubble {
  position: relative; display: inline-flex; align-items: center; justify-content: center;
  width: var(--dqp-bubble); height: var(--dqp-bubble); padding: 0; border-radius: 50%; corner-shape: round; cursor: pointer;
  transition: transform 180ms cubic-bezier(0.22, 1.24, 0.36, 1), background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 180ms ease, opacity 160ms ease;
}
.dqp-bubble::after {
  content: ""; position: absolute; inset: -3px; border-radius: 50%; corner-shape: round; pointer-events: none;
  opacity: 0; transform: scale(0.82);
}

/* Subtle bubbles */
.dqp-anchor-host[data-appearance="subtle"] .dqp-bubble {
  border: 1px solid var(--dqp-border);
  background: var(--dqp-bubble-bg);
  color: var(--dsw-alias-label-tertiary, #81858c);
  box-shadow: var(--dqp-bubble-shadow);
}
.dqp-anchor-host[data-appearance="subtle"] .dqp-bubble::after {
  border: 1.25px solid color-mix(in srgb, var(--dsw-alias-label-tertiary, #81858c) 55%, transparent);
}
@media (hover: hover) {
  .dqp-anchor-host[data-appearance="subtle"] .dqp-bubble:not(:disabled):hover {
    transform: translate(calc(var(--dqp-out-x) * 1.5px), calc(var(--dqp-out-y) * 1.5px)) scale(1.06);
    background: var(--dqp-bubble-bg-hover);
    border-color: var(--dsw-alias-border-l4, rgba(15, 23, 42, 0.18));
    color: var(--dsw-alias-label-primary, #111827);
    box-shadow: var(--dqp-bubble-shadow-hover);
  }
}

/* Luminous bubbles */
.dqp-anchor-host[data-appearance="luminous"] .dqp-bubble {
  border: 1px solid color-mix(in srgb, var(--dqp-sky) 30%, var(--dqp-border));
  background: radial-gradient(circle at 30% 24%,
    rgba(255, 255, 255, 0.72) 0%,
    color-mix(in srgb, var(--dqp-surface) 92%, var(--dqp-sky) 8%) 56%,
    color-mix(in srgb, var(--dqp-surface) 84%, var(--dqp-brand) 16%) 100%);
  color: color-mix(in srgb, var(--dsw-alias-label-primary, #111827) 82%, var(--dqp-brand) 18%);
  box-shadow: 0 5px 15px rgba(15, 23, 42, 0.11), 0 1px 3px rgba(15, 23, 42, 0.07), inset 0 1px 1px rgba(255, 255, 255, 0.75);
  animation: dqp-bubble-bob var(--dqp-bob-dur, 3.4s) ease-in-out var(--dqp-bob-delay, 0s) infinite;
}
body[data-ds-dark-theme] .dqp-anchor-host[data-appearance="luminous"] .dqp-bubble {
  background: radial-gradient(circle at 30% 24%,
    rgba(186, 230, 253, 0.22) 0%,
    color-mix(in srgb, var(--dqp-surface) 88%, var(--dqp-sky) 12%) 58%,
    color-mix(in srgb, var(--dqp-surface) 80%, var(--dqp-brand) 20%) 100%);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.34), inset 0 1px 1px rgba(255, 255, 255, 0.18);
}
.dqp-anchor-host[data-appearance="luminous"] .dqp-bubble::after {
  border: 1.5px solid var(--dqp-sky);
}
@media (hover: hover) {
  .dqp-anchor-host[data-appearance="luminous"] .dqp-bubble:not(:disabled):hover {
    animation-play-state: paused;
    transform: translate(calc(var(--dqp-out-x) * 2.5px), calc(var(--dqp-out-y) * 2.5px)) scale(1.11);
    color: var(--dqp-brand);
    border-color: color-mix(in srgb, var(--dqp-brand) 52%, var(--dqp-border));
    box-shadow: 0 8px 18px color-mix(in srgb, var(--dqp-brand) 22%, rgba(15, 23, 42, 0.14)), inset 0 1px 1px rgba(255, 255, 255, 0.85);
  }
}

.dqp-bubble-spray:not([data-retracting="true"]) .dqp-bubble:disabled:not([data-popping="true"]) { opacity: 0.42; cursor: default; }
.dqp-bubble:not(:disabled):active { transform: scale(0.93); }
.dqp-bubble:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dqp-brand));
  outline-offset: 2px;
}
.dqp-bubble[data-popping="true"] {
  pointer-events: none;
  animation: dqp-bubble-pop 225ms cubic-bezier(0.22, 1, 0.36, 1) forwards !important;
}
.dqp-bubble[data-popping="true"]::after {
  animation: dqp-bubble-ring 225ms ease-out forwards;
}

@keyframes dqp-rim-breathe { 0%, 100% { opacity: 0.62; } 50% { opacity: 0.94; } }
@keyframes dqp-bubble-bob {
  0%, 100% { translate: 0 0; }
  50% { translate: calc(var(--dqp-out-x) * 2.4px) calc(var(--dqp-out-y) * 2.4px); }
}
@keyframes dqp-bubble-pop {
  0% { transform: scale(1); opacity: 1; }
  42% { transform: scale(1.28); opacity: 0.9; }
  100% { transform: scale(0.5); opacity: 0; }
}
@keyframes dqp-bubble-ring {
  0% { transform: scale(0.84); opacity: 0.72; }
  100% { transform: scale(1.78); opacity: 0; }
}

@media (pointer: coarse) {
  .dqp-corner { width: 30px; height: 30px; }
  .dqp-bubble-spray { --dqp-bubble: 36px; }
}
@media (prefers-reduced-motion: reduce) {
  .dqp-corner::before, .dqp-corner::after, .dqp-bubble { animation: none !important; transition-duration: 120ms; }
  .dqp-bubble-slot { transition: opacity 120ms ease; }
  .dqp-bubble-spray[data-retracting="true"] .dqp-bubble-slot { transform: ${sprayTransform(1, 1)}; transition: opacity 120ms ease; }
  .dqp-bubble[data-popping="true"] { opacity: 0; transition: opacity 120ms ease; }
  .dqp-bubble[data-popping="true"]::after { animation: none !important; }
}
`

export const MANAGER_STYLES = `
.dqp-manager[role=dialog] { width: min(460px, 100%); max-height: 100%; }
.dqp-manager .dqp-content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.dqp-body { position: relative; container-type: inline-size; min-width: 0; color: var(--dsw-alias-label-primary); }
.dqp-fields, .dqp-field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.dqp-field { gap: 5px; font-size: 13px; line-height: 20px; }
.dqp-field-hint { font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-tertiary); }
.dqp-top-note { font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-tertiary); margin: 0 0 8px; padding-inline: 4px; }
.dqp-icon-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
.dqp-icon-choice {
  display: inline-flex; align-items: center; justify-content: center; height: 34px; padding: 0;
  border-radius: var(--dsw-radius-md); border: 0.5px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.dqp-icon-choice[data-selected="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 54%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 11%, transparent);
  color: var(--dsw-alias-state-business-primary);
}
@media (hover: hover) {
  .dqp-icon-choice:not(:disabled):not([data-selected="true"]):hover {
    background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);
  }
}
.dqp-icon-choice:disabled { opacity: 0.45; cursor: default; }
.dqp-row-icon {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  width: 26px; height: 26px; border-radius: 50%; corner-shape: round;
  border: 0.5px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-tertiary);
}
.dqp-row-icon[data-corner="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 34%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-state-business-primary);
}
.dqp-remove-preview { display: flex; align-items: flex-start; gap: 10px; }
.dqp-field-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 20px; }
.dqp-tab-hint {
  display: inline-flex; align-items: center; gap: 5px; padding: 1px 6px 1px 4px; margin: 0;
  border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, transparent);
  color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 11.5px; line-height: 17px;
  cursor: pointer; transition: color 140ms ease, border-color 140ms ease, background-color 140ms ease;
}
.dqp-kbd {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 0 4px; min-height: 16px; border-radius: 4px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; line-height: 14px; font-weight: 500;
}
@media (hover: hover) {
  .dqp-tab-hint:hover {
    border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 42%, var(--dsw-alias-border-l2));
    background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent);
    color: var(--dsw-alias-state-business-primary);
  }
  .dqp-tab-hint:hover .dqp-kbd {
    border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 42%, var(--dsw-alias-border-l2));
    color: var(--dsw-alias-state-business-primary);
  }
}
.dqp-textarea {
  display: block; box-sizing: border-box; width: 100%; min-width: 0;
  min-height: 82px; max-height: 240px; field-sizing: content; resize: none; overflow-y: auto;
  margin: 0; padding: 8px; outline: none; scrollbar-width: thin;
  border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 14px; line-height: 22px; transition: border-color 140ms ease;
}
.dqp-textarea::placeholder { color: var(--dsw-alias-label-tertiary); }
.dqp-textarea:focus { border-color: var(--dsw-alias-state-business-primary); }
.dqp-textarea[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary); }
.dqp-textarea:disabled { opacity: 0.6; }
.dqp-grip:focus-visible, .dqp-edit:focus-visible, .dqp-icon-choice:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
}
.dqp-body:has(.dqp-rows) {
  max-height: min(54dvh, 520px); overflow-y: auto; overscroll-behavior: contain;
  margin: -10px -20px; padding: 10px 12px; overflow-anchor: none;
}
.dqp-row {
  display: flex; position: relative; align-items: center; gap: 4px; padding-inline: 4px;
  border-radius: var(--dsw-radius-md); color: var(--dsw-alias-label-secondary);
}
.dqp-grip {
  display: grid; place-items: center; flex: none; width: 24px; height: 36px; border-radius: var(--dsw-radius-sm);
  color: var(--dsw-alias-label-tertiary); touch-action: none; cursor: grab; user-select: none;
}
.dqp-grip[aria-disabled=true] { cursor: default; touch-action: auto; }
.dqp-edit {
  min-width: 0; flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 4px; background: transparent; border: 0; border-radius: var(--dsw-radius-sm);
  text-align: start; font: inherit; color: inherit; cursor: pointer;
}
.dqp-edit:disabled { cursor: default; }
.dqp-edit > svg { flex: none; }
.dqp-row .dqp-remove { flex: none; width: 28px; padding: 0; color: inherit; }
@media (hover: hover) and (pointer: fine) {
  .dqp-row:not(:hover, :focus-within) :is(.dqp-edit > svg, .dqp-remove) { opacity: 0; }
  .dqp-rows:not(:has([data-dragging])) .dqp-row:has(.dqp-edit:enabled):hover { background: var(--dsw-alias-interactive-bg-hover); }
  .dqp-grip[aria-disabled=false]:hover { color: var(--dsw-alias-label-primary); }
  .dqp-row .dqp-remove:enabled:hover { color: var(--dsw-alias-state-error-primary); }
}
.dqp-row:has(.dqp-edit:enabled:active) { background: var(--dsw-alias-interactive-bg-active); }
.dqp-row[data-dragging] { z-index: 1; background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-prominent); }
.dqp-row[data-dragging] .dqp-grip { color: var(--dsw-alias-state-business-primary); cursor: grabbing; }
.dqp-rows:has([data-dragging]) :is(.dqp-edit > svg, .dqp-remove) { opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .dqp-rows:has([data-dragging]) .dqp-row:not([data-dragging]) { transition: transform 145ms ease-out; }
}
.dqp-summary { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 2px; }
.dqp-summary-title { font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dqp-summary-text {
  font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-secondary);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere;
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
  display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end;
}
`
