# 0006: Streaming y artwork

- Fecha: 2026-10-02
- Estado: aceptada

## Streaming

1. **`GET /api/stream/:id` sirve el archivo original**, sin transcodificar. El `Content-Type` se elige por extensión.
2. **HTTP Range implementado a mano** (unas 20 líneas), sin dependencias. Se admite un solo rango por pedido (`a-b`, `a-` o `-n`), que es lo que piden los navegadores y ExoPlayer. Si se piden varios rangos o el header es inválido, se envía el archivo entero (200), como permite RFC 9110. Un rango fuera del archivo responde 416.
3. **Archivo inexistente:** si el track existe pero su archivo no (se borró después del último scan o el disco no está montado), responde `404 file_unavailable` para distinguirlo de un id inexistente.

## Artwork

1. **Solo el artwork embebido.** Se usa la imagen marcada como portada frontal o, si no hay, la primera. Se aceptan JPEG, PNG, WebP y GIF (detectados por sus primeros bytes). No se usan imágenes de la carpeta (ver 0001).
2. **Cada imagen distinta se guarda una vez** en `DATA_DIR/artwork/<sha1>`. El hash es el id de la portada (`coverId`), y se sirve en `GET /api/artwork/:coverId` con `ETag` y `Cache-Control: immutable`: como el contenido de un id nunca cambia, el cliente puede cachearla para siempre.
3. **La portada se guarda por track (`tracks.cover_hash`), no por álbum.** La del álbum es la del primer track (por disco y número) que tenga una, igual que su año se deriva de los tracks. Así sigue siendo correcta cuando se retaggean o se borran archivos, sin estado extra en `albums`. Un `TrackSummary` usa su propia portada o, si no tiene, la del álbum.
4. **El scanner escribe la imagen al parsear el archivo**, antes de encolar el track para la base, así los lotes de 500 no guardan imágenes en memoria. Al terminar el scan se borran las imágenes que ya no usa ningún track.
5. **Migración 004:** los tracks escaneados antes no tienen portada, así que la migración les pone `file_mtime_ms = -1` y el siguiente scan relee todos los archivos (conservan sus ids). Ese scan los cuenta como `updated`.

## Pendiente

- **Miniaturas:** se sirve la imagen original, que en algunos archivos pesa varios MB. Se agregarán cuando el cliente web lo necesite.
- **`ETag`/`If-Range` en el streaming**, para reanudar descargas sin mezclar versiones de un archivo modificado: en M9 (descargas offline).
