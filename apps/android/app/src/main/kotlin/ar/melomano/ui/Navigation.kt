package ar.melomano.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.navigation.NavHostController
import ar.melomano.data.TrackSummary
import ar.melomano.player.PlayerConnection
import kotlinx.coroutines.CoroutineScope
import kotlinx.serialization.Serializable

@Serializable data object LibraryRoute
@Serializable data object SearchRoute
@Serializable data object PlaylistsRoute
@Serializable data class AlbumRoute(val id: Long)
@Serializable data class ArtistRoute(val id: Long)
@Serializable data class GenreRoute(val id: Long)
@Serializable data class PlaylistRoute(val id: Long)
@Serializable data object NowPlayingRoute
@Serializable data object QueueRoute
@Serializable data object SettingsRoute

class Navigator(private val nav: NavHostController) {
    fun album(id: Long) = nav.navigate(AlbumRoute(id))
    fun artist(id: Long) = nav.navigate(ArtistRoute(id))
    fun genre(id: Long) = nav.navigate(GenreRoute(id))
    fun playlist(id: Long) = nav.navigate(PlaylistRoute(id))
    fun nowPlaying() = nav.navigate(NowPlayingRoute) { launchSingleTop = true }
    fun queue() = nav.navigate(QueueRoute) { launchSingleTop = true }
    fun settings() = nav.navigate(SettingsRoute) { launchSingleTop = true }
    fun back() = nav.popBackStack()
}

data class MenuAction(val label: String, val onClick: () -> Unit)

/** A bottom sheet with actions, e.g. the "⋯" menu of a track. */
data class ActionSheet(val title: String, val subtitle: String?, val actions: List<MenuAction>)

/** What "Agregar a playlist" adds. */
sealed interface AddTarget {
    data class Tracks(val ids: List<Long>) : AddTarget
    data class Album(val id: Long) : AddTarget
}

/** The sheets and dialogs shown above every screen. */
class Overlays {
    var actions by mutableStateOf<ActionSheet?>(null)
    var addTo by mutableStateOf<AddTarget?>(null)

    /** The new playlist dialog, which can also add tracks to the new playlist. */
    var newPlaylist by mutableStateOf<NewPlaylistRequest?>(null)
}

/** `target` is added to the new playlist; null creates it empty and opens it. */
data class NewPlaylistRequest(val target: AddTarget?)

/** Actions shared by the screens. */
class UiActions(
    val nav: Navigator,
    val player: PlayerConnection,
    val overlays: Overlays,
    val notify: (String) -> Unit,
    /** Outlives the screens and sheets, for requests that end after they close. */
    val scope: CoroutineScope,
) {
    /** The "⋯" menu of a track; `extra` are actions of the list it is in. */
    fun trackMenu(track: TrackSummary, extra: List<MenuAction> = emptyList()) {
        overlays.actions = ActionSheet(
            title = track.title,
            subtitle = track.artist.name,
            actions = extra + listOf(
                MenuAction("A continuación") {
                    player.playNext(listOf(track))
                    notify("Suena a continuación")
                },
                MenuAction("Agregar a la cola") {
                    player.enqueue(listOf(track))
                    notify("Agregada a la cola")
                },
                MenuAction("Agregar a playlist…") { overlays.addTo = AddTarget.Tracks(listOf(track.id)) },
                MenuAction("Ir al álbum") { nav.album(track.album.id) },
                MenuAction("Ir al artista") { nav.artist(track.artist.id) },
            ),
        )
    }

    fun playNext(tracks: List<TrackSummary>) {
        player.playNext(tracks)
        notify("${songs(tracks.size)} a continuación")
    }

    fun enqueue(tracks: List<TrackSummary>) {
        player.enqueue(tracks)
        notify(if (tracks.size == 1) "1 canción agregada a la cola" else "${songs(tracks.size)} agregadas a la cola")
    }
}

val LocalActions = staticCompositionLocalOf<UiActions> { error("No UiActions") }

/** The server's address, for the artwork URLs. */
val LocalServer = staticCompositionLocalOf<String> { error("No server") }
