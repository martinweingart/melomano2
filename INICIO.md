# Proyecto: Melómano

Quiero desarrollar un proyecto llamado **Melómano**, un sistema self-hosted para gestionar y reproducir una biblioteca de música local.

El proyecto debe desarrollarse **incrementalmente**, priorizando simplicidad, mantenibilidad y una arquitectura que permita agregar funcionalidades posteriormente sin tener que rehacer el sistema.

## Objetivo general

Melómano tendrá:

1. Un servidor que analiza una o más carpetas del disco donde existen archivos de música.
2. El servidor extrae los metadatos de los archivos y construye una biblioteca musical.
3. El servidor expone una API utilizada por:

   * una aplicación web
   * una aplicación Android
4. La aplicación permite:

   * buscar artistas, álbumes y canciones
   * navegar por la biblioteca
   * navegar por géneros musicales
   * reproducir música
   * crear y administrar playlists
   * descargar música para reproducción offline en Android
5. En una etapa posterior se agregarán:

   * radios
   * artistas relacionados
   * recomendaciones
   * enriquecimiento de metadata mediante servicios externos

## Filosofía del proyecto

Quiero que Melómano sea:

* self-hosted
* software libre/open source siempre que sea posible
* gratuito
* sin servicios pagos obligatorios
* sin dependencia de servicios cloud para funcionar
* capaz de funcionar dentro de una red local
* capaz de reproducir contenido offline en Android
* simple de instalar
* simple de mantener
* simple de entender para otro desarrollador

No quiero implementar características complejas antes de que sean necesarias.

No quiero construir un sistema de recomendaciones basado en IA o machine learning en las primeras etapas.

No quiero analizar el audio para obtener características musicales.

Las radios y recomendaciones se implementarán más adelante utilizando información externa sobre relaciones entre artistas y géneros.

## Alcance inicial

El MVP debe concentrarse exclusivamente en:

* escaneo de biblioteca
* metadata
* búsqueda
* navegación
* reproducción
* playlists
* reproducción offline en Android

Las radios y recomendaciones quedan explícitamente fuera del MVP.

---

# Principios de desarrollo

## Desarrollo incremental

NO intentes implementar todo el proyecto de una vez.

El proyecto debe desarrollarse mediante milestones pequeños y funcionales.

Cada milestone debe:

1. tener un objetivo concreto
2. modificar solamente lo necesario
3. dejar el proyecto funcionando
4. incluir tests cuando corresponda
5. actualizar la documentación relevante
6. explicar brevemente qué se implementó
7. indicar cómo ejecutar y probar la funcionalidad

Antes de comenzar un milestone, analiza el estado actual del proyecto.

No asumas que una funcionalidad existe si no está implementada.

No reescribas componentes existentes sin una razón concreta.

## Simplicidad

Preferir soluciones simples sobre arquitecturas sofisticadas.

Evitar:

* microservicios
* sistemas distribuidos
* Kubernetes
* bases de datos externas innecesarias
* event buses
* arquitecturas excesivamente abstractas
* machine learning
* sistemas de recomendación complejos

Para una biblioteca musical personal, una arquitectura monolítica modular es suficiente.

---

# Arquitectura conceptual

La arquitectura inicial debería ser:

```text
                  ┌──────────────────┐
                  │  Local Music     │
                  │  Files           │
                  └────────┬─────────┘
                           │
                           ▼
                  ┌──────────────────┐
                  │ Melómano Server  │
                  │                  │
                  │ Scanner          │
                  │ Metadata         │
                  │ Library          │
                  │ Playlists        │
                  │ Streaming        │
                  │ REST API         │
                  └────────┬─────────┘
                           │
                 ┌─────────┴──────────┐
                 │                    │
                 ▼                    ▼
          ┌──────────────┐     ┌──────────────┐
          │ Web Client   │     │ Android App  │
          └──────────────┘     └───────┬──────┘
                                       │
                                       ▼
                                Local database
                                       │
                                       ▼
                                Offline files
```

El servidor debe ser la fuente de verdad de la biblioteca.

La aplicación Android puede mantener una copia local de metadata y archivos descargados para poder funcionar offline.

---

# Stack tecnológico

Antes de comenzar a implementar, analiza y propone un stack concreto.

Preferentemente:

### Server

Evaluar:

* TypeScript
* Node.js
* SQLite

El servidor debería utilizar una arquitectura modular pero sencilla.

### Database

Preferir SQLite.

