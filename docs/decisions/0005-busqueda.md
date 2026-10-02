# 0005: Búsqueda

- Fecha: 2026-10-02
- Estado: aceptada

## Decisiones

1. **SQLite FTS5**, sin motores externos. Una tabla por categoría: `artists_fts(name)`, `albums_fts(title, artist)`, `tracks_fts(title, artist, album)` y `genres_fts(name)`.
2. **Tablas contentless** (`content=''`, `contentless_delete=1`): solo relacionan palabras con ids, y los datos se leen de las tablas de la biblioteca.
3. **Se mantienen con triggers** en la misma transacción que cada escritura. El scanner no sabe que existen y no hay forma de olvidarse de actualizarlas. La migración 003 indexa las filas existentes, así que no hace falta reescanear.
4. **Tokenizer `unicode61 remove_diacritics 2`:** se ignoran mayúsculas y acentos ("bjork" encuentra "Björk"), igual que en el orden alfabético.
5. **Cada palabra se busca como prefijo y tienen que aparecer todas:** `pink flo` → `"pink"* "flo"*`. La entrada se separa en palabras igual que lo hace el tokenizer y cada una va entre comillas, así que la sintaxis de FTS5 (`OR`, `NEAR`, `columna:`) nunca se interpreta. Un índice de prefijos de 2 y 3 caracteres acelera las búsquedas cortas.
6. **Álbumes y tracks también se indexan por artista (y álbum)**, para que "floyd money" encuentre el track. El ranking `bm25` pondera más el nombre propio de la entidad (título 10, artista 4, álbum 2). Los empates se ordenan alfabéticamente.
7. **`GET /api/search` devuelve los mejores N resultados de cada categoría** (10 por defecto, 50 como máximo), sin paginación ni totales. Se agregarán cuando un cliente los necesite.

## Notas

- **Apóstrofos:** "Don't" se indexa como "don" + "t", así que "dont" no lo encuentra. Se acepta por ahora.
- **Rendimiento:** con 50.000 tracks sintéticos, una búsqueda tarda entre 1 y 35 ms (el peor caso es un prefijo de una letra) y la migración, unos 250 ms.
