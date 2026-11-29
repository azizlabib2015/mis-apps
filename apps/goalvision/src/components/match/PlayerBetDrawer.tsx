// Ficha rápida de apuestas del jugador (cajón inferior): métricas por 90', rachas de los últimos 5, tarjeta cruzada con el árbitro
// y las mejores líneas con su cuota justa y «+ Fijar en combinada».
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { Pin, X } from 'lucide-react';
import { api, type Fixture, type PlayerLine, type PlayerSeason, type SquadPlayer } from '../../api';
import type { Markets } from '../../lib/model';
import { getFilters, setFilters } from '../../lib/filterStore';
import { Avatar } from '../ui';
import { MemberGate } from '../MemberGate';

const pAtLeast = (k: number, lam: number) => { let c = 0, pk = Math.exp(-lam); for (let i = 0; i < k; i++) { c += pk; pk *= lam / (i + 1); } return Math.max(0, 1 - c); };
const per90 = (x: number, min: number) => (min ? (x / min) * 90 : 0);
const f1 = (x: number) => x.toFixed(1).replace('.', ',');

export type DrawerPlayer = { id: number; fmId?: number; name: string; photo: string | null; number?: number; pos?: string };
type Props = {
  player: DrawerPlayer; status: 'titular' | 'suplente' | 'probable'; fixture: Fixture; teamName: string;
  sq?: SquadPlayer; match?: PlayerLine; mk: Markets | null; member: boolean; lineupConfirmed: boolean; teamGaAvg?: number | null; onClose: () => void;
};

