# API de Melómano

API REST en JSON bajo `/api`. No tiene autenticación: está pensada para usarse dentro de la LAN. Las demás rutas (sin `/api`) son del cliente web, si está compilado.

Los tipos de las respuestas están en [`apps/server/src/api-types.ts`](../apps/server/src/api-types.ts).

## Convenciones

- **IDs:** enteros y estables. Un track conserva su id aunque se modifiquen sus tags.
- **Fechas:** epoch en milisegundos. **Duraciones:** en milisegundos (`durationMs`).
- **Campos ausentes:** si un tag no existe, el campo vale `null`.
- **Rutas de archivo:** no se exponen nunca.
- **Errores:**

  ```json
  { "error": { "code": "not_found", "message": "Album 99 not found" } }
  ```

  | HTTP | `code` | Cuándo |
  |---|---|---|
  | 400 | `bad_request` | Parámetro inválido (id no numérico, `limit` > 500, `sort` desconocido…) |
  | 404 | `not_found` | Entidad o ruta inexistente |
  | 404 | `file_unavailable` | El track existe, pero su archivo no está en el disco |
  | 416 | `range_not_satisfiable` | El header `Range` pide bytes fuera del archivo |
  | 409 | `scan_in_progress` | Hay un scan corriendo (desde la API o el CLI), o se está moviendo o borrando un álbum |
  | 409 | `no_music_dirs` | No hay ninguna carpeta de música configurada |
  | 409 | `section_not_configured` | No hay una carpeta para la sección de destino |
  | 409 | `album_exists` | El álbum ya está en la sección de destino |
  | 409 | `destination_exists` | Ya hay un archivo o carpeta con ese nombre en el destino |
  | 409 | `files_unavailable` | Faltan archivos del álbum o no se puede leer su carpeta |
  | 409 | `not_writable` | El server no puede escribir en la carpeta de música |
  | 409 | `disk_full` | No hay espacio en el destino |
  | 500 | `internal_error` | Error inesperado (el detalle queda en el log del server) |

### Listados paginados

Aceptan `limit` (1–500, por defecto 50), `offset` (por defecto 0) y `sort`. Si no se indica `sort`, se usa el primer valor de la lista de cada endpoint.

```json
{ "items": [ ... ], "total": 1234, "limit": 50, "offset": 0 }
```

El orden alfabético ignora mayúsculas y acentos ("Ángel" va junto a "Angel"). Para los artistas se usa el sort name del tag si existe ("Floyd, Pink").

### Secciones

Cada álbum está en una sección, según su carpeta: `main` (el catálogo), `classical` o `trial` (en prueba). Los listados, los géneros y la búsqueda aceptan `section`, con una o varias separadas por comas (`section=main,trial`). Si se omite, se incluyen todas.

`GET /api/sections`:

```json
{ "items": [ { "id": "main", "configured": true, "albumCount": 320 },
             { "id": "classical", "configured": true, "albumCount": 85 },
             { "id": "trial", "configured": false, "albumCount": 0 } ] }
```

### Objetos

```jsonc
// ArtistSummary
{ "id": 4, "name": "Pink Floyd", "albumCount": 3, "trackCount": 31 }

// AlbumSummary: year es el menor año de sus tracks
{ "id": 3, "title": "The Dark Side of the Moon", "section": "main", "artist": { "id": 4, "name": "Pink Floyd" },
  "year": 1973, "trackCount": 10, "durationMs": 2580000,
  "coverId": "e28afddcac9ee8a7b2f3b19d8c7c3f83df37cbf6" }

// TrackSummary
{ "id": 5, "title": "Money", "artist": { "id": 4, "name": "Pink Floyd" },
  "album": { "id": 3, "title": "The Dark Side of the Moon" },
  "discNumber": 1, "trackNumber": 6, "year": 1973, "durationMs": 382000,
  "coverId": "e28afddcac9ee8a7b2f3b19d8c7c3f83df37cbf6" }
```

