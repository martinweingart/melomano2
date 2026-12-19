package ar.melomano.ui.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalTrackDownloads
import ar.melomano.ui.components.DownloadProgress
import ar.melomano.ui.formatSize
import ar.melomano.ui.songs

/** The space the downloads take, the ones that are missing or failed, and deleting them all. */
@Composable
fun DownloadsSection() {
    val actions = LocalActions.current
    val downloads = LocalTrackDownloads.current
    var confirming by remember { mutableStateOf(false) }

    Column {
        Text("Descargas", Modifier.padding(horizontal = 16.dp), style = MaterialTheme.typography.titleMedium)
        Text(
            if (downloads.isEmpty()) {
                "Todavía no descargaste nada. Elegí «Descargar» en el menú de una canción, un álbum o una playlist."
            } else {
                "${songs(downloads.size)} · ${formatSize(downloads.values.sumOf { it.bytes })}"
            },
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (downloads.isEmpty()) return@Column
        DownloadProgress(downloads.keys.toList(), showDone = false)
        OutlinedButton(onClick = { confirming = true }, Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
            Text("Borrar todas las descargas")
        }
    }

    if (confirming) {
        AlertDialog(
            onDismissRequest = { confirming = false },
            title = { Text("Borrar todas las descargas") },
            text = { Text("Se borran del teléfono. En el server no cambia nada.") },
            confirmButton = {
                TextButton(onClick = {
                    confirming = false
                    actions.inBackground { actions.downloads.removeAll() }
                }) { Text("Borrar") }
            },
            dismissButton = { TextButton(onClick = { confirming = false }) { Text("Cancelar") } },
        )
    }
}
