package ar.melomano

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import ar.melomano.data.Section
import ar.melomano.player.PlayerConnection
import ar.melomano.ui.App
import ar.melomano.ui.LocalMode
import ar.melomano.ui.theme.MelomanoTheme

class MainActivity : ComponentActivity() {
    private lateinit var player: PlayerConnection

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val app = application as MelomanoApp
        player = PlayerConnection(this, { app.settings.url.value }, app.downloads)
        setContent {
            val saved by app.mode.mode.collectAsState()
            val catalog by app.catalog.catalog.collectAsState()
            // Without a place for classical music there is only one mode.
            val mode = if (catalog?.hasClassical == false) Section.MAIN else saved
            MelomanoTheme(classical = mode == Section.CLASSICAL) {
                CompositionLocalProvider(LocalMode provides mode) { App(player) }
            }
        }
    }

    // Connected to the playback service only while visible; the music goes on without it.
    override fun onStart() {
        super.onStart()
        player.connect()
    }

    override fun onStop() {
        player.disconnect()
        super.onStop()
    }
}