`coverId` identifica la portada (ver [Artwork](#artwork)) o vale `null` si no hay. La de un álbum es la del primer track que tenga una. La de un track es la suya o, si no tiene, la del álbum.

**Relación artista–álbum–track:** los álbumes y tracks de un artista son aquellos en los que participa como artista del track **o** como album artist. Por ejemplo, "Various Artists" tiene los álbumes y tracks de sus compilados, y un artista que aparece en un compilado lo tiene entre sus álbumes.

## Endpoints

### `GET /api/health`

```json
{ "status": "ok", "version": "0.1.0", "libraryId": "3f2a9c0e5b7d4e1f8a6b2c4d9e0f1a2b" }
```

`libraryId` identifica la base de datos de la biblioteca: se genera al crearla y no cambia. Los ids de artistas, álbumes y tracks solo valen dentro de una misma biblioteca, así que Android lo usa para saber si sus descargas son de ese server (aunque haya cambiado la dirección).

### Artistas

`GET /api/artists`: página de `ArtistSummary`.

| Parámetro | Valores |
|---|---|
| `sort` | `name` (por defecto), `recent` (último agregado primero) |
| `genreId` | artistas con algún track de ese género |

`GET /api/artists/:id`: `ArtistSummary` + `sortName`, `musicbrainzId` y `albums` (todos sus álbumes como `AlbumSummary`, ordenados por año).

### Álbumes

`GET /api/albums`: página de `AlbumSummary`.

| Parámetro | Valores |
|---|---|
| `sort` | `title` (por defecto), `artist` (artista y año), `year`, `recent` |
| `artistId` | álbumes del artista |
| `genreId` | álbumes con algún track de ese género |

`GET /api/albums/:id`: `AlbumSummary` + `musicbrainzId` y `tracks` (todos, como `TrackSummary`, ordenados por disco y número).

`POST /api/albums/:id/move` con `{ "section": "main" | "classical" }`: mueve los archivos del álbum a la carpeta de esa sección y devuelve el álbum. Conserva los ids del álbum y de sus tracks.

`DELETE /api/albums/:id`: borra el álbum y responde `204`. Sus tracks salen de las playlists y sus archivos quedan 30 días en la papelera del server.

Ver [decisions/0012](decisions/0012-secciones-prueba-y-borrado.md).

### Tracks

`GET /api/tracks`: página de `TrackSummary`. Los filtros se pueden combinar.

| Parámetro | Valores |
|---|---|
| `sort` | `artist` (artista, álbum, disco y número; por defecto), `title`, `album`, `recent` |
| `artistId` | tracks del artista |
| `albumId` | tracks del álbum |
| `genreId` | tracks del género |

`GET /api/tracks/:id`: `TrackSummary` más estos campos:

```json
{ "albumArtist": { "id": 4, "name": "Pink Floyd" },
  "genres": [ { "id": 2, "name": "Rock" } ],
  "codec": "FLAC", "container": "FLAC", "bitrate": 921000, "sampleRate": 44100,
  "fileSize": 44012345, "musicbrainzId": null, "createdAt": 1790453326623, "updatedAt": 1790453326623 }
```

### Géneros

`GET /api/genres`: todos los géneros con al menos un track, en orden alfabético. No se pagina.

```json
{ "items": [ { "id": 3, "name": "Folk", "trackCount": 12 } ] }
```

`GET /api/genres/:id`:

```json
{ "id": 2, "name": "Rock", "artistCount": 40, "albumCount": 85, "trackCount": 912 }
```

Los artistas, álbumes y tracks de un género se obtienen con el filtro `genreId` de cada listado.

### Búsqueda

`GET /api/search?q=pink+floyd`: busca en artistas, álbumes, tracks, géneros y playlists a la vez.

| Parámetro | Valores |
|---|---|
| `q` | texto a buscar (obligatorio, hasta 200 caracteres) |
| `limit` | resultados por categoría (1–50, por defecto 10) |

```json
{ "artists": [ ArtistSummary ], "albums": [ AlbumSummary ],
  "tracks": [ TrackSummary ], "genres": [ { "id": 2, "name": "Rock", "trackCount": 912 } ],
  "playlists": [ PlaylistSummary ] }
```

- Ignora mayúsculas y acentos, y cada palabra se busca como prefijo: `pink flo` encuentra "Pink Floyd".
- Tienen que aparecer todas las palabras, y cada categoría se busca solo por su nombre: `moon` encuentra el álbum "The Dark Side of the Moon", pero no sus canciones.
- Los resultados se ordenan por relevancia. Un texto sin letras ni números devuelve las listas vacías.

### Catálogo

`GET /api/catalog`: la biblioteca entera, para los clientes que guardan una copia (Android). No trae lo que se puede calcular, como los conteos.

```jsonc
{ "libraryId": "3f2a…",
  "sections": ["main", "classical"],                           // las que tienen carpeta
  "artists": [ { "id": 4, "name": "Pink Floyd" } ],            // por nombre
  "albums": [ { "id": 3, "title": "…", "section": "main", "artistId": 4, "year": 1973, "coverId": null } ],  // por título
  "tracks": [ { "id": 5, "title": "Money", "artistId": 4, "albumId": 3, "discNumber": 1, "trackNumber": 6,
                "year": 1973, "durationMs": 382000, "coverId": null, "addedAt": 1790453326623,
                "genreIds": [2] } ],                            // por artista, álbum, disco y número
  "genres": [ { "id": 2, "name": "Rock" } ],                    // por nombre
  "playlists": [ { "id": 1, "name": "Viaje", "description": null,
                   "items": [ { "id": 7, "trackId": 5 } ] } ] } // por nombre; items en orden
```

- El `coverId` de un track es solo el suyo: si vale `null`, se usa el del álbum.
- Envía un `ETag`. Con `If-None-Match` responde `304` si nada cambió. Se comprime con gzip si el cliente lo acepta.

### Streaming

`GET /api/stream/:id`: el archivo original del track, sin transcodificar. Sirve directamente como `src` de un `<audio>` o como URL de ExoPlayer.

- Admite `Range` (un solo rango, por ejemplo `bytes=1000-`), necesario para hacer seek: responde `206` con `Content-Range`. Sin `Range` responde `200` con el archivo entero. Siempre envía `Accept-Ranges: bytes` y `Content-Length`.
- `Content-Type` según la extensión: `audio/mpeg`, `audio/flac`, `audio/mp4`, `audio/aac`, `audio/ogg` o `audio/wav`.
- `404 not_found` si el track no existe y `404 file_unavailable` si existe pero su archivo no está.

### Artwork

`GET /api/artwork/:coverId`: la imagen embebida original (JPEG, PNG, WebP o GIF), con `ETag` y `Cache-Control: public, max-age=31536000, immutable`. El `coverId` es el hash del contenido, así que una portada nueva siempre tiene otro id. Responde `304` si el `If-None-Match` coincide.

### Playlists

Los nombres no tienen que ser únicos. La cola de reproducción la maneja cada cliente: reproducir una playlist no la modifica.

```jsonc
// PlaylistSummary: coverId es la portada del primer track que tenga una
{ "id": 1, "name": "Viaje", "description": null, "trackCount": 12, "durationMs": 2940000,
  "coverId": "e28afddcac9ee8a7b2f3b19d8c7c3f83df37cbf6",
  "createdAt": 1790951074327, "updatedAt": 1790951080112 }

// PlaylistDetail: PlaylistSummary + items, en orden
{ ..., "items": [ { "id": 7, "addedAt": 1790951080112, "track": TrackSummary } ] }
```

El `id` de un item identifica la **entrada**, no el track: un mismo track puede estar varias veces en una playlist.

| Método y ruta | Body | Respuesta |
|---|---|---|
| `GET /api/playlists` | | `{ "items": [PlaylistSummary] }`, en orden alfabético, sin paginar |
| `POST /api/playlists` | `{ "name", "description"? }` | `201` + PlaylistDetail |
| `GET /api/playlists/:id` | | PlaylistDetail |
| `PUT /api/playlists/:id` | `{ "name", "description"? }` | PlaylistDetail. Reemplaza ambos campos: omitir `description` la borra |
| `DELETE /api/playlists/:id` | | `204` |
| `POST /api/playlists/:id/items` | `{ "trackIds": [..] }` o `{ "albumId" }`, y `"position"?` | PlaylistDetail |
| `PATCH /api/playlists/:id/items/:itemId` | `{ "position" }` | PlaylistDetail |
| `DELETE /api/playlists/:id/items/:itemId` | | PlaylistDetail |

- `name`: hasta 200 caracteres y no puede quedar vacío. Se quitan los espacios de los extremos. Una `description` vacía se guarda como `null` (hasta 2000 caracteres).
- **Agregar:** `trackIds` (1–5000, se respeta el orden y se admiten repetidos) o `albumId` (todos sus tracks en orden de disco y número), pero no ambos. Si algún track o el álbum no existe, responde `404` y no agrega nada.
- **`position`** es el índice (desde 0) donde queda el primer track agregado, o donde termina el item movido. Si falta o supera el largo, va al final.
- Si el scanner elimina un track porque su archivo ya no está, también desaparece de las playlists.

### Scan

`POST /api/scan`: lanza un scan en segundo plano y responde `202 { "status": "started" }`, o `409` (ver la tabla de errores). El bloqueo es compartido con `npm run scan`: nunca corren dos scans a la vez.

`GET /api/scan`: indica si hay un scan corriendo y el resultado del último.

```json
{ "running": false,
  "lastScan": { "id": 12, "status": "completed", "startedAt": 1790456359307, "finishedAt": 1790456359312,
                "stats": { "files": 8, "added": 0, "updated": 0, "unchanged": 7, "removed": 0,
                           "errors": 1, "durationMs": 5 } } }
```

`status` puede ser `running`, `completed` o `failed`. Un scan interrumpido (por ejemplo, porque se cortó el proceso) queda como `failed` cuando arranca el siguiente. `lastScan` es `null` si nunca se escaneó.
