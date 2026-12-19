# Arquitectura de Melómano

Este documento describe la arquitectura objetivo. Lo que ya está implementado se indica en el [README](../README.md). Las decisiones de stack están en [decisions/0001-stack.md](decisions/0001-stack.md).

## Visión general

```text
Archivos de música ──► Melómano Server (Node + SQLite) ──► REST API ──┬─► Web (React)
                                                                      └─► Android (Media3 + Room + descargas)
```

- El server es un **monolito modular** y la **fuente de verdad** de la biblioteca.
- La base de datos es un único archivo SQLite dentro de `MELOMANO_DATA_DIR`.
- Android mantiene una copia local de la metadata y los archivos descargados para funcionar offline.

## Server

```text
apps/server/src/
├── main.ts              # arranque HTTP
├── cli.ts               # comandos: scan
├── config.ts            # variables de entorno, validadas al iniciar
├── version.ts
├── api-types.ts         # formas de las respuestas de la API; sin imports (la web lo importa)
├── db/
│   ├── connection.ts    # SQLite con WAL y foreign keys
│   ├── migrate.ts       # runner basado en PRAGMA user_version
│   └── migrations/      # lista ordenada; nunca editar una ya publicada
├── http/
│   ├── app.ts           # instancia Fastify, formato de errores, registro de módulos
│   ├── errors.ts        # HttpError, notFound
│   ├── schemas.ts       # JSON Schemas comunes (id, paginación)
│   └── web.ts           # sirve el build de la web (apps/web/dist)
└── modules/
    ├── library/         # normalize.ts (claves), repository.ts (escrituras), queries.ts (lecturas), routes.ts,
    │                    # roots.ts (carpetas y secciones), service.ts (mover y borrar álbumes), files.ts (archivos y papelera)
    ├── scanner/         # walk.ts, metadata.ts, scanner.ts (orquestación), lock.ts, routes.ts
    ├── catalog/         # queries.ts, routes.ts (la biblioteca entera, con ETag, para Android)
    ├── search/          # queries.ts (FTS5), routes.ts
    ├── artwork/         # store.ts (archivos de portadas), routes.ts
    ├── stream/          # routes.ts (archivo con HTTP Range)
    └── playlists/       # repository.ts, routes.ts
```

Reglas:
- Cada módulo tiene como mucho `repository.ts` (SQL), `service.ts` (lógica, solo si hace falta) y `routes.ts` (HTTP).
- Las dependencias se pasan explícitamente (`createApp({ db, ... })`). No hay contenedor de inyección de dependencias.
- El SQL se escribe a mano. No se usa ORM.
- Formato de error uniforme: `{ "error": { "code": string, "message": string } }`.

## Esquema de datos

Implementado en las migraciones `001_library` a `008_sections`:

- `artists(id, name, name_key, sort_name, musicbrainz_id)`
- `albums(id, title, title_key, artist_id → album artist, section, musicbrainz_id)`: `section` es `main`, `classical` o `trial`, según la carpeta, y es parte de su identidad (ver [decisions/0012-secciones-prueba-y-borrado.md](decisions/0012-secciones-prueba-y-borrado.md))
- `tracks(id, path UNIQUE, file_size, file_mtime_ms, title, artist_id, album_id, track_number, disc_number, year, duration_ms, codec, container, bitrate, sample_rate, musicbrainz_id, cover_hash, last_seen_scan, created_at, updated_at)`
- `genres(id, name, name_key UNIQUE)` y `track_genres(track_id, genre_id)`
- `scans(id, started_at, finished_at, status, stats JSON)`
- `playlists(id, name, description, created_at, updated_at)`
- `playlist_tracks(id, playlist_id, track_id, position, added_at)`: tiene id propio para que un track pueda repetirse. `position` va de 0 a n-1. Borrar una playlist o un track borra sus entradas.
- `meta(key, value)`: por ahora solo `library_id`, un id aleatorio de la base que devuelve `/api/health`. Android lo usa para saber si sus descargas son de ese server (ver [decisions/0011-android-offline.md](decisions/0011-android-offline.md)).

Artistas, álbumes y tracks tienen además `sort_key`: el nombre (o el sort name del tag) en minúsculas y sin acentos, para ordenar alfabéticamente, ya que SQLite compara bytes. Lo completa el scanner.

Los índices de búsqueda `artists_fts`, `albums_fts`, `tracks_fts`, `genres_fts` y `playlists_fts` son tablas FTS5 que mantienen los triggers (ver Búsqueda).

Las fechas son epoch en milisegundos. El año y la portada de un álbum no se guardan: se derivan de sus tracks. La unicidad de artistas y álbumes (estos, dentro de su sección) usa índices parciales: el MBID es único si existe y, entre las filas sin MBID, la clave normalizada es única.