export default function PlayerBetDrawer({ player, status, fixture, teamName, sq, match, mk, member, lineupConfirmed, teamGaAvg, onClose }: Props) {
  const nav = useNavigate();
  const [season, setSeason] = useState<PlayerSeason | null>(null);
  useEffect(() => { if (!sq) api.player(player.id, fixture.league.season, fixture.id).then(setSeason).catch(() => null); }, [player.id, sq, fixture.id, fixture.league.season]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'; return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; }; }, [onClose]);

  // Datos de temporada: los del análisis del partido (últimos partidos) o, si no, los de su ficha
  const c = useMemo(() => {
    if (sq) return { apps: sq.apps, starts: sq.starts, minutes: sq.minutes, goals: sq.goals, assists: sq.assists, shots: sq.shots, shotsOn: sq.shotsOn, yellow: sq.yellow, red: sq.red, fc: sq.foulsCommitted, fd: sq.foulsDrawn, saves: sq.saves || 0, pos: sq.pos };
    const s = season?.competitions.reduce((acc, x) => ({ ...x, apps: acc.apps + x.apps, minutes: acc.minutes + x.minutes, goals: acc.goals + x.goals, assists: acc.assists + x.assists, shots: acc.shots + x.shots, shotsOn: acc.shotsOn + x.shotsOn, yellow: acc.yellow + x.yellow, red: acc.red + x.red, foulsCommitted: acc.foulsCommitted + x.foulsCommitted, foulsDrawn: acc.foulsDrawn + x.foulsDrawn }));
    return s ? { apps: s.apps, starts: null as number | null, minutes: s.minutes, goals: s.goals, assists: s.assists, shots: s.shots, shotsOn: s.shotsOn, yellow: s.yellow, red: s.red, fc: s.foulsCommitted, fd: s.foulsDrawn, saves: 0, pos: s.position } : null;
  }, [sq, season]);
  const gk = /goal|porter|^g$|gk/i.test(c?.pos || player.pos || '');
  const games = sq?.games || [];
  const expMin = status === 'suplente' ? 25 : lineupConfirmed ? Math.min(85, Math.max(70, (c?.minutes || 0) / Math.max(1, c?.starts || c?.apps || 1))) : Math.min(88, (c?.minutes || 0) / Math.max(1, c?.apps || 1));
  const rate = (x: number) => (c?.minutes ? (x / c.minutes) * expMin : 0);
  const refF = mk?.refCardsF ?? 1;
  const cardP = c ? 1 - Math.exp(-rate(c.yellow) * refF) : 0;

  // Líneas: mismas claves que el generador de combinadas para poder fijarlas
  const fid = String(fixture.id), pid = `${fid}:pl${sq?.id ?? player.id}`;
  const lines = useMemo(() => {
    if (!c?.minutes) return [];
    const L: { k: string; label: string; p: number }[] = [];
    if (c.shotsOn) { L.push({ k: 't', label: '1+ tiro a puerta', p: pAtLeast(1, rate(c.shotsOn)) }); L.push({ k: 't2', label: '2+ tiros a puerta', p: pAtLeast(2, rate(c.shotsOn)) }); }
    if (c.shots) { L.push({ k: 's', label: '1+ remate', p: pAtLeast(1, rate(c.shots)) }); L.push({ k: 's2', label: '2+ remates', p: pAtLeast(2, rate(c.shots)) }); L.push({ k: 's3', label: '3+ remates', p: pAtLeast(3, rate(c.shots)) }); }
    if (c.fc) { L.push({ k: 'fc', label: '1+ falta cometida', p: pAtLeast(1, rate(c.fc)) }); L.push({ k: 'fc2', label: '2+ faltas cometidas', p: pAtLeast(2, rate(c.fc)) }); }
    if (c.fd) { L.push({ k: 'fd', label: '1+ falta recibida', p: pAtLeast(1, rate(c.fd)) }); L.push({ k: 'fd2', label: '2+ faltas recibidas', p: pAtLeast(2, rate(c.fd)) }); }
    if (c.yellow >= 2) L.push({ k: 'k', label: 've tarjeta', p: cardP });
    if (c.goals >= 2) L.push({ k: 'g', label: 'marca', p: 1 - Math.exp(-rate(c.goals)) });
    if (gk && c.saves >= 6) { L.push({ k: 'sv2', label: '2+ paradas', p: pAtLeast(2, rate(c.saves)) }); L.push({ k: 'sv3', label: '3+ paradas', p: pAtLeast(3, rate(c.saves)) }); }
    // las más interesantes: entre 50% y 85%, cuanto más cerca del 68% mejor
    return L.filter((l) => l.p >= 0.45 && l.p <= 0.88).sort((a, b) => Math.abs(a.p - 0.68) - Math.abs(b.p - 0.68)).slice(0, 3);
  }, [c, expMin, cardP, gk]); // eslint-disable-line react-hooks/exhaustive-deps

  const pin = (k: string) => {
    const cur = getFilters();
    const fix = [...new Set([...(cur.get('fix') || '').split('|').filter(Boolean), `${pid}:${k}`])];
    const pt = [...new Set([...(cur.get('pt') || '').split(',').filter(Boolean), fid])];
    const mk0 = cur.get('mk');
    setFilters({ fix: fix.join('|'), pt: pt.join(','), mk: mk0 && !mk0.includes('jugador') ? `${mk0},jugador` : mk0, pm: 'all' }, { flash: true });
    onClose(); nav('/combinadas');
  };
  // ¿Entrará en el generador? (titular confirmado o titular habitual)
  const pinnable = !!sq && (lineupConfirmed ? status === 'titular' : sq.apps >= 4 && sq.starts / Math.max(1, sq.apps) >= 0.6 && sq.minutes >= 360);

  const Streak = ({ test, label }: { test: (g: NonNullable<SquadPlayer['games']>[number]) => boolean; label: string }) => games.length ? (
    <span className="pbd-streak" title={label}>{[...games].reverse().map((g, i) => <i key={i} className={test(g) ? 'y' : 'n'} />)}<small>{label}</small></span>
  ) : null;

  const metric = (label: string, v: string, streak?: ReactNode) => <div className="pbd-m"><small>{label}</small><b>{v}</b>{streak}</div>;
  return createPortal(
    <div className="fsheet-bg" onClick={onClose}>
      <div className="fsheet pbd" role="dialog" aria-modal="true" aria-label={`Ficha de apuestas de ${player.name}`} onClick={(e) => e.stopPropagation()}>
        <div className="fsheet-grip" aria-hidden="true" />
        <header className="pbd-h">
          <Avatar name={player.name} photo={player.photo || season?.photo || null} size={64} ring="#ffd100" />
          <div className="pbd-id">
            <h2>{player.name}</h2>
            <small>{[teamName, c?.pos || player.pos, player.number != null ? `#${player.number}` : null].filter(Boolean).join(' · ')}</small>
            <span className="pbd-tags">
              <em className={`st ${status}`}>{status === 'titular' ? 'Titular' : status === 'suplente' ? 'Suplente' : 'XI probable'}</em>
              {c && <em>{c.minutes}' en {c.apps} partidos</em>}
              {c?.starts != null && c.apps > 0 && <em>{Math.round((c.starts / c.apps) * 100)}% titular</em>}
            </span>
          </div>
          <button className="fsheet-x" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        </header>
        <div className="fsheet-body">
          {!c ? <div className="skeleton" style={{ height: 160 }} /> : (
            <>
              <section className="fsec"><h3>Ataque {games.length ? <small className="muted">· rachas últimos {games.length} (izq. = más antiguo)</small> : null}</h3>
                <div className="pbd-grid">
                  {metric("Tiros a puerta / 90'", f1(per90(c.shotsOn, c.minutes)), <Streak test={(g) => g.sot >= 1} label="+0,5" />)}
                  {metric("Remates / 90'", f1(per90(c.shots, c.minutes)), <><Streak test={(g) => g.sh >= 1} label="+0,5" /><Streak test={(g) => g.sh >= 2} label="+1,5" /></>)}
                  {metric("Goles / 90'", f1(per90(c.goals, c.minutes)), <Streak test={(g) => g.g >= 1} label="marca" />)}
                  {metric("Asistencias / 90'", f1(per90(c.assists, c.minutes)))}
                </div>
              </section>
              <section className="fsec"><h3>Disciplina</h3>
                <div className="pbd-grid">
                  {metric("Faltas cometidas / 90'", f1(per90(c.fc, c.minutes)), <Streak test={(g) => g.fc >= 1} label="+0,5" />)}
                  {metric("Faltas recibidas / 90'", f1(per90(c.fd, c.minutes)), <Streak test={(g) => g.fd >= 1} label="+0,5" />)}
                  {metric('Amarillas / rojas', `${c.yellow} / ${c.red}`, <Streak test={(g) => g.y >= 1} label="tarjeta" />)}
                  {member ? metric('Tarjeta hoy', `${Math.round(cardP * 100)}%`, <small className="pbd-note">{refF !== 1 ? `árbitro ×${f1(refF)}` : 'sin ajuste de árbitro'}</small>) : null}
                </div>
              </section>
              {gk && c.saves > 0 && (
                <section className="fsec"><h3>Portería</h3>
                  <div className="pbd-grid">
                    {metric("Paradas / 90'", f1(per90(c.saves, c.minutes)), <Streak test={(g) => g.sv >= 3} label="3+" />)}
                    {teamGaAvg != null && metric('% paradas (aprox.)', `${Math.round((per90(c.saves, c.minutes) / (per90(c.saves, c.minutes) + teamGaAvg)) * 100)}%`)}
                  </div>
                </section>
              )}
              {match && <section className="fsec"><h3>En este partido</h3><div className="pbd-grid">{metric('Minutos', `${match.minutes}'`)}{metric('Nota', match.rating ? f1(match.rating) : '—')}{metric('Remates (a puerta)', `${match.shots} (${match.shotsOn})`)}{metric('Faltas com./rec.', `${match.foulsCommitted} / ${match.foulsDrawn}`)}</div></section>}
              <section className="fsec"><h3>Mejores líneas para hoy</h3>
                {!member ? <MemberGate compact title="Probabilidades y cuotas del jugador" text="Crea tu perfil para verlas y fijarlas en tu combinada" />
                  : lines.length === 0 ? <p className="muted">Sin datos suficientes para proponer líneas.</p>
                  : <ul className="pbd-lines">{lines.map((l) => (
                    <li key={l.k}>
                      <span><b>{player.name.split(' ').slice(-1)[0]}: {l.label}</b><small>Prob. {Math.round(l.p * 100)}% · Cuota justa <b>{(1 / l.p).toFixed(2)}</b> · Bet365 —</small></span>
                      {pinnable ? <button className="pbd-pin" onClick={() => pin(l.k)}><Pin size={14} />Fijar en combinada</button> : <small className="muted">No entra en el generador (no es titular)</small>}
                    </li>
                  ))}</ul>}
                {member && <p className="muted pbd-foot">Bet365 no publica cuotas de jugador en nuestras fuentes: compara la cuota justa con la de tu casa.</p>}
              </section>
              {(player.fmId || season?.fmId) && <Link className="link" to={`/jugador/${player.fmId || season?.fmId}`} onClick={onClose}>Ver ficha completa del jugador</Link>}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
