import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, LogOut, Shield, Star, Trophy, User as UserIcon } from 'lucide-react';
import { login, logout, register, updateProfile, useUser } from '../lib/auth';
import { useFavs } from '../lib/favs';
import { Card } from '../components/ui';

export const AVATARS = ['⚽', '🦁', '🐺', '🦅', '🔥', '👑', '🎯', '🐐', '🚀', '💎', '🧠', '🍀'];

/** Insignia redonda con el emoji del perfil. */
export function ProfileBadge({ avatar, name, size = 34 }: { avatar?: string | null; name?: string; size?: number }) {
  const hue = [...(name || '?')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
  return <span className="pbadge" style={{ width: size, height: size, fontSize: size * 0.52, background: `radial-gradient(circle at 30% 25%, hsl(${hue} 70% 45%), hsl(${(hue + 40) % 360} 60% 20%))` }}>{avatar || (name || '?')[0].toUpperCase()}</span>;
}

export default function Profile() {
  const user = useUser();
  const favs = useFavs();
  const [mode, setMode] = useState<'login' | 'register'>(() => (new URLSearchParams(window.location.search).get('nuevo') === '1' ? 'register' : 'login'));
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [newPin, setNewPin] = useState('');
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const next = sp.get('next');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { if (mode === 'login') await login(name, pin); else await register(name, pin, avatar); setPin(''); if (next && next.startsWith('/')) nav(next); }
    catch (err) { setMsg({ ok: false, t: (err as Error).message }); }
    finally { setBusy(false); }
  };

  if (!user) return (
    <div className="page profile-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <section className="card prof-auth">
        <div className="prof-hero-ico"><UserIcon size={30} /></div>
        <h1>{mode === 'login' ? 'Entra en tu perfil' : 'Crea tu perfil'}</h1>
        {sp.get('fav') && <p className="need-login">⭐ Para guardar favoritos necesitas entrar en tu perfil (o crear uno, es un momento).</p>}
        <p className="muted">Cada persona tiene su perfil con sus jugadores, equipos y ligas favoritos. Lo verás igual en el móvil y en el ordenador.</p>
        <div className="seg">
          <button className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Entrar</button>
          <button className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>Crear perfil</button>
        </div>
        <form onSubmit={submit} className="prof-form">
          <label>Nombre<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" placeholder="Ej. Rubén" maxLength={24} required /></label>
          <label>PIN (4-8 números)<input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="••••" required /></label>
          {mode === 'register' && (
            <div className="prof-avatars"><span className="muted small">Elige tu icono</span>
              <div>{AVATARS.map((a) => <button type="button" key={a} className={a === avatar ? 'on' : ''} onClick={() => setAvatar(a)}>{a}</button>)}</div>
            </div>
          )}
          {msg && <p className={msg.ok ? 'ok-msg' : 'err-msg'}>{msg.t}</p>}
          <button className="btn-primary" disabled={busy || name.trim().length < 2 || pin.length < 4}>{busy ? '…' : mode === 'login' ? 'Entrar' : 'Crear perfil'}</button>
        </form>
      </section>
    </div>
  );

  return (
    <div className="page profile-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <section className="card prof-head">
        <ProfileBadge avatar={user.avatar} name={user.name} size={84} />
        <div>
          <h1>{user.name}</h1>
          <p className="muted">Perfil desde {new Date(user.createdAt).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</p>
          <div className="prof-stats">
            <Link to="/favoritos"><b>{favs.players.length}</b><small><Star size={12} /> Jugadores</small></Link>
            <Link to="/favoritos"><b>{favs.teams.length}</b><small><Shield size={12} /> Equipos</small></Link>
            <Link to="/favoritos"><b>{favs.leagues.length}</b><small><Trophy size={12} /> Ligas</small></Link>
          </div>
        </div>
      </section>
      <div className="grid-2">
        <Card title="Tu icono">
          <div className="prof-avatars"><div>{AVATARS.map((a) => <button key={a} className={a === user.avatar ? 'on' : ''} onClick={() => updateProfile({ avatar: a })}>{a}</button>)}</div></div>
        </Card>
        <Card title="Cambiar PIN" icon={<KeyRound size={16} />}>
          <form className="prof-form" onSubmit={async (e) => { e.preventDefault(); try { await updateProfile({ pin: newPin }); setNewPin(''); setMsg({ ok: true, t: 'PIN cambiado.' }); } catch (err) { setMsg({ ok: false, t: (err as Error).message }); } }}>
            <input value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" type="password" placeholder="Nuevo PIN" />
            {msg && <p className={msg.ok ? 'ok-msg' : 'err-msg'}>{msg.t}</p>}
            <button className="btn-primary" disabled={newPin.length < 4}>Guardar</button>
          </form>
        </Card>
      </div>
      <button className="btn-ghost prof-out" onClick={() => { setMode('login'); logout(); }}><LogOut size={16} /> Cerrar sesión</button>
      <p className="muted small">Al cerrar sesión este navegador se queda sin favoritos, para que otra persona pueda entrar con el suyo.</p>
    </div>
  );
}