**Identidad:** artistas y álbumes se identifican por MusicBrainz ID si el archivo lo trae y, si no, por nombre o título normalizado. Ver [decisions/0002-identidad-y-bajas.md](decisions/0002-identidad-y-bajas.md).

**Los IDs son estables:** el scanner actualiza las filas existentes y nunca reconstruye la biblioteca desde cero, porque Android y las playlists dependen de esos IDs.

## Scanner

Se ejecuta con `npm run scan` (o `node dist/cli.js scan`). Ver [decisions/0003-scanner.md](decisions/0003-scanner.md).

1. Recorre las carpetas de cada sección (`MELOMANO_MUSIC_DIRS`, `MELOMANO_CLASSICAL_DIRS` y `MELOMANO_TRIAL_DIRS`) filtrando por extensión (mp3, flac, m4a, mp4, aac, ogg, oga, opus, wav). Ignora archivos y carpetas ocultos y no sigue enlaces simbólicos.
2. Si `path + size + mtime` no cambió, no se vuelve a parsear el archivo; solo se marca como visto.
3. Si el archivo es nuevo o cambió, se parsea con `music-metadata` (4 archivos en paralelo) y se escribe en transacciones de 500. Un track modificado conserva su id.
4. Los tracks no vistos se eliminan, **salvo los que están bajo una carpeta que no se pudo leer** (raíz inexistente, disco desmontado, permisos). Los tracks de una carpeta quitada de la configuración sí se eliminan.
5. Se limpian los álbumes, artistas y géneros que quedaron huérfanos.
6. Cada ejecución queda registrada en `scans` con su estado y estadísticas.

**Bloqueo:** el CLI y la API (también al mover o borrar un álbum) comparten `DATA_DIR/scan.lock`, un archivo con el PID del proceso que está escaneando. Si ese proceso ya no existe, el bloqueo se considera abandonado y se reemplaza. Además, el borrado solo elimina tracks vistos por scans anteriores al actual, nunca por uno más nuevo.

## API

Ver [api.md](api.md). Notas de implementación:

- **Paginación en dos pasos:** una consulta liviana ordena y elige los ids de la página, y otra calcula las columnas (conteos, año, duración) solo para esos ids. Con 50.000 tracks sintéticos, todos los endpoints responden en menos de 25 ms.
- **Validación:** con JSON Schema, lo que trae Fastify, sin dependencias extra.
- **Relaciones:** las listas grandes se navegan con filtros (`?artistId=`, `?genreId=`) en lugar de embeberse en el detalle. La excepción es el detalle de un álbum, que trae sus tracks.

## Búsqueda

Ver [decisions/0005-busqueda.md](decisions/0005-busqueda.md).

- Una tabla FTS5 contentless (`unicode61 remove_diacritics 2`) por categoría: artistas, álbumes, tracks, géneros y playlists. Cada categoría se busca solo por su propio nombre.
- Se mantienen con triggers sobre las tablas de la biblioteca, en la misma transacción que cada escritura.
- Cada palabra se busca como prefijo y tienen que aparecer todas. El ranking usa `bm25`, con un límite de resultados por categoría.
- Con 50.000 tracks sintéticos, una búsqueda tarda menos de 35 ms.

## Artwork

Ver [decisions/0006-streaming-y-artwork.md](decisions/0006-streaming-y-artwork.md).

- Al parsear un archivo, el scanner guarda su portada embebida en `DATA_DIR/artwork/<sha1>` (una vez por imagen distinta) y anota el hash en `tracks.cover_hash`. Al terminar, borra las imágenes que ya no usa ningún track.
- La portada de un álbum es la del primer track que tenga una.
- Se sirve con `ETag` y cache inmutable, porque el id es el hash del contenido.
- No se usan imágenes de la carpeta. Cover Art Archive y miniaturas quedan para más adelante.

## Playlists

Ver [decisions/0007-playlists.md](decisions/0007-playlists.md). Cada cambio (agregar, mover, quitar) renumera las posiciones de la playlist en una transacción y devuelve la playlist completa. La cola de reproducción es del cliente.

## Streaming

`GET /api/stream/:id` sirve el archivo original con soporte de HTTP Range (necesario para seek), implementado sin dependencias. No hay transcodificación en el MVP.

## Web

Ver [decisions/0008-cliente-web.md](decisions/0008-cliente-web.md) y [decisions/0009-web-playlists-y-reproduccion.md](decisions/0009-web-playlists-y-reproduccion.md).

