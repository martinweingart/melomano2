# Melómano

Servidor self-hosted para gestionar y reproducir una biblioteca de música local, con cliente web y app Android (con reproducción offline).

> Estado: **Milestone 12**. Cliente web y app Android para navegar, buscar y reproducir la biblioteca, con cola persistente, modos de repetición y playlists. Desde las dos se separa la música clásica, se prueban discos nuevos y se borran. La app Android reproduce en segundo plano, guarda el catálogo en el teléfono y descarga canciones, álbumes y playlists para escucharlos sin conexión con el server.

## Requisitos

- Node.js 24 o superior (ver `.nvmrc`)
- npm (viene con Node)

## Primeros pasos

```sh
npm install
npm run lint      # Biome (lint + formato)
npm run typecheck
npm run dev       # server (http://localhost:4747) y web (http://localhost:5173), en modo watch
```

En desarrollo, la web se abre en **http://localhost:5173**: Vite la recarga al guardar y redirige `/api` al server. También se puede levantar cada parte por separado con `npm run dev:server` y `npm run dev:web`.

Verificar que el server responde:

```sh
curl http://localhost:4747/api/health
# {"status":"ok","version":"0.1.0","libraryId":"…"}
```

## Escanear la biblioteca

```sh
MELOMANO_MUSIC_DIRS=/ruta/a/musica npm run scan
```

Se pueden indicar varias carpetas separadas por `:`, y conviene usar rutas absolutas. El primer scan lee todos los archivos. Los siguientes solo procesan los archivos nuevos o modificados y eliminan los que ya no están. Al final se muestra un resumen:

```text
Done: 12345 files in 42.0s — 120 added, 3 updated, 2 removed, 12220 unchanged, 1 errors
```

Los archivos que no se pueden leer se informan como `warning` y no cortan el scan. Si una carpeta no existe o no se puede leer (por ejemplo, un disco desmontado), sus canciones no se eliminan de la biblioteca.

También se puede lanzar desde la API con `curl -X POST localhost:4747/api/scan`. Mientras hay un scan corriendo, cualquier otro intento (del CLI o de la API) se rechaza.

## Secciones: clásica y discos en prueba

Cada sección de la biblioteca tiene sus carpetas. Para `scan` hace falta al menos una:

```sh
MELOMANO_MUSIC_DIRS=/musica/Discos
MELOMANO_CLASSICAL_DIRS=/musica/Clasica
MELOMANO_TRIAL_DIRS=/musica/Prueba
```

Después de cambiarlas hay que reiniciar el server y escanear. Los discos que ya estaban en la biblioteca conservan sus playlists y descargas.

- **Clásica:** si está configurada, la web y la app muestran un selector Discos / Clásica.
- **En prueba:** los discos de esa carpeta aparecen arriba de Álbumes. "Conservar en…" mueve sus archivos a la carpeta elegida.
- **Borrar:** los archivos van a `.melomano-trash`, dentro de su carpeta de música, y se eliminan a los 30 días. Para recuperarlos antes, moverlos a mano y escanear.

El usuario que corre el server necesita permiso de escritura en esas carpetas. Conviene mover los discos desde la web o la app: movidos a mano, salen de las playlists.

## API

La referencia completa está en [docs/api.md](docs/api.md). Para probarla a mano con el server en marcha:

```sh
curl localhost:4747/api/scan                      # estado del último scan
curl 'localhost:4747/api/artists?limit=5'
curl 'localhost:4747/api/albums?sort=year'
curl localhost:4747/api/albums/1                  # álbum con sus tracks
curl 'localhost:4747/api/tracks?artistId=1'
curl localhost:4747/api/genres
curl 'localhost:4747/api/search?q=pink+flo'       # búsqueda global por prefijos
curl -I localhost:4747/api/stream/1               # headers del archivo del track 1
curl -H 'Range: bytes=0-99' localhost:4747/api/stream/1 -o /dev/null -w '%{http_code}\n'   # 206
```

Para escuchar un track, abrir `http://localhost:4747/api/stream/1` en el navegador (se puede adelantar y retroceder). La portada de un álbum se ve en `http://localhost:4747/api/artwork/<coverId>`, con el `coverId` que trae `/api/albums`.

Playlists:

```sh
curl -X POST localhost:4747/api/playlists -H 'content-type: application/json' -d '{"name":"Viaje"}'
curl -X POST localhost:4747/api/playlists/1/items -H 'content-type: application/json' -d '{"albumId":1}'
curl -X POST localhost:4747/api/playlists/1/items -H 'content-type: application/json' -d '{"trackIds":[5,9],"position":0}'
curl -X PATCH localhost:4747/api/playlists/1/items/1 -H 'content-type: application/json' -d '{"position":3}'
curl -X DELETE localhost:4747/api/playlists/1/items/2
curl localhost:4747/api/playlists/1
```

Al actualizar desde M2, el server aplica la migración de búsqueda al arrancar e indexa la biblioteca existente. Al actualizar desde M3, el siguiente scan relee todos los archivos para extraer las portadas (los tracks conservan sus ids). Las portadas se guardan en `MELOMANO_DATA_DIR/artwork`.

Para producción:

