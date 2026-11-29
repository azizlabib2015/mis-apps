// Campo táctico de alineaciones: XI oficial o probable, fichas con dorsal, foto, apellido, nota y rachas,
// banquillo y bajas debajo. Tocar cualquier jugador abre su ficha de apuestas (PlayerBetDrawer).
import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Clock, Target } from 'lucide-react';
import type { Analysis, Fixture, LineupPlayer, MatchDetail, PlayerLine, SquadPlayer } from '../../api';
import type { Markets } from '../../lib/model';
import { Avatar, Card, Crest } from '../ui';
import { GoalIcon } from '../Icons';
import PlayerBetDrawer, { type DrawerPlayer } from './PlayerBetDrawer';

type Side = { teamId: number; formation: string; xi: LineupPlayer[]; bench: LineupPlayer[]; coach: { name: string; photo: string | null } | null };
const nm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const surname = (n: string) => { const p = n.split(' '); return p.length > 1 && p[p.length - 1].length <= 3 ? p.slice(-2).join(' ') : p[p.length - 1]; };

/** XI probable: portero + los 10 con más titularidades (sin posiciones → 4-4-2 en orden). */
function probableXI(sq: SquadPlayer[]): LineupPlayer[] {
  const byStarts = [...sq].sort((a, b) => b.starts - a.starts || b.minutes - a.minutes);
  const gk = byStarts.find((p) => /goal|porter|^g$|gk/i.test(p.pos || ''));
  const rest = byStarts.filter((p) => p !== gk).slice(0, gk ? 10 : 11);
  const order = (p: SquadPlayer) => (/def|lat|centr|back|^d/i.test(p.pos || '') ? 1 : /mid|med|^m/i.test(p.pos || '') ? 2 : 3);
  return [...(gk ? [gk] : []), ...rest.sort((a, b) => order(a) - order(b))].map((p, i) => ({ id: p.id, fmId: p.fmId, name: p.name, number: i + 1, pos: p.pos, grid: null, photo: p.photo }));
}
/** Sin posiciones: portero + 4-4-2 en el orden de la ficha. */
function autoGrid(xi: LineupPlayer[], formation?: string) {
  if (xi.some((p) => p.grid)) return xi;
  // Filas según el dibujo (p. ej. 4-2-3-1); si no cuadra con 10 de campo, 4-4-2
  const fp = (formation || '').split('-').map(Number).filter((n) => n > 0);
  const plan = fp.length >= 2 && fp.reduce((x, y) => x + y, 0) === xi.length - 1 ? [1, ...fp] : [1, 4, 4, Math.max(0, xi.length - 9)]; let k = 0;
  return xi.map((p) => { let row = 0, acc = 0; while (row < plan.length - 1 && k >= acc + plan[row]) { acc += plan[row]; row++; } const g = `${row + 1}:${k - acc + 1}`; k++; return { ...p, grid: g }; });
}

