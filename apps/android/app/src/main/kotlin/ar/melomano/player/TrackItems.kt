package ar.melomano.player

import android.os.Bundle
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import ar.melomano.data.TrackSummary
import ar.melomano.data.json
import ar.melomano.data.streamUrl
import ar.melomano.offline.Downloads
import java.util.UUID

/**
 * Queue entries as Media3 items. The media id is a key of the entry (the same track can be
 * queued twice) and the track goes as JSON in the metadata extras, so the UI and the saved
 * queue get it back without asking the server.
 *
 * The cache key is the track's, so the player finds its download whatever the address of
 * the server is (see Downloads).
 */
object TrackItems {
    private const val TRACK = "track"

    fun create(track: TrackSummary, server: String, downloads: Downloads): MediaItem =
        MediaItem.Builder()
            .setMediaId(UUID.randomUUID().toString())
            .setUri(streamUrl(server, track.id))
            .setCustomCacheKey(Downloads.cacheKey(track.id))
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(track.title)
                    .setArtist(track.artist.name)
                    .setAlbumTitle(track.album.title)
                    .setArtworkUri(track.coverId?.let { downloads.artworkUri(server, it) })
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
        return item.buildUpon()
            .setUri(streamUrl(server, track.id))
            .setCustomCacheKey(Downloads.cacheKey(track.id))
            .build()
    }

    fun trackJson(item: MediaItem): String? = item.mediaMetadata.extras?.getString(TRACK)

    fun track(item: MediaItem): TrackSummary? =
        trackJson(item)?.let { runCatching { json.decodeFromString<TrackSummary>(it) }.getOrNull() }
}