No utilizar PostgreSQL, MongoDB, Redis u otros servicios externos salvo que exista una razón técnica fuerte.

La base de datos debe ser un archivo local.

### Web

Elegir una tecnología moderna pero sencilla.

Preferentemente TypeScript.

### Android

Preferentemente:

* Kotlin
* Jetpack
* Media3 / ExoPlayer

Utilizar las APIs oficiales de Android para reproducción y descargas cuando sea posible.

---

# Modelo conceptual de datos

El modelo inicial debe contemplar como mínimo:

```text
Artist
Album
Track
Genre
Playlist
PlaylistTrack
```

Una primera aproximación:

```text
Artist
---------
id
name
sort_name
musicbrainz_id

Album
---------
id
title
artist_id
year
cover_path
musicbrainz_id

Track
---------
id
title
artist_id
album_id
track_number
disc_number
duration
path
format
bitrate
musicbrainz_id

Genre
---------
id
name

TrackGenre
---------
track_id
genre_id

Playlist
---------
id
name
description
created_at
updated_at

PlaylistTrack
---------
playlist_id
track_id
position
added_at
```

Este modelo puede evolucionar si aparecen necesidades reales.

No agregar tablas o campos únicamente porque podrían ser útiles en el futuro.

---

# Metadata

El scanner debe obtener metadata de los archivos de música.

Inicialmente considerar al menos:

* title
* artist
* album
* album artist
* track number
* disc number
* year/date
* genre
* duration
* codec
* bitrate
* sample rate
* path

El sistema debería soportar formatos habituales de música, especialmente:

* MP3
* FLAC
* M4A/AAC
* OGG/Opus
* WAV

Antes de implementar el parser, investigar qué librerías open source están disponibles y elegir una que tenga buen soporte para estos formatos.

No implementar parsers de metadata manualmente si existe una librería madura.

---

# Scanner

El scanner debe permitir configurar una o más carpetas.

Debe poder:

* detectar archivos nuevos
* detectar archivos modificados
* detectar archivos eliminados
* extraer metadata
* crear o actualizar entidades
* evitar volver a analizar archivos que no cambiaron

Debe existir inicialmente un scan completo.

Posteriormente puede agregarse un scanner incremental/watch.

La estructura de carpetas NO debe considerarse la fuente de verdad.

La metadata debe obtenerse de los archivos.

Por ejemplo:

```text
/music/Pink Floyd/Dark Side/01 - Time.flac
```

no debe determinar por sí mismo el artista o álbum.

Los tags del archivo son la fuente primaria.

---

# Búsqueda

La búsqueda es una funcionalidad central.

Debe existir una búsqueda global que pueda encontrar:

* artistas
* álbumes
* canciones
* géneros

Por ejemplo:

```text
GET /api/search?q=pink+floyd
```

podría devolver:

```json
{
  "artists": [],
  "albums": [],
  "tracks": [],
  "genres": []
}
```

La búsqueda debe ser rápida incluso con una biblioteca de decenas de miles de canciones.

Evaluar SQLite FTS5 si resulta apropiado.

No introducir Elasticsearch, Meilisearch u otro motor externo.

---

# Navegación

La aplicación debe permitir navegar:

```text
Biblioteca
├── Artistas
├── Álbumes
├── Canciones
└── Géneros
```

Al entrar en un artista:

```text
Artist
├── Albums
└── Tracks
```

Al entrar en un álbum:

```text
Album
├── Artwork
├── Artist
└── Tracks
```

Al entrar en un género:

```text
Genre
├── Artists
├── Albums
└── Tracks
```

---

# Reproducción

El servidor debe proporcionar streaming de archivos.

La API debe permitir reproducir un track sin descargarlo previamente.

La reproducción debe soportar como mínimo:

* play
* pause
* seek
* next
* previous
* queue

La cola de reproducción debe ser independiente de las playlists.

Ejemplo:

```text
Playlist
   ↓
Queue
   ↓
Player
```

Una playlist no debe modificarse simplemente porque el usuario cambió el orden de reproducción.

---

# Playlists

Implementar:

* crear playlist
* renombrar playlist
* eliminar playlist
* agregar canciones
* eliminar canciones
* reordenar canciones
* reproducir playlist
* agregar álbum a playlist

La posición de cada canción debe estar almacenada explícitamente.

---

# Android Offline

La aplicación Android debe poder descargar:

* una canción
* un álbum
* una playlist

El servidor sigue siendo la fuente de verdad.

Android mantiene:

