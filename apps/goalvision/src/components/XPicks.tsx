import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import type { Fixture } from '../api';
import { buildCombo, comboProb, type Leg, type MarketType } from '../lib/combo';
import { matchLegs, parseTweet, tweetTotalOdd, verdict, xSearchUrl, type TweetItem } from '../lib/tweetPick';
import { fmtTime } from './ui';
// @ts-expect-error módulo JS
import { LEAGUE_ORDER } from '../data/leagues.js';

const EXAMPLE = `Betis gana @1.85
Betis - Getafe +8.5 córners @1.70
Ambos marcan @1.65
Cuota total 5.19`;

type Props = {
  fixtures: Fixture[]; legs: Leg[]; pending: number;
  /** Fija los partidos que hay que analizar */
  focus: (ids: string[]) => void;
  /** Lleva la propuesta a la pestaña de combinada */
  useIt: (o: { pt: string[]; fix: string[]; n: number; mk: MarketType[] }) => void;
};

/** Apuestas vistas en X: pegas el texto, la app compara cada selección con el modelo y propone su versión. */
export default function XPicks({ fixtures, legs, pending, focus, useIt }: Props) {
  const [text, setText] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  // ejemplo con partidos reales de hoy (los próximos que no han empezado)
  const up = fixtures.filter((f) => !f.status.finished && !f.status.live && Date.parse(f.date) > Date.now())
    .sort((a, b) => ((LEAGUE_ORDER as Map<number, number>).get(a.league.id) ?? 999) - ((LEAGUE_ORDER as Map<number, number>).get(b.league.id) ?? 999) || Date.parse(a.date) - Date.parse(b.date));
  const example = up.length >= 2 ? `${up[0].home.name} gana @1.85\n${up[0].home.name} - ${up[0].away.name} +8.5 córners @1.70\n${up[1].home.name} - ${up[1].away.name} ambos marcan @1.65\nCuota total 5.19` : EXAMPLE;
  const players = useMemo(() => [...new Set(legs.filter((l) => l.player).map((l) => l.player!))], [legs]);
  // 1.º: partidos del texto → se analizan
  const firstPass = useMemo(() => (sent ? parseTweet(sent, fixtures, []) : []), [sent, fixtures]);
  const fxIds = [...new Set(firstPass.map((i) => i.fixtureId).filter(Boolean) as string[])];
  useEffect(() => { if (sent && fxIds.length) focus(fxIds); }, [sent, fxIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  // 2.º: con los partidos analizados, se leen también los jugadores y se emparejan con el modelo
  const items: TweetItem[] = useMemo(() => (sent ? matchLegs(parseTweet(sent, fixtures, players), legs) : []), [sent, fixtures, players, legs]);
  const byId = new Map(fixtures.map((f) => [String(f.id), f]));
  const found = items.filter((i) => i.leg);
  const tipOdd = (sent && tweetTotalOdd(sent)) || (found.length && found.every((i) => i.odd) ? found.reduce((s, i) => s * i.odd!, 1) : null);
  const modelP = found.length ? found.reduce((s, i) => s * i.leg!.p, 1) : 0;
  const ev = tipOdd ? modelP * tipOdd - 1 : null;

  // Propuesta: se quedan las selecciones buenas del tuit y se cambian las flojas por otras del mismo partido
  const proposal = useMemo(() => {
    if (!found.length || pending) return [];
    // se quedan las que tienen valor, y las justas solo si son bastante probables; el resto se cambia
    const good = (i: TweetItem) => { const v = verdict(i.leg!.p, i.odd); return v.tone === 'ok' || (v.tone === 'mid' && i.leg!.p >= 0.62); };
    const keep = found.filter(good).map((i) => i.leg!);
    const types = [...new Set(found.map((i) => i.leg!.type))] as MarketType[];
    const scope = legs.filter((l) => fxIds.includes(l.fixtureId) && !found.some((i) => i.leg!.id === l.id && !good(i)));
    const avg = found.reduce((s, i) => s + i.leg!.p, 0) / found.length;
    return buildCombo(scope, { types: types.length ? types : ['resultado', 'goles', 'corners', 'tarjetas'], n: Math.max(found.length, 2), level: avg >= 0.74 ? 'segura' : 'equilibrada', perMatch: 10, exclude: new Set(), seed: 1, forced: keep });
  }, [found.map((i) => i.leg!.id).join(','), pending, legs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = fixtures.length ? 'combinada hoy apuesta' : 'apuesta del día';
  return (
    <>
      <section className="ask card xp">
        <div className="xp-top">
          <p className="muted">Busca apuestas en X, copia el texto de la que te guste y pégalo aquí. Comparo cada selección con el modelo y te propongo mi versión.</p>
          <a className="chip on xp-search" href={xSearchUrl(q)} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />Buscar apuestas de hoy en X</a>
        </div>
        <form className="ask-form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) setSent(text.trim()); }}>
          <Sparkles size={18} className="ask-ic" />
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder={`Pega aquí la apuesta. Ej.:\n${example}`} aria-label="Texto de la apuesta" />
          <button type="submit" className="ask-send" aria-label="Analizar apuesta" disabled={!text.trim()}><Wand2 size={18} /></button>
        </form>
        {!sent && <button className="link ask-new" onClick={() => { setText(example); setSent(example); }}>Probar con un ejemplo</button>}
      </section>

      {sent && (
        <section className="cb-card card xp-res">
          <header className="cb-head">
            <div><h2>La apuesta de X</h2><small className="muted">{pending ? <><RefreshCw size={12} className="spin" /> Analizando partidos…</> : `${found.length} de ${items.length} selecciones reconocidas`}</small></div>
            {found.length > 0 && !pending && <div className="cb-total"><b>{Math.round(modelP * 100)}%</b><small>según el modelo{tipOdd ? ` · cuota ${tipOdd.toFixed(2)}` : ''}</small></div>}
          </header>
          {items.length === 0 && <p className="muted">No he encontrado partidos de hoy en ese texto. Comprueba que los equipos juegan hoy (o cambia el día arriba en «Ajustar a mano»).</p>}
          <ol className="xp-list">
            {items.map((it, i) => {
              const f = it.fixtureId ? byId.get(it.fixtureId) : null;
              const v = it.leg ? verdict(it.leg.p, it.odd) : null;
              return (
                <li key={i} className="xp-item">
                  <div className="xp-raw">«{it.raw}»</div>
                  {it.leg ? (
                    <div className="xp-row">
                      <span className="xp-what"><b>{it.leg.label}</b>{f && <small>{fmtTime(f.date)} · {f.home.name} - {f.away.name}</small>}{it.approx && <small className="xp-approx">Línea más cercana que tengo</small>}</span>
                      <span className="xp-num"><b>{Math.round(it.leg.p * 100)}%</b><small>justa {(1 / it.leg.p).toFixed(2)}{it.odd ? ` · X ${it.odd.toFixed(2)}` : ''}</small></span>
                      <span className={`xp-v ${v!.tone}`}>{v!.text}</span>
                    </div>
                  ) : (
                    <p className="xp-miss">{!it.fixtureId ? 'No reconozco el partido o no juega hoy.' : pending ? 'Analizando…' : 'No tengo datos de ese mercado para este partido (en algunas ligas no hay córners, tiros o faltas).'}</p>
                  )}
                </li>
              );
            })}
          </ol>
          {ev != null && !pending && found.length > 0 && (
            <p className={`xp-ev ${ev > 0.04 ? 'ok' : ev > -0.05 ? 'mid' : 'bad'}`}>
              {ev > 0.04 ? `La combinada tiene valor según el modelo: +${Math.round(ev * 100)}% a la larga.` : ev > -0.05 ? 'Cuota más o menos justa: ni ganas ni pierdes a la larga.' : `Según el modelo la cuota no compensa: ${Math.round(ev * 100)}% a la larga.`}
            </p>
          )}
          {proposal.length > 0 && (
            <div className="xp-prop">
              <h3>Mi versión</h3>
              <p className="muted">Mantengo lo que está bien y cambio lo flojo por algo más probable de los mismos partidos.</p>
              <ol className="xp-plist">
                {proposal.map((l) => { const f = byId.get(l.fixtureId); const kept = found.some((i) => i.leg!.id === l.id); return (
                  <li key={l.id}><span><b>{l.label}</b><small>{f ? `${f.home.name} - ${f.away.name}` : ''}{kept ? ' · del tuit' : ' · cambio'}</small></span><em>{Math.round(l.p * 100)}%</em></li>
                ); })}
              </ol>
              <div className="xp-pfoot">
                <span>{Math.round(comboProb(proposal) * 100)}% · cuota justa {(1 / comboProb(proposal)).toFixed(2)}</span>
                <button className="btn-primary" onClick={() => useIt({ pt: fxIds, fix: proposal.map((l) => l.id), n: proposal.length, mk: [...new Set(proposal.map((l) => l.type))] })}>Usar en mi combinada</button>
              </div>
            </div>
          )}
          <div className="xp-links">{fxIds.map((id) => { const f = byId.get(id); return f ? <a key={id} className="link" href={xSearchUrl(`${f.home.name} ${f.away.name} apuesta`)} target="_blank" rel="noopener noreferrer"><ExternalLink size={12} /> Más apuestas de {f.home.name} - {f.away.name} en X</a> : null; })}<Link to="#" className="link" onClick={(e) => { e.preventDefault(); setSent(null); setText(''); }}>Analizar otra</Link></div>
        </section>
      )}
    </>
  );
}
