package ar.melomano.ui

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavHostController
import androidx.navigation.toRoute
import ar.melomano.MelomanoApp
import ar.melomano.data.Catalog
import ar.melomano.data.Section
import ar.melomano.data.ServerStatus
import ar.melomano.data.TrackSummary
import ar.melomano.data.errorMessage
import ar.melomano.offline.Downloads
import ar.melomano.offline.Kind
import ar.melomano.offline.TrackDownload
import ar.melomano.player.PlayerConnection
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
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

    /** Goes back if the page of this album is the one open. */
    fun leaveAlbum(id: Long) {
        val entry = nav.currentBackStackEntry ?: return
        if (entry.destination.hasRoute<AlbumRoute>() && entry.toRoute<AlbumRoute>().id == id) back()
    }
}

data class MenuAction(val label: String, val onClick: () -> Unit)

/** A bottom sheet with actions, e.g. the "⋯" menu of a track. */
data class ActionSheet(val title: String, val subtitle: String?, val actions: List<MenuAction>)

/** A question before doing something that is hard to undo. */
data class Confirmation(val title: String, val text: String, val button: String, val onConfirm: () -> Unit)

/** What "Agregar a playlist" adds. */
sealed interface AddTarget {
    data class Tracks(val ids: List<Long>) : AddTarget
    data class Album(val id: Long) : AddTarget
}

/** The sheets and dialogs shown above every screen. */
class Overlays {
    var actions by mutableStateOf<ActionSheet?>(null)
    var addTo by mutableStateOf<AddTarget?>(null)
    var confirm by mutableStateOf<Confirmation?>(null)

    /** The new playlist dialog, which can also add tracks to the new playlist. */
    var newPlaylist by mutableStateOf<NewPlaylistRequest?>(null)
}

/** `target` is added to the new playlist; null creates it empty and opens it. */
data class NewPlaylistRequest(val target: AddTarget?)

/** Actions shared by the screens. */
class UiActions(
    val nav: Navigator,
    val player: PlayerConnection,
    val downloads: Downloads,
    private val status: ServerStatus,
    val overlays: Overlays,
    val notify: (String) -> Unit,
    /** Outlives the screens and sheets, for requests that end after they close. */
    val scope: CoroutineScope,
    app: MelomanoApp,
) {
    val albums = AlbumActions(app, this)

    /** The "⋯" menu of a track; `extra` are actions of the list it is in. */
    fun trackMenu(track: TrackSummary, extra: List<MenuAction> = emptyList()) {
        overlays.actions = ActionSheet(
            title = track.title,
            subtitle = track.artist.name,
            actions = extra + listOf(
                MenuAction("A continuación") {
                    withPlayable(listOf(track)) {
                        player.playNext(it)
                        notify("Suena a continuación")
                    }
                },
                MenuAction("Agregar a la cola") {
                    withPlayable(listOf(track)) {
                        player.enqueue(it)
                        notify("Agregada a la cola")
                    }
                },
                addToPlaylistAction(AddTarget.Tracks(listOf(track.id))),
                downloadAction(Kind.TRACK, track.id) { download(track) },
                MenuAction("Ir al álbum") { nav.album(track.album.id) },
                MenuAction("Ir al artista") { nav.artist(track.artist.id) },
            ),
        )
    }

    fun addToPlaylistAction(target: AddTarget) =
        MenuAction("Agregar a playlist…") { withServer { overlays.addTo = target } }

    /** Only with the server: playlists are changed there. */
    fun withServer(action: () -> Unit) {
        if (status.online.value) action() else notify("Hace falta la conexión con el server")
    }

    private fun canPlay(track: TrackSummary) =
        status.online.value || downloads.tracks.value[track.id]?.state == TrackDownload.State.DONE

    /** Without the server, only the downloaded tracks go to the player. */
    private fun withPlayable(tracks: List<TrackSummary>, action: (List<TrackSummary>) -> Unit) {
        val playable = tracks.filter(::canPlay)
        when {
            playable.isNotEmpty() -> action(playable)
            tracks.size == 1 -> notify("No está descargada y no hay conexión con el server")
            tracks.isNotEmpty() -> notify("No hay nada descargado y no hay conexión con el server")
        }
    }

    /** Replaces the queue. */
    fun play(tracks: List<TrackSummary>) = withPlayable(tracks) { player.play(it) }

    /** Plays a track right after the current one, keeping the queue. */
    fun playNow(track: TrackSummary) = withPlayable(listOf(track)) { player.playNow(it) }

    fun isDownloaded(kind: Kind, id: Long) = downloads.collections.value.any { it.kind == kind && it.id == id }

    /** "Descargar", or "Quitar descarga" if it is already downloaded. */
    fun downloadAction(kind: Kind, id: Long, download: suspend Downloads.() -> Unit) =
        if (isDownloaded(kind, id)) {
            MenuAction("Quitar descarga") { removeDownload(kind, id) }
        } else {
            MenuAction("Descargar") {
                notify(if (status.online.value) "Descargando…" else "Se descarga cuando vuelva la conexión con el server")
                inBackground { downloads.download() }
            }
        }

    fun removeDownload(kind: Kind, id: Long) {
        inBackground { downloads.remove(kind, id) }
        notify("Descarga quitada")
    }

    /** Runs beyond the screen that started it; a failure shows up as a message. */
    fun inBackground(action: suspend () -> Unit) {
        scope.launch {
            try {
                action()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                notify(errorMessage(e))
            }
        }
    }

    fun playNext(tracks: List<TrackSummary>) = withPlayable(tracks) {
        player.playNext(it)
        notify("${songs(it.size)} a continuación")
    }

    fun enqueue(tracks: List<TrackSummary>) = withPlayable(tracks) {
        player.enqueue(it)
        notify(if (it.size == 1) "1 canción agregada a la cola" else "${songs(it.size)} agregadas a la cola")
    }
}

val Context.app get() = applicationContext as MelomanoApp

val LocalActions = staticCompositionLocalOf<UiActions> { error("No UiActions") }

/** The part of the library being browsed, MAIN or CLASSICAL (see ModeSetting). */
val LocalMode = compositionLocalOf { Section.MAIN }

/** The library every screen reads. */
val LocalCatalog = staticCompositionLocalOf<Catalog> { error("No Catalog") }

/** The download of each track that has one (see Downloads.tracks). */
val LocalTrackDownloads = compositionLocalOf<Map<Long, TrackDownload>> { emptyMap() }

/** The server's address, for the artwork URLs. */
val LocalServer = staticCompositionLocalOf<String> { error("No server") }
