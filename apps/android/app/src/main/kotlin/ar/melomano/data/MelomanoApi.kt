package ar.melomano.data

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/** The REST API of the server. Null query parameters are left out. */
interface MelomanoApi {
    @GET("api/health")
    suspend fun health(): Health

    @GET("api/artists")
    suspend fun artists(
        @Query("sort") sort: String,
        @Query("offset") offset: Int,
        @Query("limit") limit: Int,
        @Query("genreId") genreId: Long? = null,
    ): Page<ArtistSummary>

    @GET("api/artists/{id}")
    suspend fun artist(@Path("id") id: Long): ArtistDetail

    @GET("api/albums")
    suspend fun albums(
        @Query("sort") sort: String,
        @Query("offset") offset: Int,
        @Query("limit") limit: Int,
        @Query("genreId") genreId: Long? = null,
    ): Page<AlbumSummary>

    @GET("api/albums/{id}")
    suspend fun album(@Path("id") id: Long): AlbumDetail

    @GET("api/tracks")
    suspend fun tracks(
        @Query("sort") sort: String,
        @Query("offset") offset: Int,
        @Query("limit") limit: Int,
        @Query("artistId") artistId: Long? = null,
        @Query("genreId") genreId: Long? = null,
    ): Page<TrackSummary>

    @GET("api/genres")
    suspend fun genres(): Items<GenreSummary>

    @GET("api/genres/{id}")
    suspend fun genre(@Path("id") id: Long): GenreDetail

    @GET("api/search")
    suspend fun search(@Query("q") query: String, @Query("limit") limit: Int = 10): SearchResults

    @GET("api/playlists")
    suspend fun playlists(): Items<PlaylistSummary>

    @GET("api/playlists/{id}")
    suspend fun playlist(@Path("id") id: Long): PlaylistDetail

    @POST("api/playlists")
    suspend fun createPlaylist(@Body body: NewPlaylist): PlaylistDetail

    @POST("api/playlists/{id}/items")
    suspend fun addToPlaylist(@Path("id") id: Long, @Body body: AddItems): PlaylistDetail
}

/** All the tracks of a filtered listing, in pages of 500 (the server's maximum). */
suspend fun MelomanoApi.allTracks(
    sort: String,
    artistId: Long? = null,
    genreId: Long? = null,
): List<TrackSummary> {
    val tracks = mutableListOf<TrackSummary>()
    do {
        val page = tracks(sort, tracks.size, 500, artistId = artistId, genreId = genreId)
        tracks += page.items
    } while (page.items.isNotEmpty() && tracks.size < page.total)
    return tracks
}

/** Adds tracks in requests of up to 5000, the server's limit per request. */
suspend fun MelomanoApi.addTracks(playlistId: Long, trackIds: List<Long>) {
    for (chunk in trackIds.chunked(5000)) addToPlaylist(playlistId, AddItems(trackIds = chunk))
}
