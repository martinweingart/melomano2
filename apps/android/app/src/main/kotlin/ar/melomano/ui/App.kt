package ar.melomano.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import ar.melomano.R
import ar.melomano.player.PlayerConnection
import ar.melomano.ui.components.OverlayHost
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
import ar.melomano.ui.settings.ServerScreen
import kotlinx.coroutines.launch

private data class Tab(val route: Any, val label: String, val icon: Int)

private val TABS = listOf(
    Tab(LibraryRoute, "Biblioteca", R.drawable.ic_library),
    Tab(SearchRoute, "Buscar", R.drawable.ic_search),
    Tab(PlaylistsRoute, "Playlists", R.drawable.ic_playlist),
)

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
    val actions = remember(nav, player) {
        UiActions(Navigator(nav), player, overlays, { scope.launch { snackbar.showSnackbar(it) } }, scope)
    }
    LaunchedEffect(player) { player.failures.collect { snackbar.showSnackbar(it) } }

    val entry by nav.currentBackStackEntryAsState()
    val destination = entry?.destination
    var tab by rememberSaveable { mutableIntStateOf(0) }
    LaunchedEffect(destination) {
        val index = TABS.indexOfFirst { destination?.hasRoute(it.route::class) == true }
        if (index >= 0) tab = index
    }
    val fullScreen = destination?.hasRoute(NowPlayingRoute::class) == true

    CompositionLocalProvider(LocalActions provides actions, LocalServer provides server) {
        Scaffold(
            contentWindowInsets = WindowInsets(0),
            snackbarHost = { SnackbarHost(snackbar) },
            bottomBar = {
                if (!fullScreen) {
                    Column {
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
                                            nav.navigate(item.route) {
                                                popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                                launchSingleTop = true
                                                restoreState = true
                                            }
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
