package ar.melomano.ui.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import ar.melomano.data.createApi
import ar.melomano.data.errorMessage
import ar.melomano.data.normalizeServerUrl
import ar.melomano.ui.app
import ar.melomano.ui.components.Screen
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/**
 * The server's address, checked with /api/health before saving it. `onSaved` gets whether
 * it changed (then the queue is emptied, since its entries have the old address). Without
 * `onBack` it is the first screen of the app.
 *
 * The downloads belong to a library: they stay if the same server has a new address, and
 * are deleted (after asking) for a server with another library.
 */
@Composable
fun ServerScreen(onBack: (() -> Unit)?, onSaved: (changed: Boolean) -> Unit) {
    val app = LocalContext.current.app
    val settings = app.settings
    val scope = rememberCoroutineScope()
    var input by remember { mutableStateOf(settings.url.value ?: "") }
    var checking by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    // A server with another library, waiting for the user to accept deleting the downloads.
    var otherLibrary by remember { mutableStateOf<Pair<String, String?>?>(null) }

    suspend fun save(url: String, libraryId: String?) {
        val changed = url != settings.url.value || libraryId != settings.libraryId
        settings.setUrl(url, libraryId)
        // Unfinished downloads go on from the new address.
        app.downloads.reconcile()
        onSaved(changed)
    }

    fun connect() {
        val url = normalizeServerUrl(input)
        if (url == null) {
            error = "La dirección no es válida"
            return
        }
        checking = true
        error = null
        scope.launch {
            try {
                val libraryId = createApi(url, app.http).health().libraryId
                val known = settings.libraryId
                // Unknown, the same address is taken as the same server.
                val sameLibrary = if (known == null) url == settings.url.value else known == libraryId
                if (!sameLibrary && app.downloads.hasAny()) {
                    otherLibrary = url to libraryId
                } else {
                    save(url, libraryId)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = errorMessage(e)
            } finally {
                checking = false
            }
        }
    }

    Screen(title = if (onBack == null) "Melómano" else "Server", onBack = onBack) { padding ->
        Column(
            Modifier
                .padding(padding)
                .padding(16.dp),
        ) {
            Text(
                "Dirección del server de Melómano en tu red, con el puerto. Por ejemplo, 192.168.0.10:4747.",
                style = MaterialTheme.typography.bodyMedium,
            )
            OutlinedTextField(
                value = input,
                onValueChange = {
                    input = it
                    error = null
                },
                label = { Text("Server") },
                placeholder = { Text("192.168.0.10:4747") },
                singleLine = true,
                isError = error != null,
                supportingText = error?.let { { Text(it) } },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { connect() }),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 16.dp),
            )
            Button(onClick = ::connect, enabled = !checking && input.isNotBlank(), modifier = Modifier.padding(top = 8.dp)) {
                Text(if (checking) "Conectando…" else "Conectar")
            }
        }
    }

    otherLibrary?.let { (url, libraryId) ->
        AlertDialog(
            onDismissRequest = { otherLibrary = null },
            title = { Text("Otra biblioteca") },
            text = { Text("Este server tiene otra biblioteca. Las descargas son de la anterior y se van a borrar.") },
            confirmButton = {
                TextButton(onClick = {
                    otherLibrary = null
                    scope.launch {
                        app.downloads.removeAll()
                        save(url, libraryId)
                    }
                }) { Text("Borrar y conectar") }
            },
            dismissButton = { TextButton(onClick = { otherLibrary = null }) { Text("Cancelar") } },
        )
    }
}
