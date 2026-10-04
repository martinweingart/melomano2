package ar.melomano.ui.detail

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import ar.melomano.data.TrackSummary
import ar.melomano.ui.BrowseVm
import ar.melomano.ui.LoadVm
import ar.melomano.ui.Loadable
import ar.melomano.ui.LocalActions
import ar.melomano.ui.albums
import ar.melomano.ui.components.AlbumCard
import ar.melomano.ui.components.LoadableContent
import ar.melomano.ui.components.PagedFooter
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SectionTitle
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.screenViewModel
import ar.melomano.ui.songs

/** Albums (where the artist is the album artist or on some track) and songs. */
@Composable
fun ArtistScreen(id: Long) {
    val actions = LocalActions.current
    val vm = screenViewModel("artist") { api -> LoadVm { api().artist(id) } }
    val tracks = screenViewModel<BrowseVm<TrackSummary>>("tracks") { api ->
        BrowseVm(listOf("album" to "")) { sort, offset, limit -> api().tracks(sort, offset, limit, artistId = id) }
    }
    val playAll = rememberPlayAll("album", artistId = id)
    val name = (vm.state as? Loadable.Ready)?.data?.name.orEmpty()

    Screen(title = name, onBack = actions.nav::back) { padding ->
        LoadableContent(vm.state, vm::reload) { artist ->
            // Albums of other artists (e.g. compilations) show who they are by.
            val otherArtists = artist.albums.any { it.artist.id != artist.id }
            LazyColumn(contentPadding = padding) {
                item {
                    DetailHeader(artist.name, "${albums(artist.albumCount)} · ${songs(artist.trackCount)}")
                    PlayButtons(
                        onPlay = { playAll.withTracks(actions.player::play) },
                        enabled = !playAll.loading,
                        playLabel = "Reproducir todo",
                        onEnqueue = { playAll.withTracks(actions::enqueue) },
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
                items(tracks.list.items) { track ->
                    TrackRow(track, { actions.player.playNow(listOf(track)) }, { actions.trackMenu(track) }, showArtist = otherArtists)
                }
                item { PagedFooter(tracks.list, "No hay canciones") }
            }
        }
    }
}
