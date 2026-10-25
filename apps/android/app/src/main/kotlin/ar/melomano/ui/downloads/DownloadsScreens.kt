package ar.melomano.ui.downloads

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import ar.melomano.R
import ar.melomano.data.TrackSummary
import ar.melomano.offline.CollectionSummary
import ar.melomano.offline.Kind
import ar.melomano.offline.TrackDownload
import ar.melomano.ui.ActionSheet
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalTrackDownloads
import ar.melomano.ui.MenuAction
import ar.melomano.ui.UiActions
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.Cover
import ar.melomano.ui.components.Loading
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.SectionTitle
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.detail.DetailHeader
import ar.melomano.ui.detail.PlayButtons
import ar.melomano.ui.formatLength
import ar.melomano.ui.formatSize
import ar.melomano.ui.songs

/**
 * What was downloaded, read from the phone: it works without the server. "Reproducir todo"
 * plays every song that finished downloading.
 */
@Composable
fun DownloadsScreen() {
    val actions = LocalActions.current
    val downloads = actions.downloads
    val collections by downloads.collections.collectAsState()
    val all by remember { downloads.allTracks() }.collectAsState(initial = null)
    val states = LocalTrackDownloads.current

    Screen(title = "Descargas", actions = { AppIcon(R.drawable.ic_settings, "Ajustes", actions.nav::settings) }) { padding ->
        val tracks = all
        when {
            tracks == null -> Loading()
            collections.isEmpty() -> Message(
                "Todavía no descargaste nada.\nElegí «Descargar» en el menú de una canción, un álbum o una playlist.",
            )
            else -> {
                val byId = tracks.associateBy { it.id }
                val ready = tracks.filter { states[it.id]?.state == TrackDownload.State.DONE }.map { it.toSummary() }
                val bytes = tracks.sumOf { states[it.id]?.bytes ?: 0 }
                LazyColumn(contentPadding = padding) {
                    item {
                        Text(
                            "${songs(tracks.size)} · ${formatSize(bytes)}",
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        PlayButtons(
                            onPlay = { actions.player.play(ready) },
                            enabled = ready.isNotEmpty(),
                            playLabel = "Reproducir todo",
                            onEnqueue = { actions.enqueue(ready) },
                        )
                        DownloadProgress(tracks.map { it.id }, showDone = false)
                    }
                    for ((kind, title) in listOf(Kind.PLAYLIST to "Playlists", Kind.ALBUM to "Álbumes")) {
                        val list = collections.filter { it.kind == kind }
                        if (list.isEmpty()) continue
                        item { SectionTitle(title) }
                        items(list, key = { "$kind-${it.id}" }) { CollectionRow(it) }
                    }
                    val songs = collections.filter { it.kind == Kind.TRACK }.mapNotNull { byId[it.id]?.toSummary() }
                    if (songs.isNotEmpty()) {
                        item { SectionTitle("Canciones") }
                        items(songs, key = { "track-${it.id}" }) { track ->
                            TrackRow(track, { actions.player.playNow(listOf(track)) }, { actions.trackMenu(track) })
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CollectionRow(collection: CollectionSummary) {
    val actions = LocalActions.current
    ListItem(
        modifier = Modifier.clickable { actions.nav.downloaded(collection.kind, collection.id) },
        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
        leadingContent = { Cover(collection.coverId, 56.dp) },
        headlineContent = { Text(collection.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        supportingContent = {
            Text(
                listOfNotNull(collection.subtitle, songs(collection.trackCount)).joinToString(" · "),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        },
    )
}

/** A downloaded album or playlist, as it was saved on the phone. */
@Composable
fun DownloadedScreen(kind: Kind, id: Long) {
    val actions = LocalActions.current
    val collections by actions.downloads.collections.collectAsState()
    val collection = collections.find { it.kind == kind && it.id == id }
    val entities by remember(kind, id) { actions.downloads.tracksOf(kind, id) }.collectAsState(initial = null)

    Screen(title = collection?.title.orEmpty(), onBack = actions.nav::back) { padding ->
        val list = entities
        when {
            collection == null -> Message("Ya no está descargado")
            list == null -> Loading()
            else -> {
                val tracks = list.map { it.toSummary() }
                LazyColumn(contentPadding = padding) {
                    item {
                        DetailHeader(
                            title = collection.title,
                            details = "${songs(tracks.size)} · ${formatLength(tracks.sumOf { it.durationMs ?: 0 })}",
                            coverId = collection.coverId,
                            showCover = true,
                            link = collection.subtitle,
                        )
                        PlayButtons(
                            onPlay = { actions.player.play(tracks) },
                            enabled = tracks.isNotEmpty(),
                            onMore = { actions.downloadedMenu(collection, tracks) },
                        )
                        DownloadProgress(tracks.map { it.id })
                    }
                    // A playlist can have a track twice, so no keys.
                    items(tracks) { track ->
                        TrackRow(
                            track,
                            onClick = { actions.player.playNow(listOf(track)) },
                            onMore = { actions.trackMenu(track) },
                            number = kind == Kind.ALBUM,
                            showArtist = kind != Kind.ALBUM || track.artist.name != collection.subtitle,
                        )
                    }
                }
            }
        }
    }
}

private fun UiActions.downloadedMenu(collection: CollectionSummary, tracks: List<TrackSummary>) {
    overlays.actions = ActionSheet(
        title = collection.title,
        subtitle = collection.subtitle,
        actions = listOf(
            MenuAction("A continuación") { playNext(tracks) },
            MenuAction("Agregar a la cola") { enqueue(tracks) },
            MenuAction("Ver en la biblioteca") {
                if (collection.kind == Kind.ALBUM) nav.album(collection.id) else nav.playlist(collection.id)
            },
            MenuAction("Quitar descarga") {
                nav.back()
                removeDownload(collection.kind, collection.id)
            },
        ),
    )
}

/**
 * How many of these tracks finished downloading, and the failed ones with "Reintentar".
 * `showDone` says "Descargado" when all of them did.
 */
@Composable
fun DownloadProgress(trackIds: List<Long>, showDone: Boolean = true) {
    val actions = LocalActions.current
    val states = LocalTrackDownloads.current
    val ids = trackIds.distinct()
    if (ids.isEmpty()) return
    val done = ids.count { states[it]?.state == TrackDownload.State.DONE }
    val failed = ids.count { states[it]?.state == TrackDownload.State.FAILED }
    Column(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
        if (done == ids.size) {
            if (showDone) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        painterResource(R.drawable.ic_download_done),
                        null,
                        Modifier.size(18.dp),
                        MaterialTheme.colorScheme.primary,
                    )
                    Spacer(Modifier.size(6.dp))
                    Text("Descargado", style = MaterialTheme.typography.bodyMedium)
                }
            }
            return@Column
        }
        Text("Descargadas $done de ${ids.size}", style = MaterialTheme.typography.bodyMedium)
        LinearProgressIndicator(
            progress = { done.toFloat() / ids.size },
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 6.dp)
                .height(4.dp),
        )
        if (failed > 0) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (failed == 1) "1 no se pudo descargar" else "$failed no se pudieron descargar",
                    modifier = Modifier.weight(1f),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.error,
                )
                TextButton(onClick = { actions.inBackground { actions.downloads.reconcile() } }) { Text("Reintentar") }
            }
        }
    }
}
