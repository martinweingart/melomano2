package ar.melomano.ui.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import ar.melomano.data.AlbumDetail
import ar.melomano.data.Catalog
import ar.melomano.data.Section
import ar.melomano.offline.Kind
import ar.melomano.ui.ActionSheet
import ar.melomano.ui.AddTarget
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalAvailability
import ar.melomano.ui.LocalCatalog
import ar.melomano.ui.MenuAction
import ar.melomano.ui.UiActions
import ar.melomano.ui.components.DownloadProgress
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SectionTitle
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.formatLength
import ar.melomano.ui.label
import ar.melomano.ui.songs

@Composable
fun AlbumScreen(id: Long) {
    val actions = LocalActions.current
    val catalog = LocalCatalog.current
    val album = remember(catalog, id) { catalog.album(id) }
    val collections by actions.downloads.collections.collectAsState()
    val downloaded = collections.any { it.kind == Kind.ALBUM && it.id == id }
    Screen(title = album?.title.orEmpty(), onBack = actions.nav::back) { padding ->
        if (album == null) return@Screen Message("Ya no está en la biblioteca")
        // Several discs show a title for each; the artist shows on tracks of another one.
        val discs = album.tracks.mapNotNull { it.discNumber }.distinct().size > 1
        // The header stays in place; only the tracks scroll.
        Column(Modifier.padding(top = padding.calculateTopPadding()).fillMaxSize()) {
            DetailHeader(
                title = album.title,
                details = listOfNotNull(album.section.label.takeIf { album.section == Section.TRIAL }, album.year?.toString(), songs(album.trackCount), formatLength(album.durationMs))
                    .joinToString(" · "),
                coverId = album.coverId,
                showCover = true,
                link = album.artist.name,
                onLink = { actions.nav.artist(album.artist.id) },
            )
            PlayButtons(
                onPlay = { actions.play(album.tracks) },
                enabled = LocalAvailability.current.any(album.tracks),
                onMore = { actions.albumMenu(catalog, album) },
            )
            if (downloaded) DownloadProgress(album.tracks.map { it.id })
            if (album.section == Section.TRIAL) TrialActions(catalog, album)
            HorizontalDivider()
            LazyColumn(contentPadding = PaddingValues(bottom = padding.calculateBottomPadding())) {
                album.tracks.forEachIndexed { i, track ->
                    if (discs && (i == 0 || track.discNumber != album.tracks[i - 1].discNumber)) {
                        item(key = "disc-$i") { SectionTitle("Disco ${track.discNumber ?: "?"}") }
                    }
                    item(key = track.id) {
                        TrackRow(
                            track,
                            onClick = { actions.playNow(track) },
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

/** What to do with an album on trial. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TrialActions(catalog: Catalog, album: AlbumDetail) {
    val albums = LocalActions.current.albums
    FlowRow(
        Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for (to in albums.destinations(catalog, album.section)) {
            FilledTonalButton(onClick = { albums.move(album.id, album.title, to) }) {
                Text(albums.moveLabel(album.section, to))
            }
        }
        OutlinedButton(onClick = { albums.confirmDelete(album.id, album.title, album.artist.name) }) { Text("Borrar") }
    }
}

private fun UiActions.albumMenu(catalog: Catalog, album: AlbumDetail) {
    overlays.actions = ActionSheet(
        title = album.title,
        subtitle = album.artist.name,
        actions = listOf(
            MenuAction("A continuación") { playNext(album.tracks) },
            MenuAction("Agregar a la cola") { enqueue(album.tracks) },
            addToPlaylistAction(AddTarget.Album(album.id)),
            downloadAction(Kind.ALBUM, album.id) { download(album) },
            MenuAction("Ir al artista") { nav.artist(album.artist.id) },
        ) + albums.menu(catalog, album.id, album.title, album.artist.name, album.section),
    )
}
