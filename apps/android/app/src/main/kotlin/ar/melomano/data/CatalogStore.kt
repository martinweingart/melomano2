package ar.melomano.data

import android.content.Context
import android.os.SystemClock
import androidx.core.content.edit
import ar.melomano.offline.Downloads
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import retrofit2.HttpException
import java.io.File

/**
 * The phone's copy of the library: a file with the server's last answer, read when the app
 * starts. `sync` asks for a new one, which the server only sends if something changed (by
 * its ETag). When it does, the downloaded albums and playlists are updated too.
 */
class CatalogStore(
    context: Context,
    private val settings: ServerSettings,
    private val downloads: Downloads,
    private val api: () -> MelomanoApi,
) {
    private val scope = MainScope()
    private val file = File(context.filesDir, "catalog.json")
    private val prefs = context.getSharedPreferences("catalog", Context.MODE_PRIVATE)
    private val mutex = Mutex()
    private var lastSync: Long? = null

    private val _catalog = MutableStateFlow<Catalog?>(null)

    /** Null until the file is read, or if there was never one. */
    val catalog: StateFlow<Catalog?> = _catalog

    private val _error = MutableStateFlow<String?>(null)

    /** Why the last sync failed. It only matters without a catalog: with one, it goes on being used. */
    val error: StateFlow<String?> = _error

    private val _otherLibrary = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

    /** The server turned out to have another library: the old ids (e.g. in the queue) are of no use. */
    val otherLibrary: SharedFlow<Unit> = _otherLibrary

    init {
        scope.launch { mutex.withLock { load() } }
    }

    /** Syncs without waiting for it, unless it was done a moment ago. */
    fun requestSync() {
        scope.launch { sync(force = false) }
    }

    /** Syncs now, e.g. after changing something in the server. It never throws (see `error`). */
    suspend fun sync() {
        // In its own scope: leaving the screen that asked for it does not cancel it.
        scope.launch { sync(force = true) }.join()
    }

    /** Forgets the catalog, for a server with another library. */
    suspend fun clear() = mutex.withLock {
        prefs.edit { remove(KEY_ETAG) }
        withContext(Dispatchers.IO) { file.delete() }
        lastSync = null
        _error.value = null
        _catalog.value = null
    }

    private suspend fun sync(force: Boolean) = mutex.withLock {
        load()
        val recent = lastSync?.let { SystemClock.elapsedRealtime() - it < MIN_INTERVAL_MS } == true
        val server = settings.url.value
        if (server == null || (recent && !force)) return@withLock
        try {
            val response = api().catalog(prefs.getString(KEY_ETAG, null).takeIf { _catalog.value != null })
            // The address was changed meanwhile.
            if (server != settings.url.value) return@withLock
            if (response.code() != NOT_MODIFIED) {
                val text = response.body()?.string()
                if (!response.isSuccessful || text == null) throw HttpException(response)
                save(text, response.headers()["ETag"])
            }
            lastSync = SystemClock.elapsedRealtime()
            _error.value = null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            _error.value =
                if (e is HttpException && e.code() == 404) "Hay que actualizar el server de Melómano" else errorMessage(e)
        }
    }

    private suspend fun save(text: String, etag: String?) {
        val new = parse(text)
        val known = settings.libraryId
        if (known != null && known != new.libraryId) {
            downloads.removeAll()
            _otherLibrary.tryEmit(Unit)
        }
        settings.setLibraryId(new.libraryId)
        withContext(Dispatchers.IO) {
            val tmp = File(file.path + ".tmp")
            tmp.writeText(text)
            check(tmp.renameTo(file)) { "No se pudo guardar el catálogo" }
        }
        // After the file: with an old ETag it is only downloaded again.
        prefs.edit { putString(KEY_ETAG, etag) }
        publish(new)
    }

    /** Reads the saved catalog, the first time. One that cannot be read is downloaded again. */
    private suspend fun load() {
        if (_catalog.value != null) return
        try {
            val text = withContext(Dispatchers.IO) { if (file.exists()) file.readText() else null } ?: return
            publish(parse(text))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            withContext(Dispatchers.IO) { file.delete() }
        }
    }

    private suspend fun parse(text: String) =
        withContext(Dispatchers.Default) { Catalog(json.decodeFromString<CatalogData>(text)) }

    private fun publish(catalog: Catalog) {
        _catalog.value = catalog
        scope.launch(Dispatchers.Default) { catalog.prepare() }
        scope.launch { downloads.refresh(catalog) }
    }

    private companion object {
        const val KEY_ETAG = "etag"
        const val NOT_MODIFIED = 304
        const val MIN_INTERVAL_MS = 15_000L
    }
}
