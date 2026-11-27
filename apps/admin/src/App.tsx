import { useCallback, useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, AppWindow, ExternalLink, Eye, Globe2, LayoutDashboard, Monitor, Plus, Power, RefreshCw, Smartphone, Trophy, Users, X } from 'lucide-react';

type AppRow = { id: string; name: string; url: string | null; description: string | null; enabled: number; created_at: number };
type Stats = {
  days: number; generatedAt: number; live: number;
  totals: { visits: number; visitors: number; matches: number | null }; previous: { visits: number; visitors: number; matches: number | null };
  daily: { d: string; app: string; visits: number; visitors: number }[];
  byApp: { app: string; visits: number; visitors: number; last: number }[];
  matches: { label: string; n: number; people: number }[];
  countries: { country: string | null; n: number }[];
  devices: { device: string | null; n: number }[];
  hours: { h: number; n: number }[];
  apps: AppRow[];
};
type Ev = { id: number; app: string; type: string; path: string | null; label: string | null; visitor: string | null; country: string | null; device: string | null; ts: number };

const PALETTE = ['#c6ff3d', '#3ddcff', '#9b7bff', '#ffc53d', '#ff7b8f', '#5be3a7'];
const flag = (cc: string | null) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '🏳️');
const ago = (ts: number) => { const s = Math.round((Date.now() - ts) / 1000); return s < 60 ? `hace ${s}s` : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : `hace ${Math.round(s / 86400)} d`; };
const delta = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);
const tip = { contentStyle: { background: '#0f1522', border: '1px solid #253047', borderRadius: 10, fontSize: 12 }, cursor: { fill: 'rgba(255,255,255,.04)' } };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j as T;
}

