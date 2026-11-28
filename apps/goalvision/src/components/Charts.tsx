// Gráficos SVG propios (sin librerías): barras (1-2 series) y líneas, con tooltip al pasar el ratón o el dedo.
// Reglas: una sola escala, barras ≤ 24 px con punta redondeada y base recta, hueco de 2 px entre barras,
// líneas de 2 px, rejilla discreta, leyenda con ≥ 2 series y textos en colores de texto (no de serie).
import { useEffect, useMemo, useRef, useState } from 'react';

export const SERIES = ['var(--s1)', 'var(--s2)'] as const;
type Series = { name: string; values: (number | null)[] };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v)); const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
const fmt = (v: number | null, d = 0) => (v == null ? '—' : v.toLocaleString('es-ES', { maximumFractionDigits: d }));

/** Ancho real del contenedor (el SVG se dibuja a escala 1:1, sin deformar textos). */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function useHover() {
  const [i, setI] = useState<number | null>(null);
  return { i, set: setI };
}

/** Barras verticales: una serie, o dos agrupadas (p. ej. goles y asistencias). */
export function BarChart({ labels, series, height = 200, decimals = 0, unit = '', title }: { labels: string[]; series: Series[]; height?: number; decimals?: number; unit?: string; title?: string }) {
  const [wrap, W] = useWidth();
  const H = height, PL = 34, PR = 8, PT = 12, PB = 28;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  const n = labels.length, band = (W - PL - PR) / Math.max(1, n);
  const bw = Math.min(24, (band * 0.7) / series.length - 2);
  const y = (v: number) => PT + (H - PT - PB) * (1 - v / max);
  const ticks = [0, max / 2, max];
  const hv = useHover();
  const step = Math.max(1, Math.ceil(n / Math.max(3, Math.floor((W - PL) / 44))));
  return (
    <div className="chart" ref={wrap} role="img" aria-label={title || series.map((s) => s.name).join(', ')}>
      {series.length > 1 && <div className="chart-legend">{series.map((s, k) => <span key={s.name}><i style={{ background: SERIES[k] }} />{s.name}</span>)}</div>}
      <svg viewBox={`0 0 ${W} ${H}`} onMouseLeave={() => hv.set(null)}>
        {ticks.map((t) => <g key={t}><line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} className="grid" /><text x={PL - 6} y={y(t) + 4} className="tick" textAnchor="end">{fmt(t, decimals)}</text></g>)}
        {labels.map((l, i) => {
          const cx = PL + band * i + band / 2;
          const groupW = series.length * bw + (series.length - 1) * 2;
          return (
            <g key={i} onMouseEnter={() => hv.set(i)} onTouchStart={() => hv.set(i)}>
              <rect x={PL + band * i} y={PT} width={band} height={H - PT - PB} fill="transparent" />
              {hv.i === i && <rect x={PL + band * i + 2} y={PT} width={band - 4} height={H - PT - PB} className="hover-band" />}
              {series.map((s, k) => {
                const v = s.values[i]; if (v == null || v <= 0) return null;
                const x = cx - groupW / 2 + k * (bw + 2), top = y(v), h = y(0) - top, r = Math.min(4, h, bw / 2);
                return <path key={k} d={`M${x},${y(0)} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${y(0)} Z`} fill={SERIES[k]} />;
              })}
              {i % step === 0 && <text x={cx} y={H - 8} className="tick" textAnchor="middle">{l}</text>}
            </g>
          );
        })}
        <line x1={PL} x2={W - PR} y1={y(0)} y2={y(0)} className="axis" />
      </svg>
      {hv.i != null && (
        <div className="chart-tip" style={{ left: `${((PL + band * hv.i + band / 2) / W) * 100}%` }}>
          <b>{labels[hv.i]}</b>
          {series.map((s, k) => <span key={s.name}>{series.length > 1 && <i style={{ background: SERIES[k] }} />}{s.name}: <b>{fmt(s.values[hv.i!], decimals)}{unit}</b></span>)}
        </div>
      )}
    </div>
  );
}

