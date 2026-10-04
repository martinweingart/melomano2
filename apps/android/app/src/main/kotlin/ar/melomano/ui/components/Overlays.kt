@file:OptIn(ExperimentalMaterial3Api::class)

package ar.melomano.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import ar.melomano.R
import ar.melomano.data.AddItems
import ar.melomano.data.MelomanoApi
import ar.melomano.data.NewPlaylist
import ar.melomano.data.PlaylistSummary
import ar.melomano.data.addTracks
import ar.melomano.data.errorMessage
import ar.melomano.ui.ActionSheet
import ar.melomano.ui.AddTarget
import ar.melomano.ui.Loadable
import ar.melomano.ui.LocalActions
import ar.melomano.ui.NewPlaylistRequest
import ar.melomano.ui.app
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** The sheets and dialogs of Overlays, drawn above every screen. */
@Composable
fun OverlayHost() {
    val overlays = LocalActions.current.overlays
    overlays.actions?.let { ActionsSheet(it) { overlays.actions = null } }
    overlays.addTo?.let { AddToPlaylistSheet(it) { overlays.addTo = null } }
    overlays.newPlaylist?.let { NewPlaylistDialog(it) { overlays.newPlaylist = null } }
}

@Composable
private fun ActionsSheet(sheet: ActionSheet, onDismiss: () -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(Modifier.navigationBarsPadding()) {
            Text(
                sheet.title,
                modifier = Modifier.padding(horizontal = 24.dp),
                style = MaterialTheme.typography.titleMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            sheet.subtitle?.let {
                Text(
                    it,
                    modifier = Modifier.padding(horizontal = 24.dp),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            HorizontalDivider(Modifier.padding(top = 12.dp))
            for (action in sheet.actions) {
                ListItem(
                    headlineContent = { Text(action.label) },
                    modifier = Modifier.clickable {
                        // Closed first, so an action can open another sheet.
                        onDismiss()
                        action.onClick()
                    },
                )
            }
        }
    }
}

private suspend fun MelomanoApi.add(playlistId: Long, target: AddTarget) {
    when (target) {
        is AddTarget.Tracks -> addTracks(playlistId, target.ids)
        is AddTarget.Album -> addToPlaylist(playlistId, AddItems(albumId = target.id))
    }
}

@Composable
private fun AddToPlaylistSheet(target: AddTarget, onDismiss: () -> Unit) {
    val actions = LocalActions.current
    val app = LocalContext.current.app
    var playlists by remember { mutableStateOf<Loadable<List<PlaylistSummary>>>(Loadable.Loading) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(attempt) {
        playlists = try {
            Loadable.Ready(app.api().playlists().items)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Loadable.Failed(errorMessage(e))
        }
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Text(
            "Agregar a playlist",
            modifier = Modifier.padding(horizontal = 24.dp),
            style = MaterialTheme.typography.titleMedium,
        )
        HorizontalDivider(Modifier.padding(top = 12.dp))
        LoadableContent(playlists, { attempt++ }, Modifier) { items ->
            LazyColumn(Modifier.navigationBarsPadding()) {
                item {
                    ListItem(
                        leadingContent = { Icon(painterResource(R.drawable.ic_add), null) },
                        headlineContent = { Text("Nueva playlist…") },
                        modifier = Modifier.clickable {
                            onDismiss()
                            actions.overlays.newPlaylist = NewPlaylistRequest(target)
                        },
                    )
                }
                items(items, key = { it.id }) { playlist ->
                    PlaylistRow(playlist) {
                        onDismiss()
                        // The sheet is gone before the request ends.
                        actions.scope.launch {
                            try {
                                app.api().add(playlist.id, target)
                                actions.notify("Agregado a «${playlist.name}»")
                            } catch (e: CancellationException) {
                                throw e
                            } catch (e: Exception) {
                                actions.notify(errorMessage(e))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NewPlaylistDialog(request: NewPlaylistRequest, onDismiss: () -> Unit) {
    val actions = LocalActions.current
    val app = LocalContext.current.app
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }

    fun create() {
        if (name.isBlank() || saving) return
        saving = true
        scope.launch {
            try {
                val playlist = app.api().createPlaylist(NewPlaylist(name.trim()))
                request.target?.let { app.api().add(playlist.id, it) }
                onDismiss()
                if (request.target == null) actions.nav.playlist(playlist.id)
                else actions.notify("Agregado a «${playlist.name}»")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                saving = false
                actions.notify(errorMessage(e))
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Nueva playlist") },
        text = {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it.take(200) },
                label = { Text("Nombre") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { create() }),
                modifier = Modifier.focusRequester(focus),
            )
        },
        confirmButton = {
            TextButton(onClick = ::create, enabled = name.isNotBlank() && !saving) { Text("Crear") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}
