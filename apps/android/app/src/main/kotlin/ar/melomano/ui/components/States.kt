package ar.melomano.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import ar.melomano.ui.Loadable
import ar.melomano.ui.Paged

@Composable
fun Loading(modifier: Modifier = Modifier.fillMaxSize()) {
    Box(modifier.padding(24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
}

@Composable
fun Message(text: String, modifier: Modifier = Modifier.fillMaxSize(), onRetry: (() -> Unit)? = null) {
    Column(
        modifier.padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text,
            textAlign = TextAlign.Center,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (onRetry != null) TextButton(onClick = onRetry) { Text("Reintentar") }
    }
}

/** Loading, error with retry, or the content. */
@Composable
fun <T> LoadableContent(
    state: Loadable<T>,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier.fillMaxSize(),
    content: @Composable (T) -> Unit,
) {
    when (state) {
        Loadable.Loading -> Loading(modifier)
        is Loadable.Failed -> Message(state.message, modifier, onRetry)
        is Loadable.Ready -> content(state.data)
    }
}

/**
 * The last item of a paginated list: composing it (it is about to show up) loads the next
 * page. Shows the spinner, the error or the empty message.
 */
@Composable
fun <T> PagedFooter(list: Paged<T>, empty: String) {
    LaunchedEffect(list, list.items.size) { list.loadMore() }
    val error = list.error
    when {
        error != null -> Message(error, Modifier.fillMaxWidth(), list::retry)
        list.loading || !list.done -> Loading(Modifier.fillMaxWidth())
        list.items.isEmpty() -> Message(empty, Modifier.fillMaxWidth())
    }
}
