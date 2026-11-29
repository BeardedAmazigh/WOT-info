package com.wotinfo.app.data

import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min

/**
 * WN8 performance rating. Expected values come from the community-maintained XVM table.
 */
object Wn8 {
    const val EXPECTED_URL = "https://static.modxvm.com/wn8-data-exp/json/wn8exp.json"

    fun parseExpected(text: String): Map<Int, Expected> {
        val arr = JSONObject(text).optJSONArray("data") ?: return emptyMap()
        val out = HashMap<Int, Expected>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            out[o.optInt("IDNum")] = Expected(
                dmg = o.optDouble("expDamage", 0.0),
                frag = o.optDouble("expFrag", 0.0),
                spot = o.optDouble("expSpot", 0.0),
                def = o.optDouble("expDef", 0.0),
                win = o.optDouble("expWinRate", 0.0),
            )
        }
        return out
    }

    private fun formula(r: Ratios): Double {
        val win = max(0.0, (r.win - 0.71) / (1 - 0.71))
        val dmg = max(0.0, (r.damage - 0.22) / (1 - 0.22))
        val frag = max(0.0, min(dmg + 0.2, (r.frags - 0.12) / (1 - 0.12)))
        val spot = max(0.0, min(dmg + 0.1, (r.spots - 0.38) / (1 - 0.38)))
        val def = max(0.0, min(dmg + 0.1, (r.def - 0.10) / (1 - 0.10)))
        return 980 * dmg + 210 * dmg * frag + 155 * frag * spot + 75 * def * frag + 145 * min(1.8, win)
    }

    /** Ratios for a set of (stats, expected) pairs, weighted by battles. */
    fun ratios(rows: List<Pair<StatBlock, Expected>>): Ratios? {
        var eDmg = 0.0; var eFrag = 0.0; var eSpot = 0.0; var eDef = 0.0; var eWin = 0.0
        var dmg = 0.0; var frag = 0.0; var spot = 0.0; var def = 0.0; var wins = 0.0
        for ((s, e) in rows) {
            if (s.battles <= 0) continue
            val b = s.battles.toDouble()
            eDmg += e.dmg * b; eFrag += e.frag * b; eSpot += e.spot * b; eDef += e.def * b; eWin += e.win * b
            dmg += s.damageDealt; frag += s.frags; spot += s.spotted; def += s.dropped; wins += s.wins * 100.0
        }
        if (eDmg <= 0 || eFrag <= 0 || eSpot <= 0 || eDef <= 0 || eWin <= 0) return null
        return Ratios(dmg / eDmg, frag / eFrag, spot / eSpot, def / eDef, wins / eWin)
    }

    fun calc(rows: List<Pair<StatBlock, Expected>>): Double? = ratios(rows)?.let(::formula)

    fun forTank(s: StatBlock, e: Expected?): Double? = if (e == null || s.battles == 0) null else calc(listOf(s to e))
}
