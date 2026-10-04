package ar.melomano.player

import android.os.Bundle
import androidx.core.net.toUri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import ar.melomano.data.TrackSummary
import ar.melomano.data.artworkUrl
import ar.melomano.data.json
import ar.melomano.data.streamUrl
import java.util.UUID

/**
 * Queue entries as Media3 items. The media id is a key of the entry (the same track can be
 * queued twice) and the track goes as JSON in the metadata extras, so the UI and the saved
 * queue get it back without asking the server.
 */
object TrackItems {
    private const val TRACK = "track"

    fun create(track: TrackSummary, server: String): MediaItem =
        MediaItem.Builder()
            .setMediaId(UUID.randomUUID().toString())
            .setUri(streamUrl(server, track.id))
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(track.title)
                    .setArtist(track.artist.name)
                    .setAlbumTitle(track.album.title)
                    .setArtworkUri(track.coverId?.let { artworkUrl(server, it).toUri() })
                    .setDurationMs(track.durationMs)
                    .setIsPlayable(true)
                    .setIsBrowsable(false)
                    .setExtras(Bundle().apply { putString(TRACK, json.encodeToString(track)) })
                    .build(),
            )
            .build()

    /** The URI does not reach the session from a controller, so the service sets it again. */
    fun withUri(item: MediaItem, server: String): MediaItem {
        val track = track(item) ?: return item
        return item.buildUpon().setUri(streamUrl(server, track.id)).build()
    }

    fun trackJson(item: MediaItem): String? = item.mediaMetadata.extras?.getString(TRACK)

    fun track(item: MediaItem): TrackSummary? =
        trackJson(item)?.let { runCatching { json.decodeFromString<TrackSummary>(it) }.getOrNull() }
}
