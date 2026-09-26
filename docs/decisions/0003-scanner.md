# 0003: Comportamiento del scanner

- Fecha: 2026-09-26
- Estado: aceptada

## Tags

- **Artista del track:** tag `artist`. Si el archivo trae varios valores, se unen con ", ". Una combinación como "A feat. B" o "A, B" se guarda como **un solo artista**. Los MBID de artista solo se usan si el tag trae exactamente uno.
- **Album artist:** tag `albumartist`. Si falta y el archivo tiene la marca de compilado, se usa "Various Artists". Si falta y no la tiene, se usa el artista del track.
  - **Limitación aceptada:** un compilado sin album artist ni marca de compilado se parte en un álbum por artista. Se arregla tagueando los archivos.
- **Tags faltantes:** el título toma el nombre del archivo sin extensión y se usan "Unknown Artist" y "Unknown Album".
- **Géneros:** se separan solo por `;`. El separador `/` no se usa, porque aparece dentro de nombres de género.
- **Duración:** se calcula exacta aunque haya que leer el archivo entero (por ejemplo, un MP3 VBR sin cabecera).

## Archivos

- Se ignoran los archivos y carpetas ocultos (`.algo`) y no se siguen los enlaces simbólicos.
- Un archivo que no se puede parsear, o que no contiene audio reconocible, cuenta como error y no corta el scan. Si ya estaba en la biblioteca, se conservan sus datos anteriores y se reintenta en el próximo scan.
- Nunca se eliminan tracks que estén bajo una carpeta que no se pudo leer.

## Ejecución

- En el M1 el scan solo se dispara con el CLI (`npm run scan`); el server no escanea al arrancar.
- El `POST /api/scan` y el bloqueo de scans simultáneos quedan para el M2.

## Testing

- No se agregan tests automáticos; el usuario no los quiere. Cada milestone se verifica a mano.
