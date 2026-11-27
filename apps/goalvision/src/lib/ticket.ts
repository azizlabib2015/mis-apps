// Boleto de combinada compartido entre partidos (se guarda en el navegador).
import { useEffect, useState } from 'react';

export type Sel = { key: string; fixtureId: string | number; match: string; market: string; p: number; odd?: number | null; live?: boolean };
const KEY = 'gv.ticket';
const read = (): Sel[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const write = (v: Sel[]) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* */ } window.dispatchEvent(new Event('gv-ticket')); };

export function useTicket() {
  const [sel, setSel] = useState<Sel[]>(read);
  useEffect(() => { const f = () => setSel(read()); window.addEventListener('gv-ticket', f); window.addEventListener('storage', f); return () => { window.removeEventListener('gv-ticket', f); window.removeEventListener('storage', f); }; }, []);
  return {
    sel,
    has: (key: string) => sel.some((s) => s.key === key),
    toggle: (s: Sel) => write(sel.some((x) => x.key === s.key) ? sel.filter((x) => x.key !== s.key) : [...sel, s]),
    setOdd: (key: string, odd: number | null) => write(sel.map((x) => (x.key === key ? { ...x, odd } : x))),
    remove: (key: string) => write(sel.filter((x) => x.key !== key)),
    clear: () => write([]),
  };
}
