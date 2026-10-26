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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import ar.melomano.R
import ar.melomano.data.MelomanoApi
import ar.melomano.data.SearchResults
import ar.melomano.data.errorMessage
import ar.melomano.ui.LocalActions
import ar.melomano.ui.Retryable
import ar.melomano.ui.components.AlbumRow
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.ArtistRow
import ar.melomano.ui.components.GenreRow
import ar.melomano.ui.components.Loading
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.PlaylistRow
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SectionTitle
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.screenViewModel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Searches while typing, 250 ms after the last key. */
class SearchVm(private val api: () -> MelomanoApi) : ViewModel(), Retryable {
    var query by mutableStateOf("")
        private set
    var results by mutableStateOf<SearchResults?>(null)
        private set
    var loading by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    private var job: Job? = null

    override fun retryIfFailed() {
        if (error != null) change(query)
    }

    fun change(query: String) {
        this.query = query
        job?.cancel()
        if (query.isBlank()) {
            results = null
            loading = false
            error = null
            return
        }
        loading = true
        job = viewModelScope.launch {
            delay(250)
            try {
                results = api().search(query.trim().take(200))
                error = null
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = errorMessage(e)
            }
            loading = false
        }
    }
}

@Composable
fun SearchScreen() {
    val actions = LocalActions.current
    val vm = screenViewModel { api -> SearchVm(api) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { if (vm.query.isEmpty()) focus.requestFocus() }

    Screen(title = "Buscar", actions = { AppIcon(R.drawable.ic_settings, "Ajustes", actions.nav::settings) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            OutlinedTextField(
                value = vm.query,
                onValueChange = vm::change,
                placeholder = { Text("Artistas, álbumes, canciones…") },
                leadingIcon = { Icon(painterResource(R.drawable.ic_search), null) },
                trailingIcon = {
                    if (vm.query.isNotEmpty()) AppIcon(R.drawable.ic_close, "Borrar") { vm.change("") }
                },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .focusRequester(focus),
            )
            val results = vm.results
            val error = vm.error
            when {
                error != null -> Message(error)
                results == null -> if (vm.loading) Loading()
                results.isEmpty() -> if (!vm.loading) Message("Sin resultados para «${vm.query}»")
                else -> Results(results)
            }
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
                TrackRow(track, { actions.player.playNow(listOf(track)) }, { actions.trackMenu(track) })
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
