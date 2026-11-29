// Interfaz común de filtros (Partidos y Combinadas): barra compacta de una línea + cajón inferior.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Bookmark, Lock, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { activeCount, applyPreset, clearFilters, deletePreset, flashed, getPresets, savePreset, setFilters, useFilters } from '../lib/filterStore';
import { Flag } from './Icons';

export type Scope = 'partidos' | 'combinadas';
type LeagueOpt = { id: number; name: string; country: string; n?: number; regional?: boolean };

const MK_LABEL: Record<string, string> = { resultado: 'Resultado', goles: 'Goles', ambos: 'Ambos marcan', mitad: '1ª parte', corners: 'Córners', tarjetas: 'Tarjetas', faltas: 'Faltas', remates: 'Remates', puerta: 'Tiros a puerta', jugador: 'Jugadores' };
const ST_LABEL: Record<string, string> = { live: 'En vivo', upcoming: 'Próximos', finished: 'Finalizados' };
const hh = (h: number) => (h === 24 ? '23:59' : `${String(h).padStart(2, '0')}:00`);

/** Chips activos legibles a partir del estado (cada uno sabe cómo quitarse). */
function describe(p: URLSearchParams, scope: Scope, leagueName: (id: number) => string) {
  const out: { key: string; label: string; clear: Record<string, null> }[] = [];
  const ligas = (p.get('ligas') || '').split(',').filter(Boolean).map(Number);
  if (p.get('date') === 'finde') out.push({ key: 'date', label: 'Fin de semana', clear: { date: null } });
  if (p.has('de') && !(p.get('de') === '0' && (p.get('a') ?? '24') === '24')) out.push({ key: 'de', label: `${hh(Number(p.get('de')))}–${hh(Number(p.get('a') ?? 24))}`, clear: { de: null, a: null } });
  if (ligas.length) out.push({ key: 'ligas', label: ligas.length === 1 ? leagueName(ligas[0]) : `${leagueName(ligas[0])} +${ligas.length - 1}`, clear: { ligas: null } });
  if (p.get('st') && p.get('st') !== 'all' && scope === 'partidos') out.push({ key: 'st', label: ST_LABEL[p.get('st')!] || p.get('st')!, clear: { st: null } });
  if (p.get('eq')) out.push({ key: 'eq', label: `Equipo: ${p.get('eq')}`, clear: { eq: null } });
  if (p.get('fav') === '1') out.push({ key: 'fav', label: 'Mis ligas', clear: { fav: null } });
  if (p.get('mis') === '1') out.push({ key: 'mis', label: 'Mis equipos', clear: { mis: null } });
  if (scope === 'partidos' && p.get('xi') === '1') out.push({ key: 'xi', label: 'XI confirmado', clear: { xi: null } });
  if (scope === 'partidos' && p.get('arb') === '1') out.push({ key: 'arb', label: 'Alerta árbitro', clear: { arb: null } });
  if (scope === 'partidos' && p.get('ev') === '1') out.push({ key: 'ev', label: 'Con valor (EV+)', clear: { ev: null } });
  if (scope === 'combinadas') {
    const pt = (p.get('pt') || '').split(',').filter(Boolean);
    if (pt.length) out.push({ key: 'pt', label: `${pt.length} partido${pt.length > 1 ? 's' : ''}`, clear: { pt: null } });
    const jug = (p.get('jug') || '').split('|').filter(Boolean);
    if (jug.length) out.push({ key: 'jug', label: jug.join(', '), clear: { jug: null } });
    if (p.get('mk')) out.push({ key: 'mk', label: p.get('mk')!.split(',').map((m) => MK_LABEL[m] || m).join(', '), clear: { mk: null } });
    if (p.get('cuota')) out.push({ key: 'cuota', label: `Cuota ~${p.get('cuota')}`, clear: { cuota: null } });
    else if (p.get('n')) out.push({ key: 'n', label: `${p.get('n')} selecciones`, clear: { n: null } });
    if (p.get('nivel')) out.push({ key: 'nivel', label: `Nivel ${p.get('nivel')}`, clear: { nivel: null } });
    if (p.get('pm')) out.push({ key: 'pm', label: p.get('pm') === 'all' ? 'Sin límite por partido' : `Hasta ${p.get('pm')} por partido`, clear: { pm: null } });
  }
  return out;
}

