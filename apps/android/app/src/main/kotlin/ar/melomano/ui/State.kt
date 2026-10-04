package ar.melomano.ui

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import ar.melomano.MelomanoApp
import ar.melomano.data.MelomanoApi
import ar.melomano.data.Page
import ar.melomano.data.errorMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

val Context.app get() = applicationContext as MelomanoApp

/** A ViewModel of the current screen (its back stack entry), created with the API. */
@Composable
inline fun <reified VM : ViewModel> screenViewModel(
    key: String? = null,
    crossinline create: (api: () -> MelomanoApi) -> VM,
): VM {
    val app = LocalContext.current.app
    return viewModel(key = key) { create(app::api) }
}

sealed interface Loadable<out T> {
    data object Loading : Loadable<Nothing>
    data class Failed(val message: String) : Loadable<Nothing>
    data class Ready<T>(val data: T) : Loadable<T>
}

/** Something loaded once, that can be reloaded (keeping what it shows meanwhile). */
class LoadVm<T>(private val load: suspend () -> T) : ViewModel() {
    var state by mutableStateOf<Loadable<T>>(Loadable.Loading)
        private set
    private var job: Job? = null

    init {
        reload()
    }

    fun reload() {
        job?.cancel()
        job = viewModelScope.launch {
            state = try {
                Loadable.Ready(load())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (state is Loadable.Ready) return@launch else Loadable.Failed(errorMessage(e))
            }
        }
    }
}

/** A paginated listing that loads 100 more each time the end of the list shows up. */
class Paged<T>(
    private val scope: CoroutineScope,
    private val fetch: suspend (offset: Int, limit: Int) -> Page<T>,
) {
    val items = mutableStateListOf<T>()
    var total by mutableStateOf<Int?>(null)
        private set
    var loading by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    val done get() = total.let { it != null && items.size >= it }

    // Results of a load that started before a reset are dropped.
    private var generation = 0

    fun loadMore() {
        if (loading || done || error != null) return
        loading = true
        val gen = generation
        scope.launch {
            try {
                val page = fetch(items.size, 100)
                if (gen != generation) return@launch
                items += page.items
                // An empty page ends the listing even if the total changed meanwhile.
                total = if (page.items.isEmpty()) items.size else page.total
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (gen == generation) error = errorMessage(e)
            } finally {
                if (gen == generation) loading = false
            }
        }
    }

    fun retry() {
        error = null
        loadMore()
    }

    fun reset() {
        generation++
        items.clear()
        total = null
        error = null
        loading = false
        loadMore()
    }
}

/** A sortable paginated listing. The first sort is the default. */
class BrowseVm<T>(
    val sorts: List<Pair<String, String>>,
    private val fetch: suspend (sort: String, offset: Int, limit: Int) -> Page<T>,
) : ViewModel() {
    var sort by mutableStateOf(sorts.first().first)
        private set
    val list = Paged(viewModelScope) { offset, limit -> fetch(sort, offset, limit) }

    fun changeSort(sort: String) {
        if (sort == this.sort) return
        this.sort = sort
        list.reset()
    }
}
