/** Hand-built SVG charts (line/bar and stacked weekly bars), ported from legacy unchanged in output. */
import { nothing, svg } from 'lit-html';
import { fmt } from '../../domain/format';
import type { Point } from '../../domain/progress';
import { paint } from '../app';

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
  /** selected point index for a pick series */
  sel?: number | null;
}

const dateLabel = (v: number) => new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function chart(el: SVGSVGElement, series: Series[], opt: ChartOptions = {}) {
  const width = el.clientWidth || 320,
    height = 220,
    left = opt.ylabel ? 58 : 44,
    right = 10,
    top = 12,
    bottom = 26;
  el.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const all = series.flatMap(s => s.pts);
  if (!all.length) return paint(el, svg`<text x=${width / 2} y=${height / 2} text-anchor="middle">No data in this range</text>`);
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
  const sx = (x: number) => left + ((x - x0) / (x1 - x0)) * (width - left - right),
    sy = (y: number) => top + (1 - (y - y0) / (y1 - y0)) * (height - top - bottom);
  const parts: unknown[] = [];
  const step = (y1 - y0) / 4;
  for (let i = 0; i <= 4; i++) {
    const v = y0 + step * i;
    const label = opt.ylabel ? opt.ylabel(v) : y1 - y0 < 8 ? v.toFixed(1) : Math.round(v);
    parts.push(
      svg`<line x1=${left} x2=${width - right} y1=${sy(v)} y2=${sy(v)} stroke="var(--line)"/><text x=${left - 6} y=${sy(v) + 4} text-anchor="end">${label}</text>`,
    );
  }
  const nt = Math.max(2, Math.min(5, Math.floor((width - left) / 80)));
  for (let i = 0; i < nt; i++) {
    const v = x0 + ((x1 - x0) * i) / (nt - 1);
    parts.push(svg`<text x=${sx(v)} y=${height - 6} text-anchor=${i === 0 ? 'start' : i === nt - 1 ? 'end' : 'middle'}>${dateLabel(v)}</text>`);
  }
  for (const s of series) {
    if (s.bar) {
      const bw = Math.max(3, Math.min(26, ((width - left - right) / s.pts.length) * 0.7));
      for (const p of s.pts)
        parts.push(svg`<rect x=${sx(p.x) - bw / 2} y=${sy(p.y)} width=${bw} height=${sy(y0) - sy(p.y)} rx="3" fill=${s.c}><title>${fmt(p.y)}</title></rect>`);
      continue;
    }
    parts.push(
      svg`<polyline fill="none" stroke=${s.c} stroke-width=${s.dash ? 1.6 : 2.5} stroke-dasharray=${s.dash ? '5 4' : nothing} opacity=${s.dash ? '.8' : nothing} stroke-linejoin="round" points=${s.pts.map(p => sx(p.x) + ',' + sy(p.y)).join(' ')}/>`,
    );
    if (s.noDots) continue;
    s.pts.forEach((p, i) => {
      if (s.marks && s.marks[i]) parts.push(svg`<circle cx=${sx(p.x)} cy=${sy(p.y)} r="7" fill="none" stroke="var(--org)" stroke-width="2"/>`);
      if (s.pick && i === opt.sel)
        parts.push(
          svg`<line x1=${sx(p.x)} x2=${sx(p.x)} y1=${top} y2=${height - bottom} stroke="#fff" stroke-opacity=".35"/><circle cx=${sx(p.x)} cy=${sy(p.y)} r="6" fill="#fff"/>`,
        );
      parts.push(
        svg`<circle cx=${sx(p.x)} cy=${sy(p.y)} r=${s.pts.length > 40 ? 2 : 3.5} fill=${s.c}><title>${new Date(p.x).toLocaleDateString()}: ${fmt(p.y)}</title></circle>`,
      );
      if (s.pick) parts.push(svg`<circle data-pi=${i} cx=${sx(p.x)} cy=${sy(p.y)} r="14" fill="transparent" style="cursor:pointer"/>`);
    });
  }
  paint(el, parts);
}

export interface StackPart {
  k: string;
  l: string;
  c: string;
}

/** Stacked weekly bars. */
export function stackChart(el: SVGSVGElement, weeks: ({ x: number } & Record<string, unknown>)[], parts: StackPart[]) {
  const width = el.clientWidth || 320,
    height = 200,
    left = 34,
    right = 8,
    top = 10,
    bottom = 24;
  el.setAttribute('viewBox', `0 0 ${width} ${height}`);
  if (!weeks.length) return paint(el, svg`<text x=${width / 2} y=${height / 2} text-anchor="middle">No data in this range</text>`);
  const val = (w: Record<string, unknown>, k: string) => (w[k] as number) || 0;
  const mx = Math.max(1, ...weeks.map(w => parts.reduce((a, p) => a + val(w, p.k), 0)));
  const sy = (v: number) => top + (1 - v / mx) * (height - top - bottom);
  const bw = Math.max(4, Math.min(28, ((width - left - right) / weeks.length) * 0.7));
  const sx = (i: number) => left + ((i + 0.5) * (width - left - right)) / weeks.length;
  const out: unknown[] = [];
  for (let i = 0; i <= 3; i++) {
    const v = (mx * i) / 3;
    out.push(
      svg`<line x1=${left} x2=${width - right} y1=${sy(v)} y2=${sy(v)} stroke="var(--line)"/><text x=${left - 5} y=${sy(v) + 4} text-anchor="end">${Math.round(v)}</text>`,
    );
  }
  weeks.forEach((w, i) => {
    let acc = 0;
    for (const p of parts) {
      const v = val(w, p.k);
      if (!v) continue;
      out.push(svg`<rect x=${sx(i) - bw / 2} y=${sy(acc + v)} width=${bw} height=${sy(acc) - sy(acc + v)} fill=${p.c}><title>${p.l}: ${fmt(v)}</title></rect>`);
      acc += v;
    }
  });
  const step = Math.ceil(weeks.length / 5);
  weeks.forEach((w, i) => {
    if (i % step === 0) out.push(svg`<text x=${sx(i)} y=${height - 6} text-anchor="middle">${dateLabel(w.x)}</text>`);
  });
  paint(el, out);
}
