@file:OptIn(ExperimentalMaterial3Api::class)

package ar.melomano.ui.detail

import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalAvailability
import ar.melomano.ui.LocalCatalog
import ar.melomano.ui.LocalMode
import ar.melomano.ui.albums
import ar.melomano.ui.components.AlbumRow
import ar.melomano.ui.components.ArtistRow
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.plural
import ar.melomano.ui.songs

private val TABS = listOf("Álbumes", "Artistas", "Canciones")

@Composable
fun GenreScreen(id: Long) {
    val actions = LocalActions.current
    val nav = actions.nav
    val catalog = LocalCatalog.current
    // The mode it was opened in: the genre may not be in the other one.
    val current = LocalMode.current
    val mode by rememberSaveable { mutableStateOf(current) }
    val genre = remember(catalog, id) { catalog.view(mode).genre(id) }
    var tab by rememberSaveable { mutableIntStateOf(0) }

    Screen(title = genre?.name.orEmpty(), onBack = nav::back) { padding ->
        if (genre == null) return@Screen Message("Ya no está en la biblioteca")
        LazyColumn(contentPadding = padding) {
            item {
                DetailHeader(
                    genre.name,
                    listOf(
                        plural(genre.artists.size, "artista", "artistas"),
                        albums(genre.albums.size),
                        songs(genre.tracks.size),
                    ).joinToString(" · "),
                )
                PlayButtons(
                    onPlay = { actions.play(genre.tracks) },
                    enabled = LocalAvailability.current.any(genre.tracks),
                    playLabel = "Reproducir todo",
                    onEnqueue = { actions.enqueue(genre.tracks) },
                )
                PrimaryTabRow(selectedTabIndex = tab) {
                    TABS.forEachIndexed { i, label ->
                        Tab(selected = tab == i, onClick = { tab = i }, text = { Text(label) })
                    }
                }
            }
            when (tab) {
                0 -> items(genre.albums, key = { "album-${it.id}" }) { album -> AlbumRow(album) { nav.album(album.id) } }
                1 -> items(genre.artists, key = { "artist-${it.id}" }) { artist ->
                    ArtistRow(artist) { nav.artist(artist.id) }
                }
                else -> items(genre.tracks, key = { "track-${it.id}" }) { track ->
                    TrackRow(track, { actions.playNow(track) }, { actions.trackMenu(track) })
                }
            }
        }
    }
}
