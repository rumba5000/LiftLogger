/** iOS-style switch for a feature flag. Attributes match legacy so the .sw styles and aria apply unchanged. */
import { html } from 'lit-html';

export const featureToggle = (o: { key: string; label: string; checked: boolean; disabled: boolean }) =>
  html`<button class="sw" role="switch" ?disabled=${o.disabled} aria-checked=${String(o.checked)} aria-label=${o.label} data-f=${o.key}></button>`;
