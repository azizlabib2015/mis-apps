// Paleta de la app. Para cambiar los colores basta con tocar este archivo.
// Tema claro: fondos blancos y grises muy suaves, un solo color de acento y sombras ligeras.
export const colors = {
  bg: '#F5F6F8',
  surface: '#FFFFFF',
  surfaceHi: '#EEF0F4',
  border: '#E2E5EB',
  text: '#101828',
  textDim: '#667085',
  /** Color principal: botones, selección, enlaces. */
  accent: '#3451F5',
  accentSoft: 'rgba(52,81,245,0.09)',
  /** Texto e iconos colocados encima del color principal. */
  onAccent: '#FFFFFF',
  onAccentDim: 'rgba(255,255,255,0.78)',
  danger: '#E5484D',
  gold: '#E0A106',
  goldSoft: 'rgba(224,161,6,0.12)',
  /** Fondo de los logos de canal: oscuro, porque casi todos están hechos para verse sobre negro. */
  logoBg: '#1D2433',
  logoText: '#C9D1E0',
  /** Panel lateral que se abre sobre el vídeo. */
  panel: 'rgba(255,255,255,0.96)',
};

export const radius = { sm: 10, md: 14, lg: 18, pill: 999 };

/** Sombra suave para las tarjetas. */
export const shadow = {
  shadowColor: '#101828',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
} as const;
