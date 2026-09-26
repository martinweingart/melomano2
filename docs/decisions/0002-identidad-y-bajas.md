# 0002: Identidad de entidades y archivos eliminados

- Fecha: 2026-09-26
- Estado: aceptada

## Identidad de artistas y álbumes

- **Artista:** si el archivo trae MusicBrainz ID (MBID), ese es el identificador. Si no, se usa el nombre normalizado (`name_key`: NFC, minúsculas, espacios colapsados y recortados). Así "Pink Floyd" y "pink floyd " son el mismo artista.
- **Álbum:** MBID del release si existe. Si no, se usa album artist + título normalizado (`title_key`).
- **Consecuencia aceptada:** dos artistas distintos con el mismo nombre y sin MBID se fusionan. Es poco frecuente en una biblioteca personal y se resuelve tagueando con MBID.

## Archivos de audio eliminados

- Si un archivo desaparece del disco, su track se elimina y **sus entradas de playlist también** (`ON DELETE CASCADE`).
- **Protección:** el scanner solo elimina tracks de una carpeta raíz que fue accesible durante el scan. Si una carpeta configurada no existe o no se puede leer (por ejemplo, un disco desmontado), sus tracks no se tocan.
- No se detectan archivos movidos o renombrados: cuentan como una baja más un alta, con un id nuevo. Queda pendiente para cuando haga falta.
