import { useState, type ReactNode } from 'react';
import type { Team } from '../api';

function hashStr(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
export const teamColor = (t: { name: string; color?: string }) => t.color || `hsl(${hashStr(t.name) % 360} 70% 45%)`;
const initials = (name: string) => name.replace(/^(FC|CF|AC|CD|SC|RC|CA|Real|Club|Atlético|Sporting|Deportivo)\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Escudo: usa el logo oficial de la API; si no hay, genera uno original con color + iniciales. */
export function Crest({ team, size = 32 }: { team: Pick<Team, 'name' | 'logo'> & { color?: string }; size?: number }) {
  const [err, setErr] = useState(false);
  if (team.logo && !err) return <img src={team.logo} alt="" width={size} height={size} className="crest-img" style={{ width: size, height: size }} onError={() => setErr(true)} loading="lazy" />;
  const c = teamColor(team), id = `g${hashStr(team.name)}`;
  return (
    <svg width={size} height={size} viewBox="0 0 40 44" className="crest-svg" aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c} /><stop offset="1" stopColor="#0b0f17" /></linearGradient></defs>
      <path d="M20 2 L37 8 V22 C37 32 29 39 20 42 C11 39 3 32 3 22 V8 Z" fill={`url(#${id})`} stroke="rgba(255,255,255,.35)" strokeWidth="1.2" />
      <path d="M3 17 H37" stroke="rgba(255,255,255,.15)" strokeWidth="5" />
      <text x="20" y="27" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" fontFamily="Space Grotesk, sans-serif">{initials(team.name)}</text>
    </svg>
  );
}

/** Foto de jugador. `photo` puede traer varias URLs separadas por "|" (FotMob, ESPN…): se prueban en orden. */
export function Avatar({ name, photo, size = 40, ring }: { name: string; photo?: string | null; size?: number; ring?: string }) {
  const urls = (photo || '').split('|').filter(Boolean);
  const [idx, setIdx] = useState(0);
  const [ok, setOk] = useState(false);
  const [prev, setPrev] = useState(photo);
  if (prev !== photo) { setPrev(photo); setIdx(0); setOk(false); }
  const src = urls[idx];
  const ini = name.split(/[\s.]+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className="avatar avatar-fallback" style={{ width: size, height: size, fontSize: size * 0.36, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined, background: `linear-gradient(135deg, hsl(${hashStr(name) % 360} 45% 32%), #121826)` }}>
      {!ok && ini}
      {src && <img key={src} src={src} alt={name} loading="lazy" onLoad={() => setOk(true)} onError={() => { setOk(false); setIdx((i) => i + 1); }} style={{ opacity: ok ? 1 : 0 }} />}
    </div>
  );
}

export function FormPills({ form, max = 5 }: { form: string; max?: number }) {
  return <div className="form-pills">{form.slice(-max).split('').map((c, i) => <span key={i} className={`fp fp-${c}`}>{c === 'W' ? 'V' : c === 'D' ? 'E' : 'D'}</span>)}</div>;
}

export function LiveDot() { return <span className="live-dot" />; }

export function StatusBadge({ f }: { f: { status: { short: string; elapsed: number | null; live: boolean; finished: boolean }; date: string } }) {
  const s = f.status;
  if (s.live) return <span className="badge badge-live"><LiveDot />{s.short === 'HT' ? 'Descanso' : `${s.elapsed}'`}</span>;
  if (s.finished) return <span className="badge badge-ft">Final</span>;
  if (['PST', 'CANC', 'ABD', 'SUSP'].includes(s.short)) return <span className="badge badge-warn">{s.short === 'PST' ? 'Aplazado' : 'Cancelado'}</span>;
  return <span className="badge badge-ns">{fmtTime(f.date)}</span>;
}

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: '2-digit' });

export function StatBar({ label, h, a, suffix = '', invert }: { label: string; h: number; a: number; suffix?: string; invert?: boolean }) {
  const tot = h + a || 1; const hp = (h / tot) * 100;
  const hb = invert ? h < a : h > a, ab = invert ? a < h : a > h;
  return (
    <div className="statbar">
      <div className="statbar-top"><b className={hb ? 'lead' : ''}>{fmtNum(h)}{suffix}</b><span>{label}</span><b className={ab ? 'lead' : ''}>{fmtNum(a)}{suffix}</b></div>
      <div className="statbar-track"><div className={`sb-h ${hb ? 'on' : ''}`} style={{ width: `${hp}%` }} /><div className={`sb-a ${ab ? 'on' : ''}`} style={{ width: `${100 - hp}%` }} /></div>
    </div>
  );
}
export const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

export function ProbTriple({ p1, pX, p2, labels }: { p1: number; pX: number; p2: number; labels?: [string, string, string] }) {
  const L = labels || ['1', 'X', '2'];
  return (
    <div className="probtriple">
      <div className="pt-bar"><i style={{ flex: p1 }} className="c1" /><i style={{ flex: pX }} className="cx" /><i style={{ flex: p2 }} className="c2" /></div>
      <div className="pt-legend"><span><em className="c1" />{L[0]} <b>{(p1 * 100).toFixed(0)}%</b></span><span><em className="cx" />{L[1]} <b>{(pX * 100).toFixed(0)}%</b></span><span><em className="c2" />{L[2]} <b>{(p2 * 100).toFixed(0)}%</b></span></div>
    </div>
  );
}

export function Card({ title, icon, right, children, className = '' }: { title?: ReactNode; icon?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {title && <header className="card-h"><h3>{icon}{title}</h3>{right}</header>}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div>; }
export function Skeleton({ h = 80 }: { h?: number }) { return <div className="skeleton" style={{ height: h }} />; }

export function Ring({ value, size = 64, label, color = 'var(--lime)' }: { value: number; size?: number; label?: string; color?: string }) {
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}><circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.08)" strokeWidth="5" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, value))} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} /></svg>
      <div className="ring-c"><b>{Math.round(value * 100)}%</b>{label && <small>{label}</small>}</div>
    </div>
  );
}
