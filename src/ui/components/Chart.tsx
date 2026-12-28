/** Hand-built SVG charts (line/bar and stacked weekly bars), same output as legacy. */
import type { ReactNode } from 'react';
import { fmt } from '../../domain/format';
import type { Point } from '../../domain/progress';
import { byId, paint } from '../app/store';

export interface Series {
  pts: Point[];
  /** colour */
  c: string;
  bar?: boolean | number;
  dash?: boolean | number;
  noDots?: boolean | number;
  /** PR ring per point */
  marks?: boolean[] | null;
  /** tappable points (data-pi) */
  pick?: boolean;
}
export interface ChartOptions {
  zero?: boolean | number;
  minSpan?: number;
  ylabel?: (v: number) => string;
  sel?: number | null;
}

const dateLabel = (v: number) => new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const empty = (width: number, height: number) => (
  <text x={width / 2} y={height / 2} textAnchor="middle">
    No data in this range
  </text>
);

/** Draw into the svg with this id (its current width sets the scale, as legacy). */
export function chart(id: string, series: Series[], opt: ChartOptions = {}) {
  const el = byId(id) as unknown as SVGSVGElement;
  if (!el) return;
  const width = el.clientWidth || 320,
    height = 220,
    left = opt.ylabel ? 58 : 44,
    right = 10,
    top = 12,
    bottom = 26;
  el.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const all = series.flatMap(s => s.pts);
  if (!all.length) return paint(id, empty(width, height));
  let x0 = Math.min(...all.map(p => p.x)),
    x1 = Math.max(...all.map(p => p.x));
  if (x0 === x1) {
    x0 -= 864e5 * 3;
    x1 += 864e5 * 3;
  }
  let y0 = opt.zero ? 0 : Math.min(...all.map(p => p.y)),
    y1 = Math.max(...all.map(p => p.y));
  const pd = (y1 - y0) * 0.1 || 5;
  if (!opt.zero) y0 = Math.max(0, y0 - pd);
  y1 += pd;
  if (opt.minSpan && y1 - y0 < opt.minSpan) {
    const m = (y1 + y0) / 2;
    y0 = Math.max(0, m - opt.minSpan / 2);
    y1 = y0 + opt.minSpan;
  }
  const sx = (x: number) => left + ((x - x0) / (x1 - x0)) * (width - left - right);
  const sy = (y: number) => top + (1 - (y - y0) / (y1 - y0)) * (height - top - bottom);
  const out: ReactNode[] = [];
  const step = (y1 - y0) / 4;
  for (let i = 0; i <= 4; i++) {
    const v = y0 + step * i;
    const label = opt.ylabel ? opt.ylabel(v) : y1 - y0 < 8 ? v.toFixed(1) : String(Math.round(v));
    out.push(<line key={'gl' + i} x1={left} x2={width - right} y1={sy(v)} y2={sy(v)} stroke="var(--line)" />);
    out.push(
      <text key={'gt' + i} x={left - 6} y={sy(v) + 4} textAnchor="end">
        {label}
      </text>,
    );
  }
  const nt = Math.max(2, Math.min(5, Math.floor((width - left) / 80)));
  for (let i = 0; i < nt; i++) {
    const v = x0 + ((x1 - x0) * i) / (nt - 1);
    out.push(
      <text key={'x' + i} x={sx(v)} y={height - 6} textAnchor={i === 0 ? 'start' : i === nt - 1 ? 'end' : 'middle'}>
        {dateLabel(v)}
      </text>,
    );
  }
  series.forEach((s, si) => {
    if (s.bar) {
      const bw = Math.max(3, Math.min(26, ((width - left - right) / s.pts.length) * 0.7));
      s.pts.forEach((p, i) =>
        out.push(
          <rect key={`b${si}-${i}`} x={sx(p.x) - bw / 2} y={sy(p.y)} width={bw} height={sy(y0) - sy(p.y)} rx="3" fill={s.c}>
            <title>{fmt(p.y)}</title>
          </rect>,
        ),
      );
      return;
    }
    out.push(
      <polyline
        key={'l' + si}
        fill="none"
        stroke={s.c}
        strokeWidth={s.dash ? 1.6 : 2.5}
        strokeDasharray={s.dash ? '5 4' : undefined}
        opacity={s.dash ? '.8' : undefined}
        strokeLinejoin="round"
        points={s.pts.map(p => sx(p.x) + ',' + sy(p.y)).join(' ')}
      />,
    );
    if (s.noDots) return;
    s.pts.forEach((p, i) => {
      if (s.marks && s.marks[i]) out.push(<circle key={`m${si}-${i}`} cx={sx(p.x)} cy={sy(p.y)} r="7" fill="none" stroke="var(--org)" strokeWidth="2" />);
      if (s.pick && i === opt.sel) {
        out.push(<line key={`sl${si}-${i}`} x1={sx(p.x)} x2={sx(p.x)} y1={top} y2={height - bottom} stroke="#fff" strokeOpacity=".35" />);
        out.push(<circle key={`sc${si}-${i}`} cx={sx(p.x)} cy={sy(p.y)} r="6" fill="#fff" />);
      }
      out.push(
        <circle key={`d${si}-${i}`} cx={sx(p.x)} cy={sy(p.y)} r={s.pts.length > 40 ? 2 : 3.5} fill={s.c}>
          <title>{`${new Date(p.x).toLocaleDateString()}: ${fmt(p.y)}`}</title>
        </circle>,
      );
      if (s.pick) out.push(<circle key={`p${si}-${i}`} data-pi={i} cx={sx(p.x)} cy={sy(p.y)} r="14" fill="transparent" style={{ cursor: 'pointer' }} />);
    });
  });
  paint(id, out);
}

