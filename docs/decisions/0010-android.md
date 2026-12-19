# 0010: App Android (navegación y streaming)

- Fecha: 2026-10-04
- Estado: aceptada. Los puntos 2 y 7 fueron reemplazados por [0013](0013-android-catalogo-local.md), y el 11, por [0014](0014-android-secciones.md)

Primera versión de `apps/android`: navega, busca y reproduce la biblioteca leyendo la API en línea. No cambia la API. Room, la sincronización y las descargas quedan para M9.

## Dependencias

| Paquete | Licencia | Propósito | Alternativas consideradas |
|---|---|---|---|
| Kotlin + Jetpack Compose + Material 3 | Apache-2.0 | Base de la app (ver 0001) | — |
| Navigation Compose | Apache-2.0 | Pantallas con rutas tipadas (`@Serializable`) | Navigation 3 (más nueva, menos documentada) |
| Lifecycle ViewModel Compose | Apache-2.0 | Estado de cada pantalla que sobrevive a rotar y volver atrás | Estado en `remember` (se pierde al navegar) |
| Media3 ExoPlayer + Session | Apache-2.0 | Reproducción en segundo plano, notificación, pantalla de bloqueo, auriculares y Bluetooth | `MediaPlayer` (habría que escribir a mano el servicio, la notificación y la sesión) |
| Retrofit + kotlinx.serialization | Apache-2.0 | Cliente de la API declarado como una interfaz | Ktor client (más configuración), OkHttp a mano |
| Coil | Apache-2.0 | Portadas, con cache en memoria y en disco | Glide (no está pensado para Compose) |

No hay inyección de dependencias: `MelomanoApp` tiene la configuración y crea el cliente de la API.

## Decisiones

1. **Proyecto Gradle propio** en `apps/android`, con wrapper y version catalog, fuera de los npm workspaces. Se armó a mano, sin el template de Android Studio, para que tenga solo lo necesario.
   - AGP 9 compila Kotlin por su cuenta. El plugin `kotlin.android` se declara en la raíz solo para fijar la versión de Kotlin.
   - Las librerías actuales piden **compileSdk 37**, pero el **targetSdk queda en 36**: subirlo cambia el comportamiento en Android 17, por ejemplo con permisos nuevos para acceder a la red local. Se sube cuando se pruebe en esa versión.
   - minSdk 26 (Android 8), que habilita los íconos adaptativos y simplifica las notificaciones.
2. **Online en M8, Room en M9:** la app lee todo de la API, igual que la web. Diseñar la sincronización junto con las descargas evita guardar ahora una copia local que después habría que rehacer.
3. **Dirección del server configurable**, guardada en `SharedPreferences` y verificada con `/api/health` antes de guardarla. Si no tiene esquema, se agrega `http://`. Se permite HTTP sin TLS (`usesCleartextTraffic`), porque el server está pensado para la LAN.
   - Cambiar de server vacía la cola y vuelve a la pantalla inicial, porque los ids de otro server no significan lo mismo.
   - Se eligió `SharedPreferences` antes que DataStore porque el servicio de reproducción necesita leer la dirección de forma sincrónica y es un solo valor.
4. **El reproductor vive en un `MediaSessionService`** (`PlaybackService`), dueño de un ExoPlayer. La UI se conecta con un `MediaController` (`PlayerConnection`) solo mientras la actividad está visible, y expone el estado del player como estado de Compose.
   - **La cola es la playlist de ExoPlayer.** Cada entrada tiene como media id una clave propia (un track puede repetirse) y lleva el track como JSON en los extras de la metadata. Así la UI muestra la cola sin pedir nada al server.
   - **La URL de streaming la arma el servicio**, porque Media3 no pasa la URI del controller a la sesión.
   - Mismo comportamiento que la web (ver 0008 y 0009): tocar una canción la reproduce después de la actual sin encolar el resto de la lista; "Reproducir" reemplaza la cola; "A continuación" y "Agregar a la cola" no interrumpen. Los modos de repetición son los de Media3 (sin repetir, repetir cola, repetir canción).
   - **Diferencias con la web:** "Anterior" vuelve al principio de la canción si pasaron más de 3 segundos, igual que en la notificación. La barra de posición hace el seek al soltarla, no mientras se arrastra.
   - Un track que no se puede reproducir se salta, sin volver al principio de la cola, y la app muestra un aviso.
   - Cerrar la app desde recientes no corta la música. Si estaba en pausa, el servicio termina.
5. **La cola se guarda en dos archivos** de `filesDir`, desde un hilo aparte: `queue.json` (los tracks, que se reescriben solo cuando cambia la cola) y `position.json` (índice, posición y modo de repetición: cada 5 segundos mientras suena, al pausar, al cambiar de canción y al hacer seek).
   - Al crearse el servicio, la cola vuelve en pausa y sin preparar, para no pedir nada al server hasta que se toque play. Si el server no está disponible, no se saltea toda la cola.
   - `onPlaybackResumption` devuelve la cola guardada cuando se pide reproducir desde auriculares o Bluetooth con la cola vacía.
6. **Navegación:** tres pestañas abajo (Biblioteca, Buscar, Playlists), cada una con su propio historial. Biblioteca tiene pestañas para álbumes, artistas, canciones y géneros, cada una con su orden. Arriba de la barra inferior hay un mini reproductor que abre la pantalla de reproducción y la cola.
7. **Listados paginados hechos a mano** (`Paged`): piden de a 100 cuando el final de la lista aparece en pantalla. Se descartó Paging 3 porque, para listas que solo crecen, agregaba más conceptos que código ahorrado. Esas listas no usan keys por id, porque la paginación por offset puede repetir un item si hay un scan en el medio.
8. **Playlists en Android:** se ven, se reproducen, se crean y se les agregan canciones o álbumes enteros. "Guardar como playlist" está disponible en la cola. Renombrar, borrar, quitar y reordenar se sigue haciendo desde la web.
9. **Menús como bottom sheets:** el "⋯" de una canción, de un álbum o de una playlist abre una lista de acciones abajo, y "Agregar a playlist" abre otra. Hay una sola instancia (`OverlayHost`) para todas las pantallas.
10. **Íconos como vector drawables** copiados de Material Icons (Apache-2.0), en lugar de `material-icons-extended`, que es una dependencia grande y ya no se actualiza.
11. **Tema:** claro u oscuro según el sistema, con los colores del fondo de pantalla en Android 12+.

## Más adelante

- M9: descargas para escuchar offline (ver 0011).
- Reordenar la cola arrastrando, como en la web.
- Descubrir el server en la red (mDNS) en lugar de escribir la dirección.
