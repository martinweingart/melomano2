package ar.melomano.offline

import android.content.Context
import android.net.Uri
import androidx.annotation.OptIn
import androidx.core.net.toUri
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.NoOpCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import androidx.media3.exoplayer.offline.Download
import androidx.media3.exoplayer.offline.DownloadManager
import androidx.media3.exoplayer.offline.DownloadRequest
import androidx.media3.exoplayer.offline.DownloadService
import androidx.room.Room
import ar.melomano.data.AlbumDetail
import ar.melomano.data.MelomanoApi
import ar.melomano.data.PlaylistDetail
import ar.melomano.data.CONNECT_TIMEOUT_SECONDS
import ar.melomano.data.ServerSettings
import ar.melomano.data.TrackSummary
import ar.melomano.data.artworkUrl
import ar.melomano.data.streamUrl
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import retrofit2.HttpException
import java.io.File
import java.util.concurrent.Executors

/** The download of one track's file. */
data class TrackDownload(val state: State, val bytes: Long) {
    enum class State { PENDING, DONE, FAILED }
}

/**
 * Songs, albums and playlists downloaded to play without the server. Room keeps what was
 * downloaded (the collections and their tracks) and Media3's DownloadManager keeps the
 * files, one download per track (its id is the track id). ExoPlayer reads a track from
 * there when it is downloaded, through dataSourceFactory().
 *
 * A file stays while some collection has its track, so removing an album does not delete
 * a song that a playlist also has.
 */
@OptIn(UnstableApi::class)
class Downloads(context: Context, private val settings: ServerSettings, private val client: OkHttpClient) {
    private val context = context.applicationContext
    private val scope = MainScope()
    private val dao = Room.databaseBuilder(context, OfflineDb::class.java, "offline.db").build().dao()
    private val databaseProvider = StandaloneDatabaseProvider(context)
    private val cache = SimpleCache(File(context.filesDir, "downloads"), NoOpCacheEvictor(), databaseProvider)
    private val http = DefaultHttpDataSource.Factory()
        .setConnectTimeoutMs((CONNECT_TIMEOUT_SECONDS * 1000).toInt())
    private val coverDir = File(context.filesDir, "covers")

    // Collections change one at a time, so two of them never fight over a shared track.
    private val mutex = Mutex()

    /** DownloadManager runs on the main thread: it is only touched from there. */
    val manager = DownloadManager(context, databaseProvider, cache, http, Executors.newFixedThreadPool(2))

    private val _tracks = MutableStateFlow<Map<Long, TrackDownload>>(emptyMap())

    /** The download of each track that has one. */
    val tracks: StateFlow<Map<Long, TrackDownload>> = _tracks

    val collections: StateFlow<List<CollectionSummary>> =
        dao.collections().stateIn(scope, SharingStarted.Eagerly, emptyList())

    init {
        manager.addListener(object : DownloadManager.Listener {
            override fun onInitialized(downloadManager: DownloadManager) {
                val all = mutableMapOf<Long, TrackDownload>()
                downloadManager.downloadIndex.getDownloads().use { cursor ->
                    while (cursor.moveToNext()) {
                        val download = cursor.download
                        val id = download.request.id.toLongOrNull() ?: continue
                        download.toTrackDownload()?.let { all[id] = it }
                    }
                }
                _tracks.value = all
                scope.launch { reconcile() }
            }

            override fun onDownloadChanged(manager: DownloadManager, download: Download, finalException: Exception?) {
                val id = download.request.id.toLongOrNull() ?: return
                val state = download.toTrackDownload()
                _tracks.value = if (state == null) _tracks.value - id else _tracks.value + (id to state)
            }

            override fun onDownloadRemoved(manager: DownloadManager, download: Download) {
                val id = download.request.id.toLongOrNull() ?: return
                _tracks.value -= id
            }
        })
    }

    /** Reads tracks from the downloads when they are there, and from the server otherwise. */
    fun dataSourceFactory(): DataSource.Factory =
        CacheDataSource.Factory()
            .setCache(cache)
            .setUpstreamDataSourceFactory(http)
            // Streaming does not fill the cache: only downloads go there.
            .setCacheWriteDataSinkFactory(null)

    suspend fun hasAny() = dao.collectionList().isNotEmpty()

    fun tracksOf(kind: Kind, id: Long) = dao.tracksOf(kind, id)

    fun allTracks() = dao.allTracks()

    fun coverFile(coverId: String): File? = File(coverDir, coverId).takeIf { it.exists() }

    /** For the notification: the downloaded cover when there is one. */
    fun artworkUri(server: String, coverId: String): Uri =
        coverFile(coverId)?.toUri() ?: artworkUrl(server, coverId).toUri()

    suspend fun download(track: TrackSummary) =
        save(CollectionEntity(Kind.TRACK, track.id, track.title, track.artist.name, track.coverId, now()), listOf(track))

    suspend fun download(album: AlbumDetail) = save(album.toCollection(now()), album.tracks)

    suspend fun download(playlist: PlaylistDetail) = save(playlist.toCollection(now()), playlist.items.map { it.track })

    /** Updates a downloaded album or playlist with what the server returned for it. */
    suspend fun update(album: AlbumDetail) {
        val current = find(Kind.ALBUM, album.id) ?: return
        save(album.toCollection(current.addedAt), album.tracks)
    }

