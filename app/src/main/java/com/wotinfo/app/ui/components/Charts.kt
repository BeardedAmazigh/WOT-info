package com.wotinfo.app.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.sp
import com.wotinfo.app.ui.theme.Pal
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

@Composable
fun rememberEntryProgress(key: Any? = Unit, durationMs: Int = 1300, delayMs: Int = 0): Float {
    val a = remember(key) { Animatable(0f) }
    LaunchedEffect(key) {
        a.snapTo(0f)
        kotlinx.coroutines.delay(delayMs.toLong())
        a.animateTo(1f, tween(durationMs, easing = FastOutSlowInEasing))
    }
    return a.value
}

private fun DrawScope.label(tm: TextMeasurer, text: String, at: Offset, color: Color, size: Float = 10f, bold: Boolean = false, center: Boolean = true) {
    val layout = tm.measure(
        AnnotatedString(text),
        style = TextStyle(color = color, fontSize = size.sp, fontWeight = if (bold) FontWeight.Bold else FontWeight.Medium),
    )
    val tl = if (center) Offset(at.x - layout.size.width / 2f, at.y - layout.size.height / 2f) else Offset(at.x, at.y - layout.size.height / 2f)
    drawText(layout, topLeft = tl)
}

// ---------------------------------------------------------------- Arc gauge

@Composable
fun ArcGauge(
    fraction: Float,
    valueText: String,
    label: String,
    color: Color,
    modifier: Modifier = Modifier,
) {
    val p = rememberEntryProgress(fraction, 1500)
    val target = fraction.coerceIn(0f, 1f)
    Box(modifier.aspectRatio(1f), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val stroke = size.minDimension * 0.085f
            val inset = stroke * 1.4f
            val arcSize = Size(size.width - inset * 2, size.height - inset * 2)
            val tl = Offset(inset, inset)
            val r = arcSize.width / 2
            // Tick marks
            for (i in 0..36) {
                val a = Math.toRadians(135.0 + 270.0 * i / 36).toFloat()
                val outer = r + stroke * 1.25f
                val inner = outer - if (i % 6 == 0) stroke * 0.7f else stroke * 0.35f
                drawLine(
                    Color.White.copy(alpha = if (i % 6 == 0) 0.35f else 0.14f),
                    Offset(center.x + cos(a) * inner, center.y + sin(a) * inner),
                    Offset(center.x + cos(a) * outer, center.y + sin(a) * outer),
                    strokeWidth = 1.5f,
                )
            }
            drawArc(Color.White.copy(alpha = 0.07f), 135f, 270f, false, tl, arcSize, style = Stroke(stroke, cap = StrokeCap.Round))
            val sweep = 270f * target * p
            rotate(135f) {
                val brush = Brush.sweepGradient(
                    0f to color.copy(alpha = 0.15f),
                    0.75f * max(target, 0.01f) to color,
                    1f to color,
                    center = center,
                )
                drawArc(color.copy(alpha = 0.18f), 0f, sweep, false, tl, arcSize, style = Stroke(stroke * 2.4f, cap = StrokeCap.Round))
                drawArc(brush, 0f, sweep, false, tl, arcSize, style = Stroke(stroke, cap = StrokeCap.Round))
            }
            val a = Math.toRadians((135f + sweep).toDouble()).toFloat()
            val tip = Offset(center.x + cos(a) * r, center.y + sin(a) * r)
            drawCircle(color.copy(alpha = 0.35f), radius = stroke * 1.1f, center = tip)
            drawCircle(Color.White, radius = stroke * 0.38f, center = tip)
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(valueText, style = MaterialTheme.typography.titleMedium, color = Pal.Text)
            Text(label.uppercase(), style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp), color = Pal.TextDim)
        }
    }
}

// ---------------------------------------------------------------- Radar

@Composable
fun RadarChart(axes: List<Pair<String, Float>>, color: Color, modifier: Modifier = Modifier) {
    val p = rememberEntryProgress(axes, 1400)
    val tm = rememberTextMeasurer()
    val inf = rememberInfiniteTransition(label = "radar")
    val pulse by inf.animateFloat(0f, 1f, infiniteRepeatable(tween(3000, easing = LinearEasing)), label = "pulse")
    Canvas(modifier) {
        val n = axes.size
        if (n < 3) return@Canvas
        val r = size.minDimension * 0.34f
        fun pt(i: Int, f: Float): Offset {
            val a = -PI.toFloat() / 2 + 2 * PI.toFloat() * i / n
            return Offset(center.x + cos(a) * r * f, center.y + sin(a) * r * f)
        }
        fun poly(f: (Int) -> Float) = Path().apply {
            for (i in 0 until n) { val q = pt(i, f(i)); if (i == 0) moveTo(q.x, q.y) else lineTo(q.x, q.y) }
            close()
        }
        for (k in 1..4) drawPath(poly { k / 4f }, Color.White.copy(alpha = if (k == 4) 0.22f else 0.09f), style = Stroke(1.2f))
        for (i in 0 until n) drawLine(Color.White.copy(alpha = 0.08f), center, pt(i, 1f), 1f)
        // Expanding sonar ring
        drawPath(poly { pulse }, color.copy(alpha = 0.25f * (1 - pulse)), style = Stroke(2f))

        val shape = poly { axes[it].second.coerceIn(0.04f, 1f) * p }
        drawPath(shape, Brush.radialGradient(listOf(color.copy(alpha = 0.10f), color.copy(alpha = 0.45f)), center = center, radius = r))
        drawPath(shape, color.copy(alpha = 0.3f), style = Stroke(8f, join = StrokeJoin.Round))
        drawPath(shape, color, style = Stroke(2.5f, join = StrokeJoin.Round))
        for (i in 0 until n) {
            val q = pt(i, axes[i].second.coerceIn(0.04f, 1f) * p)
            drawCircle(Color.White, 4f, q)
            label(tm, axes[i].first.uppercase(), pt(i, 1.25f), Pal.TextDim, 9.5f, bold = true)
        }
    }
}

