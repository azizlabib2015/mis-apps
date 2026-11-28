import * as ScreenOrientation from 'expo-screen-orientation';
import { Platform } from 'react-native';

/**
 * Pantalla completa. En el navegador usa la del propio navegador; en móvil y tablet
 * gira la pantalla a horizontal (el reproductor ocupa entonces toda la pantalla).
 */
export async function setFullscreen(on: boolean): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (on) await document.documentElement.requestFullscreen?.();
      else if (document.fullscreenElement) await document.exitFullscreen?.();
      return;
    }
    if (on) {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    } else {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
      await ScreenOrientation.unlockAsync();
    }
  } catch {
    // Si el dispositivo no lo permite, el usuario puede girar la pantalla a mano.
  }
}

export const isWebFullscreen = () => Platform.OS === 'web' && !!document.fullscreenElement;