/** Línea con puntos (p. ej. nota por partido), cruceta y tooltip. */
export function LineChart({ labels, values, height = 180, min, max: maxIn, decimals = 1, name, sub, refLine }: { labels: string[]; values: (number | null)[]; height?: number; min?: number; max?: number; decimals?: number; name: string; sub?: (string | null)[]; refLine?: number }) {
  const [wrap, W] = useWidth();
  const H = height, PL = 34, PR = 12, PT = 12, PB = 28;
  const vals = values.filter((v): v is number => v != null);
  const lo = min ?? Math.floor(Math.min(...vals, refLine ?? Infinity) - 0.5), hi = maxIn ?? Math.ceil(Math.max(...vals, refLine ?? -Infinity) + 0.5);
  const n = labels.length;
  const x = (i: number) => PL + ((W - PL - PR) * i) / Math.max(1, n - 1);
  const y = (v: number) => PT + (H - PT - PB) * (1 - (v - lo) / Math.max(0.001, hi - lo));
  const path = useMemo(() => values.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean).join(' L'), [values, lo, hi, W]); // eslint-disable-line react-hooks/exhaustive-deps
  const hv = useHover();
  const box = useRef<SVGSVGElement>(null);
  const move = (cx: number) => { const r = box.current?.getBoundingClientRect(); if (!r) return; const px = ((cx - r.left) / r.width) * W; hv.set(Math.max(0, Math.min(n - 1, Math.round(((px - PL) / (W - PL - PR)) * (n - 1))))); };
  const ticks = [lo, (lo + hi) / 2, hi];
  return (
    <div className="chart" ref={wrap} role="img" aria-label={name}>
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} onMouseMove={(e) => move(e.clientX)} onTouchMove={(e) => move(e.touches[0].clientX)} onMouseLeave={() => hv.set(null)}>
        {ticks.map((t) => <g key={t}><line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} className="grid" /><text x={PL - 6} y={y(t) + 4} className="tick" textAnchor="end">{fmt(t, 1)}</text></g>)}
        {refLine != null && <line x1={PL} x2={W - PR} y1={y(refLine)} y2={y(refLine)} className="ref-line" />}
        {path && <path d={`M${path}`} className="line" stroke={SERIES[0]} />}
        {hv.i != null && <line x1={x(hv.i)} x2={x(hv.i)} y1={PT} y2={H - PB} className="crosshair" />}
        {values.map((v, i) => v != null && <circle key={i} cx={x(i)} cy={y(v)} r={hv.i === i ? 5.5 : 4} fill={SERIES[0]} className="dot" />)}
        {labels.map((l, i) => (n <= 10 || i % Math.ceil(n / 8) === 0) && <text key={i} x={x(i)} y={H - 8} className="tick" textAnchor="middle">{l}</text>)}
      </svg>
      {hv.i != null && values[hv.i] != null && (
        <div className="chart-tip" style={{ left: `${(x(hv.i) / W) * 100}%` }}><b>{labels[hv.i]}</b><span>{name}: <b>{fmt(values[hv.i], decimals)}</b></span>{sub?.[hv.i] && <span className="muted">{sub[hv.i]}</span>}</div>
      )}
    </div>
  );
}

/** Barra fina de proporciones (p. ej. victorias / empates / derrotas). */
export function SplitBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const tot = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className="splitbar">
      <div className="splitbar-track">{parts.map((p) => p.value > 0 && <i key={p.label} style={{ width: `${(p.value / tot) * 100}%`, background: p.color }} title={`${p.label}: ${p.value}`} />)}</div>
      <div className="splitbar-leg">{parts.map((p) => <span key={p.label}><i style={{ background: p.color }} />{p.label} <b>{p.value}</b> <em>{Math.round((p.value / tot) * 100)}%</em></span>)}</div>
    </div>
  );
}