export default function TacticalLineupPitch({ m, a, mk, member }: { m: MatchDetail; a: Analysis | null; mk: Markets | null; member: boolean }) {
  const f = m.fixture;
  const [sel, setSel] = useState<{ p: DrawerPlayer; teamId: number; status: 'titular' | 'suplente' | 'probable' } | null>(null);
  const official = m.lineups.filter((l) => l.startXI.length >= 11).length >= 2;
  const sqOf = (teamId: number) => (String(teamId) === String(f.home.id) ? a?.squadStats?.home : a?.squadStats?.away) || [];
  const sides: Side[] | null = useMemo(() => {
    if (official) return [f.home.id, f.away.id].map((id) => { const l = m.lineups.find((x) => String(x.teamId) === String(id))!; return { teamId: id, formation: l.formation, xi: autoGrid(l.startXI, l.formation), bench: l.substitutes, coach: l.coach }; });
    const hs = sqOf(f.home.id), as = sqOf(f.away.id);
    if (hs.length < 11 || as.length < 11) return null;
    const form = (t: Analysis['home']) => t.season?.formations?.[0]?.formation || '4-4-2';
    return [{ teamId: f.home.id, formation: form(a!.home), xi: autoGrid(probableXI(hs), form(a!.home)), bench: [], coach: null }, { teamId: f.away.id, formation: form(a!.away), xi: autoGrid(probableXI(as), form(a!.away)), bench: [], coach: null }];
  }, [m, a, official]); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = new Map<number, PlayerLine>(); m.players.forEach((t) => t.players.forEach((p) => stats.set(p.id, p)));
  const sqFind = (teamId: number, p: { id: number; fmId?: number; name: string }) => sqOf(teamId).find((s) => s.id === p.id || (p.fmId && s.fmId === p.fmId) || nm(s.name) === nm(p.name));
  // Rachas: tiros (≥2,5 remates/90 o 4+ partidos de 5 con remate), tarjetas (≥0,3/90 o 2 en los últimos 5), goles (≥0,45/90 o 2 en 5)
  const flags = (s?: SquadPlayer) => {
    if (!s?.minutes) return { shots: false, cards: false, goals: false };
    const g = s.games || [], p90 = (x: number) => (x / s.minutes) * 90;
    return { shots: p90(s.shots) >= 2.5 || g.filter((x) => x.sh >= 1).length >= 4, cards: p90(s.yellow) >= 0.3 || g.filter((x) => x.y >= 1).length >= 2, goals: p90(s.goals) >= 0.45 || g.filter((x) => x.g >= 1).length >= 2 };
  };
  const injuries = (teamId: number) => (a?.injuries || []).filter((i) => String(i.teamId) === String(teamId));

  if (!sides) return (
    <Card title="Alineaciones">
      <div className="lu-badge pending"><Clock size={14} />XI pendiente: las alineaciones oficiales salen ~1 h antes</div>
      {[f.home, f.away].map((t) => <InjuryList key={t.id} team={t} list={injuries(t.id)} />)}
    </Card>
  );

  // coordenadas: campo vertical, local abajo y visitante arriba
  const place = (s: Side, home: boolean) => {
    const rows = new Map<number, LineupPlayer[]>();
    s.xi.forEach((p) => { const [r] = (p.grid || '1:1').split(':').map(Number); if (!rows.has(r)) rows.set(r, []); rows.get(r)!.push(p); });
    const nRows = Math.max(...rows.keys());
    return s.xi.map((p) => {
      const [r, c] = (p.grid || '1:1').split(':').map(Number); const inRow = rows.get(r)!.length;
      const depth = 4.5 + ((r - 1) / Math.max(1, nRows - 1)) * 35; const x = (c / (inRow + 1)) * 100;
      return { p, left: home ? x : 100 - x, top: home ? 96 - depth : 4 + depth };
    });
  };
  const [H, A] = sides;
  const Chip = ({ p, left, top, teamId, home }: { p: LineupPlayer; left: number; top: number; teamId: number; home: boolean }) => {
    const s = sqFind(teamId, p); const fl = flags(s); const r = stats.get(p.id)?.rating;
    return (
      <button className={`tp-chip ${home ? 'h' : 'a'}`} style={{ left: `${left}%`, top: `${top}%` }} onClick={() => setSel({ p: { id: p.id, fmId: p.fmId, name: p.name, photo: p.photo, number: p.number, pos: p.pos }, teamId, status: official ? 'titular' : 'probable' })} aria-label={`${p.name}, abrir ficha de apuestas`}>
        <span className="tp-av"><Avatar name={p.name} photo={p.photo} size={36} ring={home ? '#ffd100' : '#5cc8ff'} /><span className="tp-num">{p.number}</span>
          {r && <span className={`tp-rate ${r >= 7.5 ? 'hi' : r >= 6.8 ? 'mid' : 'lo'}`}>{r.toFixed(1)}</span>}
          {(fl.shots || fl.cards || fl.goals) && <span className="tp-flags">{fl.goals && <span className="g"><GoalIcon size={10} /></span>}{fl.shots && <span className="s"><Target size={10} /></span>}{fl.cards && <i className="c" />}</span>}
        </span>
        <span className="tp-name">{surname(p.name)}</span>
      </button>
    );
  };
  const teamName = (id: number) => (String(id) === String(f.home.id) ? f.home.name : f.away.name);
  const curSq = sel ? sqFind(sel.teamId, sel.p) : undefined;
  return (
    <div className="col">
      <Card>
        <div className={`lu-badge ${official ? 'ok' : 'pending'}`}>{official ? <><Check size={14} strokeWidth={3} />XI oficial confirmado</> : <><Clock size={14} />XI probable (titulares habituales)</>}</div>
        <div className="tp-head">
          <span><Crest team={f.away} size={20} /><b>{f.away.name}</b><em>{A.formation}</em></span>
        </div>
        <div className="tpitch">
          <div className="tpitch-lines"><i className="mid" /><i className="circle" /><i className="box t" /><i className="box b" /><i className="six t" /><i className="six b" /></div>
          {place(H, true).map((x) => <Chip key={`h${x.p.id}`} {...x} teamId={H.teamId} home />)}
          {place(A, false).map((x) => <Chip key={`a${x.p.id}`} {...x} teamId={A.teamId} home={false} />)}
        </div>
        <div className="tp-head"><span><Crest team={f.home} size={20} /><b>{f.home.name}</b><em>{H.formation}</em></span></div>
        <p className="tp-legend"><span><GoalIcon size={11} /> racha goleadora</span><span><Target size={11} /> rematador</span><span><i className="c" /> tarjetero</span><span>Toca un jugador para ver su ficha de apuestas</span></p>
      </Card>
      <div className="grid-2">
        {[H, A].map((s) => (
          <Card key={s.teamId} title={<>Banquillo y bajas · {teamName(s.teamId)}</>}>
            {s.coach && <div className="coach"><Avatar name={s.coach.name} photo={s.coach.photo} size={34} /><div><small>Entrenador</small><b>{s.coach.name}</b></div></div>}
            {s.bench.length > 0 && <div className="bench">{[...s.bench].sort((x, y) => (sqFind(s.teamId, y)?.minutes || 0) - (sqFind(s.teamId, x)?.minutes || 0)).map((p) => {
              const came = m.events.find((e) => e.type === 'subst' && e.player?.id === p.id);
              return <button key={p.id} className="bench-p" onClick={() => setSel({ p: { id: p.id, fmId: p.fmId, name: p.name, photo: p.photo, number: p.number, pos: p.pos }, teamId: s.teamId, status: 'suplente' })}><Avatar name={p.name} photo={p.photo} size={30} /><span>{p.number}</span><b>{p.name}</b>{came && <em>Entra {came.minute}'</em>}</button>;
            })}</div>}
            {!official && <p className="muted small">El banquillo se conoce al confirmarse el XI.</p>}
            <InjuryList team={{ id: s.teamId, name: teamName(s.teamId) } as Fixture['home']} list={injuries(s.teamId)} />
          </Card>
        ))}
      </div>
      {sel && <PlayerBetDrawer player={sel.p} status={sel.status} fixture={f} teamName={teamName(sel.teamId)} sq={curSq} match={stats.get(sel.p.id)} mk={mk} member={member} lineupConfirmed={official}
        teamGaAvg={(String(sel.teamId) === String(f.home.id) ? a?.home.season?.gaAvg : a?.away.season?.gaAvg) ?? null} onClose={() => setSel(null)} />}
    </div>
  );
}

function InjuryList({ team, list }: { team: Fixture['home']; list: Analysis['injuries'] }) {
  if (!list.length) return null;
  return (
    <div className="inj">
      <h4><AlertTriangle size={14} />Bajas · {team.name}</h4>
      <ul>{list.map((i) => <li key={i.player.id}><b>{i.player.name}</b><span>{i.type === 'Questionable' ? 'Duda' : 'Baja'}{i.reason ? ` · ${i.reason}` : ''}</span></li>)}</ul>
    </div>
  );
}
