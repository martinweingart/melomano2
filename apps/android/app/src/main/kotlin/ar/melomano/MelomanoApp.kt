package ar.melomano

import android.app.Application
import ar.melomano.data.CatalogStore
import ar.melomano.data.MelomanoApi
import ar.melomano.data.ModeSetting
import ar.melomano.data.ServerSettings
import ar.melomano.data.ServerStatus
import ar.melomano.data.createApi
import ar.melomano.data.createHttpClient
import ar.melomano.offline.Downloads
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import okhttp3.OkHttpClient

/** Holds what the activity and the playback service share. No DI framework. */
class MelomanoApp : Application(), SingletonImageLoader.Factory {
    lateinit var settings: ServerSettings
        private set
    lateinit var status: ServerStatus
        private set

    /** Every request to the server goes through here, so `status` knows if it answers. */
    lateinit var http: OkHttpClient
        private set
    lateinit var downloads: Downloads
        private set

    lateinit var catalog: CatalogStore
        private set

    lateinit var mode: ModeSetting
        private set

    private var api: Pair<String, MelomanoApi>? = null

    override fun onCreate() {
        super.onCreate()
        settings = ServerSettings(this)
        mode = ModeSetting(this)
        status = ServerStatus(this, settings) {
            createApi(checkNotNull(settings.url.value), http, timeoutSeconds = 3).health()
        }
        http = createHttpClient(status.interceptor)
        downloads = Downloads(this, settings, http)
        catalog = CatalogStore(this, settings, downloads, ::api)
    }

    /** Covers with the short connect timeout, so they do not hold up everything without the server. */
    override fun newImageLoader(context: PlatformContext): ImageLoader =
        ImageLoader.Builder(context)
            .components { add(OkHttpNetworkFetcherFactory(callFactory = { http })) }
            .build()

    /** For changes that move files, which take long between disks: it waits 10 minutes. */
    fun slowApi(): MelomanoApi =
        createApi(checkNotNull(settings.url.value) { "No server configured" }, http, answerSeconds = 600)

    /** The API of the configured server, created again if the address changed. */
    fun api(): MelomanoApi {
        val server = checkNotNull(settings.url.value) { "No server configured" }
        api?.let { (url, api) -> if (url == server) return api }
        return createApi(server, http).also { api = server to it }
    }
}
