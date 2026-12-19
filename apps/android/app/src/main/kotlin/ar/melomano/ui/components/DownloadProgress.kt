package ar.melomano.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import ar.melomano.R
import ar.melomano.offline.TrackDownload
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalTrackDownloads

/**
 * How many of these tracks finished downloading, and the failed ones with "Reintentar".
 * `showDone` says "Descargado" when all of them did.
 */
@Composable
fun DownloadProgress(trackIds: List<Long>, showDone: Boolean = true) {
    val actions = LocalActions.current
    val states = LocalTrackDownloads.current
    val ids = trackIds.distinct()
    if (ids.isEmpty()) return
    val done = ids.count { states[it]?.state == TrackDownload.State.DONE }
    val failed = ids.count { states[it]?.state == TrackDownload.State.FAILED }
    Column(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
        if (done == ids.size) {
            if (showDone) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        painterResource(R.drawable.ic_download_done),
                        null,
                        Modifier.size(18.dp),
                        MaterialTheme.colorScheme.primary,
                    )
                    Spacer(Modifier.size(6.dp))
                    Text("Descargado", style = MaterialTheme.typography.bodyMedium)
                }
            }
            return@Column
        }
        Text("Descargadas $done de ${ids.size}", style = MaterialTheme.typography.bodyMedium)
        LinearProgressIndicator(
            progress = { done.toFloat() / ids.size },
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 6.dp)
                .height(4.dp),
        )
        if (failed > 0) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (failed == 1) "1 no se pudo descargar" else "$failed no se pudieron descargar",
                    modifier = Modifier.weight(1f),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.error,
                )
                TextButton(onClick = { actions.inBackground { actions.downloads.reconcile() } }) { Text("Reintentar") }
            }
        }
    }
}
