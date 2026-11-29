package com.wotinfo.app.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wotinfo.app.data.PlayerProfile
import com.wotinfo.app.data.Snapshot
import com.wotinfo.app.data.StatBlock
import com.wotinfo.app.data.TankRow
import com.wotinfo.app.data.TankStat
import com.wotinfo.app.data.Wn8
import com.wotinfo.app.ui.Fmt
import com.wotinfo.app.ui.components.CountUpText
import com.wotinfo.app.ui.components.GlassCard
import com.wotinfo.app.ui.components.LineAreaChart
import com.wotinfo.app.ui.components.Pill
import com.wotinfo.app.ui.components.RatingEmblem
import com.wotinfo.app.ui.components.SectionTitle
import com.wotinfo.app.ui.theme.Pal
import com.wotinfo.app.ui.theme.Ratings

fun LazyListScope.pulseItems(p: PlayerProfile) {
    val now = p.info.stats
    val baselines = p.snapshots.filter { it.stats.battles < now.battles }
    if (baselines.isEmpty()) {
        item(key = "pulseEmpty") {
            SectionTitle("Session pulse", "Live tracking between visits", Pal.Magenta)
            GlassCard(Modifier.fillMaxWidth().entrance(1), accent = Pal.Magenta) {
                Text("Tracking armed", style = MaterialTheme.typography.titleLarge, color = Pal.Text)
                Spacer(Modifier.height(6.dp))
                Text(
                    "Tank Intel saves a snapshot of this commander every time you open the profile. " +
                        "Play a few battles, come back, and this tab will break down the session: win rate, WN8, damage and every vehicle used.",
                    style = MaterialTheme.typography.bodyMedium, color = Pal.TextDim,
                )
                Spacer(Modifier.height(10.dp))
                p.snapshots.firstOrNull()?.let {
                    Text("Tracking since ${Fmt.date(it.time)} · ${p.snapshots.size} snapshot(s)", style = MaterialTheme.typography.labelSmall, color = Pal.Magenta)
                }
            }
        }
    } else {
        item(key = "pulseSession") { SessionPanel(p, baselines) }
    }

    if (p.snapshots.size >= 2) {
        item(key = "pulseWr") {
            SectionTitle("Career win rate trend", "Across saved snapshots", Pal.Lime)
            GlassCard(Modifier.fillMaxWidth(), accent = Pal.Lime) {
                LineAreaChart(
                    values = p.snapshots.map { it.stats.winRate.toFloat() },
                    labels = p.snapshots.map { Fmt.date(it.time).substringBefore(",") },
                    color = Pal.Lime,
                    modifier = Modifier.fillMaxWidth().height(180.dp),
                    valueFormat = { "%.2f".format(it) },
                )
            }
        }
        val wn8s = p.snapshots.filter { it.wn8 != null }
        if (wn8s.size >= 2) {
            item(key = "pulseWn8") {
                SectionTitle("Career WN8 trend", accent = Pal.Violet)
                GlassCard(Modifier.fillMaxWidth(), accent = Pal.Violet) {
                    LineAreaChart(
                        values = wn8s.map { it.wn8!!.toFloat() },
                        labels = wn8s.map { Fmt.date(it.time).substringBefore(",") },
                        color = Pal.Violet,
                        modifier = Modifier.fillMaxWidth().height(180.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun SessionPanel(p: PlayerProfile, baselines: List<Snapshot>) {
    val options = baselines.takeLast(6).reversed()
    var sel by remember(p) { mutableIntStateOf(0) }
    val base = options[sel.coerceIn(0, options.lastIndex)]
    val delta = p.info.stats - base.stats

    val sessionTanks = p.tanks.mapNotNull { row ->
        val prev = base.tanks[row.stat.tankId] ?: StatBlock()
        val d = row.stat.stats - prev
        if (d.battles > 0) TankRow(TankStat(row.stat.tankId, d, row.stat.mastery, row.stat.lastBattle), row.vehicle, Wn8.forTank(d, p.expected[row.stat.tankId])) else null
    }.sortedByDescending { it.stat.stats.battles }
    val sessionWn8 = Wn8.calc(sessionTanks.mapNotNull { r -> p.expected[r.stat.tankId]?.let { r.stat.stats to it } })
    val career = p.info.stats

    Column {
        SectionTitle("Session pulse", "Compared with a saved snapshot", Pal.Magenta)
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            options.forEachIndexed { i, s -> Pill("since " + Fmt.agoMs(s.time), sel == i, { sel = i }, Pal.Magenta) }
        }
        Spacer(Modifier.height(10.dp))
        GlassCard(Modifier.fillMaxWidth().entrance(1), accent = Ratings.wn8Color(sessionWn8), tiltAmount = 7f) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                RatingEmblem(sessionWn8, size = 100.dp)
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text("SESSION", style = MaterialTheme.typography.labelSmall, color = Pal.TextDim)
                    CountUpText(delta.battles.toDouble(), { "${Fmt.n(it)} battles" }, MaterialTheme.typography.headlineMedium, Pal.Text)
                    Text("since ${Fmt.date(base.time)}", style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp), color = Pal.TextDim)
                }
            }
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth()) {
                Compare("Win rate", Fmt.pct(delta.winRate), delta.winRate - career.winRate, "%", Ratings.wrColor(delta.winRate), Modifier.weight(1f))
                Compare("Avg dmg", Fmt.n(delta.avgDamage), delta.avgDamage - career.avgDamage, "", Pal.Amber, Modifier.weight(1f))
                Compare("Avg XP", Fmt.n(delta.avgXp), delta.avgXp - career.avgXp, "", Pal.Cyan, Modifier.weight(1f))
            }
            Row(Modifier.fillMaxWidth()) {
                Compare("Kills", Fmt.d2(delta.avgFrags), delta.avgFrags - career.avgFrags, "", Pal.Text, Modifier.weight(1f))
                Compare("Spots", Fmt.d2(delta.avgSpots), delta.avgSpots - career.avgSpots, "", Pal.Text, Modifier.weight(1f))
                Compare("Survival", Fmt.d1(delta.survivalRate) + "%", delta.survivalRate - career.survivalRate, "%", Pal.Lime, Modifier.weight(1f))
            }
        }
        if (sessionTanks.isNotEmpty()) {
            SectionTitle("Vehicles this session", accent = Pal.Amber)
            sessionTanks.forEachIndexed { i, r -> TankCard(r, Modifier.entrance(i + 2)) }
        }
    }
}

@Composable
private fun Compare(label: String, value: String, diff: Double, unit: String, color: Color, modifier: Modifier) {
    val up = diff >= 0
    Column(modifier.padding(vertical = 6.dp)) {
        Text(label.uppercase(), style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp), color = Pal.TextFaint)
        Text(value, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Black), color = color)
        Text(
            (if (up) "▲ +" else "▼ ") + (if (unit == "%") Fmt.d2(diff) + "%" else if (kotlin.math.abs(diff) >= 10) Fmt.n(diff) else Fmt.d2(diff)),
            style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.5.sp),
            color = if (up) Color(0xFF4CDB6A) else Color(0xFFFF5470),
        )
    }
}