export default function App() {
  const [days, setDays] = useState(30);
  const [s, setS] = useState<Stats | null>(null);
  const [events, setEvents] = useState<Ev[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [me, setMe] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    api<Stats>(`/api/stats?days=${days}`).then((x) => { setS(x); setErr(null); }).catch((e) => setErr(e.message));
    api<Ev[]>('/api/events?limit=40').then(setEvents).catch(() => {});
  }, [days]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  useEffect(() => { api<{ email: string }>('/api/me').then((x) => setMe(x.email)).catch(() => {}); }, []);

  const appIds = useMemo(() => [...new Set([...(s?.apps.map((a) => a.id) || []), ...(s?.daily.map((d) => d.app) || [])])], [s]);
  const color = (id: string) => PALETTE[Math.max(0, appIds.indexOf(id)) % PALETTE.length];
  const daily = useMemo(() => {
    if (!s) return [];
    const out: Record<string, Record<string, number | string>> = {};
    for (let i = s.days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }); out[d] = { d: d.slice(5), visitors: 0, ...Object.fromEntries(appIds.map((id) => [id, 0])) }; }
    s.daily.forEach((r) => { const o = out[r.d]; if (o) { o[r.app] = r.visits; o.visitors = (o.visitors as number) + r.visitors; } });
    return Object.values(out);
  }, [s, appIds]);
  const hours = useMemo(() => Array.from({ length: 24 }, (_, h) => ({ h: `${h}h`, n: s?.hours.find((x) => x.h === h)?.n || 0 })), [s]);
  const devTotal = (s?.devices || []).reduce((a, b) => a + b.n, 0) || 1;

  const toggle = async (a: AppRow) => { await api(`/api/apps/${a.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !a.enabled }) }).catch((e) => alert(e.message)); load(); };
  const saveUrl = async (a: AppRow, url: string) => { await api(`/api/apps/${a.id}`, { method: 'PATCH', body: JSON.stringify({ url }) }).catch(() => {}); load(); };

  return (
    <div className="wrap">
      <header className="top">
        <div className="brand"><span className="mark"><LayoutDashboard size={18} /></span>Mis <b>apps</b></div>
        <div className="top-r">
          <span className="live"><i />{s?.live ?? 0} ahora</span>
          <div className="seg">{[7, 30, 90].map((d) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{d} días</button>)}</div>
          <button className="icon" onClick={load} title="Actualizar"><RefreshCw size={16} /></button>
        </div>
      </header>

      {err && <div className="err">⚠️ {err}</div>}

      <section className="kpis">
        <Kpi icon={<Eye size={18} />} label="Visitas" value={s?.totals.visits} prev={s?.previous.visits} />
        <Kpi icon={<Users size={18} />} label="Personas distintas" value={s?.totals.visitors} prev={s?.previous.visitors} />
        <Kpi icon={<Trophy size={18} />} label="Partidos analizados" value={s?.totals.matches ?? 0} prev={s?.previous.matches ?? 0} />
        <Kpi icon={<AppWindow size={18} />} label="Apps activas" value={s ? s.apps.filter((a) => a.enabled).length : undefined} sub={s ? `de ${s.apps.length}` : ''} />
      </section>

      <section className="card">
        <h3><Activity size={16} />Visitas por día</h3>
        <div className="legend">{appIds.map((id) => <span key={id}><i style={{ background: color(id) }} />{s?.apps.find((a) => a.id === id)?.name || id}</span>)}</div>
        <div style={{ height: 260 }}>
          <ResponsiveContainer>
            <AreaChart data={daily}>
              <defs>{appIds.map((id) => <linearGradient key={id} id={`g-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color(id)} stopOpacity={0.45} /><stop offset="1" stopColor={color(id)} stopOpacity={0} /></linearGradient>)}</defs>
              <CartesianGrid stroke="#1a2335" vertical={false} />
              <XAxis dataKey="d" tick={{ fill: '#7d89a3', fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fill: '#7d89a3', fontSize: 11 }} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
              <Tooltip {...tip} />
              {appIds.map((id) => <Area key={id} type="monotone" dataKey={id} name={s?.apps.find((a) => a.id === id)?.name || id} stackId="1" stroke={color(id)} fill={`url(#g-${id})`} strokeWidth={2} />)}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card">
        <div className="card-h"><h3><AppWindow size={16} />Apps</h3><button className="btn" onClick={() => setAdding(true)}><Plus size={14} />Nueva app</button></div>
        <div className="apps">
          {s?.apps.map((a) => {
            const st = s.byApp.find((x) => x.app === a.id);
            return (
              <div key={a.id} className={`app ${a.enabled ? '' : 'off'}`}>
                <div className="app-h"><span className="dot" style={{ background: color(a.id) }} /><b>{a.name}</b>
                  <button className={`switch ${a.enabled ? 'on' : ''}`} onClick={() => toggle(a)} title={a.enabled ? 'Pausar app' : 'Activar app'}><i /></button></div>
                <p>{a.description || '—'}</p>
                <div className="app-stats"><span><Eye size={13} />{st?.visits ?? 0}</span><span><Users size={13} />{st?.visitors ?? 0}</span><span>{st?.last ? ago(st.last) : 'sin visitas'}</span></div>
                <div className="app-url">
                  <input defaultValue={a.url || ''} placeholder="https://…workers.dev" onBlur={(e) => e.target.value !== (a.url || '') && saveUrl(a, e.target.value)} />
                  {a.url && <a href={a.url} target="_blank" rel="noreferrer" title="Abrir"><ExternalLink size={15} /></a>}
                </div>
                {!a.enabled && <small className="paused"><Power size={12} /> En pausa: tus amigos ven una página de "vuelve en un rato"</small>}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid">
        <section className="card">
          <h3><Trophy size={16} />Partidos más vistos</h3>
          {(s?.matches.length ?? 0) === 0 && <p className="muted">Aún no hay datos.</p>}
          <div className="rank">{s?.matches.map((m, i) => (
            <div key={m.label} className="rk"><span className="n">{i + 1}</span><span className="t">{m.label}</span><div className="bar"><i style={{ width: `${(m.n / s.matches[0].n) * 100}%` }} /></div><b>{m.n}</b><small>{m.people} pers.</small></div>
          ))}</div>
        </section>
        <section className="card">
          <h3><Globe2 size={16} />Desde dónde y con qué</h3>
          <div className="countries">{s?.countries.map((c) => <div key={c.country || 'x'}><span>{flag(c.country)} {c.country || '—'}</span><b>{c.n}</b></div>)}</div>
          <div className="devices">
            {s?.devices.map((d) => <div key={d.device || 'x'}>{d.device === 'móvil' ? <Smartphone size={15} /> : <Monitor size={15} />}<span>{d.device || 'desconocido'}</span><div className="bar"><i style={{ width: `${(d.n / devTotal) * 100}%` }} /></div><b>{Math.round((d.n / devTotal) * 100)}%</b></div>)}
          </div>
          <h4>Horas con más uso</h4>
          <div style={{ height: 120 }}>
            <ResponsiveContainer><BarChart data={hours}><XAxis dataKey="h" tick={{ fill: '#7d89a3', fontSize: 10 }} axisLine={false} tickLine={false} interval={3} /><Tooltip {...tip} /><Bar dataKey="n" name="Visitas" fill="#3ddcff" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="card">
        <h3><Activity size={16} />Actividad en directo</h3>
        <div className="feed">
          {events.length === 0 && <p className="muted">Todavía no hay actividad. Abre GoalVision y vuelve aquí.</p>}
          {events.map((e) => (
            <div key={e.id} className="ev"><span className="dot" style={{ background: color(e.app) }} /><span className="when">{ago(e.ts)}</span>
              <span className="what">{e.type === 'match' ? `⚽ ${e.label}` : `Abrió ${e.path || '/'}`}</span>
              <span className="who">{flag(e.country)} {e.device === 'móvil' ? '📱' : '💻'} {e.visitor?.slice(0, 6)}</span></div>
          ))}
        </div>
      </section>
      <footer>{me && <>Conectado como {me} · </>}Datos de D1 · se actualiza cada 20 s</footer>
      {adding && <NewApp onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
    </div>
  );
}

function Kpi({ icon, label, value, prev, sub }: { icon: React.ReactNode; label: string; value?: number; prev?: number; sub?: string }) {
  const d = value != null && prev != null ? delta(value, prev) : null;
  return (
    <div className="kpi"><span className="kpi-i">{icon}</span><small>{label}</small><b>{value ?? '–'}</b>
      {d != null ? <em className={d >= 0 ? 'up' : 'down'}>{d >= 0 ? '▲' : '▼'} {Math.abs(d)}% vs periodo anterior</em> : <em>{sub}</em>}</div>
  );
}

function NewApp({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ id: '', name: '', url: '', description: '' });
  const [err, setErr] = useState('');
  const save = async () => { try { await api('/api/apps', { method: 'POST', body: JSON.stringify(f) }); onDone(); } catch (e) { setErr((e as Error).message); } };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-h"><h3>Nueva app</h3><button className="icon" onClick={onClose}><X size={16} /></button></div>
        <label>Identificador<input value={f.id} placeholder="mi-app" onChange={(e) => setF({ ...f, id: e.target.value.toLowerCase() })} /></label>
        <label>Nombre<input value={f.name} placeholder="Mi app" onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Enlace<input value={f.url} placeholder="https://mi-app.tu-cuenta.workers.dev" onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
        <label>Descripción<input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        {err && <div className="err">{err}</div>}
        <button className="btn primary" disabled={!f.id} onClick={save}>Guardar</button>
        <p className="muted small">Para que cuente visitas, la app tiene que enviar eventos a la base de datos (igual que GoalVision).</p>
      </div>
    </div>
  );
}
