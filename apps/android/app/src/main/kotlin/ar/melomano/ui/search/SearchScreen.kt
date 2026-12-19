package ar.melomano.ui.search

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import ar.melomano.R
import ar.melomano.data.SearchResults
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalCatalog
import ar.melomano.ui.LocalMode
import ar.melomano.ui.label
import ar.melomano.ui.components.AlbumRow
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.ArtistRow
import ar.melomano.ui.components.GenreRow
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.PlaylistRow
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SectionTitle
import ar.melomano.ui.components.TrackRow
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** How many results of each kind it shows. */
private const val LIMIT = 20

@Composable
fun SearchScreen() {
    val actions = LocalActions.current
    val catalog = LocalCatalog.current
    val mode = LocalMode.current
    var query by rememberSaveable { mutableStateOf("") }
    // Kept while the next ones are found, so the list does not blink while typing.
    var results by remember { mutableStateOf<SearchResults?>(null) }
    LaunchedEffect(catalog, mode, query) {
        results = if (query.isBlank()) null else withContext(Dispatchers.Default) { catalog.view(mode).search(query, LIMIT) }
    }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { if (query.isEmpty()) focus.requestFocus() }

    Screen(title = "Buscar", actions = { AppIcon(R.drawable.ic_settings, "Ajustes", actions.nav::settings) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text(if (catalog.hasClassical) "Buscar en ${mode.label}…" else "Artistas, álbumes, canciones…") },
                leadingIcon = { Icon(painterResource(R.drawable.ic_search), null) },
                trailingIcon = {
                    if (query.isNotEmpty()) AppIcon(R.drawable.ic_close, "Borrar") { query = "" }
                },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .focusRequester(focus),
            )
            results?.let { if (it.isEmpty()) Message("Sin resultados para «${query.trim()}»") else Results(it) }
        }
    }
}

private fun SearchResults.isEmpty() =
    artists.isEmpty() && albums.isEmpty() && tracks.isEmpty() && genres.isEmpty() && playlists.isEmpty()

@Composable
private fun Results(results: SearchResults) {
    val actions = LocalActions.current
    val nav = actions.nav
    LazyColumn(Modifier.fillMaxSize()) {
        if (results.artists.isNotEmpty()) {
            item { SectionTitle("Artistas") }
            items(results.artists, key = { "artist-${it.id}" }) { ArtistRow(it) { nav.artist(it.id) } }
        }
        if (results.albums.isNotEmpty()) {
            item { SectionTitle("Álbumes") }
            items(results.albums, key = { "album-${it.id}" }) { AlbumRow(it) { nav.album(it.id) } }
        }
        if (results.tracks.isNotEmpty()) {
            item { SectionTitle("Canciones") }
            items(results.tracks, key = { "track-${it.id}" }) { track ->
                TrackRow(track, { actions.playNow(track) }, { actions.trackMenu(track) })
            }
        }
        if (results.genres.isNotEmpty()) {
            item { SectionTitle("Géneros") }
            items(results.genres, key = { "genre-${it.id}" }) { GenreRow(it) { nav.genre(it.id) } }
        }
        if (results.playlists.isNotEmpty()) {
            item { SectionTitle("Playlists") }
            items(results.playlists, key = { "playlist-${it.id}" }) { PlaylistRow(it) { nav.playlist(it.id) } }
        }
    }
}