// ---------------------------------------------------------------- Area line chart

@Composable
fun LineAreaChart(
    values: List<Float>,
    labels: List<String>,
    color: Color,
    modifier: Modifier = Modifier,
    valueFormat: (Float) -> String = { it.toInt().toString() },
) {
    val p = rememberEntryProgress(values, 1600)
    val tm = rememberTextMeasurer()
    Canvas(modifier) {
        if (values.isEmpty()) return@Canvas
        val left = 40f; val right = size.width - 12f; val top = 18f; val bottom = size.height - 26f
        val lo0 = values.min(); val hi0 = values.max()
        val pad = max((hi0 - lo0) * 0.15f, max(kotlin.math.abs(hi0) * 0.02f, 0.5f))
        val lo = lo0 - pad; val hi = hi0 + pad
        fun x(i: Int) = if (values.size == 1) (left + right) / 2 else left + (right - left) * i / (values.size - 1)
        fun y(v: Float) = bottom - (bottom - top) * (v - lo) / (hi - lo)

        for (k in 0..3) {
            val v = lo + (hi - lo) * k / 3f
            val yy = y(v)
            drawLine(Color.White.copy(alpha = 0.07f), Offset(left, yy), Offset(right, yy), 1f,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f)))
            label(tm, valueFormat(v), Offset(2f, yy), Pal.TextFaint, 9f, center = false)
        }
        val line = Path()
        values.forEachIndexed { i, v ->
            val px = x(i); val py = y(v)
            if (i == 0) line.moveTo(px, py) else {
                val pxPrev = x(i - 1); val pyPrev = y(values[i - 1])
                val mid = (pxPrev + px) / 2
                line.cubicTo(mid, pyPrev, mid, py, px, py)
            }
        }
        val fill = Path().apply {
            addPath(line)
            lineTo(x(values.size - 1), bottom); lineTo(x(0), bottom); close()
        }
        val clipRight = left + (right - left + 20f) * p
        clipRect(right = clipRight) {
            drawPath(fill, Brush.verticalGradient(listOf(color.copy(alpha = 0.45f), Color.Transparent), startY = top, endY = bottom))
            drawPath(line, color.copy(alpha = 0.25f), style = Stroke(10f, cap = StrokeCap.Round))
            drawPath(line, color, style = Stroke(3.5f, cap = StrokeCap.Round))
        }
        values.forEachIndexed { i, v ->
            val px = x(i)
            if (px <= clipRight) {
                drawCircle(Pal.Bg, 5.5f, Offset(px, y(v)))
                drawCircle(color, 5.5f, Offset(px, y(v)), style = Stroke(2.5f))
            }
        }
        val step = max(1, labels.size / 6)
        labels.forEachIndexed { i, s -> if (i % step == 0 || i == labels.lastIndex) label(tm, s, Offset(x(i), size.height - 10f), Pal.TextDim, 9f) }
    }
}

// ---------------------------------------------------------------- 3D donut

data class Slice(val label: String, val value: Float, val color: Color)

@Composable
fun Donut3D(slices: List<Slice>, modifier: Modifier = Modifier) {
    val p = rememberEntryProgress(slices, 1600)
    val inf = rememberInfiniteTransition(label = "donut")
    val turn by inf.animateFloat(0f, 360f, infiniteRepeatable(tween(40_000, easing = LinearEasing)), label = "turn")
    val tilt = LocalTilt.current
    Canvas(modifier) {
        val total = slices.sumOf { it.value.toDouble() }.toFloat()
        if (total <= 0f) return@Canvas
        val squash = (0.55f + tilt.value.y * 0.12f).coerceIn(0.4f, 0.75f)
        val w = size.width * 0.86f
        val h = w * squash
        val depth = size.height * 0.10f
        val stroke = w * 0.16f
        val tl = Offset((size.width - w) / 2, (size.height - h - depth) / 2)
        val arc = Size(w, h)
        val start0 = -90f + turn
        // shadow
        drawOval(
            Brush.radialGradient(listOf(Color.Black.copy(alpha = 0.5f), Color.Transparent), center = Offset(size.width / 2, tl.y + h / 2 + depth), radius = w * 0.6f),
            topLeft = Offset(tl.x - 10, tl.y + depth * 1.2f), size = Size(w + 20, h),
        )
        val layers = depth.toInt().coerceAtLeast(1)
        for (layer in (layers downTo 1 step 2) + 0) {
            var start = start0
            val isTop = layer == 0
            slices.forEach { s ->
                val sweep = 360f * s.value / total * p
                val c = if (isTop) s.color else lerp(s.color, Color.Black, 0.55f - 0.25f * (1f - layer.toFloat() / layers))
                drawArc(c, start + 1f, max(0f, sweep - 2f), false, tl + Offset(0f, layer.toFloat()), arc, style = Stroke(stroke, cap = StrokeCap.Butt))
                start += sweep
            }
        }
        // top highlight
        drawArc(
            Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.25f), Color.Transparent), startY = tl.y - stroke / 2, endY = tl.y + h / 2),
            0f, 360f * p, false, tl, arc, style = Stroke(stroke),
        )
    }
}

