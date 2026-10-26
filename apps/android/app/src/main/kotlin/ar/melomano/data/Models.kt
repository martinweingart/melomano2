package ar.melomano.data

import kotlinx.serialization.Serializable

// Responses of the REST API (see docs/api.md and apps/server/src/api-types.ts).

@Serializable
data class Page<T>(val items: List<T>, val total: Int, val limit: Int, val offset: Int)

/** Responses that are not paginated. */
@Serializable
data class Items<T>(val items: List<T>)

@Serializable
data class Ref(val id: Long, val name: String)

@Serializable
data class AlbumRef(val id: Long, val title: String)

/** `libraryId` tells apart the databases of servers: ids mean something only within one. */
@Serializable
data class Health(val status: String, val version: String, val libraryId: String? = null)

@Serializable
data class ArtistSummary(val id: Long, val name: String, val albumCount: Int, val trackCount: Int)

@Serializable
data class ArtistDetail(
    val id: Long,
    val name: String,
    val albumCount: Int,
    val trackCount: Int,
    val albums: List<AlbumSummary>,
)

@Serializable
data class AlbumSummary(
    val id: Long,
    val title: String,
    val artist: Ref,
    val year: Int?,
    val trackCount: Int,
    val durationMs: Long,
    val coverId: String?,
)

@Serializable
data class AlbumDetail(
    val id: Long,
    val title: String,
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

@Serializable
data class GenreSummary(val id: Long, val name: String, val trackCount: Int)

@Serializable
data class GenreDetail(
    val id: Long,
    val name: String,
    val artistCount: Int,
    val albumCount: Int,
    val trackCount: Int,
)

@Serializable
data class SearchResults(
    val artists: List<ArtistSummary>,
    val albums: List<AlbumSummary>,
    val tracks: List<TrackSummary>,
    val genres: List<GenreSummary>,
    val playlists: List<PlaylistSummary>,
)

@Serializable
data class PlaylistSummary(
    val id: Long,
    val name: String,
    val description: String?,
    val trackCount: Int,
    val durationMs: Long,
    val coverId: String?,
)

/** `id` is the entry, not the track: the same track can be more than once in a playlist. */
@Serializable
data class PlaylistItem(val id: Long, val track: TrackSummary)

@Serializable
data class PlaylistDetail(
    val id: Long,
    val name: String,
    val description: String?,
    val trackCount: Int,
    val durationMs: Long,
    val coverId: String?,
    val items: List<PlaylistItem>,
)

@Serializable
data class NewPlaylist(val name: String)

/** Either `trackIds` or `albumId`. */
@Serializable
data class AddItems(val trackIds: List<Long>? = null, val albumId: Long? = null)

@Serializable
data class ApiErrorBody(val error: ApiError)

@Serializable
data class ApiError(val code: String, val message: String)