export interface StackPart {
  k: string;
  l: string;
  c: string;
}
export function stackChart(id: string, weeks: ({ x: number } & Record<string, unknown>)[], parts: StackPart[]) {
  const el = byId(id) as unknown as SVGSVGElement;
  if (!el) return;
  const width = el.clientWidth || 320,
    height = 200,
    left = 34,
    right = 8,
    top = 10,
    bottom = 24;
  el.setAttribute('viewBox', `0 0 ${width} ${height}`);
  if (!weeks.length) return paint(id, empty(width, height));
  const val = (w: Record<string, unknown>, k: string) => (w[k] as number) || 0;
  const mx = Math.max(1, ...weeks.map(w => parts.reduce((a, p) => a + val(w, p.k), 0)));
  const sy = (v: number) => top + (1 - v / mx) * (height - top - bottom);
  const bw = Math.max(4, Math.min(28, ((width - left - right) / weeks.length) * 0.7));
  const sx = (i: number) => left + ((i + 0.5) * (width - left - right)) / weeks.length;
  const out: ReactNode[] = [];
  for (let i = 0; i <= 3; i++) {
    const v = (mx * i) / 3;
    out.push(<line key={'gl' + i} x1={left} x2={width - right} y1={sy(v)} y2={sy(v)} stroke="var(--line)" />);
    out.push(
      <text key={'gt' + i} x={left - 5} y={sy(v) + 4} textAnchor="end">
        {String(Math.round(v))}
      </text>,
    );
  }
  weeks.forEach((w, i) => {
    let acc = 0;
    for (const p of parts) {
      const v = val(w, p.k);
      if (!v) continue;
      out.push(
        <rect key={`r${i}-${p.k}`} x={sx(i) - bw / 2} y={sy(acc + v)} width={bw} height={sy(acc) - sy(acc + v)} fill={p.c}>
          <title>{`${p.l}: ${fmt(v)}`}</title>
        </rect>,
      );
      acc += v;
    }
  });
  const step = Math.ceil(weeks.length / 5);
  weeks.forEach((w, i) => {
    if (i % step === 0)
      out.push(
        <text key={'x' + i} x={sx(i)} y={height - 6} textAnchor="middle">
          {dateLabel(w.x)}
        </text>,
      );
  });
  paint(id, out);
}
