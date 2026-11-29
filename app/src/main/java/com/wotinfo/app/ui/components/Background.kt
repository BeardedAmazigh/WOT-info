package com.wotinfo.app.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import com.wotinfo.app.ui.theme.Pal
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

private class Ember(val x: Float, val y: Float, val speed: Int, val size: Float, val seed: Float, val warm: Boolean)

/** Living backdrop: drifting aurora blobs, a perspective "battlefield" grid and rising embers. */
@Composable
fun AuroraBackground(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val inf = rememberInfiniteTransition(label = "aurora")
    val phase by inf.animateFloat(
        0f, (2 * PI).toFloat(),
        infiniteRepeatable(tween(30_000, easing = LinearEasing)),
        label = "phase",
    )
    val embers = remember {
        val r = Random(7)
        List(42) { Ember(r.nextFloat(), r.nextFloat(), 1 + r.nextInt(3), 0.8f + r.nextFloat() * 2.2f, r.nextFloat() * 6f, r.nextFloat() < 0.4f) }
    }
    val tilt = LocalTilt.current

    Box(
        modifier
            .fillMaxSize()
            .background(Pal.Bg)
            .drawBehind {
                val w = size.width
                val h = size.height
                val t = tilt.value
                val frac = phase / (2 * PI).toFloat()

                // Aurora blobs
                fun blob(cx: Float, cy: Float, r: Float, c: Color) = drawCircle(
                    Brush.radialGradient(listOf(c, Color.Transparent), center = Offset(cx, cy), radius = r),
                    radius = r, center = Offset(cx, cy),
                )
                blob(w * (0.2f + 0.15f * sin(phase)) - t.x * 30, h * (0.18f + 0.06f * cos(phase * 2)), w * 0.9f, Pal.Cyan.copy(alpha = 0.16f))
                blob(w * (0.85f + 0.1f * cos(phase)) - t.x * 50, h * (0.42f + 0.08f * sin(phase)), w * 0.8f, Pal.Violet.copy(alpha = 0.16f))
                blob(w * (0.5f + 0.2f * sin(phase + 2f)) - t.x * 20, h * (0.95f + 0.05f * cos(phase)), w * 0.9f, Pal.Amber.copy(alpha = 0.10f))

                // Perspective grid floor
                val horizon = h * 0.64f + t.y * 20
                val vp = Offset(w / 2 - t.x * 40, horizon)
                val grid = Pal.Cyan.copy(alpha = 0.07f)
                for (i in -12..12) {
                    val xb = w / 2 + i * w * 0.16f
                    drawLine(grid, vp, Offset(xb, h), strokeWidth = 1.2f)
                }
                val rows = 10
                val scroll = (frac * 12f) % 1f
                for (k in 0 until rows) {
                    val z = ((k + scroll) / rows).pow(2.2f)
                    val y = horizon + (h - horizon) * z
                    drawLine(Pal.Cyan.copy(alpha = 0.03f + 0.08f * z), Offset(0f, y), Offset(w, y), strokeWidth = 1.2f)
                }
                drawRect(
                    Brush.verticalGradient(listOf(Pal.Bg, Color.Transparent), startY = horizon - 2, endY = horizon + (h - horizon) * 0.35f),
                    topLeft = Offset(0f, horizon - 2),
                )

                // Embers
                embers.forEach { e ->
                    val y = ((e.y - frac * e.speed) % 1f + 1f) % 1f
                    val x = e.x * w + sin(phase * 3 + e.seed) * 18f - t.x * 14 * e.size
                    val a = (0.15f + 0.5f * sin(y * PI.toFloat())).coerceIn(0f, 0.7f)
                    val c = if (e.warm) Pal.Amber else Pal.Cyan
                    drawCircle(c.copy(alpha = a * 0.25f), radius = e.size * 4f, center = Offset(x, y * h))
                    drawCircle(c.copy(alpha = a), radius = e.size, center = Offset(x, y * h))
                }

                // Vignette
                drawRect(
                    Brush.radialGradient(
                        listOf(Color.Transparent, Pal.BgDeep.copy(alpha = 0.75f)),
                        center = Offset(w / 2, h * 0.45f), radius = size.maxDimension * 0.75f,
                    ),
                )
            },
        content = content,
    )
}
