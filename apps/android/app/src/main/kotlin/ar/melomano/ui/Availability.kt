package ar.melomano.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import ar.melomano.data.Catalog
import ar.melomano.data.TrackSummary
import ar.melomano.offline.TrackDownload

/**
 * What can be played now: everything with the server, and only what is downloaded without
 * it. An album, artist, genre or playlist counts if some of its tracks do. Screens show the
 * rest dimmed.
 */
class Availability(
    private val online: Boolean,
    private val trackIds: Set<Long>,
    /** What has some downloaded track, for "Solo descargados". */
    val downloaded: Catalog.Containers,
) {
    fun track(id: Long) = online || id in trackIds
    fun album(id: Long) = online || id in downloaded.albums
    fun artist(id: Long) = online || id in downloaded.artists
    fun genre(id: Long) = online || id in downloaded.genres
    fun playlist(id: Long) = online || id in downloaded.playlists

    fun isDownloaded(trackId: Long) = trackId in trackIds

    fun any(tracks: List<TrackSummary>) = if (online) tracks.isNotEmpty() else tracks.any { it.id in trackIds }
}

val LocalAvailability = compositionLocalOf<Availability> { error("No Availability") }

@Composable
fun rememberAvailability(catalog: Catalog, online: Boolean, downloads: Map<Long, TrackDownload>): Availability {
    // The same set while something downloads: the rest is only computed when a track ends.
    val trackIds = remember(downloads) { downloads.filterValues { it.state == TrackDownload.State.DONE }.keys.toSet() }
    val containers = remember(catalog, trackIds) { catalog.withSomeOf(trackIds) }
    return remember(online, trackIds, containers) { Availability(online, trackIds, containers) }
}
