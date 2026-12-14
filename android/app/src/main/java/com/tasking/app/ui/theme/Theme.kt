package com.tasking.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

enum class ThemeMode {
    system,
    light,
    dark
}

private val TasKingLightColorScheme = lightColorScheme(
    primary = BrandPrimaryLight,
    onPrimary = Color.White,
    secondary = BrandAccentLight,
    onSecondary = Color.White,
    background = BackgroundLight,
    onBackground = TextPrimaryLight,
    surface = SurfaceLight,
    onSurface = TextPrimaryLight,
    surfaceVariant = SurfaceElevatedLight,
    onSurfaceVariant = TextSecondaryLight,
    outline = BorderLight,
    error = SemanticDanger
)

private val TasKingDarkColorScheme = darkColorScheme(
    primary = BrandPrimaryDark,
    onPrimary = Color(0xFF0F172A),
    secondary = BrandAccentDark,
    onSecondary = Color(0xFF0F172A),
    background = BackgroundDark,
    onBackground = TextPrimaryDark,
    surface = SurfaceDark,
    onSurface = TextPrimaryDark,
    surfaceVariant = SurfaceElevatedDark,
    onSurfaceVariant = TextSecondaryDark,
    outline = BorderDark,
    error = Color(0xFFF87171)
)

/**
 * Input: themeMode - User preference (system, light, dark), content - Composable subtree.
 * Output: Material 3 themed Compose tree matching the TasKing Web visual identity.
 * Goal: Provide unified Light/Dark visual appearance across Web and Android.
 */
@Composable
fun TasKingTheme(
    themeMode: ThemeMode = ThemeMode.system,
    content: @Composable () -> Unit
) {
    val useDark = when (themeMode) {
        ThemeMode.dark -> true
        ThemeMode.light -> false
        ThemeMode.system -> isSystemInDarkTheme()
    }
    MaterialTheme(
        colorScheme = if (useDark) TasKingDarkColorScheme else TasKingLightColorScheme,
        content = content
    )
}
