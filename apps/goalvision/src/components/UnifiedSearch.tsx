import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Trophy, X } from 'lucide-react';
import { searchEverything, type SearchResult } from '../lib/extra';
import { Avatar, Crest, StatusBadge } from './ui';

type Item = { key: string; to: string; node: React.ReactNode };

/** Buscador único: jugadores, equipos, ligas/competiciones y partidos (ESPN, FotMob y La Preferente). */
export default function UnifiedSearch({ autoFocus = false, inSheet = false }: { autoFocus?: boolean; inSheet?: boolean }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<SearchResult | null>(null);
  const [open, setOpen] = useState(inSheet);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(null); return; }
    let alive = true; setBusy(true);
    const t = setTimeout(() => searchEverything(term).then((r) => { if (alive) { setRes(r); setSel(0); } }).catch(() => alive && setRes(null)).finally(() => alive && setBusy(false)), 300);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  useEffect(() => {
    if (inSheet) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, [inSheet]);

  const sections = useMemo(() => {
    if (!res) return [] as { title: string; items: Item[] }[];
    const src = (s: 'fm' | 'lp') => <em className="us-src">{s === 'lp' ? 'Regional' : ''}</em>;
    return [
      { title: 'Jugadores', items: res.players.map((p) => ({ key: `p${p.id}`, to: `/jugador/${p.id}`, node: <><Avatar name={p.name} photo={p.photo} size={32} /><span><b>{p.name}{src(p.src)}</b><small>{p.sub}</small></span></> })) },
      { title: 'Equipos', items: res.teams.map((t) => ({ key: `t${t.id}`, to: `/equipo/${t.id}`, node: <><Crest team={{ name: t.name, logo: t.logo }} size={28} /><span><b>{t.name}{src(t.src)}</b><small>{t.sub}</small></span></> })) },
      { title: 'Ligas y competiciones', items: res.leagues.map((l) => ({ key: `l${l.to}`, to: l.to, node: <><span className="us-ico"><Trophy size={18} /></span><span><b>{l.name}</b><small>{l.sub}</small></span></> })) },
      { title: 'Partidos', items: res.matches.map((f) => ({ key: `m${f.id}`, to: `/match/${f.id}`, node: <><Crest team={f.home} size={22} /><span><b>{f.home.name} - {f.away.name}</b><small>{f.league.name}</small></span><StatusBadge f={f} /></> })) },
    ].filter((s) => s.items.length);
  }, [res]);
  const flat = sections.flatMap((s) => s.items);
  const go = (it: Item) => { setOpen(false); setQ(''); nav(it.to); };

  return (
    <div className={`psearch ${inSheet ? 'in-sheet' : ''}`} ref={box}>
      <Search size={15} />
      <input value={q} autoFocus={autoFocus} enterKeyHint="search" placeholder="Jugador, equipo, liga o partido" aria-label="Buscar" onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, flat.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          if (e.key === 'Enter' && flat[sel]) go(flat[sel]);
          if (e.key === 'Escape') setOpen(false);
        }} />
      {q && <button className="psearch-x" onClick={() => { setQ(''); setRes(null); }} aria-label="Borrar"><X size={14} /></button>}
      {inSheet && q.trim().length < 2 && <div className="psearch-list ss-hint">Escribe al menos 2 letras: «Rubén», «Xerez», «Tercera Grupo 10», «Betis»…</div>}
      {open && q.trim().length >= 2 && (
        <div className="psearch-list">
          {busy && !flat.length && <div className="psearch-empty">Buscando…</div>}
          {!busy && !flat.length && <div className="psearch-empty">Sin resultados</div>}
          {sections.map((s) => (
            <div key={s.title}>
              <div className="us-h">{s.title}</div>
              {s.items.map((it) => { const i = flat.indexOf(it); return <button key={it.key} className={`psearch-item ${i === sel ? 'on' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => go(it)}>{it.node}</button>; })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
