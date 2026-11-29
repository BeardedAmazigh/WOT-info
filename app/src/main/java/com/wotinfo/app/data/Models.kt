package com.wotinfo.app.data

enum class Region(val label: String, val host: String) {
    EU("EU", "api.worldoftanks.eu"),
    NA("NA", "api.worldoftanks.com"),
    ASIA("ASIA", "api.worldoftanks.asia"),
}

data class PlayerHit(val accountId: Long, val nickname: String)

/** Aggregated battle statistics, used for the whole account and for single vehicles. */
data class StatBlock(
    val battles: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val draws: Int = 0,
    val damageDealt: Long = 0,
    val damageReceived: Long = 0,
    val frags: Int = 0,
    val spotted: Int = 0,
    val survived: Int = 0,
    val xp: Long = 0,
    val shots: Int = 0,
    val hits: Int = 0,
    val capture: Int = 0,
    val dropped: Int = 0,
) {
    private fun per(v: Double) = if (battles > 0) v / battles else 0.0
    val winRate: Double get() = per(wins * 100.0)
    val avgDamage: Double get() = per(damageDealt.toDouble())
    val avgXp: Double get() = per(xp.toDouble())
    val avgFrags: Double get() = per(frags.toDouble())
    val avgSpots: Double get() = per(spotted.toDouble())
    val avgDef: Double get() = per(dropped.toDouble())
    val survivalRate: Double get() = per(survived * 100.0)
    val hitRate: Double get() = if (shots > 0) hits * 100.0 / shots else 0.0
    val killDeath: Double get() {
        val deaths = battles - survived
        return if (deaths > 0) frags.toDouble() / deaths else frags.toDouble()
    }
    val damageRatio: Double get() = if (damageReceived > 0) damageDealt.toDouble() / damageReceived else 0.0

    operator fun minus(o: StatBlock) = StatBlock(
        battles - o.battles, wins - o.wins, losses - o.losses, draws - o.draws,
        damageDealt - o.damageDealt, damageReceived - o.damageReceived, frags - o.frags,
        spotted - o.spotted, survived - o.survived, xp - o.xp, shots - o.shots, hits - o.hits,
        capture - o.capture, dropped - o.dropped,
    )

    operator fun plus(o: StatBlock) = StatBlock(
        battles + o.battles, wins + o.wins, losses + o.losses, draws + o.draws,
        damageDealt + o.damageDealt, damageReceived + o.damageReceived, frags + o.frags,
        spotted + o.spotted, survived + o.survived, xp + o.xp, shots + o.shots, hits + o.hits,
        capture + o.capture, dropped + o.dropped,
    )
}

data class AccountInfo(
    val accountId: Long,
    val nickname: String,
    val createdAt: Long,
    val lastBattle: Long,
    val globalRating: Int,
    val stats: StatBlock,
    val maxDamage: Int,
    val maxFrags: Int,
    val maxXp: Int,
)

data class Clan(val tag: String, val name: String, val color: String?)

data class TankStat(val tankId: Int, val stats: StatBlock, val mastery: Int, val lastBattle: Long)

data class Vehicle(
    val tankId: Int,
    val name: String,
    val shortName: String,
    val tier: Int,
    val type: String,
    val nation: String,
    val isPremium: Boolean,
    val icon: String?,
    val bigIcon: String?,
)

/** Per-vehicle WN8 expected values (per battle; win rate in percent). */
data class Expected(val dmg: Double, val frag: Double, val spot: Double, val def: Double, val win: Double)

data class TankRow(val stat: TankStat, val vehicle: Vehicle?, val wn8: Double?) {
    val name: String get() = vehicle?.shortName?.ifBlank { null } ?: vehicle?.name ?: "Vehicle #${stat.tankId}"
    val tier: Int get() = vehicle?.tier ?: 0
    val type: String get() = vehicle?.type ?: "unknown"
}

/** Normalised combat ratios against expected values (1.0 = average player in the same tanks). */
data class Ratios(val damage: Double, val frags: Double, val spots: Double, val def: Double, val win: Double)

data class Snapshot(
    val time: Long,
    val stats: StatBlock,
    val wn8: Double?,
    val tanks: Map<Int, StatBlock>,
)

data class PlayerProfile(
    val region: Region,
    val info: AccountInfo,
    val clan: Clan?,
    val tanks: List<TankRow>,
    val wn8: Double?,
    val ratios: Ratios?,
    val snapshots: List<Snapshot>,
    val expected: Map<Int, Expected>,
)

object VehicleTypes {
    const val LIGHT = "lightTank"
    const val MEDIUM = "mediumTank"
    const val HEAVY = "heavyTank"
    const val TD = "AT-SPG"
    const val SPG = "SPG"
    val all = listOf(HEAVY, MEDIUM, LIGHT, TD, SPG)
    fun label(t: String) = when (t) {
        LIGHT -> "Light"
        MEDIUM -> "Medium"
        HEAVY -> "Heavy"
        TD -> "Tank Destroyer"
        SPG -> "Artillery"
        else -> "Other"
    }
    fun short(t: String) = when (t) {
        LIGHT -> "LT"
        MEDIUM -> "MT"
        HEAVY -> "HT"
        TD -> "TD"
        SPG -> "SPG"
        else -> "?"
    }
}
