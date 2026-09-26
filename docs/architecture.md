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
├── config.ts            # variables de entorno, validadas al iniciar
├── version.ts
├── db/
│   ├── connection.ts    # SQLite con WAL y foreign keys
│   ├── migrate.ts       # runner basado en PRAGMA user_version
│   └── migrations/      # lista ordenada; nunca editar una ya publicada
├── http/app.ts          # instancia Fastify, formato de errores, registro de módulos
└── modules/             # (a partir de M1) library, scanner, search, artwork, stream, playlists
```

Reglas:
- Cada módulo tiene como mucho `repository.ts` (SQL), `service.ts` (lógica, solo si hace falta) y `routes.ts` (HTTP).
- Las dependencias se pasan explícitamente (`createApp({ db, ... })`). No hay contenedor de inyección de dependencias.
- El SQL se escribe a mano. No se usa ORM.
- Formato de error uniforme: `{ "error": { "code": string, "message": string } }`.

## Esquema de datos (borrador para M1+)

- `artists(id, name, name_key UNIQUE, sort_name, musicbrainz_id)`
- `albums(id, title, title_key, artist_id → album artist, year, cover_hash, musicbrainz_id, UNIQUE(artist_id, title_key))`
- `tracks(id, path UNIQUE, file_size, file_mtime_ms, title, artist_id, album_id, track_number, disc_number, year, duration_ms, codec, container, bitrate, sample_rate, musicbrainz_id, last_seen_scan, created_at, updated_at)`
- `genres(id, name, name_key UNIQUE)` y `track_genres(track_id, genre_id)`
- `scans(id, started_at, finished_at, stats)`
- `playlists(id, name, description, created_at, updated_at)` (M5)
- `playlist_tracks(id, playlist_id, track_id, position, added_at)` (M5). Tiene id propio para que una canción pueda repetirse en una playlist.

**Identidad:** artistas y álbumes se identifican por MusicBrainz ID si el archivo lo trae y, si no, por nombre o título normalizado. Ver [decisions/0002-identidad-y-bajas.md](decisions/0002-identidad-y-bajas.md).

**Los IDs son estables:** el scanner actualiza las filas existentes y nunca reconstruye la biblioteca desde cero, porque Android y las playlists dependen de esos IDs.

## Scanner (M1)

1. Recorre las carpetas configuradas y filtra por extensión (mp3, flac, m4a, ogg, opus, wav).
2. Si `path + size + mtime` no cambió, no se vuelve a parsear el archivo.
3. Si el archivo es nuevo o cambió, se parsea con `music-metadata` y se hace upsert en transacciones por lotes.
4. Los tracks no vistos en el scan se eliminan, **solo si su carpeta raíz fue accesible** (protección ante discos desmontados). Sus entradas de playlist se eliminan en cascada.
5. Se limpian los álbumes, artistas y géneros que quedaron huérfanos.
6. Sin tags: el título toma el nombre del archivo y se usan "Unknown Artist" y "Unknown Album". La ruta nunca define artista ni álbum.

## Búsqueda (M3)

- Tablas FTS5 (`unicode61 remove_diacritics 2`) para artistas, álbumes y tracks, mantenidas por el scanner en la misma transacción.
- Consulta por prefijos, ranking con `bm25` y un límite de resultados por categoría.
- Los géneros usan `LIKE`.

## Artwork (M4)

- Se extrae la imagen embebida del primer track del álbum, se guarda como `DATA_DIR/artwork/<sha1>` y se sirve con `ETag` y cache inmutable.
- No se usan imágenes de la carpeta.
- Cover Art Archive y miniaturas quedan para más adelante.

## Streaming (M4)

`GET /api/stream/:trackId` sirve el archivo original con soporte de HTTP Range (necesario para seek). No hay transcodificación en el MVP.

## Testing

- Vitest.
- SQLite `:memory:` con las migraciones reales; no se hacen mocks de la DB.
- API vía `app.inject()`.
- Fixtures de audio chicos commiteados en el repo para el scanner.

## Decisiones pendientes

| Tema | Cuándo |
|---|---|
| Transcodificación, miniaturas, modo watch, detección de archivos movidos o renombrados | cuando haga falta |
| Múltiples artistas por track ("feat.") | cuando haga falta |
| Protocolo de sincronización incremental con Android | M8/M9 |
| OpenAPI y generación del cliente Kotlin, Docker, CI | cuando haga falta |
