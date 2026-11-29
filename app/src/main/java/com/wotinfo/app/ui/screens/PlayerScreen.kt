package com.wotinfo.app.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wotinfo.app.data.PlayerProfile
import com.wotinfo.app.ui.AppViewModel
import com.wotinfo.app.ui.Fmt
import com.wotinfo.app.ui.OpenPlayer
import com.wotinfo.app.ui.ProfileState
import com.wotinfo.app.ui.components.CountUpText
import com.wotinfo.app.ui.components.GlassCard
import com.wotinfo.app.ui.components.HoloTank
import com.wotinfo.app.ui.components.Pill
import com.wotinfo.app.ui.components.RatingEmblem
import com.wotinfo.app.ui.theme.Pal
import com.wotinfo.app.ui.theme.Ratings

enum class PlayerTab(val label: String) { OVERVIEW("Overview"), GARAGE("Garage"), ANALYTICS("Analytics"), PULSE("Pulse") }

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun PlayerScreen(vm: AppViewModel, player: OpenPlayer) {
    BackHandler { vm.closePlayer() }
    var tab by rememberSaveable { mutableStateOf(PlayerTab.OVERVIEW) }
    val garage = rememberGarageState()

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = { vm.closePlayer() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back", tint = Pal.Text) }
            Column(Modifier.weight(1f)) {
                Text("COMMANDER DOSSIER", style = MaterialTheme.typography.labelSmall, color = Pal.TextFaint)
                Text("${player.nickname} · ${player.region.label}", style = MaterialTheme.typography.titleMedium, color = Pal.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            IconButton(onClick = { vm.reload() }) { Icon(Icons.Filled.Refresh, "Refresh", tint = Pal.Cyan) }
        }

        when (val s = vm.profile) {
            ProfileState.Loading -> LoadingView()
            is ProfileState.Error -> ErrorView(s.message) { vm.reload() }
            is ProfileState.Ready -> {
                val p = s.profile
                LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 40.dp),
                ) {
                    item(key = "hero") { HeroCard(p) }
                    stickyHeader(key = "tabs") {
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .background(Brush.verticalGradient(listOf(Pal.Bg, Pal.Bg.copy(alpha = 0.85f), Color.Transparent)))
                                .padding(vertical = 10.dp)
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            PlayerTab.entries.forEach { t -> Pill(t.label, tab == t, { tab = t }) }
                        }
                    }
                    when (tab) {
                        PlayerTab.OVERVIEW -> overviewItems(p)
                        PlayerTab.GARAGE -> garageItems(p, garage)
                        PlayerTab.ANALYTICS -> analyticsItems(p)
                        PlayerTab.PULSE -> pulseItems(p)
                    }
                    item { Spacer(Modifier.navigationBarsPadding()) }
                }
            }
        }
    }
}

@Composable
private fun HeroCard(p: PlayerProfile) {
    val info = p.info
    val c = Ratings.wn8Color(p.wn8)
    GlassCard(Modifier.fillMaxWidth().padding(top = 6.dp).entrance(0), accent = c, tiltAmount = 7f) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            RatingEmblem(p.wn8, size = 118.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                p.clan?.let { clan ->
                    val cc = clan.color?.let { runCatching { Color(android.graphics.Color.parseColor(it)) }.getOrNull() } ?: Pal.Amber
                    Text("[${clan.tag}]  ${clan.name}", color = cc, style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Text(info.nickname, style = MaterialTheme.typography.headlineMedium, color = Pal.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(Ratings.wn8Name(p.wn8).uppercase(), style = MaterialTheme.typography.labelSmall.copy(fontSize = 12.sp), color = c)
                Spacer(Modifier.height(6.dp))
                Text("${p.region.label} · enlisted ${Fmt.year(info.createdAt)}", style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp), color = Pal.TextDim)
                Text("Last battle ${Fmt.ago(info.lastBattle)}", style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp), color = Pal.TextDim)
                if (info.globalRating > 0) Text("Personal rating ${Fmt.n(info.globalRating)}", style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp), color = Pal.TextDim)
            }
        }
        Spacer(Modifier.height(14.dp))
        Row(Modifier.fillMaxWidth()) {
            HeroStat("Battles", info.stats.battles.toDouble(), { Fmt.n(it) }, Pal.Text, Modifier.weight(1f))
            HeroStat("Win rate", info.stats.winRate, { Fmt.pct(it) }, Ratings.wrColor(info.stats.winRate), Modifier.weight(1f))
            HeroStat("Avg dmg", info.stats.avgDamage, { Fmt.n(it) }, Pal.Amber, Modifier.weight(1f))
        }
    }
}

@Composable
private fun HeroStat(label: String, value: Double, f: (Double) -> String, color: Color, modifier: Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        CountUpText(value, f, MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Black), color)
        Text(label.uppercase(), style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp), color = Pal.TextDim)
    }
}

@Composable
private fun LoadingView() {
    val inf = rememberInfiniteTransition(label = "load")
    val a by inf.animateFloat(0.3f, 1f, infiniteRepeatable(tween(700), RepeatMode.Reverse), label = "blink")
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        HoloTank(Modifier.fillMaxWidth().height(260.dp))
        Text("ACQUIRING TARGET", style = MaterialTheme.typography.labelSmall.copy(fontSize = 14.sp, letterSpacing = 4.sp), color = Pal.Cyan.copy(alpha = a))
        Text("Pulling service record from Wargaming…", style = MaterialTheme.typography.bodyMedium, color = Pal.TextDim)
    }
}

@Composable
private fun ErrorView(message: String, onRetry: () -> Unit) {
    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        GlassCard(Modifier.fillMaxWidth(), accent = Pal.Magenta) {
            Text("SIGNAL LOST", style = MaterialTheme.typography.labelSmall.copy(fontSize = 14.sp, letterSpacing = 4.sp), color = Pal.Magenta)
            Spacer(Modifier.height(8.dp))
            Text(message, style = MaterialTheme.typography.bodyMedium, color = Pal.Text)
            Spacer(Modifier.height(14.dp))
            Pill("RETRY", true, onRetry, color = Pal.Magenta)
        }
    }
}

@Composable
fun MiniStat(label: String, value: String, modifier: Modifier = Modifier, color: Color = Pal.Text) {
    Column(modifier.padding(vertical = 4.dp)) {
        Text(label.uppercase(), style = MaterialTheme.typography.labelSmall.copy(fontSize = 8.5.sp), color = Pal.TextFaint, maxLines = 1)
        Text(value, style = MaterialTheme.typography.titleMedium.copy(fontSize = 14.sp), color = color, maxLines = 1, textAlign = TextAlign.Start)
    }
}

@Composable
fun LegendDot(color: Color) {
    Box(Modifier.size(10.dp).background(color, androidx.compose.foundation.shape.CircleShape))
}
