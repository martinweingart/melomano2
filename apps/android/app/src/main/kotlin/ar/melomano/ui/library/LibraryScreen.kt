@file:OptIn(ExperimentalMaterial3Api::class)

package ar.melomano.ui.library

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import ar.melomano.R
import ar.melomano.data.AlbumSummary
import ar.melomano.data.ArtistSummary
import ar.melomano.data.TrackSummary
import ar.melomano.ui.BrowseVm
import ar.melomano.ui.LoadVm
import ar.melomano.ui.LocalActions
import ar.melomano.ui.components.AlbumCard
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.ArtistRow
import ar.melomano.ui.components.GenreRow
import ar.melomano.ui.components.LoadableContent
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.PagedFooter
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SortMenu
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.screenViewModel

val ALBUM_SORTS = listOf("title" to "Título", "artist" to "Artista", "year" to "Año", "recent" to "Agregados recientemente")
val ARTIST_SORTS = listOf("name" to "Nombre", "recent" to "Agregados recientemente")
val TRACK_SORTS = listOf("artist" to "Artista", "title" to "Título", "album" to "Álbum", "recent" to "Agregadas recientemente")

private val TABS = listOf("Álbumes", "Artistas", "Canciones", "Géneros")

/**
 * Albums, artists, songs and genres, each with its own order. Paginated lists have no item
 * keys: pages go by offset, so a scan in between can repeat an item.
 */
@Composable
fun LibraryScreen() {
    val actions = LocalActions.current
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val albums = screenViewModel<BrowseVm<AlbumSummary>>("albums") { api ->
        BrowseVm(ALBUM_SORTS) { sort, offset, limit -> api().albums(sort, offset, limit) }
    }
    val artists = screenViewModel<BrowseVm<ArtistSummary>>("artists") { api ->
        BrowseVm(ARTIST_SORTS) { sort, offset, limit -> api().artists(sort, offset, limit) }
    }
    val tracks = screenViewModel<BrowseVm<TrackSummary>>("tracks") { api ->
        BrowseVm(TRACK_SORTS) { sort, offset, limit -> api().tracks(sort, offset, limit) }
    }
    val sortable = listOf(albums, artists, tracks).getOrNull(tab)

    Screen(
        title = "Biblioteca",
        actions = {
            sortable?.let { SortMenu(it.sorts, it.sort, it::changeSort) }
            AppIcon(R.drawable.ic_settings, "Ajustes", actions.nav::settings)
        },
    ) { padding ->
        Column(Modifier.padding(top = padding.calculateTopPadding()).fillMaxSize()) {
            PrimaryTabRow(selectedTabIndex = tab) {
                TABS.forEachIndexed { i, label ->
                    Tab(selected = tab == i, onClick = { tab = i }, text = { Text(label) })
                }
            }
            val bottom = PaddingValues(bottom = padding.calculateBottomPadding())
            when (tab) {
                0 -> AlbumGrid(albums, bottom)
                1 -> ArtistList(artists, bottom)
                2 -> TrackList(tracks, bottom)
                else -> GenreList(bottom)
            }
        }
    }
}

@Composable
private fun AlbumGrid(vm: BrowseVm<AlbumSummary>, padding: PaddingValues) {
    val nav = LocalActions.current.nav
    LazyVerticalGrid(
        columns = GridCells.Adaptive(150.dp),
        contentPadding = PaddingValues(start = 8.dp, end = 8.dp, top = 8.dp, bottom = padding.calculateBottomPadding()),
    ) {
        items(vm.list.items) { album ->
            AlbumCard(album, { nav.album(album.id) })
        }
        item(span = { GridItemSpan(maxLineSpan) }) { PagedFooter(vm.list, "No hay álbumes") }
    }
}

@Composable
private fun ArtistList(vm: BrowseVm<ArtistSummary>, padding: PaddingValues) {
    val nav = LocalActions.current.nav
    LazyColumn(contentPadding = padding) {
        items(vm.list.items) { artist ->
            ArtistRow(artist) { nav.artist(artist.id) }
        }
        item { PagedFooter(vm.list, "No hay artistas") }
    }
}

@Composable
private fun TrackList(vm: BrowseVm<TrackSummary>, padding: PaddingValues) {
    val actions = LocalActions.current
    LazyColumn(contentPadding = padding) {
        items(vm.list.items) { track ->
            TrackRow(track, { actions.player.playNow(listOf(track)) }, { actions.trackMenu(track) })
        }
        item { PagedFooter(vm.list, "No hay canciones") }
    }
}

@Composable
private fun GenreList(padding: PaddingValues) {
    val nav = LocalActions.current.nav
    val vm = screenViewModel("genres") { api -> LoadVm { api().genres().items } }
    LoadableContent(vm.state, vm::reload) { genres ->
        if (genres.isEmpty()) {
            Message("No hay géneros")
            return@LoadableContent
        }
        LazyColumn(contentPadding = padding) {
            itemsIndexed(genres, key = { _, genre -> genre.id }) { _, genre ->
                GenreRow(genre) { nav.genre(genre.id) }
            }
        }
    }
}
