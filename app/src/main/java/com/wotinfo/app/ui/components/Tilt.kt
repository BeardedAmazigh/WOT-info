package com.wotinfo.app.ui.components

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import androidx.compose.animation.core.animateOffsetAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.wotinfo.app.ui.theme.Pal

/** Device tilt in roughly -1..1 on each axis, re-centred slowly around how the phone is held. */
val LocalTilt = staticCompositionLocalOf<State<Offset>> { mutableStateOf(Offset.Zero) }

@Composable
fun rememberDeviceTilt(): State<Offset> {
    val ctx = LocalContext.current
    val state = remember { mutableStateOf(Offset.Zero) }
    DisposableEffect(Unit) {
        val sm = ctx.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        val sensor = sm?.getDefaultSensor(Sensor.TYPE_GRAVITY) ?: sm?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        val listener = object : SensorEventListener {
            private var base: Offset? = null
            override fun onSensorChanged(e: SensorEvent) {
                val raw = Offset(e.values[0] / 9.81f, e.values[1] / 9.81f)
                val b = (base ?: raw) + (raw - (base ?: raw)) * 0.008f
                base = b
                val d = Offset(((raw.x - b.x) * 3f).coerceIn(-1f, 1f), ((raw.y - b.y) * 3f).coerceIn(-1f, 1f))
                val prev = state.value
                state.value = prev + (d - prev) * 0.12f
            }
            override fun onAccuracyChanged(s: Sensor?, accuracy: Int) {}
        }
        if (sm != null && sensor != null) sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_GAME)
        onDispose { sm?.unregisterListener(listener) }
    }
    return state
}

/**
 * A frosted-glass panel that tilts in 3D with the device and leans toward the finger when pressed,
 * with a moving specular highlight.
 */
@Composable
fun GlassCard(
    modifier: Modifier = Modifier,
    accent: Color = Pal.Cyan,
    tiltAmount: Float = 5f,
    contentPadding: Dp = 16.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    val tilt = LocalTilt.current
    var touch by remember { mutableStateOf(Offset.Zero) }
    val touchAnim by animateOffsetAsState(touch, spring(dampingRatio = 0.55f, stiffness = 180f), label = "touchTilt")
    val shape = RoundedCornerShape(22.dp)
    Column(
        modifier
            .graphicsLayer {
                val tx = tilt.value.x * 1.2f + touchAnim.x
                val ty = tilt.value.y * 1.2f + touchAnim.y
                rotationY = (-tx * tiltAmount).coerceIn(-14f, 14f)
                rotationX = (ty * tiltAmount).coerceIn(-14f, 14f)
                cameraDistance = 18f * density
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    fun update(p: Offset) {
                        touch = Offset(
                            ((p.x / size.width) - 0.5f).coerceIn(-0.5f, 0.5f) * 1.6f,
                            ((p.y / size.height) - 0.5f).coerceIn(-0.5f, 0.5f) * 1.6f,
                        )
                    }
                    update(down.position)
                    do {
                        val ev = awaitPointerEvent()
                        ev.changes.firstOrNull()?.let { if (it.pressed) update(it.position) }
                    } while (ev.changes.any { it.pressed })
                    touch = Offset.Zero
                }
            }
            .clip(shape)
            .background(Brush.linearGradient(listOf(Color(0x24FFFFFF), Color(0x0AFFFFFF), Color(0x14FFFFFF))))
            .border(
                1.dp,
                Brush.linearGradient(listOf(accent.copy(alpha = 0.6f), Color(0x1AFFFFFF), accent.copy(alpha = 0.2f))),
                shape,
            )
            .drawWithContent {
                drawContent()
                val t = tilt.value + touchAnim
                val c = Offset(size.width * (0.5f + t.x * 0.5f), size.height * (0.3f - t.y * 0.5f))
                drawRect(
                    Brush.radialGradient(
                        listOf(Color.White.copy(alpha = 0.10f), Color.Transparent),
                        center = c,
                        radius = size.maxDimension * 0.7f,
                    ),
                )
            }
            .padding(contentPadding),
        content = content,
    )
}
