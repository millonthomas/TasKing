package com.tasking.app.ui.theme

import androidx.compose.ui.graphics.Color

// Unified TasKing Design System tokens (identical to Web Tailwind tokens)
val BrandPrimaryLight = Color(0xFF4F46E5)
val BrandPrimaryDark = Color(0xFF818CF8)
val BrandAccentLight = Color(0xFFD97706)
val BrandAccentDark = Color(0xFFFBBF24)

val BackgroundLight = Color(0xFFF8FAFC)
val SurfaceLight = Color(0xFFFFFFFF)
val SurfaceElevatedLight = Color(0xFFF1F5F9)
val BorderLight = Color(0xFFE2E8F0)
val TextPrimaryLight = Color(0xFF0F172A)
val TextSecondaryLight = Color(0xFF475569)

val BackgroundDark = Color(0xFF0B1120)
val SurfaceDark = Color(0xFF111827)
val SurfaceElevatedDark = Color(0xFF1E293B)
val BorderDark = Color(0xFF1E293B)
val TextPrimaryDark = Color(0xFFF8FAFC)
val TextSecondaryDark = Color(0xFF94A3B8)

val SemanticDanger = Color(0xFFEF4444)
val SemanticWarning = Color(0xFFF97316)
val SemanticInfo = Color(0xFF3B82F6)
val SemanticSuccess = Color(0xFF10B981)

val CategoryPaletteHex = listOf(
    "#4F46E5",
    "#D97706",
    "#10B981",
    "#EF4444",
    "#3B82F6",
    "#8B5CF6",
    "#EC4899",
    "#14B8A6"
)

/**
 * Input: hexColor - 6-digit hex string such as "#4F46E5".
 * Output: Compose Color instance (falls back to BrandPrimaryLight if malformed).
 * Goal: Parse category and urgency accent hex strings safely for Compose UI.
 */
fun parseHexColor(hexColor: String?): Color {
    if (hexColor.isNullOrBlank()) return BrandPrimaryLight
    return runCatching {
        Color(android.graphics.Color.parseColor(hexColor))
    }.getOrDefault(BrandPrimaryLight)
}
