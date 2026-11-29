package com.wotinfo.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.runtime.CompositionLocalProvider
import com.wotinfo.app.ui.AppViewModel
import com.wotinfo.app.ui.components.AuroraBackground
import com.wotinfo.app.ui.components.LocalTilt
import com.wotinfo.app.ui.components.rememberDeviceTilt
import com.wotinfo.app.ui.screens.PlayerScreen
import com.wotinfo.app.ui.screens.SearchScreen
import com.wotinfo.app.ui.theme.TankIntelTheme

class MainActivity : ComponentActivity() {
    private val vm: AppViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            TankIntelTheme {
                CompositionLocalProvider(LocalTilt provides rememberDeviceTilt()) {
                    AuroraBackground {
                        AnimatedContent(
                            targetState = vm.openPlayer,
                            transitionSpec = {
                                (fadeIn(tween(450)) + scaleIn(tween(450), initialScale = 0.92f)) togetherWith
                                    (fadeOut(tween(250)) + scaleOut(tween(250), targetScale = 1.06f))
                            },
                            contentKey = { it?.let { p -> "${p.region}:${p.accountId}" } ?: "search" },
                            label = "screen",
                        ) { player ->
                            if (player == null) SearchScreen(vm) else PlayerScreen(vm, player)
                        }
                    }
                }
            }
        }
    }
}
