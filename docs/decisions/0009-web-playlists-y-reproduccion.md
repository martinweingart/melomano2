# 0009: Playlists, scan y reproducción en la web

- Fecha: 2026-10-03
- Estado: aceptada

Completa el cliente web de [0008](0008-cliente-web.md). No suma dependencias ni cambia la API.

## Decisiones

1. **Menú "⋯" por canción**, hecho a mano (`components/Menu.tsx`):
   - Agrupa "A continuación", "Agregar a la cola", "Agregar a playlist…" (una segunda vista del mismo menú, con "Nueva playlist…"), "Ir al álbum", "Ir al artista" y acciones propias de la lista, como "Quitar de esta playlist".
   - Se dibuja en un portal con posición fija, se abre hacia arriba si no hay lugar abajo (respetando la barra del reproductor) y se cierra con un clic afuera, Escape o al hacer scroll. Se navega con las flechas.
   - Su contenido solo se monta mientras está abierto, así las filas cerradas no crean hooks de más.
2. **Formularios en `<dialog>` nativo** (crear y editar playlists): el navegador resuelve el foco, Escape y el fondo.
3. **Reordenar arrastrando, hecho a mano** (`lib/useReorder.ts`), en playlists y en la cola:
   - Usa pointer events con captura desde una manija, así funciona con mouse y con el dedo. La manija tiene `touch-action: none` para que el navegador no haga scroll.
   - Mientras se arrastra, la fila se atenúa y una línea marca dónde va a quedar. Cerca de los bordes de la ventana la página se desplaza sola.
   - Desde el teclado, las flechas arriba y abajo sobre la manija mueven la fila.
   - Se descartó dnd-kit (una dependencia) y los botones subir/bajar (incómodos para mover lejos).
4. **Cambios optimistas solo donde hacen falta:** mover y quitar entradas de una playlist se aplican antes de que responda el server, para que la fila arrastrada no vuelva atrás mientras tanto, y se revierten si falla. El resto de los cambios espera la respuesta, guarda en la cache el detalle que devuelve el server e invalida la lista de playlists y las búsquedas.
5. **Avisos cortos** (`Toast`) para confirmar acciones que no cambian la pantalla ("Canción agregada a «Rock»") y para los errores.
6. **Scan:**
   - "Actualizar biblioteca" al pie del menú lateral. Mientras corre, la web consulta `GET /api/scan` cada 2 segundos (también si lo lanzó el CLI).
   - Al terminar, muestra el resultado y vuelve a pedir todos los datos.
   - Un scan corto puede terminar antes de la primera consulta, así que lanzarlo ya cuenta como "estaba corriendo".
7. **La cola se guarda en el navegador** (`localStorage`), como ya decía la API: cada cliente maneja la suya.
   - Se guardan los tracks completos (así la cola se muestra sin pedir nada al server), el índice y el modo de repetición, en una clave. La posición va en otra clave porque se guarda seguido: cada 5 segundos mientras suena, al pausar, al hacer seek y al cerrar la página.
   - Al recargar, la cola vuelve en pausa y en la posición guardada. Si un track ya no existe, falla al reproducirse y se salta, como cualquier archivo que no se puede leer.
8. **Modos de repetición:** sin repetir (al terminar la cola se detiene), repetir la cola o repetir la canción. Un botón en la barra los alterna.
   - Repetir la cola también hace que "Siguiente" en el último track vuelva al primero, y "Anterior" en el primero vaya al último.
   - Volver a reproducir la misma entrada se hace con un contador en el estado (`restart`), porque no cambia la clave y el `<audio>` no se recarga.
   - Un track que falla nunca hace volver al principio ni se repite, para que una cola que no se puede reproducir no quede en un bucle.
9. **Media Session:** título, artista, álbum y portada en los controles del sistema (notificación, pantalla de bloqueo, teclas multimedia). También acepta play, pausa, anterior, siguiente, seek y saltos de 10 segundos, y la posición se informa para la barra del sistema.
10. **Más acciones de playlist:**
    - "Guardar como playlist" en la cola. Si tiene más de 5000 canciones, se agregan en varios pedidos, por el límite del server.
    - "Agregar a playlist" en la página de un álbum, usando `{ albumId }`.

## Más adelante

- Reproducción continua con sugerencias (ver 0008).
- Reordenar con animación de las filas que se desplazan; por ahora solo se marca el destino.
