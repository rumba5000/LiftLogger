/**
 * Runs the *real* legacy script (legacy/index.html is only read, never modified) inside the
 * test realm against a stub DOM, and exposes its internal functions so domain modules can be
 * compared with legacy on identical inputs. Date/Math come from this realm, so vi fake timers apply.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const html = readFileSync(join(import.meta.dirname, '../../legacy/index.html'), 'utf8');
const exdata = html.match(/<script id="exdata" type="application\/json">([\s\S]*?)<\/script>/)![1];
const main = html.match(/<script>\n([\s\S]*?)<\/script>\s*<\/body>/)![1];

const EXPORTS = `e1,rirOf,mapEx,EX,BY,GROUPS,gl,history,recent,WS,stOf,withType,statusAt,statusDays,insights,
thresholds,scoreOf,tierName,tierCol,confOf,rankData,ffmiOf,bandOf,scoreAt,sessDur,renderE1x,whyChange,topSet,
weeksFrom,groupSets,prevSets,rowsFor,nextUp,prefill,fmt,pctS,STD,STDBY,TIERS,FB,R0,FEATS,FDEF,FDEP,heat,
setDay_:setDay,pushDay,saveR,saveP,saveStatus,saveFeat,persist,
setS:v=>{S=v},getS:()=>S,setRkWin:v=>{rkWin=v},setDay:v=>{day=v},resetPend:()=>{pend={}},getPend:()=>pend,F`;

// Insert the export hook just before the block's closing brace.
const cut = main.lastIndexOf('}');
const src = main.slice(0, cut) + `;__out({${EXPORTS}});\n` + main.slice(cut);

/** Universal stand-in: any property read returns another hole; writes are ignored; it is callable and iterable. */
function hole(): any {
  const target = function () {};
  return new Proxy(target, {
    get(_t, k) {
      if (k === Symbol.iterator) return function* () {};
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
      if (k === 'children') return [];
      if (k === 'dataset') return {};
      if (k === 'then') return undefined;
      return hole();
    },
    set: () => true,
    apply: () => hole(),
  });
}

export type Legacy = Record<string, any>;

export function loadLegacy(opts: { ls?: Record<string, string>; claude?: unknown } = {}): Legacy {
  const store = new Map<string, string>(Object.entries(opts.ls || {}));
  const localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  };
  const document = new Proxy(
    {
      getElementById: (id: string) => (id === 'exdata' ? { textContent: exdata } : hole()),
      querySelectorAll: () => [],
      addEventListener: () => {},
      visibilityState: 'hidden',
      activeElement: null,
    } as any,
    { get: (t, k) => (k in t ? t[k] : hole()) },
  );
  const window = new Proxy({} as any, { get: (_t, k) => (k === 'visualViewport' || k === 'AudioContext' || k === 'webkitAudioContext' ? undefined : hole()) });
  class Obs {
    observe() {}
    disconnect() {}
  }
  let out: Legacy = {};
  const fn = new Function(
    'document',
    'window',
    'localStorage',
    'navigator',
    'addEventListener',
    'ResizeObserver',
    'IntersectionObserver',
    'requestAnimationFrame',
    'visualViewport',
    'claude',
    '__out',
    src,
  );
  fn(
    document,
    window,
    localStorage,
    {},
    () => {},
    Obs,
    Obs,
    () => 0,
    undefined,
    opts.claude,
    (o: Legacy) => (out = o),
  );
  out.storage = store;
  return out;
}
