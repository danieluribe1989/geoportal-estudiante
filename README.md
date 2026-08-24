# Geoportal — Plataforma Territorial

Geoportal web (HTML + CSS + JS puro) conectado a Supabase/PostGIS, con:

- Listado dinámico de capas geoespaciales (puntos, líneas y polígonos).
- Buscador de barrios con resumen de servicios cercanos (alcantarillado, bomberos, policía, salud).
- Resaltado del barrio seleccionado en el mapa.
- Distancia a los servicios más cercanos al hacer clic en cualquier punto del mapa.
- Formulario de reportes ciudadanos con geolocalización automática.
- Mapa base satelital (Esri) con capa de referencia de calles/lugares.
- Sidebar colapsable y responsive (clave para uso en celular).

## Archivos

- `index.html` — estructura de la página.
- `style.css` — estilos (paleta azul corporativa).
- `app.js` — lógica de conexión a Supabase y comportamiento del mapa.

## Publicar el sitio

### Opción 1: Netlify Drop (más rápido, sin cuenta de GitHub)
1. Entra a https://app.netlify.com/drop
2. Arrastra la carpeta completa (los 3 archivos) a la página.
3. Netlify te da una URL `https://tu-sitio.netlify.app` al instante. Ya funciona con geolocalización real (HTTPS).

### Opción 2: GitHub Pages
1. Crea un repositorio nuevo en GitHub (puede ser público o privado).
2. Sube estos 3 archivos (`index.html`, `style.css`, `app.js`) a la raíz del repositorio.
3. Ve a **Settings → Pages**, en "Branch" selecciona `main` y carpeta `/root`, guarda.
4. En un par de minutos tu sitio estará disponible en `https://tu-usuario.github.io/tu-repositorio/`.

### Opción 3: Vercel
1. Sube el repositorio a GitHub (paso 1 y 2 de arriba).
2. Entra a https://vercel.com, "New Project", importa el repositorio.
3. No requiere configuración adicional (es HTML estático) — dale a "Deploy".

## Notas importantes

- La URL y la API key (`anon`) de Supabase están embebidas en `app.js`. Esto es normal para este tipo de proyecto (la key `anon` está diseñada para ser pública), pero recuerda que el acceso real a los datos lo controla la seguridad a nivel de fila (RLS) que configuraste en Supabase — no la key en sí.
- La geolocalización del formulario de reportes **solo funciona sobre HTTPS** (o `localhost`). Por eso es necesario publicarlo con alguna de las opciones de arriba; abrir el `index.html` directamente desde el explorador de archivos del celular no funcionará para esa función.
