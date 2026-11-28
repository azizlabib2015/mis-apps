import { useWindowDimensions } from 'react-native';

const inBrowser = typeof document !== 'undefined';

/**
 * Ampliación de la interfaz en pantallas grandes de navegador (la tele): todo se agranda
 * para que se lea desde el sofá. En móvil y tablet vale 1.
 */
export const ZOOM = inBrowser && window.innerWidth >= 1200 ? Math.round((window.innerWidth / 960) * 10) / 10 : 1;
if (ZOOM !== 1) document.documentElement.style.zoom = String(ZOOM);

/** Tamaño útil de la pantalla, ya descontada la ampliación. */
export function useScreen() {
  const { width, height } = useWindowDimensions();
  return { width: width / ZOOM, height: height / ZOOM };
}
