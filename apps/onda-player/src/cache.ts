import { Directory, File, Paths } from 'expo-file-system';
import type { Channel, Kind } from './types';

// Las listas descargadas se guardan en el móvil para que la app abra al instante.
// Todo va protegido con try/catch: si el almacenamiento falla, la app sigue sin caché.

type Entry = { at: number; items: Channel[] };

// En navegador (la versión de la tele) no hay sistema de archivos: se trabaja sin caché.
const available = typeof document === 'undefined';

const dir = () => new Directory(Paths.cache, 'onda-lists');
const fileOf = (listId: string, kind: Kind) => new File(dir(), `${listId}-${kind}.json`);

export async function readCache(listId: string, kind: Kind): Promise<Entry | null> {
  if (!available) return null;
  try {
    const file = fileOf(listId, kind);
    if (!file.exists) return null;
    const entry = JSON.parse(await file.text()) as Entry;
    return Array.isArray(entry?.items) && typeof entry.at === 'number' ? entry : null;
  } catch {
    return null;
  }
}

export async function writeCache(listId: string, kind: Kind, items: Channel[]): Promise<void> {
  if (!available) return;
  try {
    const folder = dir();
    if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
    const file = fileOf(listId, kind);
    if (!file.exists) file.create({ overwrite: true });
    await file.write(JSON.stringify({ at: Date.now(), items } satisfies Entry));
  } catch {
    // Sin caché: la próxima vez se descargará de nuevo.
  }
}

/** Borra las listas guardadas: las de una lista concreta, o todas. */
export function clearCache(listId?: string): void {
  if (!available) return;
  try {
    const folder = dir();
    if (!folder.exists) return;
    if (!listId) return folder.delete();
    for (const entry of folder.list()) {
      if (entry instanceof File && entry.name.startsWith(`${listId}-`)) entry.delete();
    }
  } catch {
    // Nada que borrar.
  }
}
