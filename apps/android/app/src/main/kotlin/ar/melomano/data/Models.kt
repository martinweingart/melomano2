package ar.melomano.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

// What the screens show, taken from the Catalog, and the few requests and responses of the
// REST API besides it (see docs/api.md and apps/server/src/api-types.ts). TrackSummary is
// also saved with the queue.

/** Parts of the library, by folder in the server: the catalog, classical music and albums on trial. */
@Serializable
enum class Section {
    @SerialName("main") MAIN,
    @SerialName("classical") CLASSICAL,
    @SerialName("trial") TRIAL,
}

@Serializable
data class Ref(val id: Long, val name: String)

@Serializable
data class AlbumRef(val id: Long, val title: String)

/** `libraryId` tells apart the databases of servers: ids mean something only within one. */
@Serializable
data class Health(val status: String, val version: String, val libraryId: String? = null)

data class ArtistSummary(val id: Long, val name: String, val albumCount: Int, val trackCount: Int)

data class ArtistDetail(
    val id: Long,
    val name: String,
    val albumCount: Int,
    val trackCount: Int,
    val albums: List<AlbumSummary>,
)

data class AlbumSummary(
    val id: Long,
    val title: String,
    val section: Section,
    val artist: Ref,
    val year: Int?,
    val trackCount: Int,
    val durationMs: Long,
    val coverId: String?,
)

data class AlbumDetail(
    val id: Long,
    val title: String,
    val section: Section,
    val artist: Ref,
    val year: Int?,
    val trackCount: Int,
    val durationMs: Long,
    val coverId: String?,
    val tracks: List<TrackSummary>,
)

@Serializable
data class TrackSummary(
    val id: Long,
    val title: String,
    val artist: Ref,
    val album: AlbumRef,
    val discNumber: Int?,
    val trackNumber: Int?,
    val year: Int?,
    val durationMs: Long?,
    val coverId: String?,
)

data class GenreSummary(val id: Long, val name: String, val trackCount: Int)

data class GenreDetail(
    val id: Long,
    val name: String,
    val albums: List<AlbumSummary>,
    val artists: List<ArtistSummary>,
    val tracks: List<TrackSummary>,
)

data class SearchResults(
    val artists: List<ArtistSummary>,
    val albums: List<AlbumSummary>,
    val tracks: List<TrackSummary>,
    val genres: List<GenreSummary>,
    val playlists: List<PlaylistSummary>,
)

data class PlaylistSummary(
    val id: Long,
    val name: String,
    val description: String?,
    val trackCount: Int,
    val durationMs: Long,
    val coverId: String?,
)

/** `id` is the entry, not the track: the same track can be more than once in a playlist. */
data class PlaylistItem(val id: Long, val track: TrackSummary)

data class PlaylistDetail(
    val id: Long,
    val name: String,
    val description: String?,
    val trackCount: Int,
    val durationMs: Long,
    val coverId: String?,
    val items: List<PlaylistItem>,
)

/** The answer to changing a playlist; the rest of it comes with the catalog. */
@Serializable
data class CreatedPlaylist(val id: Long, val name: String)

@Serializable
data class NewPlaylist(val name: String)

/** Where to move an album: MAIN or CLASSICAL. */
@Serializable
data class MoveAlbum(val section: Section)

/** Either `trackIds` or `albumId`. */
@Serializable
data class AddItems(val trackIds: List<Long>? = null, val albumId: Long? = null)

@Serializable
data class ApiErrorBody(val error: ApiError)

@Serializable
data class ApiError(val code: String, val message: String)
