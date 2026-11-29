package com.wotinfo.app.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.pointer.pointerInput
import com.wotinfo.app.ui.theme.Pal
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

private data class V3(val x: Float, val y: Float, val z: Float)

private class Mesh {
    val v = ArrayList<V3>()
    val e = ArrayList<Pair<Int, Int>>()

    /** Four bottom + four top corners (same winding) joined into a prism. */
    fun prism(bottom: List<V3>, top: List<V3>) {
        val o = v.size
        v += bottom; v += top
        for (i in 0 until 4) {
            e += (o + i) to (o + (i + 1) % 4)
            e += (o + 4 + i) to (o + 4 + (i + 1) % 4)
            e += (o + i) to (o + 4 + i)
        }
    }

    fun box(x0: Float, x1: Float, y0: Float, y1: Float, z0: Float, z1: Float) = prism(
        listOf(V3(x0, y0, z0), V3(x1, y0, z0), V3(x1, y0, z1), V3(x0, y0, z1)),
        listOf(V3(x0, y1, z0), V3(x1, y1, z0), V3(x1, y1, z1), V3(x0, y1, z1)),
    )

    fun wheel(cx: Float, cy: Float, z: Float, r: Float, seg: Int = 10) {
        val o = v.size
        for (i in 0 until seg) {
            val a = 2 * PI.toFloat() * i / seg
            v += V3(cx + r * cos(a), cy + r * sin(a), z)
        }
        for (i in 0 until seg) e += (o + i) to (o + (i + 1) % seg)
    }
}

private val tankMesh: Mesh = Mesh().apply {
    // Hull with sloped glacis
    prism(
        listOf(V3(-2.8f, 0.45f, -1.25f), V3(2.5f, 0.45f, -1.25f), V3(2.5f, 0.45f, 1.25f), V3(-2.8f, 0.45f, 1.25f)),
        listOf(V3(-3.0f, 1.15f, -1.35f), V3(1.7f, 1.15f, -1.35f), V3(1.7f, 1.15f, 1.35f), V3(-3.0f, 1.15f, 1.35f)),
    )
    // Tracks
    for (side in listOf(-1f, 1f)) {
        val zi = 1.25f * side; val zo = 1.75f * side
        prism(
            listOf(V3(-2.7f, 0f, zi), V3(2.6f, 0f, zi), V3(2.6f, 0f, zo), V3(-2.7f, 0f, zo)),
            listOf(V3(-3.15f, 0.8f, zi), V3(3.0f, 0.8f, zi), V3(3.0f, 0.8f, zo), V3(-3.15f, 0.8f, zo)),
        )
        for (wx in listOf(-2.2f, -1.1f, 0f, 1.1f, 2.2f)) wheel(wx, 0.36f, 1.78f * side, 0.3f)
    }
    // Turret
    prism(
        listOf(V3(-1.5f, 1.15f, -1.05f), V3(0.9f, 1.15f, -1.05f), V3(0.9f, 1.15f, 1.05f), V3(-1.5f, 1.15f, 1.05f)),
        listOf(V3(-1.35f, 1.85f, -0.8f), V3(0.45f, 1.85f, -0.8f), V3(0.45f, 1.85f, 0.8f), V3(-1.35f, 1.85f, 0.8f)),
    )
    // Commander cupola
    box(-1.0f, -0.45f, 1.85f, 2.1f, 0.15f, 0.6f)
    // Mantlet, barrel, muzzle brake
    box(0.75f, 1.15f, 1.3f, 1.7f, -0.3f, 0.3f)
    box(1.15f, 4.4f, 1.42f, 1.58f, -0.08f, 0.08f)
    box(4.4f, 4.85f, 1.36f, 1.64f, -0.16f, 0.16f)
}

/**
 * Rotating wireframe tank rendered with a small perspective projection. Drag horizontally to spin it.
 */
