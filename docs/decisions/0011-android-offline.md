# 0011: Android offline (descargas)

- Fecha: 2026-10-25
- Estado: aceptada. Los puntos 1, 5 y 7 fueron reemplazados por [0013](0013-android-catalogo-local.md)

La app Android descarga canciones, álbumes y playlists para escucharlos sin el server. Con server, todo se sigue navegando en línea como en M8 (ver 0010). Sin server, la pestaña Descargas muestra y reproduce lo descargado.

## Dependencias

| Paquete | Licencia | Propósito | Alternativas consideradas |
|---|---|---|---|
| Room 2.8 (+ KSP) | Apache-2.0 | Metadata de lo descargado | Un archivo JSON como la cola (sin consultas ni cambios parciales); Room 3 (paquete nuevo, menos documentado) |
| Media3 `DownloadManager`, `DownloadService` y `SimpleCache` (ya incluidos en `media3-exoplayer`) | Apache-2.0 | Descargar los archivos y reproducirlos desde el teléfono | WorkManager guardando archivos sueltos (habría que escribir a mano los reintentos, el progreso, la notificación y la elección entre archivo local y streaming) |

## Decisiones

1. **Solo se guarda lo descargado**, no un espejo de la biblioteca. Así no hace falta un protocolo de sincronización ni tocar todas las pantallas: la copia local es chica y la API casi no cambia.
2. **Room guarda lo que pidió el usuario**, en `offline.db`:
   - `collections(kind, id, title, subtitle, coverId, addedAt)`: una canción, un álbum o una playlist descargados, con el id del server.
   - `collection_tracks(kind, collectionId, position, trackId)`: sus tracks en orden. Una playlist puede tener un track dos veces.
   - `tracks`: la metadata de cada track (los campos de `TrackSummary`), una sola vez.

   Un track y su archivo se borran cuando ya no los tiene ninguna colección: quitar un álbum no borra una canción que también está en una playlist descargada. Room exporta el esquema a `app/schemas` para comparar futuras migraciones.
3. **Media3 guarda los archivos:** hay una descarga por track, con el id del track como id y como clave de cache. El reproductor usa un `CacheDataSource` sobre esa cache: si el track está descargado lo lee del teléfono y, si no, hace streaming. Así "preferir el archivo local" no necesita lógica propia. El streaming no escribe en la cache, que solo tiene descargas.
   - La clave de cache es el id del track, no la URL, así las descargas siguen valiendo si cambia la dirección del server.
   - Al arrancar, y con "Reintentar", se concilian Room y Media3: se vuelve a pedir lo que falló o no terminó (con la dirección actual) y se borran las descargas que no tiene ninguna colección. Esto también arregla lo que pueda dejar un cierre inesperado entre las dos bases.
   - `DownloadsService` mantiene viva la app con una notificación de progreso. No tiene scheduler: si se corta la red, la descarga sigue cuando vuelve la red con la app abierta, o la próxima vez que se abre la app.
   - Las portadas de lo descargado se guardan en `filesDir/covers/<coverId>`. La UI y la notificación las usan antes que la URL del server.
4. **Identidad de la biblioteca:** `/api/health` devuelve un `libraryId` aleatorio que se genera al crear la base del server (migración 007). Los ids solo valen dentro de una base, así que:
   - Si el mismo server cambia de dirección, las descargas se mantienen.
   - Conectarse a un server con otra biblioteca borra las descargas, después de confirmarlo.
   - Si al abrir la app el server de siempre tiene otra biblioteca (porque se volvió a crear la base), se vacían la cola y las descargas y se muestra un aviso.
5. **Actualización con el server:** un álbum o una playlist descargados se actualizan con lo que devuelve el server al abrir su pantalla y al arrancar la app (`refresh`): se descargan las canciones nuevas y se borran las quitadas. Si el server responde 404, la descarga se elimina. Las canciones descargadas sueltas no se revisan.
6. **Estado de la conexión** (`ServerStatus`): un interceptor del cliente HTTP compartido (API, portadas) marca el server como disponible con cualquier respuesta y como no disponible con un error de conexión. Los pedidos cancelados y los que van a otra dirección no cuentan. También se vuelve a comprobar cuando Android avisa un cambio de red. Sin server, la app pregunta por `/api/health` cada 5 segundos, y cuando responde, las pantallas que habían fallado se recargan solas y se retoman las descargas que fallaron.
   - Conectar con el server tiene un límite de 3 segundos (API, portadas, streaming y descargas). En la LAN alcanza de sobra, y sin server las pantallas fallan enseguida en lugar de quedar esperando 10 segundos.
7. **UI:**
   - Hay una cuarta pestaña, **Descargas**, con playlists, álbumes y canciones sueltas, el espacio que ocupan, "Reproducir todo" (solo lo que terminó de bajar) y el progreso con "Reintentar". Sus pantallas leen de Room, así que funcionan sin server.
   - Si al abrir la app el server no responde en 3 segundos, o si deja de responder mientras se usa, la app pasa a esa pestaña (si hay descargas), salvo que estén abiertas la pantalla de reproducción o la cola. Abajo aparece la franja "Sin conexión con el server", con "Reintentar".
   - Los menús ⋯ de una canción, un álbum y una playlist tienen "Descargar" o "Quitar descarga". Las filas de canciones muestran si están descargadas, si se están bajando o si fallaron. Un álbum o una playlist descargados muestran cuántas canciones terminaron.
   - Sin server, las canciones que no están descargadas fallan y se saltean, igual que un archivo que falta (ver 0010).

## Más adelante

- Pedir el permiso de notificaciones (Android 13+) para que se vea el progreso fuera de la app. Sin ese permiso, las descargas igual siguen.
- Elegir descargar solo con Wi-Fi, y un scheduler para seguir sin abrir la app.
- Detectar que cambió el archivo de un track descargado (mismo id, otro contenido).
- Descargar un artista o un género entero.
