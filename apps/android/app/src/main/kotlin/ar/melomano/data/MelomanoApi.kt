package ar.melomano.data

import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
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

    @POST("api/playlists")
    suspend fun createPlaylist(@Body body: NewPlaylist): CreatedPlaylist

    @POST("api/playlists/{id}/items")
    suspend fun addToPlaylist(@Path("id") id: Long, @Body body: AddItems): CreatedPlaylist
}

/** Adds tracks in requests of up to 5000, the server's limit per request. */
suspend fun MelomanoApi.addTracks(playlistId: Long, trackIds: List<Long>) {
    for (chunk in trackIds.chunked(5000)) addToPlaylist(playlistId, AddItems(trackIds = chunk))
}