@Composable
fun HoloTank(modifier: Modifier = Modifier, color: Color = Pal.Cyan, accent: Color = Pal.Amber) {
    val inf = rememberInfiniteTransition(label = "holo")
    val spin by inf.animateFloat(0f, 360f, infiniteRepeatable(tween(18_000, easing = LinearEasing)), label = "spin")
    val scan by inf.animateFloat(0f, 1f, infiniteRepeatable(tween(2_600, easing = LinearEasing)), label = "scan")
    var drag by remember { mutableFloatStateOf(0f) }
    val tilt = LocalTilt.current

    Canvas(
        modifier.pointerInput(Unit) {
            detectHorizontalDragGestures { change, amount ->
                change.consume()
                drag += amount * 0.4f
            }
        },
    ) {
        val yaw = Math.toRadians((spin + drag + tilt.value.x * 25).toDouble()).toFloat()
        val pitch = Math.toRadians((18 + tilt.value.y * 10).toDouble()).toFloat()
        val cy = cos(yaw); val sy = sin(yaw); val cp = cos(pitch); val sp = sin(pitch)
        val f = size.minDimension * 1.55f
        val camDist = 11f
        val origin = Offset(size.width / 2, size.height * 0.58f)

        fun project(p: V3): Pair<Offset, Float> {
            val x0 = p.x - 0.8f; val y0 = p.y - 0.9f; val z0 = p.z
            val x1 = x0 * cy - z0 * sy
            val z1 = x0 * sy + z0 * cy
            val y2 = y0 * cp - z1 * sp
            val z2 = y0 * sp + z1 * cp
            val d = z2 + camDist
            return Offset(origin.x + x1 * f / d, origin.y - y2 * f / d) to z2
        }

        // Floor rings + radial grid
        val ringCol = color.copy(alpha = 0.18f)
        for (r in listOf(2.5f, 3.6f, 4.7f)) {
            val seg = 48
            var prev: Offset? = null
            for (i in 0..seg) {
                val a = 2 * PI.toFloat() * i / seg
                val (p, _) = project(V3(0.8f + r * cos(a), -0.02f, r * sin(a)))
                prev?.let { drawLine(ringCol, it, p, strokeWidth = 1.5f) }
                prev = p
            }
        }
        for (i in 0 until 12) {
            val a = 2 * PI.toFloat() * i / 12
            val (p0, _) = project(V3(0.8f + 2.5f * cos(a), -0.02f, 2.5f * sin(a)))
            val (p1, _) = project(V3(0.8f + 4.7f * cos(a), -0.02f, 4.7f * sin(a)))
            drawLine(color.copy(alpha = 0.10f), p0, p1, strokeWidth = 1f)
        }
        // Ground glow
        drawOval(
            Brush.radialGradient(listOf(color.copy(alpha = 0.28f), Color.Transparent), center = origin.copy(y = origin.y + size.height * 0.12f), radius = size.minDimension * 0.6f),
            topLeft = Offset(origin.x - size.minDimension * 0.6f, origin.y),
            size = androidx.compose.ui.geometry.Size(size.minDimension * 1.2f, size.height * 0.25f),
        )

        val pts = tankMesh.v.map { project(it) }
        val scanY = 2.3f * (1f - scan) - 0.1f
        tankMesh.e.forEach { (a, b) ->
            val (pa, za) = pts[a]; val (pb, zb) = pts[b]
            val depth = ((za + zb) / 2f)
            val alpha = (0.95f - (depth + 3f) / 8f).coerceIn(0.25f, 1f)
            val ya = (tankMesh.v[a].y + tankMesh.v[b].y) / 2f
            val lit = kotlin.math.abs(ya - scanY) < 0.25f
            val c = if (lit) accent else color
            drawLine(c.copy(alpha = alpha * 0.22f), pa, pb, strokeWidth = 7f, cap = StrokeCap.Round)
            drawLine(c.copy(alpha = alpha), pa, pb, strokeWidth = if (lit) 2.6f else 1.7f, cap = StrokeCap.Round)
        }
        // Vertex sparkle
        pts.forEachIndexed { i, (p, z) ->
            if (i % 3 == 0 && z < 0.5f) drawCircle(Color.White.copy(alpha = 0.55f), radius = 1.6f, center = p)
        }
    }
}