/** Barra compacta de una línea: Filtros (N) · chips activos · guardados · Limpiar. */
export function FilterBar({ scope, onOpen, leagueName, member }: { scope: Scope; onOpen: () => void; leagueName: (id: number) => string; member: boolean }) {
  const [p] = useFilters();
  const chips = describe(p, scope, leagueName);
  const n = activeCount(p, scope);
  const [presets, setPresets] = useState(getPresets);
  const [, tick] = useState(0);
  // el destello dura ~1 s: un repintado después para quitarlo
  useEffect(() => { const t = setTimeout(() => tick((x) => x + 1), 1250); return () => clearTimeout(t); }, [p]);
  const save = () => {
    const name = window.prompt('Nombre para este filtro (ej. «Viernes noche»)');
    if (name?.trim()) { savePreset(name.trim()); setPresets(getPresets()); }
  };
  return (
    <div className="fbar" role="toolbar" aria-label="Filtros">
      <button className={`fbar-main ${n ? 'on' : ''}`} onClick={onOpen}><SlidersHorizontal size={15} />Filtros{n ? <em>{n}</em> : null}</button>
      {chips.map((c) => (
        <button key={c.key} className={`fchip ${flashed(c.key) || (c.key === 'de' && flashed('a')) ? 'flash' : ''}`} onClick={() => setFilters(c.clear)} aria-label={`Quitar filtro ${c.label}`}>{c.label}<X size={13} /></button>
      ))}
      {member && presets.map((pr) => (
        <span key={pr.name} className="fpreset"><button onClick={() => applyPreset(pr)}><Bookmark size={13} />{pr.name}</button><button className="fpreset-x" aria-label={`Borrar filtro guardado ${pr.name}`} onClick={() => { deletePreset(pr.name); setPresets(getPresets()); }}><X size={12} /></button></span>
      ))}
      {member && n > 0 && <button className="fchip ghost" onClick={save}><Bookmark size={13} />Guardar</button>}
      {n > 0 && <button className="fchip ghost" onClick={() => clearFilters(['date', 'imp'])}><Trash2 size={13} />Limpiar</button>}
    </div>
  );
}

/** Cajón inferior (en escritorio, panel centrado) con botón fijo abajo. */
export function FilterSheet({ open, onClose, title, cta, onCta, children }: { open: boolean; onClose: () => void; title: string; cta: string; onCta?: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fsheet-bg" onClick={onClose}>
      <div className="fsheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="fsheet-grip" aria-hidden="true" />
        <header className="fsheet-h"><h2>{title}</h2><button className="fsheet-x" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></header>
        <div className="fsheet-body">{children}</div>
        <footer className="fsheet-f"><button className="fsheet-cta" onClick={() => { onCta?.(); onClose(); }}>{cta}</button></footer>
      </div>
    </div>,
    document.body,
  );
}

/** Sección del cajón con destello cuando el asistente cambia esa clave. */
export function FSection({ title, keys = [], children, locked }: { title: string; keys?: string[]; children: ReactNode; locked?: string }) {
  const fl = keys.some((k) => flashed(k));
  return (
    <section className={`fsec ${fl ? 'flash' : ''} ${locked ? 'locked' : ''}`} title={locked}>
      <h3>{title}{locked && <span className="fsec-lock"><Lock size={12} />{locked}</span>}</h3>
      {children}
    </section>
  );
}

