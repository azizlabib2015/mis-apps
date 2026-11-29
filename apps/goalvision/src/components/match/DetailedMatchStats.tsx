// Estadísticas ultra-detalladas estilo Bet365: bloques Local vs Visitante con barras, medias, % de líneas,
// tramos de 15', y desglose Todos / Casa-Fuera / Últimos 5. En regionales solo se muestran los bloques con datos.
import { useState } from 'react';
import { BarChart3, Crosshair, Flag, Gavel, Goal } from 'lucide-react';
import type { Analysis, Fixture, Recent } from '../../api';
import type { RefStats } from '../../lib/extra';
import { Card, Crest, StatBar } from '../ui';

type Mode = 'all' | 'venue' | 'last5';
const BK = ['0-15', '16-30', '31-45', '46-60', '61-75', '76-90'];
const avg = (rs: Recent[], fn: (r: Recent) => number | null | undefined) => { const v = rs.map(fn).filter((x): x is number => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const pct = (rs: Recent[], fn: (r: Recent) => boolean | null) => { const v = rs.map(fn).filter((x): x is boolean => x != null); return v.length ? (v.filter(Boolean).length / v.length) * 100 : null; };
const r2 = (x: number | null) => (x == null ? 0 : Math.round(x * 100) / 100);

function Row({ label, h, a, suffix, invert }: { label: string; h: number | null; a: number | null; suffix?: string; invert?: boolean }) {
  if (h == null && a == null) return null;
  return <StatBar label={label} h={r2(h)} a={r2(a)} suffix={suffix} invert={invert} />;
}

export default function DetailedMatchStats({ f, a, rs }: { f: Fixture; a: Analysis; rs: RefStats | null }) {
  const [mode, setMode] = useState<Mode>('all');
  const pick = (t: Analysis['home'], home: boolean) => {
    const r = t.recent;
    return mode === 'venue' ? r.filter((x) => x.isHome === home) : mode === 'last5' ? r.slice(0, 5) : r;
  };
  const hr = pick(a.home, true), ar = pick(a.away, false);
  const stats = (rs0: Recent[]) => rs0.filter((r) => r.hasStats);
  const hs = stats(hr), as = stats(ar);
  const detailed = !String(f.id).startsWith('lp_') && (hs.length > 0 || as.length > 0) && (avg(hs, (r) => r.corners) != null || avg(hs, (r) => r.shots) != null);
  const half = (s: Analysis['home']['season']) => { const b = s?.goalsForMinute; if (!b) return null; const t = BK.reduce((x, k) => x + (b[k]?.total || 0), 0); return t ? (['0-15', '16-30', '31-45'].reduce((x, k) => x + (b[k]?.total || 0), 0) / t) * 100 : null; };
  const label = mode === 'venue' ? `${f.home.name} en casa · ${f.away.name} fuera` : mode === 'last5' ? 'Últimos 5 partidos' : `Últimos ${Math.max(hr.length, ar.length)} partidos`;
  const totalCorners = (r: Recent) => (r.corners != null && r.cornersAgainst != null ? r.corners + r.cornersAgainst : null);
  const head = <div className="teams-h"><span><Crest team={f.home} size={20} />{f.home.name}</span><span>{f.away.name}<Crest team={f.away} size={20} /></span></div>;

  return (
    <div className="col dms">
      <div className="dms-modes" role="tablist">
        {([['all', 'Todos'], ['venue', 'Casa / Fuera'], ['last5', 'Últimos 5']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      <p className="muted small dms-sub">{label}</p>
      <div className="grid-2">
        <Card title="Goles y mitades" icon={<Goal size={16} />}>
          {head}
          <Row label="Goles a favor por partido" h={avg(hr, (r) => r.gf)} a={avg(ar, (r) => r.gf)} />
          <Row label="Goles en contra por partido" h={avg(hr, (r) => r.ga)} a={avg(ar, (r) => r.ga)} invert />
          <Row label="% Ambos marcan" h={pct(hr, (r) => r.gf > 0 && r.ga > 0)} a={pct(ar, (r) => r.gf > 0 && r.ga > 0)} suffix="%" />
          <Row label="% Más de 1,5 goles" h={pct(hr, (r) => r.gf + r.ga >= 2)} a={pct(ar, (r) => r.gf + r.ga >= 2)} suffix="%" />
          <Row label="% Más de 2,5 goles" h={pct(hr, (r) => r.gf + r.ga >= 3)} a={pct(ar, (r) => r.gf + r.ga >= 3)} suffix="%" />
          <Row label="% Más de 3,5 goles" h={pct(hr, (r) => r.gf + r.ga >= 4)} a={pct(ar, (r) => r.gf + r.ga >= 4)} suffix="%" />
          <Row label="% de sus goles en la 1ª parte (temporada)" h={half(a.home.season)} a={half(a.away.season)} suffix="%" />
          <MinuteBuckets a={a} />
        </Card>
        {detailed && (
          <Card title="Ataque y remates" icon={<Crosshair size={16} />}>
            {head}
            <Row label="Remates por partido" h={avg(hs, (r) => r.shots)} a={avg(as, (r) => r.shots)} />
            <Row label="Tiros a puerta" h={avg(hs, (r) => r.shotsOn)} a={avg(as, (r) => r.shotsOn)} />
            <Row label="Tiros fuera" h={avg(hs, (r) => (r.shots != null && r.shotsOn != null ? r.shots - r.shotsOn : null))} a={avg(as, (r) => (r.shots != null && r.shotsOn != null ? r.shots - r.shotsOn : null))} />
            <Row label="Remates recibidos" h={avg(hs, (r) => r.shotsAg)} a={avg(as, (r) => r.shotsAg)} invert />
            <Row label="Tiros a puerta recibidos" h={avg(hs, (r) => r.shotsOnAg)} a={avg(as, (r) => r.shotsOnAg)} invert />
            <Row label="Posesión" h={avg(hs, (r) => r.possession)} a={avg(as, (r) => r.possession)} suffix="%" />
          </Card>
        )}
        {detailed && (
          <Card title="Córners" icon={<Flag size={16} />}>
            {head}
            <Row label="Córners a favor" h={avg(hs, (r) => r.corners)} a={avg(as, (r) => r.corners)} />
            <Row label="Córners en contra" h={avg(hs, (r) => r.cornersAgainst)} a={avg(as, (r) => r.cornersAgainst)} invert />
            <Row label="Córners totales en sus partidos" h={avg(hs, totalCorners)} a={avg(as, totalCorners)} />
            <Row label="% Más de 8,5 córners" h={pct(hs, (r) => (totalCorners(r) == null ? null : totalCorners(r)! >= 9))} a={pct(as, (r) => (totalCorners(r) == null ? null : totalCorners(r)! >= 9))} suffix="%" />
            <Row label="% Más de 9,5 córners" h={pct(hs, (r) => (totalCorners(r) == null ? null : totalCorners(r)! >= 10))} a={pct(as, (r) => (totalCorners(r) == null ? null : totalCorners(r)! >= 10))} suffix="%" />
            <Row label="% Más de 10,5 córners" h={pct(hs, (r) => (totalCorners(r) == null ? null : totalCorners(r)! >= 11))} a={pct(as, (r) => (totalCorners(r) == null ? null : totalCorners(r)! >= 11))} suffix="%" />
          </Card>
        )}
        {detailed && (
          <Card title="Disciplina y árbitro" icon={<Gavel size={16} />}>
            {head}
            <Row label="Faltas cometidas" h={avg(hs, (r) => r.fouls)} a={avg(as, (r) => r.fouls)} invert />
            <Row label="Faltas recibidas" h={avg(hs, (r) => r.foulsDrawn ?? null)} a={avg(as, (r) => r.foulsDrawn ?? null)} />
            <Row label="Amarillas por partido" h={avg(hs, (r) => r.yellow)} a={avg(as, (r) => r.yellow)} invert />
            <Row label="Amarillas del rival" h={avg(hs, (r) => r.oppYellow)} a={avg(as, (r) => r.oppYellow)} />
            <Row label="Rojas por partido" h={avg(hs, (r) => r.red)} a={avg(as, (r) => r.red)} invert />
            {rs && rs.n >= 3 ? (
              <div className="dms-ref">
                <b><Gavel size={14} />{rs.name}</b>
                <div className="dms-ref-grid">
                  <span><small>Amarillas</small><b>{rs.yellow?.toFixed(1).replace('.', ',') ?? '—'}</b>{rs.league?.yellow != null && <em>liga {rs.league.yellow.toFixed(1).replace('.', ',')}</em>}</span>
                  <span><small>Faltas</small><b>{rs.fouls?.toFixed(1).replace('.', ',') ?? '—'}</b>{rs.league?.fouls != null && <em>liga {rs.league.fouls.toFixed(1).replace('.', ',')}</em>}</span>
                  <span><small>% +4,5 tarjetas</small><b>{(() => { const o = rs.over.find((x) => x.line === 4.5)?.p; return o != null ? `${Math.round(o * 100)}%` : '—'; })()}</b></span>
                  <span><small>Penaltis / partido</small><b>{rs.pens != null ? rs.pens.toFixed(2).replace('.', ',') : '—'}</b></span>
                </div>
                <small className="muted">{rs.n} partidos registrados</small>
              </div>
            ) : <p className="muted small">Sin datos suficientes del árbitro.</p>}
          </Card>
        )}
      </div>
      {!detailed && <p className="muted small dms-note"><BarChart3 size={13} /> En esta categoría no hay datos de remates, córners ni faltas: se muestran goles, tramos de minutos, clasificación y H2H.</p>}
    </div>
  );
}

/** Goles a favor por tramos de 15' (temporada), local y visitante. */
function MinuteBuckets({ a }: { a: Analysis }) {
  const h = a.home.season?.goalsForMinute, w = a.away.season?.goalsForMinute;
  if (!h && !w) return null;
  const max = Math.max(1, ...BK.map((k) => Math.max(h?.[k]?.total || 0, w?.[k]?.total || 0)));
  return (
    <div className="dms-min">
      <small className="muted">Goles a favor por tramos (temporada)</small>
      <div className="dms-min-bars">
        {BK.map((k) => (
          <div key={k} className="dms-min-col">
            <div className="dms-min-pair"><i className="h" style={{ height: `${((h?.[k]?.total || 0) / max) * 100}%` }} title={`${a.home.team.name}: ${h?.[k]?.total || 0}`} /><i className="a" style={{ height: `${((w?.[k]?.total || 0) / max) * 100}%` }} title={`${a.away.team.name}: ${w?.[k]?.total || 0}`} /></div>
            <small>{k === '76-90' ? "76-90'+" : `${k}'`}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