// ---------------------------------------------------------------- Isometric 3D bars

@Composable
fun IsoBarChart(
    values: List<Float>,
    labels: List<String>,
    modifier: Modifier = Modifier,
    colors: List<Color> = List(values.size) { Pal.Cyan },
    valueFormat: (Float) -> String = { if (it >= 1000) "${(it / 100).toInt() / 10f}k" else it.toInt().toString() },
) {
    val p = rememberEntryProgress(values, 1800)
    val tm = rememberTextMeasurer()
    Canvas(modifier) {
        val n = values.size
        if (n == 0) return@Canvas
        val maxV = max(values.max(), 1f)
        val slot = size.width / (n + 0.6f)
        val bw = slot * 0.55f
        val dx = bw * 0.42f
        val dy = -bw * 0.30f
        val base = size.height - 22f
        val top = 30f
        // floor plate
        val floor = Path().apply {
            moveTo(0f, base); lineTo(size.width - dx, base); lineTo(size.width, base + dy); lineTo(dx, base + dy); close()
        }
        drawPath(floor, Color.White.copy(alpha = 0.05f))
        for (i in 0 until n) {
            val local = ((p * (n + 5) - i) / 5f).coerceIn(0f, 1f)
            val eased = 1f - (1f - local) * (1f - local) * (1f - local)
            val hgt = (base - top) * (values[i] / maxV) * eased
            val x = slot * 0.3f + i * slot
            val yTop = base - hgt
            val c = colors.getOrElse(i) { Pal.Cyan }
            if (values[i] > 0f) {
                // front
                drawRect(
                    Brush.verticalGradient(listOf(c, lerp(c, Color.Black, 0.45f)), startY = yTop, endY = base),
                    topLeft = Offset(x, yTop), size = Size(bw, hgt),
                )
                // side
                val side = Path().apply {
                    moveTo(x + bw, base); lineTo(x + bw + dx, base + dy); lineTo(x + bw + dx, yTop + dy); lineTo(x + bw, yTop); close()
                }
                drawPath(side, lerp(c, Color.Black, 0.6f))
                // top
                val cap = Path().apply {
                    moveTo(x, yTop); lineTo(x + bw, yTop); lineTo(x + bw + dx, yTop + dy); lineTo(x + dx, yTop + dy); close()
                }
                drawPath(cap, lerp(c, Color.White, 0.35f))
                drawPath(cap, Color.White.copy(alpha = 0.5f), style = Stroke(1f))
                // glow
                drawRect(c.copy(alpha = 0.12f), topLeft = Offset(x - 3, yTop - 3), size = Size(bw + 6, hgt + 3))
                if (eased > 0.9f) label(tm, valueFormat(values[i]), Offset(x + bw / 2 + dx / 2, yTop + dy - 10f), Pal.Text, 9f, bold = true)
            }
            label(tm, labels.getOrElse(i) { "" }, Offset(x + bw / 2, size.height - 9f), Pal.TextDim, 9.5f, bold = true)
        }
    }
}

// ---------------------------------------------------------------- Sparkline progress bar

@Composable
fun GlowBar(fraction: Float, color: Color, modifier: Modifier = Modifier, delayMs: Int = 0) {
    val p = rememberEntryProgress(fraction, 1100, delayMs)
    Canvas(modifier) {
        val h = size.height
        drawRoundRect(Color.White.copy(alpha = 0.06f), cornerRadius = androidx.compose.ui.geometry.CornerRadius(h / 2))
        val w = size.width * fraction.coerceIn(0f, 1f) * p
        if (w > 0f) {
            drawRoundRect(color.copy(alpha = 0.25f), topLeft = Offset(0f, -h * 0.4f), size = Size(w, h * 1.8f), cornerRadius = androidx.compose.ui.geometry.CornerRadius(h))
            drawRoundRect(
                Brush.horizontalGradient(listOf(color.copy(alpha = 0.6f), color), endX = max(w, 1f)),
                size = Size(w, h), cornerRadius = androidx.compose.ui.geometry.CornerRadius(h / 2),
            )
            drawCircle(Color.White, radius = h * 0.42f, center = Offset(min(w, size.width) - h / 2, h / 2))
        }
    }
}
