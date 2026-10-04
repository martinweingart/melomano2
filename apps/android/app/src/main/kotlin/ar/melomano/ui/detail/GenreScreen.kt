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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import ar.melomano.data.AlbumSummary
import ar.melomano.data.ArtistSummary
import ar.melomano.data.TrackSummary
import ar.melomano.ui.BrowseVm
import ar.melomano.ui.LoadVm
import ar.melomano.ui.Loadable
import ar.melomano.ui.LocalActions
import ar.melomano.ui.albums
import ar.melomano.ui.components.AlbumRow
import ar.melomano.ui.components.ArtistRow
import ar.melomano.ui.components.LoadableContent
import ar.melomano.ui.components.PagedFooter
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.plural
import ar.melomano.ui.screenViewModel
import ar.melomano.ui.songs

private val TABS = listOf("Álbumes", "Artistas", "Canciones")

@Composable
fun GenreScreen(id: Long) {
    val actions = LocalActions.current
    val nav = actions.nav
    val vm = screenViewModel("genre") { api -> LoadVm { api().genre(id) } }
    val albumList = screenViewModel<BrowseVm<AlbumSummary>>("albums") { api ->
        BrowseVm(listOf("artist" to "")) { sort, offset, limit -> api().albums(sort, offset, limit, genreId = id) }
    }
    val artistList = screenViewModel<BrowseVm<ArtistSummary>>("artists") { api ->
        BrowseVm(listOf("name" to "")) { sort, offset, limit -> api().artists(sort, offset, limit, genreId = id) }
    }
    val trackList = screenViewModel<BrowseVm<TrackSummary>>("tracks") { api ->
        BrowseVm(listOf("artist" to "")) { sort, offset, limit -> api().tracks(sort, offset, limit, genreId = id) }
    }
    val playAll = rememberPlayAll("artist", genreId = id)
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val name = (vm.state as? Loadable.Ready)?.data?.name.orEmpty()

    Screen(title = name, onBack = nav::back) { padding ->
        LoadableContent(vm.state, vm::reload) { genre ->
            LazyColumn(contentPadding = padding) {
                item {
                    DetailHeader(
                        genre.name,
                        listOf(
                            plural(genre.artistCount, "artista", "artistas"),
                            albums(genre.albumCount),
                            songs(genre.trackCount),
                        ).joinToString(" · "),
                    )
                    PlayButtons(
                        onPlay = { playAll.withTracks(actions.player::play) },
                        enabled = !playAll.loading,
                        playLabel = "Reproducir todo",
                        onEnqueue = { playAll.withTracks(actions::enqueue) },
                    )
                    PrimaryTabRow(selectedTabIndex = tab) {
                        TABS.forEachIndexed { i, label ->
                            Tab(selected = tab == i, onClick = { tab = i }, text = { Text(label) })
                        }
                    }
                }
                when (tab) {
                    0 -> {
                        items(albumList.list.items) { album ->
                            AlbumRow(album) { nav.album(album.id) }
                        }
                        item { PagedFooter(albumList.list, "No hay álbumes") }
                    }
                    1 -> {
                        items(artistList.list.items) { artist ->
                            ArtistRow(artist) { nav.artist(artist.id) }
                        }
                        item { PagedFooter(artistList.list, "No hay artistas") }
                    }
                    else -> {
                        items(trackList.list.items) { track ->
                            TrackRow(track, { actions.player.playNow(listOf(track)) }, { actions.trackMenu(track) })
                        }
                        item { PagedFooter(trackList.list, "No hay canciones") }
                    }
                }
            }
        }
    }
}
