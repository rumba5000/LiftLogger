/** iOS-style switch for a feature flag; attributes match legacy so the .sw styles and aria apply unchanged. */
export const FeatureToggle = ({ k, label, checked, disabled }: { k: string; label: string; checked: boolean; disabled: boolean }) => (
  <button className="sw" role="switch" disabled={disabled} aria-checked={String(checked) as 'true' | 'false'} aria-label={label} data-f={k}></button>
);