    suspend fun update(playlist: PlaylistDetail) {
        val current = find(Kind.PLAYLIST, playlist.id) ?: return
        save(playlist.toCollection(current.addedAt), playlist.items.map { it.track })
    }

    suspend fun remove(kind: Kind, id: Long) = mutex.withLock {
        dao.deleteCollection(kind, id)
        removeOrphans()
    }

    suspend fun removeAll() = mutex.withLock {
        dao.deleteAll()
        dao.deleteOrphans()
        withContext(Dispatchers.Main) { manager.removeAllDownloads() }
        withContext(Dispatchers.IO) { coverDir.deleteRecursively() }
    }

    /**
     * Brings the downloaded albums and playlists up to date with the server: new songs are
     * downloaded and removed ones deleted. One that no longer exists is removed. Stops at
     * the first connection error. Songs downloaded by themselves are not checked.
     */
    suspend fun refresh(api: MelomanoApi) {
        for (collection in dao.collectionList()) {
            try {
                when (collection.kind) {
                    Kind.ALBUM -> update(api.album(collection.id))
                    Kind.PLAYLIST -> update(api.playlist(collection.id))
                    Kind.TRACK -> {}
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: HttpException) {
                if (e.code() == 404) remove(collection.kind, collection.id)
            } catch (e: Exception) {
                return
            }
        }
    }

    /**
     * Downloads again the tracks whose download failed or did not finish (with the current
     * address of the server), and deletes downloads that no collection has. Also fixes
     * whatever a crash between Room and the DownloadManager left behind.
     */
    suspend fun reconcile() = mutex.withLock {
        // Until then the finished downloads are unknown, and adding them again would restart them.
        if (!withContext(Dispatchers.Main) { manager.isInitialized }) return@withLock
        val ids = dao.trackIds().toSet()
        withContext(Dispatchers.Main) {
            for (id in _tracks.value.keys) if (id !in ids) manager.removeDownload(id.toString())
            requestMissing(ids)
        }
        saveCovers()
    }

    private suspend fun find(kind: Kind, id: Long) = dao.collectionList().find { it.kind == kind && it.id == id }

    private suspend fun save(collection: CollectionEntity, tracks: List<TrackSummary>) = mutex.withLock {
        dao.save(collection, tracks)
        removeOrphans()
        withContext(Dispatchers.Main) { requestMissing(tracks.map { it.id }.toSet()) }
        saveCovers()
    }

    private suspend fun removeOrphans() {
        val orphans = dao.orphanIds()
        dao.deleteOrphans()
        withContext(Dispatchers.Main) { for (id in orphans) manager.removeDownload(id.toString()) }
        val used = dao.coverIds().toSet()
        withContext(Dispatchers.IO) { coverDir.listFiles()?.forEach { if (it.name !in used) it.delete() } }
    }

    /**
     * Adds the downloads of the tracks that did not finish, or updates their address if they
     * already have one. On the main thread.
     */
    private fun requestMissing(trackIds: Set<Long>) {
        val server = settings.url.value ?: return
        val missing = trackIds.filter { _tracks.value[it]?.state != TrackDownload.State.DONE }
        if (missing.isEmpty()) return
        for (trackId in missing) {
            manager.addDownload(
                DownloadRequest.Builder(trackId.toString(), streamUrl(server, trackId).toUri())
                    .setCustomCacheKey(cacheKey(trackId))
                    .build(),
            )
        }
        // Keeps the process alive and shows the progress. It fails with the app in the
        // background; the downloads go on while the process lives.
        runCatching { DownloadService.start(context, DownloadsService::class.java) }
    }

    /** Downloads the covers that are missing. A failed one is tried again next time. */
    private suspend fun saveCovers() = withContext(Dispatchers.IO) {
        val server = settings.url.value ?: return@withContext
        coverDir.mkdirs()
        for (coverId in dao.coverIds()) {
            val file = File(coverDir, coverId)
            if (file.exists()) continue
            try {
                client.newCall(Request.Builder().url(artworkUrl(server, coverId)).build()).execute().use { response ->
                    val body = response.body
                    if (!response.isSuccessful || body == null) return@use
                    val tmp = File(coverDir, "$coverId.tmp")
                    tmp.outputStream().use { body.byteStream().copyTo(it) }
                    tmp.renameTo(file)
                }
            } catch (e: Exception) {
                return@withContext
            }
        }
    }

    private fun now() = System.currentTimeMillis()

    companion object {
        /** The key of a track in the cache, the same in its download and in the player. */
        fun cacheKey(trackId: Long) = trackId.toString()
    }
}

private fun Download.toTrackDownload(): TrackDownload? = when (state) {
    Download.STATE_COMPLETED -> TrackDownload(TrackDownload.State.DONE, bytesDownloaded)
    Download.STATE_FAILED -> TrackDownload(TrackDownload.State.FAILED, bytesDownloaded)
    Download.STATE_REMOVING -> null
    // Queued, downloading, restarting, or waiting for the network.
    else -> TrackDownload(TrackDownload.State.PENDING, bytesDownloaded)
}

private fun AlbumDetail.toCollection(addedAt: Long) =
    CollectionEntity(Kind.ALBUM, id, title, artist.name, coverId, addedAt)

private fun PlaylistDetail.toCollection(addedAt: Long) =
    CollectionEntity(Kind.PLAYLIST, id, name, description, coverId, addedAt)
