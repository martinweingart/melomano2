package ar.melomano.player

import android.app.PendingIntent
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.Timeline
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSession.MediaItemsWithStartPosition
import androidx.media3.session.MediaSessionService
import ar.melomano.MainActivity
import ar.melomano.MelomanoApp
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/**
 * Owns the player, so music keeps playing in the background. Media3 shows the notification
 * and handles the lock screen, headsets and Bluetooth. The UI talks to it with a
 * MediaController (see PlayerConnection).
 */
class PlaybackService : MediaSessionService() {
    private var session: MediaSession? = null
    private lateinit var store: QueueStore
    private val handler = Handler(Looper.getMainLooper())

    private val app get() = application as MelomanoApp
    private val server get() = app.settings.url.value

    private val savePeriodically = object : Runnable {
        override fun run() {
            savePosition()
            handler.postDelayed(this, 5_000)
        }
    }

    override fun onCreate() {
        super.onCreate()
        store = QueueStore(filesDir)
        val player = ExoPlayer.Builder(this)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                    .build(),
                /* handleAudioFocus = */ true,
            )
            .setHandleAudioBecomingNoisy(true)
            // Downloaded tracks play from the phone, the rest from the server.
            .setMediaSourceFactory(DefaultMediaSourceFactory(app.downloads.dataSourceFactory()))
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()
        player.addListener(listener)
        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        session = MediaSession.Builder(this, player)
            .setCallback(callback)
            .setSessionActivity(openApp)
            .build()
        restore(player)
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo) = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        savePosition()
        // Closing the app from recents keeps the music going, unless nothing is playing.
        val player = session?.player
        if (player == null || !player.playWhenReady || player.mediaItemCount == 0) stopSelf()
    }

    override fun onDestroy() {
        handler.removeCallbacks(savePeriodically)
        session?.run {
            savePosition()
            player.release()
            release()
        }
        session = null
        super.onDestroy()
    }

    /** The saved queue comes back paused and at its position. It is prepared on play. */
    private fun restore(player: Player) {
        val server = server ?: return
        val saved = store.load() ?: return
        player.setMediaItems(
            saved.tracks.map { TrackItems.create(it, server, app.downloads) },
            saved.position.index,
            saved.position.positionMs,
        )
        player.repeatMode = saved.position.repeatMode
    }

    private fun saveQueue() {
        val player = session?.player ?: return
        store.saveQueue(
            (0 until player.mediaItemCount).mapNotNull { TrackItems.trackJson(player.getMediaItemAt(it)) },
        )
    }

    private fun savePosition() {
        val player = session?.player ?: return
        store.savePosition(
            QueueStore.Position(
                index = player.currentMediaItemIndex,
                positionMs = player.currentPosition,
                repeatMode = player.repeatMode,
            ),
        )
    }

    private val listener = object : Player.Listener {
        override fun onTimelineChanged(timeline: Timeline, reason: Int) {
            // The timeline also changes when a track loads its duration; only the list matters.
            if (reason == Player.TIMELINE_CHANGE_REASON_PLAYLIST_CHANGED) saveQueue()
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) = savePosition()

        override fun onRepeatModeChanged(repeatMode: Int) = savePosition()

        override fun onPositionDiscontinuity(
            oldPosition: Player.PositionInfo,
            newPosition: Player.PositionInfo,
            reason: Int,
        ) = savePosition()

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            handler.removeCallbacks(savePeriodically)
            if (isPlaying) handler.postDelayed(savePeriodically, 5_000) else savePosition()
        }

        override fun onPlayerError(error: PlaybackException) {
            // Skips a track that cannot be played (missing file, server down). It never wraps
            // around, so a queue where nothing plays does not loop forever.
            val player = session?.player ?: return
            if (player.currentMediaItemIndex < player.mediaItemCount - 1) {
                player.seekTo(player.currentMediaItemIndex + 1, 0)
                player.prepare()
            } else {
                player.playWhenReady = false
            }
        }
    }

    private val callback = object : MediaSession.Callback {
        override fun onAddMediaItems(
            mediaSession: MediaSession,
            controller: MediaSession.ControllerInfo,
            mediaItems: List<MediaItem>,
        ): ListenableFuture<List<MediaItem>> {
            val server = server ?: return Futures.immediateFuture(mediaItems)
            return Futures.immediateFuture(mediaItems.map { TrackItems.withUri(it, server) })
        }

        // Play from a headset or Bluetooth when the queue is empty (e.g. after a reboot).
        @OptIn(UnstableApi::class)
        override fun onPlaybackResumption(
            mediaSession: MediaSession,
            controller: MediaSession.ControllerInfo,
            isForPlayback: Boolean,
        ): ListenableFuture<MediaItemsWithStartPosition> {
            val server = server
            val saved = store.load()
            if (server == null || saved == null) {
                return Futures.immediateFailedFuture(UnsupportedOperationException("Nothing to resume"))
            }
            session?.player?.repeatMode = saved.position.repeatMode
            return Futures.immediateFuture(
                MediaItemsWithStartPosition(
                    saved.tracks.map { TrackItems.create(it, server, app.downloads) },
                    saved.position.index,
                    saved.position.positionMs,
                ),
            )
        }
    }
}
