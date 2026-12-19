@file:OptIn(ExperimentalMaterial3Api::class)

package ar.melomano.ui.library

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import ar.melomano.R
import ar.melomano.data.AlbumSort
import ar.melomano.data.AlbumSummary
import ar.melomano.data.ArtistSort
import ar.melomano.data.ArtistSummary
import ar.melomano.data.GenreSummary
import ar.melomano.data.Section
import ar.melomano.data.TrackSort
import ar.melomano.data.TrackSummary
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalAvailability
import ar.melomano.ui.LocalCatalog
import ar.melomano.ui.LocalMode
import ar.melomano.ui.app
import ar.melomano.ui.components.AlbumCard
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.ArtistRow
import ar.melomano.ui.components.GenreRow
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SortMenu
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.label

private val ALBUM_SORTS = listOf(
    AlbumSort.TITLE to "Título",
    AlbumSort.ARTIST to "Artista",
    AlbumSort.YEAR to "Año",
    AlbumSort.RECENT to "Agregados recientemente",
)
private val ARTIST_SORTS = listOf(ArtistSort.NAME to "Nombre", ArtistSort.RECENT to "Agregados recientemente")
private val TRACK_SORTS = listOf(
    TrackSort.ARTIST to "Artista",
    TrackSort.TITLE to "Título",
    TrackSort.ALBUM to "Álbum",
    TrackSort.RECENT to "Agregadas recientemente",
)

private val TABS = listOf("Álbumes", "Artistas", "Canciones", "Géneros")

/**
 * Albums, artists, songs and genres, each with its own order. "Solo descargados" leaves
 * only what has something on the phone.
 */
@Composable
fun LibraryScreen() {
    val actions = LocalActions.current
    val catalog = LocalCatalog.current
    val mode = LocalMode.current
    val library = catalog.view(mode)
    val availability = LocalAvailability.current
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var albumSort by rememberSaveable { mutableStateOf(AlbumSort.TITLE) }
    var artistSort by rememberSaveable { mutableStateOf(ArtistSort.NAME) }
    var trackSort by rememberSaveable { mutableStateOf(TrackSort.ARTIST) }
    var onlyDownloaded by rememberSaveable { mutableStateOf(false) }

    Screen(
        title = "Biblioteca",
        header = if (catalog.hasClassical) ({ ModeSwitch(mode) }) else null,
        actions = {
            when (tab) {
                0 -> SortMenu(ALBUM_SORTS, albumSort) { albumSort = it }
                1 -> SortMenu(ARTIST_SORTS, artistSort) { artistSort = it }
                2 -> SortMenu(TRACK_SORTS, trackSort) { trackSort = it }
            }
            AppIcon(R.drawable.ic_settings, "Ajustes", actions.nav::settings)
        },
    ) { padding ->
        Column(Modifier.padding(top = padding.calculateTopPadding()).fillMaxSize()) {
            PrimaryTabRow(selectedTabIndex = tab) {
                TABS.forEachIndexed { i, label ->
                    Tab(selected = tab == i, onClick = { tab = i }, text = { Text(label) })
                }
            }
            FilterChip(
                selected = onlyDownloaded,
                onClick = { onlyDownloaded = !onlyDownloaded },
                label = { Text("Solo descargados") },
                leadingIcon = { Icon(painterResource(R.drawable.ic_download_done), null, Modifier.size(18.dp)) },
                modifier = Modifier.padding(horizontal = 16.dp),
            )
            val bottom = PaddingValues(bottom = padding.calculateBottomPadding())
            val downloaded = availability.downloaded

            @Composable
            fun <T> filtered(list: List<T>, isDownloaded: (T) -> Boolean) =
                remember(list, onlyDownloaded, availability) { if (onlyDownloaded) list.filter(isDownloaded) else list }

            // Another mode, order or filter starts from the top.
            when (tab) {
                0 -> AlbumGrid(
                    filtered(library.albums(albumSort)) { it.id in downloaded.albums },
                    filtered(catalog.trial) { it.id in downloaded.albums },
                    rememberSaveable(mode, albumSort, onlyDownloaded, saver = LazyGridState.Saver) { LazyGridState() },
                    bottom,
                )
                1 -> ArtistList(
                    filtered(library.artists(artistSort)) { it.id in downloaded.artists },
                    rememberSaveable(mode, artistSort, onlyDownloaded, saver = LazyListState.Saver) { LazyListState() },
                    bottom,
                )
                2 -> TrackList(
                    filtered(library.tracks(trackSort)) { availability.isDownloaded(it.id) },
                    rememberSaveable(mode, trackSort, onlyDownloaded, saver = LazyListState.Saver) { LazyListState() },
                    bottom,
                )
                else -> GenreList(
                    filtered(library.genres) { it.id in downloaded.genres },
                    rememberSaveable(mode, onlyDownloaded, saver = LazyListState.Saver) { LazyListState() },
                    bottom,
                )
            }
        }
    }
}

