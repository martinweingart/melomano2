@file:OptIn(ExperimentalMaterial3Api::class)

package ar.melomano.ui.components

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import ar.melomano.R

/** A screen with its top bar. `onBack` adds the back arrow. */
@Composable
fun Screen(
    title: String,
    /** Instead of the title, e.g. the mode switch. */
    header: (@Composable () -> Unit)? = null,
    onBack: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {},
    floatingActionButton: @Composable () -> Unit = {},
    content: @Composable (PaddingValues) -> Unit,
) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { if (header != null) header() else Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = {
                    if (onBack != null) {
                        IconButton(onClick = onBack) {
                            Icon(painterResource(R.drawable.ic_arrow_back), contentDescription = "Volver")
                        }
                    }
                },
                actions = actions,
            )
        },
        floatingActionButton = floatingActionButton,
        content = content,
    )
}

@Composable
fun AppIcon(icon: Int, description: String?, onClick: () -> Unit) {
    IconButton(onClick = onClick) { Icon(painterResource(icon), contentDescription = description) }
}

/** A top bar button that picks the order of a listing. */
@Composable
fun <T> SortMenu(sorts: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit) {
    var open by remember { mutableStateOf(false) }
    AppIcon(R.drawable.ic_sort, "Ordenar") { open = true }
    DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
        for ((value, label) in sorts) {
            DropdownMenuItem(
                text = { Text(label) },
                onClick = {
                    open = false
                    onSelect(value)
                },
                trailingIcon = {
                    if (value == selected) Icon(painterResource(R.drawable.ic_check), contentDescription = null)
                },
            )
        }
    }
}
