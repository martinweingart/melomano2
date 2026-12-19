package ar.melomano.player

import android.content.ComponentName
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import ar.melomano.data.TrackSummary
import ar.melomano.offline.Downloads
import com.google.common.util.concurrent.ListenableFuture
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow

/** A queue entry. `key` tells apart repeated tracks. */
data class QueueEntry(val key: String, val track: TrackSummary)

/**
 * The UI side of the player: a MediaController connected to PlaybackService, with its state
 * as Compose state. It connects while the activity is visible (connect/disconnect).
 */
class PlayerConnection(context: Context, private val server: () -> String?, private val downloads: Downloads) {
    private val context = context.applicationContext
    private var future: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null

    var queue by mutableStateOf<List<QueueEntry>>(emptyList())
        private set
    var index by mutableIntStateOf(-1)
        private set
    var isPlaying by mutableStateOf(false)
        private set
    var isBuffering by mutableStateOf(false)
        private set
    var repeatMode by mutableIntStateOf(Player.REPEAT_MODE_OFF)
        private set

    val current: TrackSummary? get() = queue.getOrNull(index)?.track

    /** Tracks that could not be played, for a message. */
    val failures: SharedFlow<String> get() = _failures
    private val _failures = MutableSharedFlow<String>(extraBufferCapacity = 4)

    // Decoding every track again on each change would be slow with long queues.
    private val tracks = mutableMapOf<String, TrackSummary>()

    fun connect() {
        if (future != null) return
        val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
        val future = MediaController.Builder(context, token).buildAsync()
        this.future = future
        future.addListener({
            if (this.future !== future) return@addListener
            val controller = runCatching { future.get() }.getOrNull() ?: return@addListener
            this.controller = controller
            controller.addListener(listener)
            sync(controller, queueChanged = true)
        }, ContextCompat.getMainExecutor(context))
    }

    fun disconnect() {
        future?.let { MediaController.releaseFuture(it) }
        future = null
        controller = null
    }

    /** Position and duration of the current track, in ms. Read it periodically. */
    fun position(): Long = controller?.currentPosition ?: 0

    fun duration(): Long = controller?.duration?.takeIf { it > 0 } ?: current?.durationMs ?: 0

    /** Replaces the queue. */
    fun play(tracks: List<TrackSummary>, start: Int = 0) = withController { c ->
        if (tracks.isEmpty()) return@withController
        c.setMediaItems(items(tracks), start, 0)
        c.prepare()
        c.play()
    }

    /** Plays right after the current entry, so the rest of the queue still plays afterwards. */
    fun playNow(tracks: List<TrackSummary>) = withController { c ->
        if (tracks.isEmpty()) return@withController
        val at = if (c.mediaItemCount == 0) 0 else c.currentMediaItemIndex + 1
        c.addMediaItems(at, items(tracks))
        c.seekTo(at, 0)
        c.prepare()
        c.play()
    }

    fun playNext(tracks: List<TrackSummary>) = withController { c ->
        val at = if (c.mediaItemCount == 0) 0 else c.currentMediaItemIndex + 1
        c.addMediaItems(at, items(tracks))
    }

    fun enqueue(tracks: List<TrackSummary>) = withController { c -> c.addMediaItems(items(tracks)) }

    fun jump(index: Int) = withController { c ->
        c.seekTo(index, 0)
        c.prepare()
        c.play()
    }

    fun togglePlay() = withController { c ->
        if (c.isPlaying) {
            c.pause()
            return@withController
        }
        // A restored queue (or one that failed) is not prepared yet; an ended one starts over.
        if (c.playbackState == Player.STATE_IDLE) c.prepare()
        if (c.playbackState == Player.STATE_ENDED) c.seekToDefaultPosition(0)
        c.play()
    }

    fun next() = withController { c ->
        c.seekToNextMediaItem()
        if (c.playbackState == Player.STATE_IDLE) c.prepare()
    }

    /** Restarts the track after its first 3 seconds, like the notification. */
    fun previous() = withController { c ->
        c.seekToPrevious()
        if (c.playbackState == Player.STATE_IDLE) c.prepare()
    }

    fun seek(positionMs: Long) = withController { c -> c.seekTo(positionMs) }

    fun remove(index: Int) = withController { c -> c.removeMediaItem(index) }

    /** Takes every track of an album out of the queue (it was deleted). */
    fun removeAlbum(albumId: Long) = withController { c ->
        // From the end, so the indexes of the ones left do not change.
        for (i in c.mediaItemCount - 1 downTo 0) {
            if (TrackItems.track(c.getMediaItemAt(i))?.album?.id == albumId) c.removeMediaItem(i)
        }
    }

    fun clear() = withController { c ->
        c.stop()
        c.clearMediaItems()
    }

    /** Off → repeat the queue → repeat the track. */
    fun cycleRepeat() = withController { c ->
        c.repeatMode = when (c.repeatMode) {
            Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
            Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
            else -> Player.REPEAT_MODE_OFF
        }
    }

    private fun items(tracks: List<TrackSummary>) =
        server()?.let { server -> tracks.map { TrackItems.create(it, server, downloads) } }.orEmpty()

    private inline fun withController(action: (MediaController) -> Unit) {
        controller?.let(action)
    }

    private fun sync(c: Player, queueChanged: Boolean) {
        if (queueChanged) {
            val entries = (0 until c.mediaItemCount).mapNotNull { i ->
                val item = c.getMediaItemAt(i)
                val track = tracks.getOrPut(item.mediaId) { TrackItems.track(item) ?: return@mapNotNull null }
                QueueEntry(item.mediaId, track)
            }
            tracks.keys.retainAll(entries.map { it.key }.toSet())
            queue = entries
        }
        index = if (c.mediaItemCount == 0) -1 else c.currentMediaItemIndex
        isPlaying = c.isPlaying
        isBuffering = c.playbackState == Player.STATE_BUFFERING && c.playWhenReady
        repeatMode = c.repeatMode
    }

    private val listener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) {
            sync(player, queueChanged = events.contains(Player.EVENT_TIMELINE_CHANGED))
        }

        override fun onPlayerError(error: PlaybackException) {
            val title = current?.title
            _failures.tryEmit(if (title != null) "No se pudo reproducir «$title»" else "No se pudo reproducir")
        }
    }
}
