package com.wotinfo.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wotinfo.app.data.PlayerProfile
import com.wotinfo.app.data.StatBlock
import com.wotinfo.app.data.VehicleTypes
import com.wotinfo.app.ui.Fmt
import com.wotinfo.app.ui.components.Donut3D
import com.wotinfo.app.ui.components.GlassCard
import com.wotinfo.app.ui.components.GlowBar
import com.wotinfo.app.ui.components.IsoBarChart
import com.wotinfo.app.ui.components.LineAreaChart
import com.wotinfo.app.ui.components.SectionTitle
import com.wotinfo.app.ui.components.Slice
import com.wotinfo.app.ui.theme.Pal
import com.wotinfo.app.ui.theme.Ratings

private fun List<StatBlock>.sum(): StatBlock = fold(StatBlock()) { a, b -> a + b }

fun LazyListScope.analyticsItems(p: PlayerProfile) {
    val byTier = (1..10).associateWith { t -> p.tanks.filter { it.tier == t }.map { it.stat.stats }.sum() }
    val tiers = byTier.keys.toList()

    item(key = "tierBattles") {
        SectionTitle("Battles by tier", "Where this commander spends their time")
        GlassCard(Modifier.fillMaxWidth().entrance(1)) {
            IsoBarChart(
                values = tiers.map { byTier.getValue(it).battles.toFloat() },
                labels = tiers.map { Fmt.tier(it) },
                colors = tiers.map { lerp(Pal.Cyan, Pal.Violet, (it - 1) / 9f) },
                modifier = Modifier.fillMaxWidth().height(210.dp),
            )
        }
    }

    val played = tiers.filter { byTier.getValue(it).battles >= 10 }
    if (played.isNotEmpty()) {
        item(key = "tierWr") {
            SectionTitle("Win rate by tier", "Tiers with 10+ battles", Pal.Lime)
            GlassCard(Modifier.fillMaxWidth().entrance(2), accent = Pal.Lime) {
                LineAreaChart(
                    values = played.map { byTier.getValue(it).winRate.toFloat() },
                    labels = played.map { Fmt.tier(it) },
                    color = Pal.Lime,
                    modifier = Modifier.fillMaxWidth().height(190.dp),
                    valueFormat = { "%.0f%%".format(it) },
                )
            }
        }
        item(key = "tierDmg") {
            SectionTitle("Average damage by tier", accent = Pal.Amber)
            GlassCard(Modifier.fillMaxWidth().entrance(3), accent = Pal.Amber) {
                IsoBarChart(
                    values = played.map { byTier.getValue(it).avgDamage.toFloat() },
                    labels = played.map { Fmt.tier(it) },
                    colors = played.map { lerp(Pal.Amber, Pal.Magenta, (it - 1) / 9f) },
                    modifier = Modifier.fillMaxWidth().height(200.dp),
                )
            }
        }
    }

    val byClass = VehicleTypes.all.map { t -> t to p.tanks.filter { it.type == t }.map { it.stat.stats }.sum() }
        .filter { it.second.battles > 0 }
    if (byClass.isNotEmpty()) {
        item(key = "classes") {
            SectionTitle("Class preference", "Share of battles", Pal.Magenta)
            val total = byClass.sumOf { it.second.battles }.coerceAtLeast(1)
            GlassCard(Modifier.fillMaxWidth().entrance(4), accent = Pal.Magenta) {
                Donut3D(
                    byClass.map { (t, s) -> Slice(VehicleTypes.label(t), s.battles.toFloat(), Pal.classColors[t] ?: Pal.TextDim) },
                    Modifier.fillMaxWidth().aspectRatio(1.6f),
                )
                Spacer(Modifier.height(8.dp))
                byClass.forEach { (t, s) ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        LegendDot(Pal.classColors[t] ?: Pal.TextDim)
                        Spacer(Modifier.width(8.dp))
                        Text(VehicleTypes.label(t), color = Pal.Text, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                        Text(Fmt.d1(s.battles * 100.0 / total) + "%", color = Pal.TextDim, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.width(56.dp))
                        Text(Fmt.pct(s.winRate), color = Ratings.wrColor(s.winRate), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.width(64.dp))
                        Text(Fmt.n(s.avgDamage), color = Pal.Amber, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.width(52.dp))
                    }
                }
            }
        }
    }

    val byNation = p.tanks.groupBy { it.vehicle?.nation ?: "" }
        .map { (n, rows) -> n to rows.map { it.stat.stats }.sum() }
        .sortedByDescending { it.second.battles }
    if (byNation.isNotEmpty()) {
        item(key = "nations") {
            SectionTitle("Nations", "Battles and win rate per nation", Pal.Blue)
            val max = byNation.first().second.battles.coerceAtLeast(1)
            GlassCard(Modifier.fillMaxWidth().entrance(5), accent = Pal.Blue) {
                byNation.forEachIndexed { i, (n, s) ->
                    Column(Modifier.padding(vertical = 5.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(Fmt.nation(n), color = Pal.Text, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                            Text("${Fmt.n(s.battles)} · ", color = Pal.TextDim, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp))
                            Text(Fmt.pct(s.winRate), color = Ratings.wrColor(s.winRate), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp))
                        }
                        Spacer(Modifier.height(4.dp))
                        GlowBar(s.battles.toFloat() / max, lerp(Pal.Blue, Pal.Cyan, i / 10f), Modifier.fillMaxWidth().height(6.dp), delayMs = i * 80)
                    }
                }
            }
        }
    }

    val best = p.tanks.filter { it.wn8 != null && it.stat.stats.battles >= 30 }.sortedByDescending { it.wn8 }.take(5)
    if (best.isNotEmpty()) {
        item(key = "bestTitle") { SectionTitle("Signature vehicles", "Highest WN8, 30+ battles", Pal.Violet) }
        best.forEachIndexed { i, row -> item(key = "best${row.stat.tankId}") { TankCard(row, Modifier.entrance(6 + i)) } }
    }

    item(key = "highlights") {
        val most = p.tanks.maxByOrNull { it.stat.stats.battles }
        val dmg = p.tanks.filter { it.stat.stats.battles >= 20 }.maxByOrNull { it.stat.stats.avgDamage }
        val aces = p.tanks.count { it.stat.mastery == 4 }
        SectionTitle("Highlights", accent = Pal.Amber)
        GlassCard(Modifier.fillMaxWidth().entrance(12), accent = Pal.Amber) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                MiniStat("Most played", most?.name ?: "—", Modifier.weight(1f))
                MiniStat("Top damage (20+)", dmg?.let { "${it.name} · ${Fmt.n(it.stat.stats.avgDamage)}" } ?: "—", Modifier.weight(1.3f))
            }
            Row(Modifier.fillMaxWidth()) {
                MiniStat("Ace Tankers", Fmt.n(aces), Modifier.weight(1f), Pal.Amber)
                MiniStat("Premiums played", Fmt.n(p.tanks.count { it.vehicle?.isPremium == true }), Modifier.weight(1f))
                MiniStat("Tier X owned*", Fmt.n(p.tanks.count { it.tier == 10 }), Modifier.weight(1f))
            }
            Text("*Tier X vehicles with at least one battle", color = Pal.TextFaint, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 10.sp))
        }
    }
}
