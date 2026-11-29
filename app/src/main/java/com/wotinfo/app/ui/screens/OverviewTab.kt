package com.wotinfo.app.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wotinfo.app.data.PlayerProfile
import com.wotinfo.app.ui.Fmt
import com.wotinfo.app.ui.components.ArcGauge
import com.wotinfo.app.ui.components.GlassCard
import com.wotinfo.app.ui.components.RadarChart
import com.wotinfo.app.ui.components.SectionTitle
import com.wotinfo.app.ui.components.StatTile
import com.wotinfo.app.ui.components.rememberEntryProgress
import com.wotinfo.app.ui.theme.Pal
import com.wotinfo.app.ui.theme.Ratings

fun LazyListScope.overviewItems(p: PlayerProfile) {
    val s = p.info.stats
    item(key = "gauges") {
        SectionTitle("Combat gauges", "Career, random battles")
        GlassCard(Modifier.fillMaxWidth().entrance(1)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ArcGauge(((s.winRate - 40) / 25).toFloat(), Fmt.pct(s.winRate), "Win rate", Ratings.wrColor(s.winRate), Modifier.weight(1f))
                ArcGauge(((s.survivalRate - 10) / 50).toFloat(), Fmt.d1(s.survivalRate) + "%", "Survival", Pal.Lime, Modifier.weight(1f))
                ArcGauge(((s.hitRate - 40) / 55).toFloat(), Fmt.d1(s.hitRate) + "%", "Hit rate", Pal.Amber, Modifier.weight(1f))
            }
            Spacer(Modifier.height(12.dp))
            WinLossBar(s.wins, s.draws, s.losses)
        }
    }

    item(key = "tiles") {
        SectionTitle("Service record", accent = Pal.Amber)
        val tiles = listOf(
            tile("Avg damage", s.avgDamage) { v -> Fmt.n(v) },
            tile("Avg XP", s.avgXp) { v -> Fmt.n(v) },
            tile("Kills / battle", s.avgFrags) { v -> Fmt.d2(v) },
            tile("Spots / battle", s.avgSpots) { v -> Fmt.d2(v) },
            tile("K / D", s.killDeath) { v -> Fmt.d2(v) },
            tile("Damage ratio", s.damageRatio) { v -> Fmt.d2(v) },
            tile("Defense / battle", s.avgDef) { v -> Fmt.d2(v) },
            tile("Vehicles played", p.tanks.size.toDouble()) { v -> Fmt.n(v) },
            tile("Max damage", p.info.maxDamage.toDouble()) { v -> Fmt.n(v) },
            tile("Max kills", p.info.maxFrags.toDouble()) { v -> Fmt.n(v) },
        )
        val accents = listOf(Pal.Amber, Pal.Cyan, Pal.Magenta, Pal.Lime, Pal.Violet)
        tiles.chunked(2).forEachIndexed { row, pair ->
            Row(Modifier.fillMaxWidth().padding(vertical = 5.dp).entrance(row + 2), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                pair.forEachIndexed { i, (label, v, f) ->
                    StatTile(label, v, f, Modifier.weight(1f), accent = accents[(row * 2 + i) % accents.size])
                }
            }
        }
    }

    item(key = "radar") {
        SectionTitle("Combat DNA", if (p.ratios != null) "Versus expected values for the same vehicles" else "Per-battle profile", Pal.Violet)
        val r = p.ratios
        val axes = if (r != null) listOf(
            "Damage" to (r.damage / 2).toFloat(),
            "Kills" to (r.frags / 2).toFloat(),
            "Spotting" to (r.spots / 2).toFloat(),
            "Defense" to (r.def / 2).toFloat(),
            "Wins" to ((r.win - 0.8) / 0.4).toFloat(),
            "Survival" to (s.survivalRate / 60).toFloat(),
        ) else listOf(
            "Damage" to (s.avgDamage / 2500).toFloat(),
            "Kills" to (s.avgFrags / 1.6).toFloat(),
            "Spotting" to (s.avgSpots / 2.0).toFloat(),
            "Defense" to (s.avgDef / 1.5).toFloat(),
            "Wins" to ((s.winRate - 40) / 25).toFloat(),
            "Survival" to (s.survivalRate / 60).toFloat(),
        )
        GlassCard(Modifier.fillMaxWidth().entrance(8), accent = Pal.Violet) {
            RadarChart(axes, Pal.Violet, Modifier.fillMaxWidth().aspectRatio(1.1f))
            if (r != null) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    MiniStat("rDMG", Fmt.d2(r.damage), color = ratioColor(r.damage))
                    MiniStat("rKILL", Fmt.d2(r.frags), color = ratioColor(r.frags))
                    MiniStat("rSPOT", Fmt.d2(r.spots), color = ratioColor(r.spots))
                    MiniStat("rDEF", Fmt.d2(r.def), color = ratioColor(r.def))
                    MiniStat("rWIN", Fmt.d2(r.win), color = ratioColor(r.win))
                }
                Text("1.00 = average player in the same tanks", style = MaterialTheme.typography.bodyMedium.copy(fontSize = 11.sp), color = Pal.TextFaint)
            }
        }
    }

    val recent = p.tanks.sortedByDescending { it.stat.lastBattle }.take(5)
    if (recent.isNotEmpty() && recent.first().stat.lastBattle > 0) {
        item(key = "recentTitle") { SectionTitle("Recent deployments", "Most recently played vehicles", Pal.Lime) }
        recent.forEachIndexed { i, row ->
            item(key = "recent${row.stat.tankId}") { TankCard(row, Modifier.entrance(i + 9), showLastPlayed = true) }
        }
    }
}

