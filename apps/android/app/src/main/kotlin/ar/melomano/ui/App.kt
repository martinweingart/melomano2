package ar.melomano.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import ar.melomano.MelomanoApp
import ar.melomano.R
import ar.melomano.data.createApi
import ar.melomano.player.PlayerConnection
import ar.melomano.ui.components.OverlayHost
import ar.melomano.ui.detail.AlbumScreen
import ar.melomano.ui.detail.ArtistScreen
import ar.melomano.ui.detail.GenreScreen
import ar.melomano.ui.downloads.DownloadedScreen
import ar.melomano.ui.downloads.DownloadsScreen
import ar.melomano.ui.library.LibraryScreen
import ar.melomano.ui.player.MiniPlayer
import ar.melomano.ui.player.NowPlayingScreen
import ar.melomano.ui.player.QueueScreen
import ar.melomano.ui.playlists.PlaylistScreen
import ar.melomano.ui.playlists.PlaylistsScreen
import ar.melomano.ui.search.SearchScreen
import ar.melomano.ui.settings.ServerScreen
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

private data class Tab(val route: Any, val label: String, val icon: Int)

private val TABS = listOf(
    Tab(LibraryRoute, "Biblioteca", R.drawable.ic_library),
    Tab(SearchRoute, "Buscar", R.drawable.ic_search),
    Tab(PlaylistsRoute, "Playlists", R.drawable.ic_playlist),
    Tab(DownloadsRoute, "Descargas", R.drawable.ic_download),
)

/** Opens a tab where it was left. */
private fun NavHostController.selectTab(route: Any) = navigate(route) {
    popUpTo(graph.findStartDestination().id) { saveState = true }
    launchSingleTop = true
    restoreState = true
}

@Composable
fun App(player: PlayerConnection) {
    val settings = LocalContext.current.app.settings
    val server by settings.url.collectAsState()
    val current = server
    if (current == null) {
        ServerScreen(onBack = null, onSaved = {})
        return
    }
    // A different server has other ids: the screens and the queue start over.
    androidx.compose.runtime.key(current) {
        Main(player, current)
    }
}

@Composable
private fun Main(player: PlayerConnection, server: String) {
    val nav = rememberNavController()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val overlays = remember { Overlays() }
    val app = LocalContext.current.app
    val actions = remember(nav, player) {
        UiActions(Navigator(nav), player, app.downloads, overlays, { scope.launch { snackbar.showSnackbar(it) } }, scope)
    }
    val trackDownloads by app.downloads.tracks.collectAsState()
    // Only the last failure: without the server, a queue can skip many tracks in a row.
    LaunchedEffect(player) { player.failures.collectLatest { snackbar.showSnackbar(it) } }
    LaunchedEffect(Unit) { checkServer(app, server, actions) }

    val entry by nav.currentBackStackEntryAsState()
    val destination = entry?.destination
    var tab by rememberSaveable { mutableIntStateOf(0) }
    LaunchedEffect(destination) {
        val index = TABS.indexOfFirst { destination?.hasRoute(it.route::class) == true }
        if (index >= 0) tab = index
    }
    val fullScreen = destination?.hasRoute(NowPlayingRoute::class) == true

    // Without the server the app goes to the downloads, unless the player or the queue is
    // open. When it answers again, the screens that failed load again (see screenViewModel).
    val online by app.status.online.collectAsState()
    var wasOffline by remember { mutableStateOf(false) }
    LaunchedEffect(online) {
        if (!online) {
            wasOffline = true
            val listening = destination?.hasRoute(NowPlayingRoute::class) == true ||
                destination?.hasRoute(QueueRoute::class) == true
            if (!listening && tab != TABS.lastIndex && app.downloads.hasAny()) nav.selectTab(DownloadsRoute)
        } else if (wasOffline) {
            wasOffline = false
            // Downloads that failed without the network go on.
            app.downloads.reconcile()
            app.downloads.refresh(app.api())
        }
    }

    CompositionLocalProvider(
        LocalActions provides actions,
        LocalServer provides server,
        LocalTrackDownloads provides trackDownloads,
    ) {
        Scaffold(
            contentWindowInsets = WindowInsets(0),
            snackbarHost = { SnackbarHost(snackbar) },
            bottomBar = {
                if (!fullScreen) {
                    Column {
                        if (!online) OfflineBanner(app.status::check)
                        MiniPlayer()
                        NavigationBar {
                            TABS.forEachIndexed { i, item ->
                                NavigationBarItem(
                                    selected = tab == i,
                                    onClick = {
                                        if (tab == i) {
                                            // Again on the current tab: back to its first screen.
                                            nav.popBackStack(item.route, inclusive = false)
                                        } else {
                                            nav.selectTab(item.route)
                                        }
                                    },
                                    icon = { Icon(painterResource(item.icon), contentDescription = null) },
                                    label = { Text(item.label) },
                                )
                            }
                        }
                    }
                }
            },
        ) { padding ->
            Box(
                Modifier
                    .padding(padding)
                    .consumeWindowInsets(padding),
            ) {
                NavHost(nav, startDestination = LibraryRoute) {
                    composable<LibraryRoute> { LibraryScreen() }
                    composable<SearchRoute> { SearchScreen() }
                    composable<PlaylistsRoute> { PlaylistsScreen() }
                    composable<DownloadsRoute> { DownloadsScreen() }
                    composable<DownloadedRoute> {
                        val route = it.toRoute<DownloadedRoute>()
                        DownloadedScreen(route.kind, route.id)
                    }
                    composable<AlbumRoute> { AlbumScreen(it.toRoute<AlbumRoute>().id) }
                    composable<ArtistRoute> { ArtistScreen(it.toRoute<ArtistRoute>().id) }
                    composable<GenreRoute> { GenreScreen(it.toRoute<GenreRoute>().id) }
                    composable<PlaylistRoute> { PlaylistScreen(it.toRoute<PlaylistRoute>().id) }
                    composable<NowPlayingRoute> { NowPlayingScreen() }
                    composable<QueueRoute> { QueueScreen() }
                    composable<SettingsRoute> {
                        ServerScreen(onBack = actions.nav::back) { changed ->
                            if (changed) player.clear() else actions.nav.back()
                        }
                    }
                }
            }
        }
        OverlayHost()
    }
}

@Composable
private fun OfflineBanner(onRetry: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.errorContainer) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(start = 16.dp, end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Sin conexión con el server", Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            TextButton(onClick = onRetry) { Text("Reintentar") }
        }
    }
}

/**
 * When the app opens: without the server it goes offline (see Main). With it, it checks
 * that the server still has the same library (its database could have been created again,
 * with other ids) and brings the downloads up to date.
 */
private suspend fun checkServer(app: MelomanoApp, server: String, actions: UiActions) {
    val health = try {
        createApi(server, app.http, timeoutSeconds = 3).health()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        null
    }
    if (health == null) {
        // A timeout cancels the request, so the interceptor does not count it.
        app.status.lost()
        return
    }
    val known = app.settings.libraryId
    if (known != null && health.libraryId != null && known != health.libraryId) {
        actions.player.clear()
        app.downloads.removeAll()
        actions.notify("El server tiene otra biblioteca: se vaciaron la cola y las descargas")
    }
    app.settings.setLibraryId(health.libraryId)
    app.downloads.refresh(app.api())
}