/** Changes between the catalog and classical music, each with its colors. */
@Composable
private fun ModeSwitch(mode: Section) {
    val setting = LocalContext.current.app.mode
    val options = listOf(Section.MAIN, Section.CLASSICAL)
    SingleChoiceSegmentedButtonRow {
        options.forEachIndexed { i, option ->
            SegmentedButton(
                selected = mode == option,
                onClick = { setting.set(option) },
                shape = SegmentedButtonDefaults.itemShape(i, options.size),
                icon = {},
                label = { Text(option.label, maxLines = 1) },
            )
        }
    }
}

/** The albums of the mode, with the ones on trial in a row above them. */
@Composable
private fun AlbumGrid(
    albums: List<AlbumSummary>,
    trial: List<AlbumSummary>,
    state: LazyGridState,
    padding: PaddingValues,
) {
    val nav = LocalActions.current.nav
    if (albums.isEmpty() && trial.isEmpty()) return Message("No hay álbumes")
    LazyVerticalGrid(
        columns = GridCells.Adaptive(150.dp),
        state = state,
        contentPadding = PaddingValues(start = 8.dp, end = 8.dp, top = 8.dp, bottom = padding.calculateBottomPadding()),
    ) {
        if (trial.isNotEmpty()) item(key = "trial", span = { GridItemSpan(maxLineSpan) }) { TrialRow(trial) }
        items(albums, key = { it.id }) { album -> AlbumCard(album, { nav.album(album.id) }) }
        if (albums.isEmpty()) {
            item(span = { GridItemSpan(maxLineSpan) }) { Message("No hay álbumes", Modifier.fillMaxWidth()) }
        }
    }
}

@Composable
private fun TrialRow(albums: List<AlbumSummary>) {
    val actions = LocalActions.current
    val catalog = LocalCatalog.current
    Surface(
        Modifier.padding(horizontal = 8.dp).padding(bottom = 12.dp),
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Column(Modifier.padding(vertical = 12.dp)) {
            Text(
                "En prueba · ${albums.size}",
                modifier = Modifier.padding(horizontal = 16.dp),
                style = MaterialTheme.typography.titleMedium,
            )
            LazyRow(contentPadding = PaddingValues(horizontal = 8.dp)) {
                items(albums, key = { it.id }) { album ->
                    AlbumCard(
                        album,
                        { actions.nav.album(album.id) },
                        Modifier.width(140.dp),
                        showTrial = false,
                        onMore = { actions.albums.openMenu(catalog, album) },
                    )
                }
            }
        }
    }
}

@Composable
private fun ArtistList(artists: List<ArtistSummary>, state: LazyListState, padding: PaddingValues) {
    val nav = LocalActions.current.nav
    if (artists.isEmpty()) return Message("No hay artistas")
    LazyColumn(state = state, contentPadding = padding) {
        items(artists, key = { it.id }) { artist -> ArtistRow(artist) { nav.artist(artist.id) } }
    }
}

@Composable
private fun TrackList(tracks: List<TrackSummary>, state: LazyListState, padding: PaddingValues) {
    val actions = LocalActions.current
    if (tracks.isEmpty()) return Message("No hay canciones")
    LazyColumn(state = state, contentPadding = padding) {
        items(tracks, key = { it.id }) { track ->
            TrackRow(track, { actions.playNow(track) }, { actions.trackMenu(track) })
        }
    }
}

@Composable
private fun GenreList(genres: List<GenreSummary>, state: LazyListState, padding: PaddingValues) {
    val nav = LocalActions.current.nav
    if (genres.isEmpty()) return Message("No hay géneros")
    LazyColumn(state = state, contentPadding = padding) {
        items(genres, key = { it.id }) { genre -> GenreRow(genre) { nav.genre(genre.id) } }
    }
}
