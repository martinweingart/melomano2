package ar.melomano.ui.detail

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import ar.melomano.data.AlbumDetail
import ar.melomano.offline.Kind
import ar.melomano.ui.ActionSheet
import ar.melomano.ui.AddTarget
import ar.melomano.ui.LoadVm
import ar.melomano.ui.Loadable
import ar.melomano.ui.LocalActions
import ar.melomano.ui.MenuAction
import ar.melomano.ui.UiActions
import ar.melomano.ui.components.LoadableContent
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SectionTitle
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.downloads.DownloadProgress
import ar.melomano.ui.formatLength
import ar.melomano.ui.screenViewModel
import ar.melomano.ui.songs

@Composable
fun AlbumScreen(id: Long) {
    val actions = LocalActions.current
    // A downloaded album is brought up to date with what the server returns.
    val vm = screenViewModel { api -> LoadVm { api().album(id).also { actions.downloads.update(it) } } }
    val collections by actions.downloads.collections.collectAsState()
    val downloaded = collections.any { it.kind == Kind.ALBUM && it.id == id }
    val title = (vm.state as? Loadable.Ready)?.data?.title.orEmpty()
    Screen(title = title, onBack = actions.nav::back) { padding ->
        LoadableContent(vm.state, vm::reload) { album ->
            // Several discs show a title for each; the artist shows on tracks of another one.
            val discs = album.tracks.mapNotNull { it.discNumber }.distinct().size > 1
            // The header stays in place; only the tracks scroll.
            Column(Modifier.padding(top = padding.calculateTopPadding()).fillMaxSize()) {
                DetailHeader(
                    title = album.title,
                    details = listOfNotNull(album.year?.toString(), songs(album.trackCount), formatLength(album.durationMs))
                        .joinToString(" · "),
                    coverId = album.coverId,
                    showCover = true,
                    link = album.artist.name,
                    onLink = { actions.nav.artist(album.artist.id) },
                )
                PlayButtons(onPlay = { actions.player.play(album.tracks) }, onMore = { actions.albumMenu(album) })
                if (downloaded) DownloadProgress(album.tracks.map { it.id })
                HorizontalDivider()
                LazyColumn(contentPadding = PaddingValues(bottom = padding.calculateBottomPadding())) {
                    album.tracks.forEachIndexed { i, track ->
                        if (discs && (i == 0 || track.discNumber != album.tracks[i - 1].discNumber)) {
                            item(key = "disc-$i") { SectionTitle("Disco ${track.discNumber ?: "?"}") }
                        }
                        item(key = track.id) {
                            TrackRow(
                                track,
                                onClick = { actions.player.playNow(listOf(track)) },
                                onMore = { actions.trackMenu(track) },
                                number = true,
                                showArtist = track.artist.id != album.artist.id,
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun UiActions.albumMenu(album: AlbumDetail) {
    overlays.actions = ActionSheet(
        title = album.title,
        subtitle = album.artist.name,
        actions = listOf(
            MenuAction("A continuación") { playNext(album.tracks) },
            MenuAction("Agregar a la cola") { enqueue(album.tracks) },
            MenuAction("Agregar a playlist…") { overlays.addTo = AddTarget.Album(album.id) },
            downloadAction(Kind.ALBUM, album.id) { download(album) },
            MenuAction("Ir al artista") { nav.artist(album.artist.id) },
        ),
    )
}
