/**
 * Minimal local typings for the React API this app uses. React 19 ships no types, and @types/react /
 * @types/react-dom are not on the allowed dependency list. Replace this file with those packages if approved.
 */
declare module 'react' {
  export type ReactNode = ReactElement | string | number | boolean | null | undefined | Iterable<ReactNode>;
  export interface ReactElement {
    type: unknown;
    props: unknown;
    key: string | null;
  }
  export type CSSProperties = { [property: string]: string | number | undefined };
  export type HTMLAttributes<_T = Element> = { [attribute: string]: unknown; className?: string; style?: CSSProperties };
  export const Fragment: (props: { children?: ReactNode }) => ReactElement;
  export function createElement(type: unknown, props?: Record<string, unknown> | null, ...children: ReactNode[]): ReactElement;
  export function useReducer<S>(reducer: (s: S) => S, initial: S): [S, () => void];
  export function useLayoutEffect(effect: () => void | (() => void), deps?: unknown[]): void;
}
declare module 'react-dom' {
  export function flushSync<T>(fn: () => T): T;
}
declare module 'react-dom/client' {
  export function createRoot(container: Element): { render(node: import('react').ReactNode): void; unmount(): void };
}
declare module 'react/jsx-runtime' {
  export const jsx: unknown, jsxs: unknown, Fragment: unknown;
  export namespace JSX {
    type Element = import('react').ReactElement;
    interface IntrinsicElements {
      [element: string]: { [attribute: string]: unknown };
    }
    interface IntrinsicAttributes {
      key?: string | number | null;
    }
    interface ElementChildrenAttribute {
      children: unknown;
    }
  }
}
