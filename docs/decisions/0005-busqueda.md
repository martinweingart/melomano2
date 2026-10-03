# 0005: Búsqueda

- Fecha: 2026-10-02
- Estado: aceptada

## Decisiones

1. **SQLite FTS5**, sin motores externos. Una tabla por categoría: `artists_fts(name)`, `albums_fts(title, artist)`, `tracks_fts(title, artist, album)` y `genres_fts(name)`.
2. **Tablas contentless** (`content=''`, `contentless_delete=1`): solo relacionan palabras con ids, y los datos se leen de las tablas de la biblioteca.
3. **Se mantienen con triggers** en la misma transacción que cada escritura. El scanner no sabe que existen y no hay forma de olvidarse de actualizarlas. La migración 003 indexa las filas existentes, así que no hace falta reescanear.
4. **Tokenizer `unicode61 remove_diacritics 2`:** se ignoran mayúsculas y acentos ("bjork" encuentra "Björk"), igual que en el orden alfabético.
5. **Cada palabra se busca como prefijo y tienen que aparecer todas:** `pink flo` → `"pink"* "flo"*`. La entrada se separa en palabras igual que lo hace el tokenizer y cada una va entre comillas, así que la sintaxis de FTS5 (`OR`, `NEAR`, `columna:`) nunca se interpreta. Un índice de prefijos de 2 y 3 caracteres acelera las búsquedas cortas.
6. **Cada categoría se busca solo por su nombre** (cambio del 2026-10-03, ver abajo). Los empates de `bm25` se ordenan alfabéticamente.
7. **`GET /api/search` devuelve los mejores N resultados de cada categoría** (10 por defecto, 50 como máximo), sin paginación ni totales. Se agregarán cuando un cliente los necesite.

## Cambio: búsqueda solo por nombre (2026-10-03)

Al principio, álbumes y tracks también se buscaban por artista (y álbum), para que "floyd money" encontrara el track. Probándolo en la web, buscar una palabra del nombre de un álbum devolvía todas sus canciones, y lo esperado es ver las canciones que tienen esa palabra en el título.

- Las consultas de álbumes y tracks aplican el filtro de columna `{title} : (...)`. Las columnas de artista y álbum siguen en el índice (no hubo que migrar), por si más adelante se quiere una búsqueda combinada.
- **Playlists** (migración 006): `playlists_fts(name)`, con el mismo tipo de índice y triggers. `GET /api/search` devuelve también `playlists`.

## Notas

- **Apóstrofos:** "Don't" se indexa como "don" + "t", así que "dont" no lo encuentra. Se acepta por ahora.
- **Rendimiento:** con 50.000 tracks sintéticos, una búsqueda tarda entre 1 y 35 ms (el peor caso es un prefijo de una letra) y la migración, unos 250 ms.
