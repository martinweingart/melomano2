# 0012: Secciones, discos en prueba y borrado

- Fecha: 2026-12-19
- Estado: aceptada

La biblioteca se divide en tres secciones: el catálogo (`main`, "Discos"), la música clásica (`classical`) y los discos en prueba (`trial`). Desde la web se puede cambiar de modo entre Discos y Clásica, conservar un disco en prueba y borrar discos del server.

## Decisiones

1. **La sección la da la carpeta**, con una variable por sección: `MELOMANO_MUSIC_DIRS`, `MELOMANO_CLASSICAL_DIRS` y `MELOMANO_TRIAL_DIRS`. Se descartó usar el género, porque muchos archivos no lo tienen, y marcar cada disco a mano en la base, porque se perdería al volver a crearla.
   - Una carpeta puede estar dentro de otra: manda la más profunda y se recorre una sola vez. La misma carpeta en dos variables es un error de configuración.
   - Si cambia la configuración, el siguiente scan pasa los álbumes a su sección nueva **conservando los ids**.
2. **La sección es parte de la identidad del álbum.** Una copia en prueba de un disco que ya está en el catálogo es otro álbum, así que borrarla no toca el original.
3. **Mover un disco mueve sus archivos** y actualiza las rutas en la base, sin cambiar ids. Por eso no se pierden las playlists ni las descargas, como pasaría al moverlo a mano (ver 0002).
   - Se respeta la ruta relativa (`Prueba/Artista/Disco` pasa a `Discos/Artista/Disco`). Si la sección tiene varias carpetas, se usa la primera.
   - Se mueve la carpeta entera, con imágenes y folletos, si su audio es solo de ese disco. Si no, se mueven los archivos de a uno.
   - Entre discos distintos se copia con un nombre oculto y el original se borra recién cuando la copia está completa.
   - Nunca se reemplaza nada: si el destino existe, o el disco ya está en esa sección, da error.
4. **Borrar manda los archivos a una papelera** por 30 días: `.melomano-trash/<fecha>-<id>/` dentro de su carpeta de música, con la ruta que tenían. Está oculta, así que el scanner la ignora. El server la purga al arrancar y una vez por día.
   - Para recuperar un disco hay que mover los archivos a mano y escanear. Vuelve con ids nuevos, así que no recupera su lugar en las playlists.
5. **Mover y borrar toman el bloqueo del scan**, para que un scan nunca vea un cambio a medias. Primero se mueven los archivos y después se escribe la base. Si algo falla, los archivos vuelven a su lugar.
6. **El filtro `section` es opcional** en la API: sin él se devuelve todo, así que los clientes anteriores siguen funcionando.
7. **En la web**, el modo filtra los listados y la búsqueda (que además incluye los discos en prueba), se guarda en el navegador y cambia los colores. La página de un artista muestra todo lo suyo, de cualquier sección. Las playlists y la cola son compartidas.

## Riesgo aceptado

La API no tiene autenticación, así que cualquiera en la red puede borrar discos. La papelera limita el daño.

## Más adelante

- Lo mismo en Android, junto con el catálogo completo en el teléfono (M11 y M12).
- Navegar la música clásica por compositor, que el scanner todavía no lee.
- Ver y restaurar la papelera desde la web.
