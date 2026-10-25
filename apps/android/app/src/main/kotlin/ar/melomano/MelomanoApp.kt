package ar.melomano

import android.app.Application
import ar.melomano.data.MelomanoApi
import ar.melomano.data.ServerSettings
import ar.melomano.data.createApi
import ar.melomano.offline.Downloads

/** Holds what the activity and the playback service share. No DI framework. */
class MelomanoApp : Application() {
    lateinit var settings: ServerSettings
        private set
    lateinit var downloads: Downloads
        private set

    private var api: Pair<String, MelomanoApi>? = null

    override fun onCreate() {
        super.onCreate()
        settings = ServerSettings(this)
        downloads = Downloads(this, settings)
    }

    /** The API of the configured server, created again if the address changed. */
    fun api(): MelomanoApi {
        val server = checkNotNull(settings.url.value) { "No server configured" }
        api?.let { (url, api) -> if (url == server) return api }
        return createApi(server).also { api = server to it }
    }
}