```sh
npm run build                        # compila la web (apps/web/dist) y el server
npm start                            # API y web en http://localhost:4747
node apps/server/dist/cli.js scan   # desde apps/server si se usa un DATA_DIR relativo
```

En producción, el server sirve la web en el mismo puerto que la API. Si la web no está compilada, solo sirve la API.

### Iniciar con el sistema (systemd)

En Linux con systemd (Ubuntu, Debian, Arch…), [`deploy/melomano.service`](deploy/melomano.service) arranca el server con la máquina y lo reinicia si se cae. Después de compilar con `npm run build` y crear el `.env`:

```sh
which node                                             # ruta de Node para ExecStart
sudo cp deploy/melomano.service /etc/systemd/system/
sudo nano /etc/systemd/system/melomano.service          # usuario, ruta del repo y de Node
sudo systemctl daemon-reload
sudo systemctl enable --now melomano                   # arranca ahora y en cada inicio
systemctl status melomano
journalctl -u melomano -f                              # logs
```

- El servicio no escanea solo: el scan se lanza desde la web o con `node dist/cli.js scan` en `apps/server`.
- Para actualizar: `git pull`, `npm install && npm run build` y `sudo systemctl restart melomano`.
- Si hay firewall, abrir el puerto para el teléfono (con ufw: `sudo ufw allow 4747/tcp`).

## App Android

Requiere Android 8 o superior en el teléfono y, para compilarla, JDK 17 y el Android SDK (alcanza con el que instala Android Studio).

**Con Android Studio:** abrir la carpeta `apps/android`, esperar a que sincronice Gradle y correr la configuración `app` con el teléfono conectado.

**Desde la terminal:**

```sh
cd apps/android
./gradlew assembleDebug    # genera app/build/outputs/apk/debug/app-debug.apk
./gradlew installDebug     # instala en el teléfono conectado por USB (adb)
```

Si no se usa Android Studio, Gradle busca el SDK en `ANDROID_HOME` o en `apps/android/local.properties` (`sdk.dir=/ruta/al/Android/Sdk`).

Al abrir la app por primera vez, hay que ingresar la dirección del server en la red, con el puerto: por ejemplo `192.168.0.10:4747`. El server tiene que escuchar en todas las interfaces (`MELOMANO_HOST=0.0.0.0`, el valor por defecto) y el teléfono tiene que estar en la misma red. La dirección se puede cambiar desde el ícono de ajustes.

**Descargas:** desde el menú ⋯ de una canción, un álbum o una playlist. Sin el server, la app se usa igual: lo que no está descargado aparece atenuado. En Biblioteca, "Solo descargados" muestra únicamente lo que está en el teléfono, y en Ajustes se ve el espacio que ocupa. La primera vez hace falta el server para bajar el catálogo. Las descargas son de la biblioteca del server: se mantienen si cambia su dirección, pero al conectarse a otro server se borran (la app lo pregunta antes).

## Configuración

Se configura con variables de entorno. Opcionalmente se pueden poner en un archivo `.env` en la raíz del repo (copiar `.env.example`).

| Variable | Default | Descripción |
|---|---|---|
| `MELOMANO_HOST` | `0.0.0.0` | Interfaz donde escucha el server |
| `MELOMANO_PORT` | `4747` | Puerto HTTP |
| `MELOMANO_DATA_DIR` | `./data` | Base de datos y archivos derivados. Una ruta relativa se resuelve desde `apps/server` |
| `MELOMANO_MUSIC_DIRS` | (vacío) | Carpetas de música separadas por `:`. Es la sección Discos |
| `MELOMANO_CLASSICAL_DIRS` | (vacío) | Carpetas de música clásica |
| `MELOMANO_TRIAL_DIRS` | (vacío) | Carpetas de discos en prueba |
| `MELOMANO_LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` |

## Estructura

```text
apps/server/     API, scanner y base de datos (Node.js + TypeScript + SQLite)
apps/web/        cliente web (Vite + React + TanStack Query + Tailwind)
apps/android/    app Android (Kotlin + Compose + Media3), proyecto Gradle aparte
deploy/          servicio de systemd para iniciar el server con el sistema
docs/            arquitectura y registro de decisiones
```

## Roadmap

- [x] M0: esqueleto del proyecto
- [x] M1: esquema de biblioteca y scanner (CLI)
- [x] M2: API de lectura de la biblioteca
- [x] M3: búsqueda (SQLite FTS5)
- [x] M4: streaming y artwork
- [x] M5: playlists
- [x] M6: cliente web (navegación, búsqueda, reproductor y cola)
- [x] M7: cliente web (playlists, scan, cola persistente, modos de repetición, Media Session)
- [x] M8: Android (navegación, búsqueda, reproducción en segundo plano, cola persistente, playlists)
- [x] M9: Android offline (descargas de canciones, álbumes y playlists)
- [x] M10: server y web: secciones (clásica y discos en prueba), mover y borrar discos
- [x] M11: Android: catálogo completo en el teléfono y una sola UI con y sin conexión
- [x] M12: Android: secciones, mover y borrar discos

Ver [docs/architecture.md](docs/architecture.md).

## Licencia

[MIT](LICENSE)
