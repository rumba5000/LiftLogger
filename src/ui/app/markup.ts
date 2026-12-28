/** Helpers used by the generated markup components to inject dynamic props, styles and children. */
import { createElement, Fragment, type CSSProperties, type ReactNode } from 'react';
import { repo } from './store';

/** Dynamic props for an element id. `children` replaces the static children; `freshKey` remounts them. */
export type ElementProps = Record<string, unknown> & { children?: ReactNode; freshKey?: number | string; style?: CSSProperties };
export type SlotProps = (id: string) => ElementProps | undefined;

const cache = new Map<string, CSSProperties>();
/** Inline CSS text (as written in legacy markup) to a React style object; values kept verbatim. */
export function sx(css: string): CSSProperties {
  let s = cache.get(css);
  if (!s) {
    s = {};
    for (const decl of css.split(';')) {
      const i = decl.indexOf(':');
      if (i < 0) continue;
      const k = decl.slice(0, i).trim(),
        v = decl.slice(i + 1).trim();
      (s as Record<string, string>)[k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = v;
    }
    cache.set(css, s);
  }
  return s;
}
/** Static style merged with the element's dynamic style (dynamic wins). */
export const sxm = (p: SlotProps, id: string, css: string): CSSProperties => {
  const d = p(id)?.style;
  return d ? { ...sx(css), ...d } : sx(css);
};
/** Element attributes from the dynamic props (children, key and style handled separately). */
export function attrs(p: SlotProps, id: string) {
  const d = p(id);
  if (!d) return {};
  const { children: _c, freshKey: _k, style: _s, ...rest } = d;
  return rest;
}
/** Dynamic children (remounted when `freshKey` changes) or the static ones. */
export function kids(p: SlotProps, id: string, fallback: ReactNode): ReactNode {
  const d = p(id);
  if (!d || !('children' in d)) return fallback;
  return createElement(Fragment, { key: d.freshKey ?? 0 }, d.children);
}
/** The `.u` unit labels follow the units setting everywhere. */
export const unitLabel = () => repo.state.units;

/** #daylog sits after #pastbar on past/future days and at the end of the Log section today (legacy moved the node). */
export const daylogPlace = { afterPastbar: false };
export function daylogAt(p: SlotProps, where: 'pastbar' | 'end') {
  if ((where === 'pastbar') !== daylogPlace.afterPastbar) return null;
  return createElement('div', { id: 'daylog', ...attrs(p, 'daylog') }, kids(p, 'daylog', null));
}
