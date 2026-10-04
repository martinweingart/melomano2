package ar.melomano.ui.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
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
 * it changed. Without `onBack` it is the first screen of the app.
 */
@Composable
fun ServerScreen(onBack: (() -> Unit)?, onSaved: (changed: Boolean) -> Unit) {
    val settings = LocalContext.current.app.settings
    val scope = rememberCoroutineScope()
    var input by remember { mutableStateOf(settings.url.value ?: "") }
    var checking by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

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
                createApi(url).health()
                val changed = url != settings.url.value
                settings.setUrl(url)
                onSaved(changed)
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
}
