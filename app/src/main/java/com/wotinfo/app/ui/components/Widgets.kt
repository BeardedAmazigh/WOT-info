package com.wotinfo.app.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wotinfo.app.data.VehicleTypes
import com.wotinfo.app.ui.Fmt
import com.wotinfo.app.ui.theme.Pal
import com.wotinfo.app.ui.theme.Ratings
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** Text that counts up from zero to [value] when it first appears or the value changes. */
@Composable
fun CountUpText(
    value: Double,
    format: (Double) -> String,
    style: TextStyle,
    color: Color = Pal.Text,
    modifier: Modifier = Modifier,
    durationMs: Int = 1300,
) {
    val a = remember(value) { Animatable(0f) }
    LaunchedEffect(value) { a.animateTo(1f, tween(durationMs, easing = FastOutSlowInEasing)) }
    Text(if (a.value >= 1f) format(value) else format(value * a.value), style = style, color = color, modifier = modifier, maxLines = 1)
}

@Composable
fun SectionTitle(title: String, subtitle: String? = null, accent: Color = Pal.Cyan, modifier: Modifier = Modifier) {
    Row(modifier.padding(top = 18.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier
                .size(width = 4.dp, height = 22.dp)
                .clip(RoundedCornerShape(2.dp))
                .background(Brush.verticalGradient(listOf(accent, accent.copy(alpha = 0.1f)))),
        )
        Spacer(Modifier.width(10.dp))
        Column {
            Text(title.uppercase(), style = MaterialTheme.typography.labelSmall.copy(fontSize = 13.sp, letterSpacing = 2.sp), color = Pal.Text)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp), color = Pal.TextDim)
        }
    }
}

@Composable
fun StatTile(label: String, value: Double, format: (Double) -> String, modifier: Modifier = Modifier, color: Color = Pal.Text, accent: Color = Pal.Cyan) {
    GlassCard(modifier, accent = accent, tiltAmount = 4f, contentPadding = 14.dp) {
        Text(label.uppercase(), style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.5.sp), color = Pal.TextDim, maxLines = 1)
        Spacer(Modifier.height(6.dp))
        CountUpText(value, format, MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Black), color)
    }
}

@Composable
fun Pill(text: String, selected: Boolean, onClick: () -> Unit, color: Color = Pal.Cyan, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(50)
    Box(
        modifier
            .clip(shape)
            .background(if (selected) Brush.horizontalGradient(listOf(color.copy(alpha = 0.35f), color.copy(alpha = 0.15f))) else Brush.horizontalGradient(listOf(Pal.Glass, Pal.Glass)))
            .border(1.dp, if (selected) color.copy(alpha = 0.8f) else Pal.GlassEdge, shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 7.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall.copy(fontSize = 11.sp), color = if (selected) Pal.Text else Pal.TextDim)
    }
}

/** Small rating chip, coloured by WN8 band. */
@Composable
fun Wn8Chip(wn8: Double?, modifier: Modifier = Modifier) {
    val c = Ratings.wn8Color(wn8)
    Box(
        modifier
            .clip(RoundedCornerShape(8.dp))
            .background(c.copy(alpha = 0.18f))
            .border(1.dp, c.copy(alpha = 0.7f), RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    ) {
        Text(wn8?.let { Fmt.n(it) } ?: "—", color = c, style = MaterialTheme.typography.labelSmall.copy(fontSize = 12.sp, letterSpacing = 0.5.sp))
    }
}

/** Own vehicle-class glyph: chevrons for tanks, inverted triangle for TDs, square for artillery. */
@Composable
fun ClassGlyph(type: String, modifier: Modifier = Modifier.size(14.dp)) {
    val c = Pal.classColors[type] ?: Pal.TextDim
    Canvas(modifier) {
        val w = size.width; val h = size.height
        fun chevron(y: Float) = Path().apply {
            moveTo(w * 0.1f, y); lineTo(w * 0.5f, y - h * 0.28f); lineTo(w * 0.9f, y)
        }
        val st = Stroke(width = w * 0.16f)
        when (type) {
            VehicleTypes.LIGHT -> drawPath(chevron(h * 0.65f), c, style = st)
            VehicleTypes.MEDIUM -> { drawPath(chevron(h * 0.5f), c, style = st); drawPath(chevron(h * 0.85f), c, style = st) }
            VehicleTypes.HEAVY -> { drawPath(chevron(h * 0.38f), c, style = st); drawPath(chevron(h * 0.66f), c, style = st); drawPath(chevron(h * 0.94f), c, style = st) }
            VehicleTypes.TD -> drawPath(Path().apply { moveTo(w * 0.1f, h * 0.2f); lineTo(w * 0.9f, h * 0.2f); lineTo(w * 0.5f, h * 0.88f); close() }, c)
            VehicleTypes.SPG -> drawRect(c, topLeft = Offset(w * 0.18f, h * 0.18f), size = androidx.compose.ui.geometry.Size(w * 0.64f, h * 0.64f))
            else -> drawCircle(c, w * 0.3f)
        }
    }
}

@Composable
fun MasteryBadge(level: Int, modifier: Modifier = Modifier) {
    if (level <= 0) return
    val (txt, c) = when (level) {
        4 -> "ACE" to Color(0xFFFFD24A)
        3 -> "I" to Color(0xFFE0E6F0)
        2 -> "II" to Color(0xFFD69A5E)
        else -> "III" to Color(0xFF8E9BB0)
    }
    Box(
        modifier
            .clip(RoundedCornerShape(6.dp))
            .background(Brush.verticalGradient(listOf(c.copy(alpha = 0.4f), c.copy(alpha = 0.1f))))
            .border(1.dp, c, RoundedCornerShape(6.dp))
            .padding(horizontal = 6.dp, vertical = 1.dp),
    ) { Text(txt, color = c, style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp)) }
}

