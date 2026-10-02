# 0007: Playlists

- Fecha: 2026-10-02
- Estado: aceptada

## Decisiones

1. **Cada entrada tiene id propio** (`playlist_tracks.id`), así un track puede repetirse. Por eso quitar y mover se hace por id de entrada (`/api/playlists/:id/items/:itemId`) y no por `trackId`, como proponía el borrador inicial.
2. **Posición explícita, renumerada 0..n-1 en cada cambio.** Insertar, mover o quitar reescribe las posiciones de toda la playlist en una transacción. Es O(n), pero con 5.000 entradas tarda unos 35 ms, y el código es más simple que con huecos o posiciones fraccionarias.
3. **Las posiciones que se piden fuera de rango van al final**, en vez de dar error. Así "agregar al final" y "mover al final" no necesitan saber el largo de la playlist.
4. **Un solo endpoint para agregar**, con `trackIds` (en el orden dado) o `albumId` (sus tracks en orden de disco y número), y una `position` opcional. Si falta algún track, no se agrega ninguno.
5. **Las operaciones sobre entradas devuelven la playlist completa**, así el cliente no tiene que volver a pedirla.
6. **Si el scanner elimina un track, sus entradas se borran** (`ON DELETE CASCADE`). No hay referencias colgadas, pero un archivo renombrado o movido sale de las playlists, porque el scanner lo trata como una baja y un alta (ver 0002). Los tracks de carpetas que no se pudieron leer, como un disco desmontado, no se eliminan, así que ese caso no afecta a las playlists.
7. **La cola de reproducción no es parte del server:** la arma cada cliente a partir de la playlist, que no cambia por el orden en que se reproduce.
8. **Sin paginación:** la lista de playlists y el detalle con sus entradas se devuelven completos, como los géneros.

## Pendiente

- Conservar las entradas de un archivo renombrado o movido, cuando se detecten los movimientos (ver la tabla de decisiones pendientes en la arquitectura).