private fun tile(label: String, value: Double, f: (Double) -> String) = Triple(label, value, f)

private fun ratioColor(r: Double): Color = when {
    r < 0.8 -> Color(0xFFFF6B5B)
    r < 1.0 -> Color(0xFFFFD23F)
    r < 1.3 -> Color(0xFF7CFF6B)
    r < 1.7 -> Color(0xFF3CC8FF)
    else -> Color(0xFFD65CFF)
}

@Composable
private fun WinLossBar(wins: Int, draws: Int, losses: Int) {
    val total = (wins + draws + losses).coerceAtLeast(1).toFloat()
    val prog = rememberEntryProgress(total, 1400, 300)
    val win = Color(0xFF4CDB6A); val draw = Pal.TextDim; val loss = Color(0xFFFF5470)
    Canvas(Modifier.fillMaxWidth().height(12.dp)) {
        val w = size.width * prog
        val h = size.height
        drawRoundRect(Color.White.copy(alpha = 0.06f), cornerRadius = CornerRadius(h / 2))
        val ww = w * wins / total; val dw = w * draws / total; val lw = w * losses / total
        drawRoundRect(win, Offset.Zero, Size(ww, h), CornerRadius(h / 2))
        drawRect(draw, Offset(ww, 0f), Size(dw, h))
        drawRoundRect(loss, Offset(ww + dw, 0f), Size(lw, h), CornerRadius(h / 2))
        drawRoundRect(win.copy(alpha = 0.25f), Offset(0f, -h * 0.4f), Size(ww, h * 1.8f), CornerRadius(h))
    }
    Spacer(Modifier.height(6.dp))
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        LegendDot(win); Spacer(Modifier.width(4.dp))
        Text("${Fmt.n(wins)} W", color = Pal.Text, style = MaterialTheme.typography.labelSmall)
        Spacer(Modifier.width(12.dp))
        LegendDot(draw); Spacer(Modifier.width(4.dp))
        Text("${Fmt.n(draws)} D", color = Pal.Text, style = MaterialTheme.typography.labelSmall)
        Spacer(Modifier.width(12.dp))
        LegendDot(loss); Spacer(Modifier.width(4.dp))
        Text("${Fmt.n(losses)} L", color = Pal.Text, style = MaterialTheme.typography.labelSmall)
    }
}
