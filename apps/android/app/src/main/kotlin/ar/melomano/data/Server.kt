package ar.melomano.data

import android.content.Context
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.io.IOException
import java.util.concurrent.TimeUnit

val json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
}

/**
 * The address of the server, e.g. `http://192.168.0.10:4747`, without a trailing slash, and
 * the id of its library (see Health), which the queue and the downloads belong to.
 */
class ServerSettings(context: Context) {
    private val prefs = context.getSharedPreferences("settings", Context.MODE_PRIVATE)
    private val _url = MutableStateFlow(prefs.getString(KEY_URL, null))
    val url: StateFlow<String?> = _url

    /** Null if it was never read (the app was updated, or an older server). */
    var libraryId: String? = prefs.getString(KEY_LIBRARY, null)
        private set

    fun setUrl(url: String, libraryId: String?) {
        prefs.edit {
            putString(KEY_URL, url)
            putString(KEY_LIBRARY, libraryId)
        }
        this.libraryId = libraryId
        _url.value = url
    }

    fun setLibraryId(libraryId: String?) {
        prefs.edit { putString(KEY_LIBRARY, libraryId) }
        this.libraryId = libraryId
    }

    private companion object {
        const val KEY_URL = "server_url"
        const val KEY_LIBRARY = "library_id"
    }
}

/** `192.168.0.10:4747` → `http://192.168.0.10:4747`; null if it is not a valid address. */
fun normalizeServerUrl(input: String): String? {
    val trimmed = input.trim().trimEnd('/')
    if (trimmed.isEmpty()) return null
    val withScheme = if ("://" in trimmed) trimmed else "http://$trimmed"
    return withScheme.toHttpUrlOrNull()?.toString()?.trimEnd('/')
}

fun streamUrl(server: String, trackId: Long) = "$server/api/stream/$trackId"

fun artworkUrl(server: String, coverId: String) = "$server/api/artwork/$coverId"

/** In the LAN connecting takes milliseconds: an unreachable server should fail soon, not in 10 s. */
const val CONNECT_TIMEOUT_SECONDS = 3L

/** For the API, the covers and the downloads of covers (see MelomanoApp.http). */
fun createHttpClient(interceptor: Interceptor): OkHttpClient = OkHttpClient.Builder()
    .connectTimeout(CONNECT_TIMEOUT_SECONDS, TimeUnit.SECONDS)
    .addInterceptor(interceptor)
    .build()

/**
 * `timeoutSeconds` limits each whole request, e.g. to find out quickly if the server is there.
 * `answerSeconds` is how long to wait for an answer, instead of the usual 10 seconds.
 */
fun createApi(
    server: String,
    client: OkHttpClient,
    timeoutSeconds: Long? = null,
    answerSeconds: Long? = null,
): MelomanoApi =
    Retrofit.Builder()
        .baseUrl("$server/")
        .client(
            client.newBuilder()
                .apply { timeoutSeconds?.let { callTimeout(it, TimeUnit.SECONDS) } }
                .apply { answerSeconds?.let { readTimeout(it, TimeUnit.SECONDS) } }
                .build(),
        )
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
        .build()
        .create(MelomanoApi::class.java)

/** Problems of moving or deleting an album that the user can do something about. */
private val MESSAGES = mapOf(
    "album_exists" to "Ese disco ya está ahí",
    "destination_exists" to "Ya hay una carpeta con ese nombre en el destino",
    "disk_full" to "No hay espacio en el disco de destino",
    "files_unavailable" to "No se encuentran los archivos del disco. Probá actualizar la biblioteca desde la web",
    "not_writable" to "El server no tiene permiso para modificar la carpeta de música",
    "scan_in_progress" to "Se está actualizando la biblioteca. Probá cuando termine",
    "section_not_configured" to "Falta configurar esa carpeta en el server",
)

/** A message for the user: what the server answered, or a connection problem. */
fun errorMessage(error: Throwable): String = when (error) {
    is HttpException -> {
        val body = error.response()?.errorBody()?.string()
        body?.let { runCatching { json.decodeFromString<ApiErrorBody>(it).error }.getOrNull() }
            ?.let { MESSAGES[it.code] ?: it.message }
            ?: "Error del server (${error.code()})"
    }
    is IOException -> "No se pudo conectar con el server"
    // Usually an address that is not a Melómano server.
    is SerializationException -> "Respuesta inesperada del server"
    else -> error.message ?: "Error inesperado"
}
