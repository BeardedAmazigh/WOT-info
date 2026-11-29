package com.wotinfo.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.wotinfo.app.data.PlayerProfile
import com.wotinfo.app.data.TankRow
import com.wotinfo.app.data.VehicleTypes
import com.wotinfo.app.ui.Fmt
import com.wotinfo.app.ui.components.ClassGlyph
import com.wotinfo.app.ui.components.GlassCard
import com.wotinfo.app.ui.components.GlowBar
import com.wotinfo.app.ui.components.MasteryBadge
import com.wotinfo.app.ui.components.Pill
import com.wotinfo.app.ui.components.Wn8Chip
import com.wotinfo.app.ui.theme.Pal
import com.wotinfo.app.ui.theme.Ratings

enum class GarageSort(val label: String) { BATTLES("Battles"), WN8("WN8"), WINRATE("Win %"), DAMAGE("Damage"), TIER("Tier"), RECENT("Recent") }

class GarageState {
    var tier by mutableStateOf(0)        // 0 = all
    var type by mutableStateOf("")       // "" = all
    var sort by mutableStateOf(GarageSort.BATTLES)
    var minBattles by mutableStateOf(0)
}

@Composable
fun rememberGarageState() = remember { GarageState() }

fun LazyListScope.garageItems(p: PlayerProfile, g: GarageState) {
    val list = p.tanks
        .filter { g.tier == 0 || it.tier == g.tier }
        .filter { g.type.isEmpty() || it.type == g.type }
        .filter { it.stat.stats.battles >= g.minBattles }
        .let { l ->
            when (g.sort) {
                GarageSort.BATTLES -> l.sortedByDescending { it.stat.stats.battles }
                GarageSort.WN8 -> l.sortedByDescending { it.wn8 ?: -1.0 }
                GarageSort.WINRATE -> l.sortedByDescending { it.stat.stats.winRate }
                GarageSort.DAMAGE -> l.sortedByDescending { it.stat.stats.avgDamage }
                GarageSort.TIER -> l.sortedWith(compareByDescending<TankRow> { it.tier }.thenByDescending { it.stat.stats.battles })
                GarageSort.RECENT -> l.sortedByDescending { it.stat.lastBattle }
            }
        }

    item(key = "garageFilters") {
        Column(Modifier.fillMaxWidth().padding(top = 4.dp)) {
            FilterRow {
                Pill("ALL TIERS", g.tier == 0, { g.tier = 0 }, Pal.Amber)
                for (t in 10 downTo 1) Pill(Fmt.tier(t), g.tier == t, { g.tier = t }, Pal.Amber)
            }
            FilterRow {
                Pill("ALL CLASSES", g.type.isEmpty(), { g.type = "" }, Pal.Cyan)
                VehicleTypes.all.forEach { t -> Pill(VehicleTypes.short(t), g.type == t, { g.type = t }, Pal.classColors[t] ?: Pal.Cyan) }
            }
            FilterRow {
                GarageSort.entries.forEach { s -> Pill("↓ " + s.label, g.sort == s, { g.sort = s }, Pal.Violet) }
            }
            FilterRow {
                listOf(0, 10, 50, 100, 250).forEach { m -> Pill(if (m == 0) "ANY BATTLES" else "$m+", g.minBattles == m, { g.minBattles = m }, Pal.Lime) }
            }
            Text("${list.size} vehicles", style = MaterialTheme.typography.labelSmall, color = Pal.TextDim, modifier = Modifier.padding(vertical = 6.dp))
        }
    }
    items(list, key = { "g${it.stat.tankId}" }) { row ->
        TankCard(row, Modifier.animateItem())
    }
}

@Composable
private fun FilterRow(content: @Composable () -> Unit) {
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) { content() }
}

@Composable
fun TankCard(row: TankRow, modifier: Modifier = Modifier, showLastPlayed: Boolean = false) {
    var expanded by rememberSaveable(row.stat.tankId) { mutableStateOf(false) }
    val s = row.stat.stats
    val cls = Pal.classColors[row.type] ?: Pal.TextDim
    GlassCard(
        modifier.fillMaxWidth().padding(vertical = 5.dp),
        accent = cls, tiltAmount = 3f, contentPadding = 12.dp,
    ) {
        Row(Modifier.fillMaxWidth().clickable { expanded = !expanded }, verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(width = 84.dp, height = 52.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Brush.radialGradient(listOf(cls.copy(alpha = 0.35f), Color.Transparent))),
                contentAlignment = Alignment.Center,
            ) {
                AsyncImage(
                    model = row.vehicle?.bigIcon ?: row.vehicle?.icon,
                    contentDescription = row.name,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(Fmt.tier(row.tier), color = Pal.Amber, style = MaterialTheme.typography.labelSmall.copy(fontSize = 12.sp))
                    Spacer(Modifier.width(5.dp))
                    ClassGlyph(row.type)
                    Spacer(Modifier.width(5.dp))
                    Text(
                        row.name + if (row.vehicle?.isPremium == true) " ★" else "",
                        color = if (row.vehicle?.isPremium == true) Pal.Amber else Pal.Text,
                        style = MaterialTheme.typography.titleMedium.copy(fontSize = 15.sp),
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
                Spacer(Modifier.height(2.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("${Fmt.n(s.battles)} btl", color = Pal.TextDim, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp))
                    Spacer(Modifier.width(10.dp))
                    Text(Fmt.pct(s.winRate), color = Ratings.wrColor(s.winRate), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp))
                    Spacer(Modifier.width(10.dp))
                    Text("${Fmt.n(s.avgDamage)} dmg", color = Pal.TextDim, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp))
                }
                if (showLastPlayed) Text(Fmt.ago(row.stat.lastBattle), color = Pal.TextFaint, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 11.sp))
            }
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Wn8Chip(row.wn8)
                MasteryBadge(row.stat.mastery)
            }
        }
        Spacer(Modifier.height(8.dp))
        GlowBar(((s.winRate - 35) / 35).toFloat(), Ratings.wrColor(s.winRate), Modifier.fillMaxWidth().height(4.dp))
        AnimatedVisibility(expanded) {
            Column(Modifier.padding(top = 10.dp)) {
                Row(Modifier.fillMaxWidth()) {
                    MiniStat("Avg XP", Fmt.n(s.avgXp), Modifier.weight(1f))
                    MiniStat("Kills", Fmt.d2(s.avgFrags), Modifier.weight(1f))
                    MiniStat("Spots", Fmt.d2(s.avgSpots), Modifier.weight(1f))
                    MiniStat("K/D", Fmt.d2(s.killDeath), Modifier.weight(1f))
                }
                Row(Modifier.fillMaxWidth()) {
                    MiniStat("Survival", Fmt.d1(s.survivalRate) + "%", Modifier.weight(1f))
                    MiniStat("Hit rate", Fmt.d1(s.hitRate) + "%", Modifier.weight(1f))
                    MiniStat("Dmg ratio", Fmt.d2(s.damageRatio), Modifier.weight(1f))
                    MiniStat("Last", Fmt.ago(row.stat.lastBattle), Modifier.weight(1f))
                }
                row.vehicle?.let { v ->
                    Text("${VehicleTypes.label(v.type)} · ${Fmt.nation(v.nation)} · ${v.name}", color = Pal.TextFaint, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 11.sp))
                }
            }
        }
    }
}
