package ar.melomano.ui

import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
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
import androidx.lifecycle.compose.LifecycleResumeEffect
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
import ar.melomano.data.Catalog
import ar.melomano.player.PlayerConnection
import ar.melomano.ui.components.AppIcon
import ar.melomano.ui.components.Loading
import ar.melomano.ui.components.Message
import ar.melomano.ui.components.OverlayHost
import ar.melomano.ui.components.Screen
import ar.melomano.ui.detail.AlbumScreen
import ar.melomano.ui.detail.ArtistScreen
import ar.melomano.ui.detail.GenreScreen
import ar.melomano.ui.library.LibraryScreen
import ar.melomano.ui.player.MiniPlayer
import ar.melomano.ui.player.NowPlayingScreen
import ar.melomano.ui.player.QueueScreen
import ar.melomano.ui.playlists.PlaylistScreen
import ar.melomano.ui.playlists.PlaylistsScreen
import ar.melomano.ui.search.SearchScreen
import ar.melomano.ui.settings.DownloadsSection
import ar.melomano.ui.settings.ServerScreen
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

private data class Tab(val route: Any, val label: String, val icon: Int)

private val TABS = listOf(
    Tab(LibraryRoute, "Biblioteca", R.drawable.ic_library),
    Tab(SearchRoute, "Buscar", R.drawable.ic_search),
    Tab(PlaylistsRoute, "Playlists", R.drawable.ic_playlist),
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

/**
 * Keeps the catalog up to date and shows the app once there is one. The first time it has
 * to come from the server; from then on the phone's copy is used while a newer one arrives.
 */
@Composable
private fun Main(player: PlayerConnection, server: String) {
    val app = LocalContext.current.app
    val catalog by app.catalog.catalog.collectAsState()
    val online by app.status.online.collectAsState()
    var wasOffline by remember { mutableStateOf(false) }
    LaunchedEffect(online) {
        if (!online) {
            wasOffline = true
            return@LaunchedEffect
        }
        app.catalog.sync()
        if (wasOffline) {
            wasOffline = false
            // Downloads that failed without the network go on.
            app.downloads.reconcile()
        }
    }
    LaunchedEffect(player) {
        app.catalog.otherLibrary.collect {
            player.clear()
            Toast.makeText(app, "El server tiene otra biblioteca: se vaciaron la cola y las descargas", Toast.LENGTH_LONG).show()
        }
    }
    // Back in the app after a while.
    LifecycleResumeEffect(Unit) {
        if (app.status.online.value) app.catalog.requestSync()
        onPauseOrDispose {}
    }

    when (val current = catalog) {
        null -> FirstSync(app, player)
        else -> Screens(player, server, current, online)
    }
}

/** While there is no catalog: the only moment when the app needs the server. */
@Composable
private fun FirstSync(app: MelomanoApp, player: PlayerConnection) {
    val error by app.catalog.error.collectAsState()
    val scope = rememberCoroutineScope()
    var changingServer by remember { mutableStateOf(false) }
    if (changingServer) {
        BackHandler { changingServer = false }
        ServerScreen(
            onBack = { changingServer = false },
            onSaved = { changed ->
                if (changed) player.clear()
                changingServer = false
            },
        )
        return
    }
    Screen(title = "Melómano", actions = { AppIcon(R.drawable.ic_settings, "Ajustes") { changingServer = true } }) { padding ->
        val message = error
        if (message == null) {
            Loading(Modifier.padding(padding).fillMaxSize())
        } else {
            Message(
                "$message.\nLa primera vez hace falta para bajar el catálogo.",
                Modifier.padding(padding).fillMaxSize(),
                onRetry = { scope.launch { app.catalog.sync() } },
            )
        }
    }
}

@Composable
private fun Screens(player: PlayerConnection, server: String, catalog: Catalog, online: Boolean) {
    val nav = rememberNavController()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val overlays = remember { Overlays() }
    val app = LocalContext.current.app
    val actions = remember(nav, player) {
        UiActions(
            Navigator(nav),
            player,
            app.downloads,
            app.status,
            overlays,
            { scope.launch { snackbar.showSnackbar(it) } },
            scope,
            app,
        )
    }
    val trackDownloads by app.downloads.tracks.collectAsState()
    // Only the last failure: without the server, a queue can skip many tracks in a row.
    LaunchedEffect(player) { player.failures.collectLatest { snackbar.showSnackbar(it) } }

    val entry by nav.currentBackStackEntryAsState()
    val destination = entry?.destination
    var tab by rememberSaveable { mutableIntStateOf(0) }
    LaunchedEffect(destination) {
        // The library can change from the web: moving around the app is a good moment to look.
        if (app.status.online.value) app.catalog.requestSync()
        val index = TABS.indexOfFirst { destination?.hasRoute(it.route::class) == true }
        if (index >= 0) tab = index
    }
    val fullScreen = destination?.hasRoute(NowPlayingRoute::class) == true

    CompositionLocalProvider(
        LocalActions provides actions,
        LocalServer provides server,
        LocalCatalog provides catalog,
        LocalAvailability provides rememberAvailability(catalog, online, trackDownloads),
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
                    composable<AlbumRoute> { AlbumScreen(it.toRoute<AlbumRoute>().id) }
                    composable<ArtistRoute> { ArtistScreen(it.toRoute<ArtistRoute>().id) }
                    composable<GenreRoute> { GenreScreen(it.toRoute<GenreRoute>().id) }
                    composable<PlaylistRoute> { PlaylistScreen(it.toRoute<PlaylistRoute>().id) }
                    composable<NowPlayingRoute> { NowPlayingScreen() }
                    composable<QueueRoute> { QueueScreen() }
                    composable<SettingsRoute> {
                        ServerScreen(
                            onBack = actions.nav::back,
                            onSaved = { changed -> if (changed) player.clear() else actions.nav.back() },
                            extra = { DownloadsSection() },
                        )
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