```text
apps/web/src/
├── main.tsx             # rutas, QueryClient, ToastProvider y PlayerProvider
├── index.css            # Tailwind y colores del tema (claro/oscuro según el sistema)
├── api/                 # client.ts (fetch, errores, URLs) y hooks de TanStack Query:
│                        # queries.ts (biblioteca), albums.ts (mover y borrar), playlists.ts, scan.ts
├── player/              # PlayerContext.tsx (<audio>), queue.ts (reducer de la cola),
│                        # storage.ts (localStorage), mediaSession.ts, PlayerBar.tsx
├── components/          # Layout, TrackList, TrackMenu, Menu, PlaylistDialog, Toast, ScanButton…
├── pages/               # una por ruta: álbumes, artistas, canciones, géneros, playlists, búsqueda, cola
└── lib/                 # formato, parámetros de la URL, debounce, useReorder (arrastrar), mode.tsx (Discos o Clásica)
```

- En producción, el server sirve el build en el mismo puerto que la API, con fallback a `index.html` para las rutas del cliente. En desarrollo la sirve Vite, que redirige `/api` al server.
- Los tipos de las respuestas vienen de `apps/server/src/api-types.ts` (solo `import type`).
- **Reproductor:** un único `<audio>` que sigue el estado de un reducer (cola, índice actual, reproduciendo o no, modo de repetición). La cola tiene claves propias, así un track puede repetirse, y es independiente de las playlists. Se guarda en `localStorage`, por navegador.
- **Cambios:** las mutaciones guardan en la cache la respuesta del server e invalidan los listados afectados. Mover o quitar entradas de una playlist se aplica antes de que responda el server, y se revierte si falla.
- El orden de los listados, la pestaña de un género y la búsqueda van en la URL.

## Android

Ver [decisions/0010-android.md](decisions/0010-android.md) , [decisions/0011-android-offline.md](decisions/0011-android-offline.md) , [decisions/0013-android-catalogo-local.md](decisions/0013-android-catalogo-local.md) y [decisions/0014-android-secciones.md](decisions/0014-android-secciones.md). Es un proyecto Gradle propio, fuera de los npm workspaces.

```text
apps/android/app/src/main/kotlin/ar/melomano/
├── MelomanoApp.kt       # Application: configuración, cliente de la API, catálogo y descargas
├── MainActivity.kt      # Compose; conecta el reproductor mientras está visible
├── data/                # Catalog.kt (la biblioteca en memoria: listados, órdenes, búsqueda), CatalogStore.kt (archivo y
│                        # sincronización), ModeSetting.kt (Discos o Clásica), Models.kt, MelomanoApi.kt (Retrofit), Server.kt (dirección, URLs, errores)
├── offline/             # OfflineDb.kt (Room), Downloads.kt (colecciones, DownloadManager, cache, portadas),
│                        # DownloadsService.kt (servicio en primer plano mientras descarga)
├── player/              # PlaybackService.kt (MediaSessionService + ExoPlayer), PlayerConnection.kt (MediaController),
│                        # TrackItems.kt (track ↔ MediaItem), QueueStore.kt (cola guardada)
└── ui/                  # App.kt (pestañas, NavHost), Navigation.kt (rutas, acciones compartidas), Availability.kt (qué se puede reproducir),
    │                    # AlbumActions.kt (mover y borrar discos)
    ├── components/      # filas, portadas, estados, bottom sheets y diálogos
    └── library/ detail/ search/ playlists/ player/ settings/   # pantallas
```

- **Reproducción:** `PlaybackService` es dueño del ExoPlayer y de la `MediaSession`, así Media3 resuelve la notificación, la pantalla de bloqueo, los auriculares y el Bluetooth. La cola es la playlist del player, y cada entrada lleva su track como JSON en los extras.
- **Cola guardada:** dos archivos en `filesDir` (los tracks y la posición). Al iniciar, la cola vuelve en pausa.
- **Datos:** las pantallas leen siempre del catálogo guardado en el teléfono, que se sincroniza con `GET /api/catalog`. Sin server se ve lo mismo, con lo no descargado atenuado. Room guarda qué se descargó (canciones, álbumes y playlists, con sus tracks).
- **Descargas:** los archivos los guarda el `DownloadManager` de Media3, uno por track, con el id del track como clave de cache. El reproductor lee de esa cache con `CacheDataSource`: un track descargado suena desde el teléfono y uno sin descargar, por streaming.

## Testing

El proyecto no tiene tests automáticos. Cada milestone se verifica a mano y el procedimiento se documenta en el README.

## Decisiones pendientes

| Tema | Cuándo |
|---|---|
| Transcodificación, miniaturas, modo watch, detección de archivos movidos o renombrados | cuando haga falta |
| Múltiples artistas por track ("feat.") | cuando haga falta |
| OpenAPI y generación del cliente Kotlin, Docker, CI | cuando haga falta |
