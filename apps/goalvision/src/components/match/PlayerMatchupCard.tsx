// Duelo del partido centrado en jugadores: lo que cada equipo genera y lo que concede (remates, tiros a puerta,
// córners, faltas y tarjetas) y qué jugadores lo aprovechan, con su mejor línea para este rival.
import { useMemo, useState } from 'react';
import { Crosshair, Target, Flag, Hand, Square, Users, TrendingUp } from 'lucide-react';
import type { Analysis, MatchDetail, SquadPlayer } from '../../api';
import type { DuelSide, Markets } from '../../lib/model';
import { playerModel, posGroup, type PlayerStatus } from '../../lib/QuantEngine';
import { Avatar } from '../ui';
import PlayerBetDrawer from './PlayerBetDrawer';

const f1 = (x: number | null | undefined) => (x == null ? '—' : x.toFixed(1).replace('.', ','));
const pc = (p: number) => `${Math.round(p * 100)}%`;
const pct = (r: number) => `${r >= 1 ? '+' : '−'}${Math.round(Math.abs(r - 1) * 100)}%`;
const nm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

type Metric = { k: string; label: string; icon: typeof Crosshair; gen: keyof DuelSide; con: keyof DuelSide; expH?: number; expA?: number;
  /** cómo se dice lo que hace el equipo y lo que permite el rival */ g: string; c: string };

/** Un ángulo de apuesta del jugador ligado a lo que concede el rival. */
type Angle = { key: string; label: string; p: number; per90: number; unit: string; ratio: number; why: string };
type Pick = { sq: SquadPlayer; status: PlayerStatus; home: boolean; number?: number; angles: Angle[]; score: number };

