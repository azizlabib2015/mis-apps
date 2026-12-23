# Web de NOVO (propuesta)

Web con recorrido 3D para NOVO Apartahotel & Restaurante. Vite, Tailwind y Three.js. Se despliega en **Vercel** (Root Directory: `apps/web-novo`).
Tiene sus propias dependencias: no es un workspace.

```bash
cd apps/web-novo && npm install && npm run dev
```

Datos, carta y habitaciones: al principio de `src/app.js`.

## Al aprobarla el negocio
1. `demo: false` en `src/app.js`.
2. Quitar `noindex` de `index.html` y la cabecera `X-Robots-Tag` de `vercel.json`.
3. Poner carta, alérgenos, precios, fotos, correo, redes y textos legales reales.
