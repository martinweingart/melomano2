package ar.melomano.ui.detail

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import ar.melomano.data.TrackSummary
import ar.melomano.data.allTracks
import ar.melomano.data.errorMessage
import ar.melomano.ui.LocalActions
import ar.melomano.ui.UiActions
import ar.melomano.ui.app
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** "Reproducir todo" and "Agregar a la cola" of an artist or genre: every page is fetched first. */
class PlayAll(private val actions: UiActions, private val load: suspend () -> List<TrackSummary>) {
    var loading by mutableStateOf(false)
        private set

    fun withTracks(action: (List<TrackSummary>) -> Unit) {
        if (loading) return
        loading = true
        actions.scope.launch {
            try {
                action(load())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                actions.notify(errorMessage(e))
            } finally {
                loading = false
            }
        }
    }
}

@Composable
fun rememberPlayAll(sort: String, artistId: Long? = null, genreId: Long? = null): PlayAll {
    val actions = LocalActions.current
    val app = LocalContext.current.app
    return remember(sort, artistId, genreId) {
        PlayAll(actions) { app.api().allTracks(sort, artistId = artistId, genreId = genreId) }
    }
}