/** Franjas horarias rápidas + horas a medida. */
export function TimeSlots() {
  const [p] = useFilters();
  const from = Number(p.get('de') ?? 0), to = Number(p.get('a') ?? 24);
  const now = new Date(); const h = now.getHours();
  const slots: [string, number, number][] = [['Todo el día', 0, 24], ['Próx. 1 h', h, Math.min(24, h + 2)], ['Mañana', 9, 14], ['Tarde', 15, 20], ['Noche', 20, 24]];
  return (
    <>
      <div className="fchips">{slots.map(([l, a, b]) => <button key={l} className={`fopt ${from === a && to === b ? 'on' : ''}`} onClick={() => setFilters({ de: a === 0 && b === 24 ? null : String(a), a: a === 0 && b === 24 ? null : String(b) })}>{l}</button>)}</div>
      <div className="fhours">
        <label>De<select value={from} onChange={(e) => { const v = Number(e.target.value); setFilters({ de: String(v), a: String(Math.max(v + 1, to)) }); }}>{Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{hh(i)}</option>)}</select></label>
        <label>a<select value={to} onChange={(e) => setFilters({ a: e.target.value, de: String(from) })}>{Array.from({ length: 24 }, (_, i) => i + 1).filter((x) => x > from).map((x) => <option key={x} value={x}>{hh(x)}</option>)}</select></label>
      </div>
    </>
  );
}

/** Selector de ligas con buscador interno, agrupado por país (y «Fútbol regional» en España). */
export function LeaguePicker({ leagues }: { leagues: LeagueOpt[] }) {
  const [p] = useFilters();
  const sel = (p.get('ligas') || '').split(',').filter(Boolean).map(Number);
  const [q, setQ] = useState('');
  const nq = q.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const list = useMemo(() => leagues.filter((l) => !nq || `${l.name} ${l.country}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(nq)), [leagues, nq]);
  const groups = useMemo(() => {
    const m = new Map<string, LeagueOpt[]>();
    list.forEach((l) => { const g = l.regional ? 'Fútbol regional' : l.country; if (!m.has(g)) m.set(g, []); m.get(g)!.push(l); });
    return [...m].sort((a, b) => (a[0] === 'Spain' ? -1 : b[0] === 'Spain' ? 1 : a[0] === 'Fútbol regional' ? -1 : b[0] === 'Fútbol regional' ? 1 : b[1].length - a[1].length));
  }, [list]);
  const toggle = (id: number) => setFilters({ ligas: (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]).join(',') || null, pt: null });
  return (
    <div className="lpick">
      <label className="lpick-q"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar liga o país" aria-label="Buscar liga" />{q && <button onClick={() => setQ('')} aria-label="Borrar"><X size={14} /></button>}</label>
      {sel.length > 0 && <button className="link lpick-clear" onClick={() => setFilters({ ligas: null, pt: null })}>{sel.length === 1 ? "Quitar la liga elegida" : `Quitar las ${sel.length} ligas elegidas`}</button>}
      <div className="lpick-list">
        {groups.length === 0 && <p className="muted">Ninguna liga con partidos coincide.</p>}
        {groups.map(([g, ls]) => (
          <div key={g} className="lpick-g">
            <div className="lpick-gh">{g === 'Fútbol regional' ? g : <><Flag country={g} size={12} />{g === 'Spain' ? 'España' : g}</>}</div>
            {ls.map((l) => (
              <button key={l.id} className={`lpick-i ${sel.includes(l.id) ? 'on' : ''}`} onClick={() => toggle(l.id)} aria-pressed={sel.includes(l.id)}>
                <span>{l.name}</span>{l.n != null && <em>{l.n}</em>}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Interruptor de un filtro sí/no del estado. */
export function FToggle({ k, label, disabled, hint }: { k: string; label: ReactNode; disabled?: string; hint?: string }) {
  const [p] = useFilters();
  const on = p.get(k) === '1';
  return (
    <button className={`fopt ${on ? 'on' : ''} ${flashed(k) ? 'flash' : ''}`} aria-pressed={on} disabled={!!disabled} title={disabled || hint} onClick={() => setFilters({ [k]: on ? null : '1' })}>
      {disabled && <Lock size={12} />}{label}
    </button>
  );
}
