package ar.melomano

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import ar.melomano.player.PlayerConnection
import ar.melomano.ui.App
import ar.melomano.ui.theme.MelomanoTheme

class MainActivity : ComponentActivity() {
    private lateinit var player: PlayerConnection

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val settings = (application as MelomanoApp).settings
        player = PlayerConnection(this) { settings.url.value }
        setContent {
            MelomanoTheme { App(player) }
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
