package ar.melomano.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import okhttp3.Interceptor
import java.io.IOException

/**
 * Whether the server answers. It learns it from the app's requests (see `interceptor`) and
 * from Android's network changes. While offline, it checks again every 5 seconds.
 * `ping` asks the server something with a short timeout.
 */
class ServerStatus(context: Context, private val settings: ServerSettings, private val ping: suspend () -> Unit) {
    private val scope = MainScope()
    private val _online = MutableStateFlow(true)
    val online: StateFlow<Boolean> = _online
    private var retries: Job? = null

    /**
     * Any answer of the server means it is there, even an error; a connection problem means it
     * is not. Requests to other addresses (e.g. checking a new one) and cancelled ones do not count.
     */
    val interceptor = Interceptor { chain ->
        val request = chain.request()
        val ours = settings.url.value?.let { request.url.toString().startsWith(it) } == true
        try {
            chain.proceed(request).also { if (ours) scope.launch { reached() } }
        } catch (e: IOException) {
            if (ours && !chain.call().isCanceled()) scope.launch { lost() }
            throw e
        }
    }

    init {
        // Also called right away with the current network, so it checks on start.
        context.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(
            object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) = check()

                override fun onLost(network: Network) = check()
            },
        )
    }

    fun check() {
        if (settings.url.value == null) return
        scope.launch { if (answers()) reached() else lost() }
    }

    fun lost() {
        if (!_online.value) return
        _online.value = false
        retries?.cancel()
        retries = scope.launch {
            while (true) {
                delay(5_000)
                if (answers()) break
            }
            reached()
        }
    }

    private fun reached() {
        if (_online.value) return
        retries?.cancel()
        retries = null
        _online.value = true
    }

    private suspend fun answers() = try {
        ping()
        true
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        false
    }
}
