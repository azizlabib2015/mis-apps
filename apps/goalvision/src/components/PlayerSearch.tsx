import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { searchPlayers, type PlayerHit } from '../lib/extra';
import { Avatar } from './ui';

/** Buscador de jugadores por nombre (FotMob). */
export default function PlayerSearch() {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<PlayerHit[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); return; }
    let alive = true; setBusy(true);
    const t = setTimeout(() => searchPlayers(term).then((h) => { if (alive) { setHits(h); setSel(0); } }).catch(() => alive && setHits([])).finally(() => alive && setBusy(false)), 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, []);

  const go = (h: PlayerHit) => { setOpen(false); setQ(''); nav(`/jugador/${h.id}`); };
  return (
    <div className="psearch" ref={box}>
      <Search size={15} />
      <input value={q} placeholder="Buscar jugador…" aria-label="Buscar jugador" onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          if (e.key === 'Enter' && hits[sel]) go(hits[sel]);
          if (e.key === 'Escape') setOpen(false);
        }} />
      {q && <button className="psearch-x" onClick={() => { setQ(''); setHits([]); }} aria-label="Borrar"><X size={14} /></button>}
      {open && q.trim().length >= 2 && (
        <div className="psearch-list">
          {busy && !hits.length && <div className="psearch-empty">Buscando…</div>}
          {!busy && !hits.length && <div className="psearch-empty">Sin resultados</div>}
          {hits.map((h, i) => (
            <button key={h.id} className={`psearch-item ${i === sel ? 'on' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => go(h)}>
              <Avatar name={h.name} photo={h.photo} size={34} />
              <span><b>{h.name}</b><small>{h.teamLogo && <img src={h.teamLogo} alt="" />}{h.team}</small></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
