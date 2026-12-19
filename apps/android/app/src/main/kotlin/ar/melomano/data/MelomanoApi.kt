package ar.melomano.data

import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path

/** What the app uses of the REST API. Everything it shows comes in the catalog. */
interface MelomanoApi {
    @GET("api/health")
    suspend fun health(): Health

    /** The whole library (see CatalogStore), or a 304 if it is still the one with this ETag. */
    @GET("api/catalog")
    suspend fun catalog(@Header("If-None-Match") etag: String?): Response<ResponseBody>

    /** Moves the album's files in the server. Every id stays the same. */
    @POST("api/albums/{id}/move")
    suspend fun moveAlbum(@Path("id") id: Long, @Body body: MoveAlbum)

    /** Deletes the album and its files, which stay in the server's trash for 30 days. */
    @DELETE("api/albums/{id}")
    suspend fun deleteAlbum(@Path("id") id: Long)

    @POST("api/playlists")
    suspend fun createPlaylist(@Body body: NewPlaylist): CreatedPlaylist

    @POST("api/playlists/{id}/items")
    suspend fun addToPlaylist(@Path("id") id: Long, @Body body: AddItems): CreatedPlaylist
}

/** Adds tracks in requests of up to 5000, the server's limit per request. */
suspend fun MelomanoApi.addTracks(playlistId: Long, trackIds: List<Long>) {
    for (chunk in trackIds.chunked(5000)) addToPlaylist(playlistId, AddItems(trackIds = chunk))
}
