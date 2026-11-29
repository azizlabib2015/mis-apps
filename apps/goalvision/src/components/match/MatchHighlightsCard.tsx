// «Claves del partido»: 3-5 datos de alto impacto, generados con los datos reales del encuentro.
import { useState, type ReactNode } from 'react';
import { AlertTriangle, ChevronDown, Flame, Gavel, Percent, Shield, TrendingUp, Zap } from 'lucide-react';
import type { Analysis, MatchDetail } from '../../api';
import type { Markets } from '../../lib/model';
import type { RefStats } from '../../lib/extra';

type Key = { icon: ReactNode; tone: 'hot' | 'ref' | 'warn' | 'ev' | 'info'; title: string; text: string; w: number };
const pc = (x: number) => `${Math.round(x * 100)}%`;
const share = (n: number, d: number) => (d ? n / d : 0);

export function buildKeys(m: MatchDetail, a: Analysis, mk: Markets | null, rs: RefStats | null, member: boolean): Key[] {
  const f = m.fixture, H = f.home.name, A = f.away.name;
  const regional = String(f.id).startsWith('lp_') || !(mk?.corners || mk?.shots);
  const out: Key[] = [];
  // ---- Tendencias de goles (local en casa, visitante fuera) ----
  for (const [t, side, name] of [[a.home, 'home', H], [a.away, 'away', A]] as const) {
    const rec = t.recent.filter((r) => (side === 'home' ? r.isHome : !r.isHome)).slice(0, 10);
    if (rec.length >= 4) {
      const scored = rec.filter((r) => r.gf > 0).length, concededRun = rec.findIndex((r) => r.ga === 0);
      const run = concededRun === -1 ? rec.length : concededRun;
      const where = side === 'home' ? 'en casa' : 'fuera';
      if (share(scored, rec.length) >= 0.8) out.push({ icon: <Flame size={16} />, tone: 'hot', title: `${name} marca ${where}`, text: `Ha marcado en ${scored} de sus últimos ${rec.length} partidos ${where}${run >= 3 ? ` y ha encajado en los últimos ${run}` : ''}.`, w: share(scored, rec.length) + (run >= 3 ? 0.2 : 0) });
      else if (run >= 4) out.push({ icon: <TrendingUp size={16} />, tone: 'hot', title: `${name} encaja siempre ${where}`, text: `Ha recibido gol en sus últimos ${run} partidos ${where}.`, w: 0.75 + run / 20 });
    }
  }
  // Ambos marcan / más de 2,5 en los partidos recientes de los dos
  const both = [...a.home.recent.slice(0, 8), ...a.away.recent.slice(0, 8)];
  if (both.length >= 8) {
    const btts = share(both.filter((r) => r.gf > 0 && r.ga > 0).length, both.length), o25 = share(both.filter((r) => r.gf + r.ga >= 3).length, both.length);
    if (btts >= 0.65) out.push({ icon: <TrendingUp size={16} />, tone: 'hot', title: `Ambos marcan en el ${pc(btts)}`, text: `En los últimos partidos de ${H} y ${A} marcaron los dos equipos en el ${pc(btts)} de los casos.`, w: btts });
    else if (o25 >= 0.65) out.push({ icon: <TrendingUp size={16} />, tone: 'hot', title: `Más de 2,5 goles en el ${pc(o25)}`, text: `Los partidos recientes de los dos equipos superan los 2,5 goles en el ${pc(o25)}.`, w: o25 });
    else if (o25 <= 0.3) out.push({ icon: <Shield size={16} />, tone: 'info', title: `Partidos cerrados (${pc(1 - o25)} con menos de 2,5)`, text: `Solo el ${pc(o25)} de sus partidos recientes pasa de 2,5 goles.`, w: 1 - o25 });
  }
  // Clasificación (útil sobre todo en regionales)
  const pos = (id: number | string) => a.standings.find((r) => String(r.team.id) === String(id));
  const ph = pos(f.home.id), pa = pos(f.away.id);
  if (ph && pa && Math.abs(ph.rank - pa.rank) >= 6) {
    const [top, low] = ph.rank < pa.rank ? [ph, pa] : [pa, ph];
    out.push({ icon: <TrendingUp size={16} />, tone: 'info', title: `${top.rank}º contra ${low.rank}º`, text: `${top.team.name} (${top.points} pts) recibe a un rival ${low.rank - top.rank} puestos por debajo (${low.points} pts).`, w: 0.6 + (low.rank - top.rank) / 40 });
  }
  // Enfrentamientos directos
  if (a.h2h.length >= 3) {
    const g = a.h2h.slice(0, 5); const tot = g.reduce((s, x) => s + (x.goals.home ?? 0) + (x.goals.away ?? 0), 0) / g.length;
    if (tot >= 3 || tot <= 1.6) out.push({ icon: <Zap size={16} />, tone: 'info', title: `H2H: ${tot.toFixed(1).replace('.', ',')} goles de media`, text: `En sus últimos ${g.length} enfrentamientos ${tot >= 3 ? 'hubo muchos goles' : 'hubo pocos goles'}.`, w: 0.55 });
  }
  if (!regional) {
    // ---- Árbitro ----
    if (rs && rs.n >= 3 && rs.yellow != null) {
      const lg = rs.league?.yellow ?? null;
      const hy = a.home.season?.yellowAvg ?? 0, ay = a.away.season?.yellowAvg ?? 0;
      const hot = hy >= ay ? H : A, hotY = Math.max(hy, ay);
      out.push({ icon: <Gavel size={16} />, tone: 'ref', title: `Árbitro: ${rs.yellow.toFixed(1).replace('.', ',')} amarillas por partido`, text: `${rs.name}${lg ? ` (media de la liga ${lg.toFixed(1).replace('.', ',')})` : ''}. ${hotY ? `${hot} ve ${hotY.toFixed(1).replace('.', ',')} amarillas por partido.` : ''}`.trim(), w: lg ? 0.5 + Math.max(0, rs.yellow / lg - 1) * 2 : 0.6 });
    }
    // ---- Bajas / titulares habituales ausentes ----
    const xi = m.lineups.filter((l) => l.startXI.length >= 11);
    for (const [t, sq, name] of [[f.home, a.squadStats?.home, H], [f.away, a.squadStats?.away, A]] as const) {
      const inj = a.injuries.filter((i) => String(i.teamId) === String(t.id));
      const lu = xi.find((l) => String(l.teamId) === String(t.id));
      const regulars = (sq || []).filter((p) => p.apps >= 4 && p.starts / Math.max(1, p.apps) >= 0.7);
      const missing = lu ? regulars.filter((p) => !lu.startXI.some((x) => x.id === p.id || (p.fmId && x.fmId === p.fmId) || x.name === p.name)) : [];
      if (missing.length >= 2) out.push({ icon: <AlertTriangle size={16} />, tone: 'warn', title: `${name}: ${missing.length} titulares habituales fuera del XI`, text: missing.slice(0, 4).map((p) => `${p.name.split(' ').slice(-1)[0]} (${p.pos || '—'})`).join(', ') + '.', w: 0.7 + missing.length / 10 });
      else if (inj.length >= 2) out.push({ icon: <AlertTriangle size={16} />, tone: 'warn', title: `${name}: ${inj.length} bajas`, text: inj.slice(0, 4).map((i) => i.player.name.split(' ').slice(-1)[0]).join(', ') + '.', w: 0.6 + inj.length / 12 });
    }
  }
  // ---- Valor frente a Bet365 (solo con perfil) ----
  if (member && mk && a.book?.odds) {
    const P: Record<string, [string, number]> = { '1': [`Gana ${H}`, mk.p1], X: ['Empate', mk.pX], '2': [`Gana ${A}`, mk.p2] };
    mk.overs.forEach((o) => { P[`o${o.line}`] = [`Más de ${o.line} goles`, o.over]; P[`u${o.line}`] = [`Menos de ${o.line} goles`, o.under]; });
    const best = Object.entries(a.book.odds).filter(([k, o]) => P[k] && o > 1).map(([k, o]) => ({ label: P[k][0], p: P[k][1], o, ev: P[k][1] * o - 1 })).sort((x, y) => y.ev - x.ev)[0];
    if (best && best.ev > 0.03) out.push({ icon: <Percent size={16} />, tone: 'ev', title: `Valor: ${best.label} (+${(best.ev * 100).toFixed(1).replace('.', ',')}%)`, text: `Cuota justa ${(1 / best.p).toFixed(2)} frente a Bet365 ${best.o.toFixed(2)}.`, w: 1.2 + best.ev });
  }
  return out.sort((x, y) => y.w - x.w).slice(0, 5);
}

/** Tarjeta resumen bajo el marcador (carrusel horizontal en el móvil, plegable). */
export default function MatchHighlightsCard({ m, a, mk, rs, member }: { m: MatchDetail; a: Analysis | null; mk: Markets | null; rs: RefStats | null; member: boolean }) {
  const [open, setOpen] = useState(true);
  if (!a) return null;
  const keys = buildKeys(m, a, mk, rs, member);
  if (keys.length < 2) return null;
  return (
    <section className="mkeys">
      <button className="mkeys-h" onClick={() => setOpen((v) => !v)} aria-expanded={open}><Zap size={16} /><b>Claves del partido</b><ChevronDown size={18} className={open ? 'up' : ''} /></button>
      {open && <div className="mkeys-list">{keys.map((k, i) => (
        <article key={i} className={`mkey ${k.tone}`}><span className="mkey-ic">{k.icon}</span><div><b>{k.title}</b><p>{k.text}</p></div></article>
      ))}</div>}
    </section>
  );
}
