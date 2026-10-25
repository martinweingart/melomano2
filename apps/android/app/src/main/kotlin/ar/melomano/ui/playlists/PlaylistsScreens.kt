package ar.melomano.ui.playlists

import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.res.painterResource
import ar.melomano.R
import ar.melomano.data.PlaylistDetail
import ar.melomano.offline.Kind
import ar.melomano.ui.ActionSheet
import ar.melomano.ui.LoadVm
import ar.melomano.ui.Loadable
import ar.melomano.ui.LocalActions
import ar.melomano.ui.MenuAction
import ar.melomano.ui.NewPlaylistRequest
import ar.melomano.ui.UiActions
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.LoadableContent
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.PlaylistRow
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.detail.DetailHeader
import ar.melomano.ui.downloads.DownloadProgress
import ar.melomano.ui.detail.PlayButtons
import ar.melomano.ui.formatLength
import ar.melomano.ui.screenViewModel
import ar.melomano.ui.songs

/** Playlists are edited (rename, reorder, remove) in the web; here they are played and added to. */
@Composable
fun PlaylistsScreen() {
    val actions = LocalActions.current
    val vm = screenViewModel { api -> LoadVm { api().playlists().items } }
    // Again on every visit: they can change from a sheet or from the web.
    LaunchedEffect(Unit) { vm.reload() }
    Screen(
        title = "Playlists",
        actions = { AppIcon(R.drawable.ic_settings, "Ajustes", actions.nav::settings) },
        floatingActionButton = {
            FloatingActionButton(onClick = { actions.overlays.newPlaylist = NewPlaylistRequest(null) }) {
                Icon(painterResource(R.drawable.ic_add), contentDescription = "Nueva playlist")
            }
        },
    ) { padding ->
        LoadableContent(vm.state, vm::reload) { playlists ->
            if (playlists.isEmpty()) {
                Message("Todavía no hay playlists")
                return@LoadableContent
            }
            LazyColumn(contentPadding = padding) {
                items(playlists, key = { it.id }) { PlaylistRow(it) { actions.nav.playlist(it.id) } }
            }
        }
    }
}

@Composable
fun PlaylistScreen(id: Long) {
    val actions = LocalActions.current
    // A downloaded playlist is brought up to date with what the server returns.
    val vm = screenViewModel { api -> LoadVm { api().playlist(id).also { actions.downloads.update(it) } } }
    LaunchedEffect(Unit) { vm.reload() }
    val collections by actions.downloads.collections.collectAsState()
    val downloaded = collections.any { it.kind == Kind.PLAYLIST && it.id == id }
    val name = (vm.state as? Loadable.Ready)?.data?.name.orEmpty()
    Screen(title = name, onBack = actions.nav::back) { padding ->
        LoadableContent(vm.state, vm::reload) { playlist ->
            val tracks = playlist.items.map { it.track }
            LazyColumn(contentPadding = padding) {
                item {
                    DetailHeader(
                        title = playlist.name,
                        details = listOfNotNull(playlist.description, "${songs(playlist.trackCount)} · ${formatLength(playlist.durationMs)}")
                            .joinToString("\n"),
                        coverId = playlist.coverId,
                        showCover = true,
                    )
                    PlayButtons(
                        onPlay = { actions.player.play(tracks) },
                        enabled = tracks.isNotEmpty(),
                        onMore = { actions.playlistMenu(playlist) },
                    )
                    if (downloaded) DownloadProgress(tracks.map { it.id })
                    if (tracks.isEmpty()) Message("La playlist está vacía")
                }
                items(playlist.items, key = { it.id }) { item ->
                    TrackRow(item.track, { actions.player.playNow(listOf(item.track)) }, { actions.trackMenu(item.track) })
                }
            }
        }
    }
}

private fun UiActions.playlistMenu(playlist: PlaylistDetail) {
    val tracks = playlist.items.map { it.track }
    overlays.actions = ActionSheet(
        title = playlist.name,
        subtitle = songs(playlist.trackCount),
        actions = listOf(
            MenuAction("A continuación") { playNext(tracks) },
            MenuAction("Agregar a la cola") { enqueue(tracks) },
            downloadAction(Kind.PLAYLIST, playlist.id) { download(playlist) },
        ),
    )
}
