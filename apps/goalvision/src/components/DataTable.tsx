// Tabla que en escritorio es una tabla normal y en el móvil se convierte en una lista de tarjetas legibles.
// Cada columna dice qué papel tiene en la tarjeta: título (main), línea secundaria (sub), dato a la derecha (aside),
// estadística en una píldora (stat) u oculta en el móvil (hide).
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type Col = { key: string; label: ReactNode; title?: string; role?: 'main' | 'sub' | 'aside' | 'stat' | 'hide'; align?: 'left' | 'right' | 'center'; short?: ReactNode };
export type Row = { key: string | number; cells: Record<string, ReactNode>; href?: string; dim?: boolean; highlight?: boolean; empty?: Record<string, boolean> };

export function DataTable({ cols, rows, className = '' }: { cols: Col[]; rows: Row[]; className?: string }) {
  const by = (r: Col['role']) => cols.filter((c) => (c.role || 'stat') === r);
  const has = (row: Row, k: string) => row.cells[k] != null && row.cells[k] !== '' && !row.empty?.[k];
  return (
    <>
      <div className={`table-wrap dt-desk ${className}`}>
        <table className="pl-table">
          <thead><tr>{cols.map((c) => <th key={c.key} title={c.title} className={c.align ? `a-${c.align}` : ''}>{c.label}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.key} className={`${r.dim ? 'dim' : ''} ${r.highlight ? 'me' : ''}`}>{cols.map((c) => <td key={c.key} className={c.align ? `a-${c.align}` : ''}>{r.cells[c.key] ?? ''}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      <ul className={`dt-cards ${className}`}>
        {rows.map((r) => {
          const body = (
            <>
              <div className="dtc-top">
                <div className="dtc-main">{by('main').map((c) => <div key={c.key}>{r.cells[c.key]}</div>)}</div>
                {by('aside').map((c) => has(r, c.key) && <div key={c.key} className="dtc-aside">{r.cells[c.key]}</div>)}
              </div>
              {by('sub').some((c) => has(r, c.key)) && <div className="dtc-sub">{by('sub').filter((c) => has(r, c.key)).map((c, i) => <span key={c.key}>{i > 0 && ' · '}{r.cells[c.key]}</span>)}</div>}
              {by('stat').some((c) => has(r, c.key)) && (
                <div className="dtc-stats">{by('stat').filter((c) => has(r, c.key)).map((c) => <span key={c.key} className="dtc-stat" title={c.title}><em>{c.short ?? c.label}</em><b>{r.cells[c.key]}</b></span>)}</div>
              )}
            </>
          );
          return <li key={r.key} className={`dtc ${r.dim ? 'dim' : ''} ${r.highlight ? 'me' : ''}`}>{r.href ? <Link to={r.href} className="dtc-link">{body}</Link> : body}</li>;
        })}
      </ul>
    </>
  );
}
