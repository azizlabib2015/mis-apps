import { Link, useLocation } from 'react-router-dom';
import { BarChart3, Lock, Sparkles, Target, UserRound } from 'lucide-react';
import { useUser } from '../lib/auth';

/** ¿Puede ver pronósticos y apuestas? Solo con perfil. */
export const useMember = () => !!useUser();

/** Invitación a crear perfil en lugar del contenido de apuestas. */
export function MemberGate({ title = 'Crea tu perfil para ver pronósticos', text, compact = false }: { title?: string; text?: string; compact?: boolean }) {
  const loc = useLocation();
  const next = encodeURIComponent(loc.pathname + loc.search);
  if (compact) {
    return (
      <Link to={`/perfil?nuevo=1&next=${next}`} className="gate-mini">
        <Lock size={16} /><span><b>{title}</b>{text && <small>{text}</small>}</span><em>Crear perfil</em>
      </Link>
    );
  }
  return (
    <section className="gate card">
      <div className="gate-ic"><Lock size={22} /></div>
      <h2>{title}</h2>
      <p className="muted">{text || 'Los partidos, resultados, clasificaciones y fichas son libres. Para ver probabilidades, mercados y combinadas necesitas un perfil. Es gratis y solo pide un nombre y un PIN.'}</p>
      <ul className="gate-list">
        <li><Target size={16} />Combinadas con tus filtros o pidiéndolas con tus palabras</li>
        <li><BarChart3 size={16} />Probabilidades, mercados y cuotas justas de cada partido</li>
        <li><Sparkles size={16} />Favoritos y preferencias guardados en tu perfil, en cualquier móvil</li>
      </ul>
      <div className="gate-actions">
        <Link to={`/perfil?nuevo=1&next=${next}`} className="btn-primary"><UserRound size={17} />Crear perfil</Link>
        <Link to={`/perfil?next=${next}`} className="link">Ya tengo perfil</Link>
      </div>
    </section>
  );
}
