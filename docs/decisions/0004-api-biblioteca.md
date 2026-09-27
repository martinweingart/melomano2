# 0004: API de lectura de la biblioteca

- Fecha: 2026-09-26
- Estado: aceptada

## Decisiones

1. **Se listan todos los artistas**, incluidos los que solo aparecen como artista de un track (por ejemplo, en un compilado). Los álbumes y tracks de un artista son aquellos en los que participa como artista del track o como album artist.
2. **Las relaciones se navegan con filtros y paginación** (`/api/tracks?artistId=`, `?genreId=`…) y no con listas embebidas en el detalle. La excepción es el detalle de un álbum, que incluye sus tracks.
3. **El orden alfabético ignora acentos y mayúsculas**, con una columna `sort_key` (migración 002). La migración completa las filas existentes, así que no hace falta reescanear. Para eso el runner de migraciones acepta un paso en código (`up`) además del SQL.
4. **Paginación con `limit` y `offset`:** 50 elementos por defecto y 500 como máximo. `GET /api/genres` no se pagina.
5. **Scan por API asíncrono** (`POST` responde 202 y el estado se consulta con `GET /api/scan`), con un **bloqueo por archivo con PID** compartido con el CLI.
6. **La API no expone rutas de archivo.**

## Notas

- **Bloqueo en contenedores:** si el archivo de bloqueo tiene el PID del propio proceso y este no lo tomó, se considera abandonado. Pasa en contenedores, donde el server suele ser el PID 1 después de cada reinicio.
- **`ñ`:** al quitar los acentos, `ñ` se ordena como `n`. Se acepta por ahora.