```text
Remote metadata
+
Local metadata
+
Downloaded files
```

Cada track debe poder indicar si está disponible localmente.

Ejemplo:

```text
Track
online: true
downloaded: true
```

o:

```text
Track
online: true
downloaded: false
```

La reproducción debe preferir el archivo local cuando exista.

```text
play(track)
    ↓
¿archivo local?
    ├── sí → reproducir local
    └── no → streaming
```

La aplicación debe poder reproducir música descargada cuando el servidor no esté disponible.

Utilizar Media3/ExoPlayer y las APIs oficiales de Android para descargas cuando resulte apropiado.

---

# API

Diseñar una API REST sencilla.

Inicialmente considerar endpoints como:

```text
GET    /api/artists
GET    /api/artists/:id

GET    /api/albums
GET    /api/albums/:id

GET    /api/tracks
GET    /api/tracks/:id

GET    /api/genres
GET    /api/genres/:id

GET    /api/search?q=...

GET    /api/stream/:trackId

GET    /api/playlists
POST   /api/playlists
GET    /api/playlists/:id
PUT    /api/playlists/:id
DELETE /api/playlists/:id

POST   /api/playlists/:id/tracks
DELETE /api/playlists/:id/tracks/:trackId
```

No hace falta implementar todos estos endpoints inmediatamente.

Diseñarlos solamente cuando el milestone correspondiente los necesite.

---

# Artwork

El sistema debe poder obtener la portada del álbum desde:

1. artwork embebido en el archivo
2. posteriormente, fuentes externas como Cover Art Archive

No depender inicialmente de servicios externos para que la biblioteca funcione.

---

# Futuras funcionalidades

No implementar todavía:

## MusicBrainz enrichment

Posteriormente podremos agregar:

* MusicBrainz IDs
* géneros
* relaciones entre artistas
* metadata adicional
* Cover Art Archive

## Radios

Posteriormente:

* radio por artista
* radio por canción
* radio por álbum
* radio por género
* radio por playlist
* artistas similares

## Recomendaciones

Posteriormente se pueden utilizar servicios gratuitos como fuentes de información sobre artistas similares.

No construir todavía algoritmos propios de recomendación.

---

# Reglas para tomar decisiones técnicas

Cuando tengas que elegir entre varias alternativas:

1. Preferir software libre/open source.
2. Preferir soluciones gratuitas.
3. Preferir dependencias maduras.
4. Preferir tecnologías simples.
5. Preferir componentes que puedan ejecutarse localmente.
6. Evitar servicios externos obligatorios.
7. Evitar complejidad prematura.
8. Preferir estándares y APIs conocidas.
9. Mantener la posibilidad de reemplazar componentes.
10. No agregar abstracciones sin una necesidad concreta.

Cuando una dependencia externa sea necesaria, indicar:

* nombre
* licencia
* propósito
* por qué se eligió
* alternativas consideradas

---

# Forma de trabajar

Quiero que actúes como un desarrollador senior que trabaja incrementalmente conmigo.

Antes de escribir código para un nuevo milestone:

1. inspecciona la estructura actual del proyecto
2. identifica qué existe
3. identifica qué falta
4. propone los cambios
5. señala decisiones importantes
6. espera mi confirmación si la decisión puede afectar significativamente la arquitectura

Una vez aprobado:

1. implementa el cambio
2. agrega tests
3. ejecuta los tests
4. corrige errores
5. actualiza documentación
6. resume los cambios
7. indica cómo probarlos manualmente

No implementes funcionalidades de milestones futuros.

No hagas refactors grandes salvo que sean necesarios para el milestone actual.

Si detectás un problema arquitectónico futuro, documentalo, pero no necesariamente lo implementes todavía.

---

# Primera tarea

NO empieces implementando todo Melómano.

Primero quiero que analices este proyecto y propongas:

1. stack tecnológico concreto
2. estructura inicial del repositorio
3. arquitectura del servidor
4. esquema inicial de SQLite
5. librería recomendada para leer metadata de audio
6. estrategia inicial del scanner
7. estrategia de búsqueda
8. estrategia de artwork
9. estrategia de API
10. estrategia de testing
11. estrategia de configuración
12. estrategia de ejecución local
13. decisiones que conviene tomar ahora y cuáles podemos postergar

Después propone un **Milestone 0** pequeño que deje creado el esqueleto del proyecto, pero NO implementes todavía el scanner, API, web ni Android.

Quiero revisar primero la arquitectura antes de comenzar a desarrollar.
