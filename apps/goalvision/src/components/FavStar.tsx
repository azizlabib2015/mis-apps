import { Star } from 'lucide-react';

/** Botón de favorito (estrella). */
export default function FavStar({ on, onClick, label = 'Favorito' }: { on: boolean; onClick: () => void; label?: string }) {
  return (
    <button className={`fav-star ${on ? 'on' : ''}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }} title={on ? `Quitar de favoritos` : `Añadir a favoritos`} aria-pressed={on}>
      <Star size={16} fill={on ? 'currentColor' : 'none'} />{label && <span>{on ? 'En favoritos' : label}</span>}
    </button>
  );
}
