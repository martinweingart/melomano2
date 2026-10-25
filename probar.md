Cosas a tener en cuenta:

- Las librerías actuales piden compileSdk 37, y AGP descargó la plataforma Android 37 a tu ~/Android/Sdk.
- Dejé el targetSdk en 36 a propósito: subirlo cambia el comportamiento en Android 17, que trae permisos nuevos para la red
  local. Está explicado en la decisión 0010.
- Paquete ar.melomano, Gradle 9.8 y AGP 9.4.1.
- La cola no se puede reordenar arrastrando como en la web; quedó anotado para más adelante.
- No hubo que tocar la API.
- La documentación está en docs/decisions/0010-android.md, en la sección Android de docs/architecture.md y en el README (cómo
  compilar e instalar, y el roadmap).

Para probar en el teléfono:

1. npm run dev (o npm start) en la PC, con el teléfono en la misma red. Si no conecta, revisá el firewall en el puerto 4747.
2. Abrí apps/android en Android Studio y corré app con el teléfono conectado, o usá ./gradlew installDebug.
3. Ingresá IP-de-la-PC:4747. Probá también una dirección incorrecta: tiene que mostrar el error.
4. Navegá las cuatro pestañas de Biblioteca, cambiá el orden y scrolleá hasta el final para que cargue más páginas.
5. Tocá una canción: tiene que sonar después de la actual. Probá "Reproducir" en un álbum y "Reproducir todo" en un artista y en un género.
6. Bloqueá el teléfono: la música sigue y los controles funcionan desde la notificación y la pantalla de bloqueo. Probá auriculares o Bluetooth si tenés.
7. En la pantalla de reproducción, probá seek, anterior/siguiente y los modos de repetición. En la cola, probá saltar, quitar y "Guardar como playlist".
8. Cerrá la app desde recientes con la música en pausa y volvé a abrirla: la cola tiene que estar en la misma canción y posición.
9. Desde el ⋯ de una canción, agregala a una playlist existente y a una nueva, y fijate que aparezca en la pestaña Playlists y en la web.
10. Si borrás o movés un archivo y hacés un scan: al reproducirlo tiene que saltar a la siguiente con un aviso.
