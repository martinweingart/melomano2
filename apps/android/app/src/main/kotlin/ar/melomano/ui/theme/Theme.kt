package ar.melomano.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val MainLight = lightColorScheme(
    primary = Color(0xFF6D4AFF),
    primaryContainer = Color(0xFFE7DEFF),
    onPrimaryContainer = Color(0xFF21005D),
)

private val MainDark = darkColorScheme(
    primary = Color(0xFFC8BFFF),
    onPrimary = Color(0xFF2F1A7A),
    primaryContainer = Color(0xFF4B2FC9),
    onPrimaryContainer = Color(0xFFE7DEFF),
)

/** Burgundy on warm paper, like the web (index.css). */
private val ClassicalLight = lightColorScheme(
    primary = Color(0xFF8A2433),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFF6D9D6),
    onPrimaryContainer = Color(0xFF3B0710),
    secondary = Color(0xFF75675C),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFEAD9C3),
    onSecondaryContainer = Color(0xFF2A211A),
    tertiary = Color(0xFF7A5A16),
    background = Color(0xFFFDFAF5),
    onBackground = Color(0xFF221A17),
    surface = Color(0xFFFDFAF5),
    onSurface = Color(0xFF221A17),
    surfaceVariant = Color(0xFFEBE2D3),
    onSurfaceVariant = Color(0xFF65574C),
    surfaceTint = Color(0xFF8A2433),
    outline = Color(0xFF8C7D70),
    outlineVariant = Color(0xFFDDD0BC),
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color(0xFFFAF5EC),
    surfaceContainer = Color(0xFFF6F0E6),
    surfaceContainerHigh = Color(0xFFF1E9DC),
    surfaceContainerHighest = Color(0xFFEBE2D3),
)

/** Gold in the dark. */
private val ClassicalDark = darkColorScheme(
    primary = Color(0xFFDDB566),
    onPrimary = Color(0xFF2B1D05),
    primaryContainer = Color(0xFF5A4316),
    onPrimaryContainer = Color(0xFFFBE3B4),
    secondary = Color(0xFFCDBDAE),
    onSecondary = Color(0xFF332921),
    secondaryContainer = Color(0xFF4A3A2E),
    onSecondaryContainer = Color(0xFFF1E3D4),
    tertiary = Color(0xFFE5A3A3),
    background = Color(0xFF16110F),
    onBackground = Color(0xFFF1EAE2),
    surface = Color(0xFF16110F),
    onSurface = Color(0xFFF1EAE2),
    surfaceVariant = Color(0xFF3A2E29),
    onSurfaceVariant = Color(0xFFC2B3A5),
    surfaceTint = Color(0xFFDDB566),
    outline = Color(0xFF8F8073),
    outlineVariant = Color(0xFF453831),
    surfaceContainerLowest = Color(0xFF100C0A),
    surfaceContainerLow = Color(0xFF1B1513),
    surfaceContainer = Color(0xFF201917),
    surfaceContainerHigh = Color(0xFF2A211E),
    surfaceContainerHighest = Color(0xFF352A26),
)

/**
 * Light or dark as the system. Each mode has its own colors, so it is clear which one is on;
 * that is why the wallpaper's are not used.
 */
@Composable
fun MelomanoTheme(classical: Boolean, content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val colors = when {
        classical -> if (dark) ClassicalDark else ClassicalLight
        else -> if (dark) MainDark else MainLight
    }
    MaterialTheme(colorScheme = colors, content = content)
}
