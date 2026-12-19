package ar.melomano.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import ar.melomano.R
import ar.melomano.data.AlbumSummary
import ar.melomano.data.ArtistSummary
import ar.melomano.data.GenreSummary
import ar.melomano.data.PlaylistSummary
import ar.melomano.data.Section
import ar.melomano.data.TrackSummary
import ar.melomano.data.artworkUrl
import ar.melomano.ui.LocalActions
import ar.melomano.ui.LocalAvailability
import ar.melomano.ui.LocalServer
import ar.melomano.ui.LocalTrackDownloads
import ar.melomano.offline.TrackDownload
import ar.melomano.ui.albums
import ar.melomano.ui.formatDuration
import ar.melomano.ui.label
import ar.melomano.ui.formatLength
import ar.melomano.ui.songs
import coil3.compose.AsyncImage

/** Dims what cannot be played without the server (see Availability). */
private fun Modifier.dimmedUnless(available: Boolean) = if (available) this else alpha(0.38f)

/** The cover of an album or track, or a note when there is none. */
@Composable
fun Cover(coverId: String?, size: Dp, modifier: Modifier = Modifier, corner: Dp = 4.dp) {
    val shape = RoundedCornerShape(corner)
    val placeholder = painterResource(R.drawable.ic_music_note)
    Box(
        modifier
            .size(size)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surfaceVariant),
        contentAlignment = Alignment.Center,
    ) {
        if (coverId == null) {
            Icon(placeholder, null, Modifier.size(size / 2), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            val server = LocalServer.current
            val downloads = LocalActions.current.downloads
            AsyncImage(
                // The downloaded one shows without the server.
                model = remember(coverId) { downloads.coverFile(coverId) ?: artworkUrl(server, coverId) },
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.size(size),
            )
        }
    }
}

/**
 * A track. `number` shows the track number instead of the cover (album pages), and the
 * track that is playing is highlighted.
 */
@Composable
fun TrackRow(
    track: TrackSummary,
    onClick: () -> Unit,
    onMore: () -> Unit,
    number: Boolean = false,
    showArtist: Boolean = true,
    current: Boolean = LocalActions.current.player.current?.id == track.id,
) {
    val color = if (current) MaterialTheme.colorScheme.primary else Color.Unspecified
    ListItem(
        modifier = Modifier.clickable(onClick = onClick).dimmedUnless(LocalAvailability.current.track(track.id)),
        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
        leadingContent = {
            if (number) {
                Text(
                    track.trackNumber?.toString() ?: "",
                    modifier = Modifier.width(28.dp),
                    textAlign = TextAlign.End,
                    color = if (current) color else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                Cover(track.coverId, 48.dp)
            }
        },
        headlineContent = {
            Text(track.title, color = color, maxLines = 1, overflow = TextOverflow.Ellipsis)
        },
        supportingContent = {
            val details = if (showArtist && !number) "${track.artist.name} · ${track.album.title}" else track.artist.name
            if (showArtist) Text(details, maxLines = 1, overflow = TextOverflow.Ellipsis)
        },
        trailingContent = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                DownloadIcon(LocalTrackDownloads.current[track.id])
                Text(formatDuration(track.durationMs), style = MaterialTheme.typography.bodySmall)
                AppIcon(R.drawable.ic_more, "Más acciones para ${track.title}", onMore)
            }
        },
    )
}

/** Downloaded, downloading or failed; nothing if the track has no download. */
@Composable
fun DownloadIcon(download: TrackDownload?) {
    val modifier = Modifier
        .padding(end = 8.dp)
        .size(16.dp)
    when (download?.state) {
        null -> {}
        TrackDownload.State.DONE ->
            Icon(painterResource(R.drawable.ic_download_done), "Descargada", modifier, MaterialTheme.colorScheme.primary)
        TrackDownload.State.PENDING -> CircularProgressIndicator(modifier.padding(2.dp), strokeWidth = 1.5.dp)
        TrackDownload.State.FAILED ->
            Icon(painterResource(R.drawable.ic_error), "No se pudo descargar", modifier, MaterialTheme.colorScheme.error)
    }
}

@Composable
fun AlbumRow(album: AlbumSummary, onClick: () -> Unit) {
    ListItem(
        modifier = Modifier.clickable(onClick = onClick).dimmedUnless(LocalAvailability.current.album(album.id)),
        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
        leadingContent = { Cover(album.coverId, 56.dp) },
        headlineContent = { Text(album.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        supportingContent = {
            Text(
                listOfNotNull(album.trialLabel(), album.artist.name, album.year?.toString()).joinToString(" · "),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        },
    )
}

private fun AlbumSummary.trialLabel() = if (section == Section.TRIAL) section.label else null

/** An album in a grid or a horizontal row. With `onMore` it has a "⋯" button. */
@Composable
fun AlbumCard(
    album: AlbumSummary,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    showArtist: Boolean = true,
    showTrial: Boolean = true,
    onMore: (() -> Unit)? = null,
) {
    Column(
        modifier
            .dimmedUnless(LocalAvailability.current.album(album.id))
            .clip(RoundedCornerShape(8.dp))
            .clickable(onClick = onClick)
            .padding(8.dp),
    ) {
        // The cover takes the card's width.
        androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxWidth()) {
            Cover(album.coverId, maxWidth, corner = 6.dp)
        }
        Text(
            album.title,
            modifier = Modifier.padding(top = 6.dp),
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        val details = listOfNotNull(
            album.trialLabel().takeIf { showTrial },
            album.artist.name.takeIf { showArtist },
            album.year?.toString(),
        )
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                details.joinToString(" · "),
                modifier = Modifier.weight(1f),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (onMore != null) AppIcon(R.drawable.ic_more, "Más acciones para ${album.title}", onMore)
        }
    }
}

@Composable
fun ArtistRow(artist: ArtistSummary, onClick: () -> Unit) {
    ListItem(
        modifier = Modifier.clickable(onClick = onClick).dimmedUnless(LocalAvailability.current.artist(artist.id)),
        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
        leadingContent = {
            Box(
                Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.secondaryContainer),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(R.drawable.ic_person),
                    null,
                    tint = MaterialTheme.colorScheme.onSecondaryContainer,
                )
            }
        },
        headlineContent = { Text(artist.name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        supportingContent = { Text("${albums(artist.albumCount)} · ${songs(artist.trackCount)}") },
    )
}

@Composable
fun GenreRow(genre: GenreSummary, onClick: () -> Unit) {
    ListItem(
        modifier = Modifier.clickable(onClick = onClick).dimmedUnless(LocalAvailability.current.genre(genre.id)),
        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
        headlineContent = { Text(genre.name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        supportingContent = { Text(songs(genre.trackCount)) },
    )
}

@Composable
fun PlaylistRow(playlist: PlaylistSummary, onClick: () -> Unit) {
    ListItem(
        modifier = Modifier.clickable(onClick = onClick).dimmedUnless(LocalAvailability.current.playlist(playlist.id)),
        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
        leadingContent = { Cover(playlist.coverId, 56.dp) },
        headlineContent = { Text(playlist.name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        supportingContent = { Text("${songs(playlist.trackCount)} · ${formatLength(playlist.durationMs)}") },
    )
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier.padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 4.dp),
        style = MaterialTheme.typography.titleMedium,
    )
}
