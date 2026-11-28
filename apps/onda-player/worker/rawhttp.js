// Cliente HTTP/1.1 mínimo sobre TCP (cloudflare:sockets).
// Hace falta porque fetch() desde un Worker no puede pedir a una dirección IP, y muchos proveedores
// IPTV redirigen cada canal a un servidor identificado solo por su IP (p. ej. http://1.2.3.4:8080/...).
import { connect } from 'cloudflare:sockets';

const enc = new TextEncoder();
const dec = new TextDecoder();

function indexOf(buf, seq) {
  outer: for (let i = 0; i <= buf.length - seq.length; i++) {
    for (let j = 0; j < seq.length; j++) if (buf[i + j] !== seq[j]) continue outer;
    return i;
  }
  return -1;
}
const concat = (a, b) => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};
const CRLF2 = enc.encode('\r\n\r\n');

/** Decodifica un cuerpo "Transfer-Encoding: chunked". */
function dechunk(source) {
  let buf = new Uint8Array(0);
  let need = -1; // bytes pendientes del trozo actual (-1: leyendo la cabecera del trozo)
  let done = false;
  return source.pipeThrough(
    new TransformStream({
      transform(chunk, ctrl) {
        if (done) return;
        buf = concat(buf, chunk);
        for (;;) {
          if (need < 0) {
            const nl = indexOf(buf, [13, 10]);
            if (nl < 0) return;
            const size = parseInt(dec.decode(buf.subarray(0, nl)).split(';')[0].trim(), 16);
            buf = buf.subarray(nl + 2);
            if (!size) {
              done = true;
              return ctrl.terminate();
            }
            need = size;
          }
          if (buf.length < need + 2) return;
          ctrl.enqueue(buf.slice(0, need));
          buf = buf.subarray(need + 2);
          need = -1;
        }
      },
    })
  );
}

/** Corta el cuerpo al llegar a Content-Length. */
function limit(source, length) {
  let left = length;
  return source.pipeThrough(
    new TransformStream({
      transform(chunk, ctrl) {
        if (left <= 0) return;
        const part = chunk.length > left ? chunk.subarray(0, left) : chunk;
        left -= part.length;
        ctrl.enqueue(part);
        if (left <= 0) ctrl.terminate();
      },
    })
  );
}

/** GET por TCP a un servidor http. Devuelve un Response normal (sin seguir redirecciones). */
export async function rawFetch(target, { method = 'GET', headers = {} } = {}) {
  if (target.protocol !== 'http:') throw new Error('Solo se admite http para servidores con dirección IP');
  const port = Number(target.port) || 80;
  const socket = connect({ hostname: target.hostname, port });
  const lines = [
    `${method} ${target.pathname}${target.search} HTTP/1.1`,
    `Host: ${target.host}`,
    'Connection: close',
    'Accept-Encoding: identity',
    ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
  ];
  const writer = socket.writable.getWriter();
  await writer.write(enc.encode(`${lines.join('\r\n')}\r\n\r\n`));
  writer.releaseLock();

  // Leer hasta el final de las cabeceras.
  const reader = socket.readable.getReader();
  let head = new Uint8Array(0);
  let end = -1;
  while (end < 0) {
    const { value, done } = await reader.read();
    if (done) throw new Error('El servidor cerró la conexión sin responder');
    head = concat(head, value);
    end = indexOf(head, CRLF2);
    if (head.length > 64 * 1024) throw new Error('Cabeceras demasiado largas');
  }
  const [statusLine, ...headerLines] = dec.decode(head.subarray(0, end)).split('\r\n');
  const status = Number(statusLine.split(' ')[1]) || 502;
  const out = new Headers();
  for (const line of headerLines) {
    const i = line.indexOf(':');
    if (i > 0) out.append(line.slice(0, i).trim(), line.slice(i + 1).trim());
  }

  // El resto de lo leído más lo que siga llegando forma el cuerpo.
  const rest = head.slice(end + 4);
  let body = new ReadableStream({
    start(ctrl) {
      if (rest.length) ctrl.enqueue(rest);
    },
    async pull(ctrl) {
      const { value, done } = await reader.read();
      if (done) ctrl.close();
      else ctrl.enqueue(value);
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });
  if (/chunked/i.test(out.get('Transfer-Encoding') || '')) {
    body = dechunk(body);
    out.delete('Transfer-Encoding');
  } else if (out.get('Content-Length')) {
    body = limit(body, Number(out.get('Content-Length')));
  }
  const noBody = method === 'HEAD' || status === 204 || status === 304 || (status >= 300 && status < 400);
  if (noBody) body.cancel().catch(() => {});
  return new Response(noBody ? null : body, { status, headers: out });
}
