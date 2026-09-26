# 0001: Stack tecnológico y decisiones iniciales

- Fecha: 2026-09-26
- Estado: aceptada

## Decisiones

| Área | Elección | Licencia | Alternativas consideradas |
|---|---|---|---|
| Runtime | Node.js ≥ 24 (LTS) | MIT | Bun, Deno |
| Lenguaje | TypeScript, ESM | Apache-2.0 | — |
| Monorepo | npm workspaces | Artistic-2.0 | pnpm (no hacía falta sumar otra herramienta), Turborepo, Nx |
| HTTP | Fastify | MIT | Express, Hono |
| SQLite | better-sqlite3 | MIT | `node:sqlite` (todavía inestable; buen reemplazo futuro) |
| Acceso a datos | SQL escrito a mano, migraciones en TS con `PRAGMA user_version` | — | Drizzle, Kysely, Prisma (manejan mal FTS5) |
| Metadata (M1) | music-metadata | MIT | ffprobe, TagLib, jsmediatags |
| Tests | Vitest | MIT | Jest |
| Lint/formato | Biome | MIT | ESLint + Prettier |
| Web (M6) | Vite + React + TypeScript | MIT | Svelte |
| Android (M8) | Kotlin, Compose, Media3, Room | Apache-2.0 | — |

## Alcance del producto

- **Un solo usuario.** No hay tabla de usuarios; las playlists son globales.
- **Sin autenticación** en el MVP: se asume uso dentro de la LAN. Antes de exponer el server fuera de la LAN habrá que agregar un token.
- **Licencia MIT.**
- **Artwork:** solo el embebido en los archivos. No se usan `cover.jpg`/`folder.jpg`.

## Notas

- npm ≥ 12 bloquea los scripts de instalación. `better-sqlite3` y `esbuild` traen binarios precompilados, así que sus scripts quedan denegados en `allowScripts` del `package.json` raíz.
- Las migraciones son módulos TS (en lugar de `.sql`) para no tener que copiar archivos en el build.
