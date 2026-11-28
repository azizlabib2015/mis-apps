// Peticiones de red con respaldo para la versión de navegador (tele y web publicada).
//
// En el móvil se usa fetch tal cual. En un navegador hay dos obstáculos:
//  - Muchos proveedores rechazan las peticiones hechas desde una página web (CORS).
//  - Si la app se sirve por https (la versión publicada en Cloudflare), el navegador bloquea
//    cualquier petición a un proveedor http.
// En esos casos la petición pasa por la pasarela de Onda (/proxy/...): el servidor de tu Mac
// (tv/server.mjs) o el Worker de Cloudflare (worker/index.js).

const inBrowser = typeof document !== 'undefined';

/** Dirección equivalente a través de la pasarela de Onda. */
// El formato conserva la ruta original (/proxy/http/servidor:8080/ruta) para que las direcciones
// relativas de una emisión (sus fragmentos de vídeo) sigan resolviéndose bien.
export function proxied(url: string): string {
  const u = new URL(url);
  return `/proxy/${u.protocol.replace(':', '')}/${u.host}${u.pathname}${u.search}`;
}

/** Una página https no puede pedir nada por http: hay que ir siempre por la pasarela. */
export const mustProxy = (url: string) => inBrowser && location.protocol === 'https:' && /^http:/i.test(url);

export async function request(url: string, init?: RequestInit): Promise<Response> {
  if (!inBrowser) return fetch(url, init);
  if (mustProxy(url)) return fetch(proxied(url), init);
  try {
    return await fetch(url, init);
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    return fetch(proxied(url), init);
  }
}

/** Dirección utilizable en una imagen (logos y carátulas), pasando por la pasarela si hace falta. */
export const viewable = (url: string) => (mustProxy(url) ? proxied(url) : url);
