package ar.melomano.ui.detail

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalAvailability
import ar.melomano.ui.LocalCatalog
import ar.melomano.ui.albums
import ar.melomano.ui.components.AlbumCard
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SectionTitle
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.songs

/** Albums (where the artist is the album artist or on some track) and songs. */
@Composable
fun ArtistScreen(id: Long) {
    val actions = LocalActions.current
    val catalog = LocalCatalog.current
    val artist = remember(catalog, id) { catalog.artist(id) }
    val tracks = remember(catalog, id) { catalog.artistTracks(id) }

    Screen(title = artist?.name.orEmpty(), onBack = actions.nav::back) { padding ->
        if (artist == null) return@Screen Message("Ya no está en la biblioteca")
        // Albums of other artists (e.g. compilations) show who they are by.
        val otherArtists = artist.albums.any { it.artist.id != artist.id }
        LazyColumn(contentPadding = padding) {
            item {
                DetailHeader(artist.name, "${albums(artist.albumCount)} · ${songs(artist.trackCount)}")
                PlayButtons(
                    onPlay = { actions.play(tracks) },
                    enabled = LocalAvailability.current.any(tracks),
                    playLabel = "Reproducir todo",
                    onEnqueue = { actions.enqueue(tracks) },
                )
            }
            if (artist.albums.isNotEmpty()) {
                item { SectionTitle("Álbumes") }
                item {
                    LazyRow(contentPadding = PaddingValues(horizontal = 8.dp)) {
                        items(artist.albums, key = { it.id }) { album ->
                            AlbumCard(album, { actions.nav.album(album.id) }, Modifier.width(160.dp), otherArtists)
                        }
                    }
                }
            }
            item { SectionTitle("Canciones") }
            items(tracks, key = { it.id }) { track ->
                TrackRow(track, { actions.playNow(track) }, { actions.trackMenu(track) }, showArtist = otherArtists)
            }
        }
    }
}