/**
 * Hexagonal rating emblem. Flips in with a 3D spin, has a rotating dashed ring and a pulsing glow.
 */
@Composable
fun RatingEmblem(wn8: Double?, modifier: Modifier = Modifier, size: Dp = 128.dp) {
    val color = Ratings.wn8Color(wn8)
    val flip = remember(wn8) { Animatable(540f) }
    LaunchedEffect(wn8) { flip.animateTo(0f, spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessVeryLow)) }
    val inf = rememberInfiniteTransition(label = "emblem")
    val spin by inf.animateFloat(0f, 360f, infiniteRepeatable(tween(14_000, easing = LinearEasing)), label = "spin")
    val glow by inf.animateFloat(0.25f, 0.55f, infiniteRepeatable(tween(1600), androidx.compose.animation.core.RepeatMode.Reverse), label = "glow")
    val tilt = LocalTilt.current

    Box(
        modifier
            .size(size)
            .graphicsLayer {
                rotationY = flip.value + tilt.value.x * -18f
                rotationX = tilt.value.y * 14f
                cameraDistance = 10f * density
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val r = this.size.minDimension / 2
            fun hex(rad: Float) = Path().apply {
                for (i in 0 until 6) {
                    val a = PI.toFloat() / 3 * i - PI.toFloat() / 2
                    val x = center.x + cos(a) * rad; val y = center.y + sin(a) * rad
                    if (i == 0) moveTo(x, y) else lineTo(x, y)
                }
                close()
            }
            drawCircle(Brush.radialGradient(listOf(color.copy(alpha = glow), Color.Transparent), center = center, radius = r), radius = r)
            // extruded edge (fake depth)
            for (d in 6 downTo 1) {
                drawPath(hex(r * 0.78f).apply { translate(Offset(0f, d * 1.4f)) }, color.copy(alpha = 0.10f))
            }
            drawPath(hex(r * 0.78f), Brush.linearGradient(listOf(color.copy(alpha = 0.55f), Pal.BgDeep, color.copy(alpha = 0.35f)), start = Offset.Zero, end = Offset(this.size.width, this.size.height)))
            drawPath(hex(r * 0.78f), color, style = Stroke(3f))
            drawPath(hex(r * 0.66f), color.copy(alpha = 0.4f), style = Stroke(1.2f))
            rotate(spin) {
                drawCircle(color.copy(alpha = 0.8f), radius = r * 0.92f, style = Stroke(2f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(14f, 10f))))
            }
            rotate(-spin * 1.5f) {
                drawArc(Color.White.copy(alpha = 0.6f), 0f, 50f, false, topLeft = Offset(center.x - r * 0.98f, center.y - r * 0.98f), size = androidx.compose.ui.geometry.Size(r * 1.96f, r * 1.96f), style = Stroke(2.5f))
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            if (wn8 != null) {
                CountUpText(wn8, { Fmt.n(it) }, MaterialTheme.typography.headlineMedium.copy(fontSize = (size.value / 5.2f).sp), Pal.Text)
            } else {
                Text("—", style = MaterialTheme.typography.headlineMedium, color = Pal.Text)
            }
            Text("WN8", style = MaterialTheme.typography.labelSmall, color = color, textAlign = TextAlign.Center)
        }
    }
}
