/** A container inside painted content whose children are painted separately (e.g. a chart svg). */
import { createElement, Fragment, useLayoutEffect, useReducer, type HTMLAttributes } from 'react';
import { registerSlot, slotContent } from '../app/store';

export function Slot({ id, tag = 'div', ...rest }: { id: string; tag?: string } & HTMLAttributes<HTMLElement>) {
  const [, force] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => registerSlot(id, force), [id]);
  const { node, version } = slotContent(id);
  return createElement(tag, { id, ...rest }, createElement(Fragment, { key: version }, node));
}
