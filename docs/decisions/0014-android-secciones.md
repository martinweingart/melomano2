# 0014: Android: modos, discos en prueba, mover y borrar

- Fecha: 2026-12-19
- Estado: aceptada. Reemplaza el punto 11 de 0010 (colores).

Lleva a la app Android lo que la web tiene desde 0012.

## Decisiones

1. **El modo (Discos o Clásica) filtra el catálogo del teléfono** (`Catalog.view`), así que también funciona sin server. Se cambia arriba de Biblioteca y se recuerda. Afecta los listados, los géneros y la búsqueda, que además incluye los discos en prueba. Las playlists, la cola y la página de un artista son las mismas en los dos modos.
   - El catálogo trae `sections`, las secciones que tienen carpeta en el server. Si no hay carpeta ni discos de clásica, no aparece el selector.
   - La página de un género conserva el modo en el que se abrió.
2. **Cada modo tiene colores fijos**, los mismos de la web. Ya no se usan los del fondo de pantalla (Android 12+), porque no permitirían distinguir los modos.
3. **Los discos en prueba** van en una fila arriba de Álbumes, en los dos modos. Se conservan o se borran desde su menú ⋯ o desde su página.
4. **Mover y borrar** están en el menú ⋯ del disco y necesitan el server. Borrar pide confirmación, saca el disco de la cola y, al sincronizar, también su descarga. Mover conserva la descarga, porque los ids no cambian.
   - Estos pedidos esperan la respuesta hasta 10 minutos en lugar de 10 segundos, porque mover entre discos distintos copia los archivos.
