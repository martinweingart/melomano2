# 0008: Cliente web

- Fecha: 2026-10-02
- Estado: aceptada

## Dependencias

| Paquete | Licencia | Propósito | Alternativas consideradas |
|---|---|---|---|
| Vite + React + TypeScript | MIT | Base del cliente (ver 0001) | — |
| React Router | MIT | Rutas en el navegador | TanStack Router (menos conocido) |
| TanStack Query | MIT | Pedidos a la API: cache, scroll infinito, invalidación tras cambios (M7) | Hook propio con `fetch` (habría que escribir cache, paginación y recargas a mano) |
| Tailwind CSS | MIT | Estilos | CSS Modules (sin dependencias, pero elegimos Tailwind para iterar más rápido) |
| @fastify/static | MIT | El server sirve el build de la web | Servirla aparte (nginx, etc.): más piezas que configurar |
| concurrently | MIT | `npm run dev` levanta el server y Vite juntos | Dos terminales |

## Decisiones

1. **El server sirve la web** en el mismo puerto que la API, desde `apps/web/dist`. Las rutas que no son `/api` ni un archivo (sin extensión) devuelven `index.html`, para que funcionen los links y la recarga en `/albums/3`. Los assets tienen el hash en el nombre y se cachean para siempre, mientras que `index.html` se revalida siempre. Si la web no está compilada, el server sirve solo la API.
2. **En desarrollo, Vite** sirve la web con recarga en caliente y redirige `/api` al server (usa el puerto de `MELOMANO_PORT`, desde el mismo `.env`).
3. **Tipos compartidos sin generar código:** las respuestas de la API están definidas en `apps/server/src/api-types.ts`, un archivo sin imports que usa el server y que la web importa con `import type` (alias `@melomano/api-types`). En el bundle no entra código del server.
4. **El reproductor es un único `<audio>`**, manejado desde un contexto de React (`PlayerContext`). La cola y el índice actual viven en un reducer; el elemento de audio sigue ese estado con efectos y avisa los cambios con sus eventos (`play`, `pause`, `ended`, `error`). La cola es independiente de cualquier lista o playlist: se arma al reproducir y no la modifica.
5. **Cada entrada de la cola tiene una clave propia**, así un mismo track puede estar repetido.
   - **Hacer clic en una canción reproduce solo esa canción:** se inserta después de la actual y empieza a sonar, y el resto de la cola sigue después. El resto de la lista no se encola. "Reproducir" en un álbum, artista o género reemplaza la cola con todos sus tracks.
   - **"A continuación"** inserta después de la actual y **"Agregar a la cola"** agrega al final. Ninguna de las dos interrumpe lo que suena.
   - **Al terminar la cola, la reproducción se detiene.**
   - La barra de posición no tiene estado propio: muestra siempre la posición del `<audio>` (con sus eventos y además leyéndola cada 250 ms) y cada cambio hace el seek en el momento, también mientras se arrastra.
6. **El estado que tiene que sobrevivir a la navegación va en la URL:** el orden de los listados (`?sort=`), la pestaña de un género (`?tab=`) y la búsqueda (`/search?q=`).
7. **Scroll infinito** de 100 en 100, con `IntersectionObserver`. "Reproducir todo" en un artista o un género pide todas las páginas (de 500) antes de armar la cola.
8. **Acciones de fila en pantallas táctiles:** con mouse aparecen al pasar por encima; con pantalla táctil (`pointer: coarse`) están siempre visibles.
9. **Tema claro u oscuro según el sistema**, con variables CSS que Tailwind usa como colores (`bg-surface`, `text-muted`…).

## Pendiente (M7)

- Playlists en la web (incluidas en los resultados de búsqueda, que la API ya devuelve), lanzar un scan, guardar la cola entre recargas, Media Session (teclas multimedia y controles del sistema).
- Modos de repetición: repetir la cola o la canción.

## Más adelante

- Reproducción continua: al terminar la cola, agregar canciones sugeridas, como un cuarto modo junto a "detenerse" y los de repetición.
