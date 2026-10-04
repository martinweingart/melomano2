package ar.melomano.ui.detail

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import ar.melomano.R
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.Cover

/** The top of a detail page: cover (optional), title, a link line and a details line. */
@Composable
fun DetailHeader(
    title: String,
    details: String,
    coverId: String? = null,
    showCover: Boolean = false,
    link: String? = null,
    onLink: (() -> Unit)? = null,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (showCover) {
            Cover(coverId, 128.dp, corner = 8.dp)
            Spacer(Modifier.size(16.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.headlineSmall)
            if (link != null) {
                Text(
                    link,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .then(if (onLink != null) Modifier.clickable(onClick = onLink) else Modifier),
                )
            }
            Text(
                details,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 4.dp),
            )
        }
    }
}

/** "Reproducir" and a second action, or the "⋯" menu. */
@Composable
fun PlayButtons(
    onPlay: () -> Unit,
    enabled: Boolean = true,
    playLabel: String = "Reproducir",
    onEnqueue: (() -> Unit)? = null,
    onMore: (() -> Unit)? = null,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Button(onClick = onPlay, enabled = enabled) {
            Icon(painterResource(R.drawable.ic_play), null, Modifier.size(18.dp))
            Spacer(Modifier.size(6.dp))
            Text(playLabel)
        }
        if (onEnqueue != null) {
            OutlinedButton(onClick = onEnqueue, enabled = enabled) {
                Icon(painterResource(R.drawable.ic_add), null, Modifier.size(18.dp))
                Spacer(Modifier.size(6.dp))
                Text("Agregar a la cola")
            }
        }
        if (onMore != null) AppIcon(R.drawable.ic_more, "Más acciones", onMore)
    }
}
