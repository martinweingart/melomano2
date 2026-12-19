@file:OptIn(ExperimentalMaterial3Api::class)

package ar.melomano.ui.player

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.media3.common.Player
import ar.melomano.R
import ar.melomano.player.PlayerConnection
import ar.melomano.ui.AddTarget
import ar.melomano.ui.LocalActions
import ar.melomano.ui.MenuAction
import ar.melomano.ui.NewPlaylistRequest
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.Cover
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.Screen
import ar.melomano.ui.components.TrackRow
import ar.melomano.ui.formatDuration
import ar.melomano.ui.formatLength
import ar.melomano.ui.songs
import kotlinx.coroutines.delay

/** Position and duration of the current track, read from the player every 250 ms. */
@Composable
private fun rememberProgress(player: PlayerConnection): Pair<Long, Long> {
    var position by remember { mutableLongStateOf(player.position()) }
    var duration by remember { mutableLongStateOf(player.duration()) }
    LaunchedEffect(player) {
        while (true) {
            position = player.position()
            duration = player.duration()
            delay(250)
        }
    }
    return position to duration
}

@Composable
private fun PlayPauseIcon(player: PlayerConnection) {
    if (player.isBuffering) {
        CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp, color = LocalContentColor.current)
    } else {
        Icon(
            painterResource(if (player.isPlaying) R.drawable.ic_pause else R.drawable.ic_play),
            contentDescription = if (player.isPlaying) "Pausa" else "Reproducir",
        )
    }
}

/** Above the bottom navigation while something is in the queue. Opens the player. */
@Composable
fun MiniPlayer() {
    val actions = LocalActions.current
    val player = actions.player
    val track = player.current ?: return
    val (position, duration) = rememberProgress(player)
    Surface(tonalElevation = 3.dp, modifier = Modifier.clickable(onClick = actions.nav::nowPlaying)) {
        Column {
            LinearProgressIndicator(
                progress = { if (duration > 0) (position.toFloat() / duration).coerceIn(0f, 1f) else 0f },
                modifier = Modifier.fillMaxWidth().height(2.dp),
                drawStopIndicator = {},
                gapSize = 0.dp,
            )
            Row(Modifier.padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Cover(track.coverId, 44.dp)
                Column(
                    Modifier
                        .weight(1f)
                        .padding(horizontal = 12.dp),
                ) {
                    Text(track.title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyLarge)
                    Text(
                        track.artist.name,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(onClick = player::togglePlay) { PlayPauseIcon(player) }
                AppIcon(R.drawable.ic_skip_next, "Siguiente", player::next)
            }
        }
    }
}

@Composable
fun NowPlayingScreen() {
    val actions = LocalActions.current
    val player = actions.player
    val nav = actions.nav
    val track = player.current
    Column(
        Modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .padding(horizontal = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            AppIcon(R.drawable.ic_expand_more, "Cerrar", nav::back)
            Text(
                "Reproduciendo",
                modifier = Modifier.weight(1f),
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.titleMedium,
            )
            AppIcon(R.drawable.ic_queue, "Cola", nav::queue)
        }
        if (track == null) {
            Message("No hay nada en la cola")
            return@Column
        }
        BoxWithConstraints(
            Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentAlignment = Alignment.Center,
        ) {
            Cover(track.coverId, minOf(maxWidth, maxHeight), corner = 12.dp)
        }
        Spacer(Modifier.height(24.dp))
        Text(
            track.title,
            style = MaterialTheme.typography.headlineSmall,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
            modifier = Modifier.clickable { nav.album(track.album.id) },
        )
        Text(
            track.artist.name,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.primary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .padding(top = 4.dp)
                .clickable { nav.artist(track.artist.id) },
        )
        Text(
            track.album.title,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.clickable { nav.album(track.album.id) },
        )
        SeekBar(player)
        Row(
            Modifier
                .fillMaxWidth()
                .padding(bottom = 24.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RepeatButton(player)
            AppIcon(R.drawable.ic_skip_previous, "Anterior", player::previous)
            FilledIconButton(onClick = player::togglePlay, modifier = Modifier.size(72.dp)) {
                PlayPauseIcon(player)
            }
            AppIcon(R.drawable.ic_skip_next, "Siguiente", player::next)
            AppIcon(R.drawable.ic_more, "Más acciones") { actions.trackMenu(track) }
        }
    }
}

/** Seeks when released, not while dragging, so it does not fire a request per step. */
@Composable
private fun SeekBar(player: PlayerConnection) {
    val (position, duration) = rememberProgress(player)
    var dragging by remember { mutableStateOf(false) }
    var dragValue by remember { mutableFloatStateOf(0f) }
    val shown = if (dragging) dragValue else position.toFloat()
    Column(Modifier.padding(vertical = 16.dp)) {
        Slider(
            value = shown.coerceIn(0f, duration.toFloat().coerceAtLeast(1f)),
            onValueChange = {
                dragging = true
                dragValue = it
            },
            onValueChangeFinished = {
                player.seek(dragValue.toLong())
                dragging = false
            },
            valueRange = 0f..duration.toFloat().coerceAtLeast(1f),
            enabled = duration > 0,
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(formatDuration(shown.toLong()), style = MaterialTheme.typography.bodySmall)
            Text(formatDuration(duration), style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun RepeatButton(player: PlayerConnection) {
    val (icon, label) = when (player.repeatMode) {
        Player.REPEAT_MODE_ALL -> R.drawable.ic_repeat to "Repetir cola"
        Player.REPEAT_MODE_ONE -> R.drawable.ic_repeat_one to "Repetir canción"
        else -> R.drawable.ic_repeat to "Sin repetir"
    }
    val tint = if (player.repeatMode == Player.REPEAT_MODE_OFF) {
        MaterialTheme.colorScheme.onSurfaceVariant
    } else {
        MaterialTheme.colorScheme.primary
    }
    IconButton(onClick = player::cycleRepeat) { Icon(painterResource(icon), contentDescription = label, tint = tint) }
}

@Composable
fun QueueScreen() {
    val actions = LocalActions.current
    val player = actions.player
    val queue = player.queue
    val listState = rememberLazyListState(initialFirstVisibleItemIndex = (player.index - 1).coerceAtLeast(0))
    var menu by remember { mutableStateOf(false) }
    Screen(
        title = "Cola",
        onBack = actions.nav::back,
        actions = {
            if (queue.isNotEmpty()) {
                Box {
                    AppIcon(R.drawable.ic_more, "Más acciones") { menu = true }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        DropdownMenuItem(text = { Text("Guardar como playlist") }, onClick = {
                            menu = false
                            actions.withServer {
                                actions.overlays.newPlaylist = NewPlaylistRequest(AddTarget.Tracks(queue.map { it.track.id }))
                            }
                        })
                        DropdownMenuItem(text = { Text("Vaciar la cola") }, onClick = {
                            menu = false
                            player.clear()
                        })
                    }
                }
            }
        },
    ) { padding ->
        if (queue.isEmpty()) {
            Message("La cola está vacía")
            return@Screen
        }
        LazyColumn(state = listState, contentPadding = padding) {
            item {
                Text(
                    "${songs(queue.size)} · ${formatLength(queue.sumOf { it.track.durationMs ?: 0 })}",
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            itemsIndexed(queue, key = { _, entry -> entry.key }) { i, entry ->
                TrackRow(
                    entry.track,
                    onClick = { player.jump(i) },
                    onMore = { actions.trackMenu(entry.track, listOf(MenuAction("Quitar de la cola") { player.remove(i) })) },
                    current = i == player.index,
                )
            }
        }
    }
}
