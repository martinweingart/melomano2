# Melómano

Servidor self-hosted para gestionar y reproducir una biblioteca de música local, con cliente web y app Android (con reproducción offline).

> Estado: **Milestone 0**, el esqueleto del proyecto. Todavía no hay scanner, API de biblioteca, web ni Android.

## Requisitos

- Node.js 24 o superior (ver `.nvmrc`)
- npm (viene con Node)

## Primeros pasos

```sh
npm install
npm test          # tests del server
npm run lint      # Biome (lint + formato)
npm run typecheck
npm run dev       # server en modo watch en http://localhost:4747
```

Verificar que el server responde:

```sh
curl http://localhost:4747/api/health
# {"status":"ok","version":"0.1.0"}
```

Para producción:

```sh
npm run build
npm start
```

## Configuración

Se configura con variables de entorno. Opcionalmente se pueden poner en un archivo `.env` en la raíz del repo (copiar `.env.example`).

| Variable | Default | Descripción |
|---|---|---|
| `MELOMANO_HOST` | `0.0.0.0` | Interfaz donde escucha el server |
| `MELOMANO_PORT` | `4747` | Puerto HTTP |
| `MELOMANO_DATA_DIR` | `./data` | Base de datos y archivos derivados. Una ruta relativa se resuelve desde `apps/server` |
| `MELOMANO_LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` |

## Estructura

```text
apps/server/     API, scanner y base de datos (Node.js + TypeScript + SQLite)
docs/            arquitectura y registro de decisiones
```

`apps/web` y `apps/android` se crean en sus milestones.

## Roadmap

- [x] M0: esqueleto del proyecto
- [ ] M1: esquema de biblioteca y scanner (CLI)
- [ ] M2: API de lectura de la biblioteca
- [ ] M3: búsqueda (SQLite FTS5)
- [ ] M4: streaming y artwork
- [ ] M5: playlists
- [ ] M6–M7: cliente web (navegación, reproductor y cola)
- [ ] M8: Android (navegación y streaming)
- [ ] M9: Android offline

Ver [docs/architecture.md](docs/architecture.md).

## Licencia

[MIT](LICENSE)