export default function PlayerMatchupCard({ m, a, mk, member }: { m: MatchDetail; a: Analysis; mk: Markets; member: boolean }) {
  const f = m.fixture, H = f.home.name, A = f.away.name;
  const [open, setOpen] = useState<Pick | null>(null);
  const du = mk.matchup;

  const metrics: Metric[] = [
    { k: 'shots', label: 'Remates', icon: Crosshair, gen: 'shots', con: 'shotsAg', expH: mk.shots?.expHome, expA: mk.shots?.expAway, g: 'genera', c: 'concede' },
    { k: 'sot', label: 'Tiros a puerta', icon: Target, gen: 'sot', con: 'sotAg', expH: mk.sot?.expHome, expA: mk.sot?.expAway, g: 'genera', c: 'concede' },
    { k: 'corners', label: 'Córners', icon: Flag, gen: 'corners', con: 'cornersAg', expH: mk.corners?.expHome, expA: mk.corners?.expAway, g: 'saca', c: 'concede' },
    { k: 'fouls', label: 'Faltas cometidas', icon: Hand, gen: 'fouls', con: 'foulsDrawn', expH: mk.fouls?.expHome, expA: mk.fouls?.expAway, g: 'comete', c: 'recibe' },
    { k: 'cards', label: 'Tarjetas', icon: Square, gen: 'cards', con: 'cardsAg', expH: mk.cards?.expHome, expA: mk.cards?.expAway, g: 've', c: 'saca a sus rivales' },
  ];

  // Jugadores que aprovechan el duelo
  const picks = useMemo(() => {
    if (!du || !a.squadStats) return { home: [] as Pick[], away: [] as Pick[] };
    const official = m.lineups.filter((l) => l.startXI.length >= 11).length >= 2;
    const avg = (x: number | null, y: number | null) => (x != null && y != null ? (x + y) / 2 : x ?? y);
    const mean = { shots: avg(du.home.shots, du.away.shots), sot: avg(du.home.sot, du.away.sot), fouls: avg(du.home.fouls, du.away.fouls), fd: avg(du.home.foulsDrawn, du.away.foulsDrawn) };
    const ratio = (x: number | null, ref: number | null) => (x != null && ref ? x / ref : 1);
    const side = (home: boolean): Pick[] => {
      const list = (home ? a.squadStats!.home : a.squadStats!.away) || [];
      const tid = home ? f.home.id : f.away.id;
      const lu = m.lineups.find((l) => String(l.teamId) === String(tid) && l.startXI.length >= 11);
      const inXI = (p: SquadPlayer) => lu?.startXI.find((x) => x.id === p.id || (p.fmId && x.fmId === p.fmId) || nm(x.name) === nm(p.name));
      const pool = official && lu ? list.filter((p) => inXI(p) && p.minutes >= 150) : list.filter((p) => p.apps >= 4 && (p.starts ?? 0) / Math.max(1, p.apps) >= 0.6 && p.minutes >= 360);
      const op = home ? du.away : du.home, rival = home ? A : H;
      const out: Pick[] = [];
      for (const p of pool) {
        const status: PlayerStatus = official && lu ? 'titular' : 'probable';
        const pm = playerModel(p, status, mk.players ? (home ? mk.players.home : mk.players.away) : null, mk.players?.prior || null);
        if (!pm || pm.group === 'G') continue;
        const per = (x: number) => (x / p.minutes) * 90;
        const best = (keys: string[]) => keys.map((k) => ({ k, p: pm.probs[k] })).filter((x) => x.p != null && x.p >= 0.45 && x.p <= 0.88).sort((x, y) => Math.abs(x.p - 0.66) - Math.abs(y.p - 0.66))[0];
        const lbl: Record<string, string> = { s: '1+ remate', s2: '2+ remates', s3: '3+ remates', t: '1+ tiro a puerta', t2: '2+ tiros a puerta', fd: '1+ falta recibida', fd2: '2+ faltas recibidas', fc: '1+ falta cometida', fc2: '2+ faltas cometidas', k: 've tarjeta' };
        const angles: Angle[] = [];
        // remates: el rival concede muchos
        const rS = ratio(op.shotsAg, mean.shots);
        if (p.shots && per(p.shots) >= 1.2) { const b = best(['s', 's2', 's3']); if (b) angles.push({ key: b.k, label: lbl[b.k], p: b.p, per90: per(p.shots), unit: "remates/90'", ratio: rS, why: `${rival} concede ${f1(op.shotsAg)} remates por partido (${pct(rS)} sobre la media del duelo)` }); }
        const rT = ratio(op.sotAg, mean.sot);
        if (p.shotsOn && per(p.shotsOn) >= 0.55) { const b = best(['t', 't2']); if (b) angles.push({ key: b.k, label: lbl[b.k], p: b.p, per90: per(p.shotsOn), unit: "a puerta/90'", ratio: rT, why: `${rival} concede ${f1(op.sotAg)} tiros a puerta (${pct(rT)})` }); }
        // faltas recibidas: el rival hace muchas faltas
        const rF = ratio(op.fouls, mean.fouls);
        if (p.foulsDrawn && per(p.foulsDrawn) >= 1.2) { const b = best(['fd', 'fd2']); if (b) angles.push({ key: b.k, label: lbl[b.k], p: b.p, per90: per(p.foulsDrawn), unit: "faltas recibidas/90'", ratio: rF, why: `${rival} comete ${f1(op.fouls)} faltas por partido (${pct(rF)})` }); }
        // faltas cometidas / tarjeta: el rival provoca muchas faltas
        const rD = ratio(op.foulsDrawn, mean.fd);
        if (p.foulsCommitted && per(p.foulsCommitted) >= 1.2) { const b = best(['fc', 'fc2']); if (b) angles.push({ key: b.k, label: lbl[b.k], p: b.p, per90: per(p.foulsCommitted), unit: "faltas/90'", ratio: rD, why: `${rival} recibe ${f1(op.foulsDrawn)} faltas por partido (${pct(rD)})` }); }
        if (p.yellow >= 2 && pm.probs.k >= 0.25) angles.push({ key: 'k', label: lbl.k, p: pm.probs.k, per90: per(p.yellow), unit: "amarillas/90'", ratio: (mk.refCardsF ?? 1) * rD, why: (mk.refCardsF ?? 1) > 1.05 ? `Árbitro tarjetero (${pct(mk.refCardsF ?? 1)}) y ${rival} provoca faltas` : `${rival} recibe ${f1(op.foulsDrawn)} faltas por partido` });
        if (!angles.length) continue;
        // lo que más pesa: que el rival lo favorezca y que la línea sea alcanzable
        angles.sort((x, y) => y.ratio * y.p - x.ratio * x.p);
        const num = lu?.startXI.find((x) => x.id === p.id || nm(x.name) === nm(p.name))?.number;
        out.push({ sq: p, status, home, number: num, angles: angles.slice(0, 2), score: angles[0].ratio * angles[0].p * (1 + Math.min(1, angles[0].per90 / 4)) });
      }
      // variedad: no tres jugadores con el mismo ángulo (p. ej. tres de faltas)
      const fam = (k: string) => k.replace(/\d$/, '');
      const chosen: Pick[] = [], used = new Map<string, number>();
      const rest = [...out];
      while (chosen.length < 3 && rest.length) {
        rest.sort((x, y) => y.score * 0.7 ** (used.get(fam(y.angles[0].key)) || 0) - x.score * 0.7 ** (used.get(fam(x.angles[0].key)) || 0));
        const pk = rest.shift()!; chosen.push(pk); used.set(fam(pk.angles[0].key), (used.get(fam(pk.angles[0].key)) || 0) + 1);
      }
      return chosen;
    };
    return { home: side(true), away: side(false) };
  }, [du, a, m, mk, f, H, A]);

  if (!du || mk.basic) return null;
  const rows = metrics.filter((r) => du.home[r.gen] != null || du.away[r.gen] != null);
  if (!rows.length) return null;

  return (
    <section className="pmu card">
      <div className="card-h"><h3><TrendingUp size={16} />Duelo: lo que generan y lo que conceden</h3></div>
      <p className="muted pmu-sub">Media de los últimos partidos. «Hoy» cruza lo que genera cada equipo con lo que concede el rival.</p>
      <div className="pmu-teams"><b>{H}</b><b>{A}</b></div>
      <div className="pmu-rows">
        {rows.map((r) => {
          const hG = du.home[r.gen], aG = du.away[r.gen], hC = du.home[r.con], aC = du.away[r.con];
          const hT = r.expH ?? hG ?? 0, aT = r.expA ?? aG ?? 0, max = Math.max(hT, aT, 0.1);
          const Icon = r.icon;
          return (
            <div key={r.k} className="pmu-row">
              <div className="pmu-lab"><Icon size={14} />{r.label}</div>
              <div className="pmu-side h">
                <b>{f1(hT)}</b><span className="pmu-bar"><i style={{ width: `${(hT / max) * 100}%` }} /></span>
                <small>{r.g} {f1(hG)} · {A} {r.c} {f1(aC)}</small>
              </div>
              <div className="pmu-side a">
                <b>{f1(aT)}</b><span className="pmu-bar"><i style={{ width: `${(aT / max) * 100}%` }} /></span>
                <small>{r.g} {f1(aG)} · {H} {r.c} {f1(hC)}</small>
              </div>
            </div>
          );
        })}
      </div>

      {(picks.home.length > 0 || picks.away.length > 0) && <>
        <h4 className="pmu-h"><Users size={15} />Jugadores que aprovechan el duelo</h4>
        <div className="pmu-players">
          {([[H, picks.home], [A, picks.away]] as const).map(([team, list]) => (
            <div key={team} className="pmu-col">
              <small className="muted">{team}</small>
              {list.length === 0 && <p className="muted pmu-none">Sin jugadores con suficiente muestra.</p>}
              {list.map((pk) => (
                <button key={pk.sq.id} className="pmu-p" onClick={() => setOpen(pk)}>
                  <Avatar name={pk.sq.name} photo={pk.sq.photo} size={36} />
                  <span className="pmu-pi">
                    <b>{pk.sq.name}{pk.status === 'probable' && <em className="pmu-prob">probable</em>}</b>
                    {pk.angles.map((g) => (
                      <span key={g.key} className="pmu-ang">
                        <span className="pmu-line">{member ? <>{g.label} <strong>{pc(g.p)}</strong></> : <>{f1(g.per90)} {g.unit}</>}</span>
                        <small className={g.ratio >= 1.08 ? 'up' : ''}>{g.why}</small>
                      </span>
                    ))}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
        {!m.lineups.some((l) => l.startXI.length >= 11) && <p className="muted pmu-sub">Sin alineación oficial: se usan los titulares habituales.</p>}
      </>}

      {open && <PlayerBetDrawer player={{ id: open.sq.id, fmId: open.sq.fmId, name: open.sq.name, photo: open.sq.photo, number: open.number, pos: posGroup(open.sq.pos) }}
        status={open.status} fixture={f} teamName={open.home ? H : A} sq={open.sq} mk={member ? mk : null} member={member}
        lineupConfirmed={open.status === 'titular'} teamGaAvg={(open.home ? a.home.season?.gaAvg : a.away.season?.gaAvg) ?? null} onClose={() => setOpen(null)} />}
    </section>
  );
}
