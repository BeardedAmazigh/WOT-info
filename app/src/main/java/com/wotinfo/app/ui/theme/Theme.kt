package com.wotinfo.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object Pal {
    val Bg = Color(0xFF070B14)
    val BgDeep = Color(0xFF03050B)
    val Panel = Color(0xFF0E1626)
    val Glass = Color(0x14FFFFFF)
    val GlassEdge = Color(0x33FFFFFF)
    val Cyan = Color(0xFF3CF0FF)
    val Amber = Color(0xFFFFB547)
    val Magenta = Color(0xFFFF4D8D)
    val Lime = Color(0xFF7CFF6B)
    val Violet = Color(0xFF9B7CFF)
    val Blue = Color(0xFF4D8DFF)
    val Text = Color(0xFFEAF2FF)
    val TextDim = Color(0xFF8A9BB8)
    val TextFaint = Color(0xFF4E5D78)

    val classColors = mapOf(
        "heavyTank" to Color(0xFFFF6B5B),
        "mediumTank" to Color(0xFFFFB547),
        "lightTank" to Color(0xFF7CFF6B),
        "AT-SPG" to Color(0xFF3CF0FF),
        "SPG" to Color(0xFF9B7CFF),
    )
}

/** Rating colour bands (shared by WN8 / win-rate helpers). */
object Ratings {
    private val wn8Bands = listOf(
        300.0 to Color(0xFFB0233A),
        450.0 to Color(0xFFFF4D4D),
        650.0 to Color(0xFFFF8A3D),
        900.0 to Color(0xFFFFD23F),
        1200.0 to Color(0xFFB4F03C),
        1600.0 to Color(0xFF4CDB6A),
        2000.0 to Color(0xFF3CC8FF),
        2450.0 to Color(0xFF4D8DFF),
        2900.0 to Color(0xFF9B7CFF),
        Double.MAX_VALUE to Color(0xFFD65CFF),
    )
    private val wn8Names = listOf(
        "Beginner", "Basic", "Below Avg", "Average", "Above Avg", "Good", "Very Good", "Great", "Unicum", "Super Unicum",
    )

    fun wn8Color(v: Double?): Color = if (v == null) Pal.TextDim else wn8Bands.first { v < it.first }.second
    fun wn8Name(v: Double?): String = if (v == null) "Unrated" else wn8Names[wn8Bands.indexOfFirst { v < it.first }]

    fun wrColor(wr: Double): Color = when {
        wr < 46 -> Color(0xFFFF4D4D)
        wr < 48 -> Color(0xFFFF8A3D)
        wr < 50 -> Color(0xFFFFD23F)
        wr < 52 -> Color(0xFFB4F03C)
        wr < 54 -> Color(0xFF4CDB6A)
        wr < 56 -> Color(0xFF3CC8FF)
        wr < 60 -> Color(0xFF9B7CFF)
        else -> Color(0xFFD65CFF)
    }
}

private val Type = Typography(
    displayLarge = TextStyle(fontWeight = FontWeight.Black, fontSize = 44.sp, letterSpacing = 2.sp),
    headlineMedium = TextStyle(fontWeight = FontWeight.Black, fontSize = 26.sp, letterSpacing = 0.5.sp),
    titleLarge = TextStyle(fontWeight = FontWeight.Bold, fontSize = 20.sp),
    titleMedium = TextStyle(fontWeight = FontWeight.Bold, fontSize = 16.sp),
    bodyMedium = TextStyle(fontWeight = FontWeight.Normal, fontSize = 14.sp),
    labelSmall = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 11.sp, letterSpacing = 1.4.sp),
)

val Mono = FontFamily.Monospace

@Composable
fun TankIntelTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = Pal.Cyan,
            secondary = Pal.Amber,
            tertiary = Pal.Magenta,
            background = Pal.Bg,
            surface = Pal.Panel,
            onPrimary = Pal.BgDeep,
            onBackground = Pal.Text,
            onSurface = Pal.Text,
            surfaceVariant = Pal.Panel,
            onSurfaceVariant = Pal.TextDim,
        ),
        typography = Type,
        content = content,
    )
}
