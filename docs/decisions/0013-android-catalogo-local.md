# 0013: Android: catálogo en el teléfono y una sola UI

- Fecha: 2026-12-19
- Estado: aceptada. Reemplaza los puntos 1, 5 y 7 de 0011 y los puntos 2 y 7 de 0010.

La app guarda el catálogo completo (los datos, no la música) y todas las pantallas leen de ahí, con o sin server. Ya no hay una pestaña Descargas: sin server se ve lo mismo, con lo que no está descargado atenuado.

## Decisiones

1. **El catálogo se baja entero**, con `GET /api/catalog`. Con 20.000 canciones pesa unos 200 KB comprimido (datos sintéticos) y el server lo arma en menos de 100 ms. Se descartó la sincronización incremental: habría que registrar cada cambio y cada baja, y se ahorraría muy poco.
   - Lleva un `ETag` con el hash del contenido. Si nada cambió, el server responde `304` sin cuerpo, así que preguntar es barato. El hash no puede quedar desactualizado, como sí pasaría con un número de versión que hay que acordarse de aumentar.
   - El server lo guarda en memoria y lo vuelve a armar solo si se escribió algo en la base, también desde el CLI.
2. **En el teléfono es un archivo JSON que se carga en memoria** (`CatalogStore` y `Catalog`), no tablas de Room. Las pantallas filtran y ordenan listas, sin consultas, paginación ni estados de carga. Room sigue guardando qué se descargó.
   - Los artistas, álbumes y canciones vienen ordenados por el server. Los demás órdenes, los conteos y la búsqueda se calculan en el teléfono.
   - `Catalog.kt` no depende de Android. Se comparó con las respuestas de la API con 20.000 canciones sintéticas: da lo mismo, salvo el orden entre dos discos con igual título y año.
   - Costo aceptado: al abrir la app hay que leer el archivo, y una biblioteca grande ocupa memoria.
3. **Cuándo se sincroniza:** al abrir la app o volver a ella, cuando vuelve el server, al crear o cambiar una playlist y al navegar (como mucho cada 15 segundos). Mientras tanto se usa la copia que haya.
4. **Las descargas se actualizan con el catálogo:** si cambia, se bajan las canciones nuevas de los álbumes y playlists descargados, y se borra lo que ya no está en la biblioteca, también las canciones sueltas.
5. **Sin server** (`Availability`): se atenúa lo que no tiene nada descargado. "Reproducir", "A continuación" y "Agregar a la cola" usan solo lo descargado, y tocar una canción que no está avisa por qué no suena. Las playlists no se pueden cambiar.
6. **Biblioteca tiene el filtro "Solo descargados".** El espacio ocupado, los reintentos y borrar todas las descargas pasaron a Ajustes.
7. **Otra biblioteca:** el catálogo trae el `libraryId`. Si no es el conocido, se vacían la cola y las descargas (ver 0011).

## Límites

- La primera vez hace falta el server para bajar el catálogo, también al actualizar desde una versión anterior.
- Sin server se ven las portadas de lo descargado y las que quedaron en la cache de imágenes. Las demás muestran el ícono.
- Durante un scan el catálogo puede llegar incompleto. Se corrige en la sincronización siguiente.

## Más adelante

- M12: secciones, mover y borrar discos desde Android. El catálogo ya trae la sección de cada álbum.
