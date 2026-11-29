package com.wotinfo.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.URLEncoder

class WgApiException(message: String) : Exception(message)

/** Thin client for the public Wargaming.net World of Tanks API. */
class WgApi(private val appId: () -> String) {

    private suspend fun call(region: Region, path: String, params: Map<String, String>): JSONObject =
        withContext(Dispatchers.IO) {
            val id = appId().trim()
            if (id.isEmpty()) throw WgApiException("No Wargaming application ID set. Tap the key icon to add yours.")
            val query = (params + ("application_id" to id)).entries.joinToString("&") {
                it.key + "=" + URLEncoder.encode(it.value, "UTF-8")
            }
            val text = try {
                Http.get("https://${region.host}/wot/$path/?$query")
            } catch (e: Exception) {
                throw WgApiException("Network error: ${e.message ?: e.javaClass.simpleName}")
            }
            val json = JSONObject(text)
            if (json.optString("status") != "ok") {
                val msg = json.optJSONObject("error")?.optString("message").orEmpty()
                throw WgApiException(friendlyError(msg))
            }
            json
        }

    private fun friendlyError(code: String) = when (code) {
        "INVALID_APPLICATION_ID" -> "The Wargaming application ID is invalid."
        "APPLICATION_IS_BLOCKED" -> "This application ID is blocked by Wargaming."
        "INVALID_IP_ADDRESS" -> "Your application ID does not allow this IP. Use a 'Mobile' type app ID."
        "REQUEST_LIMIT_EXCEEDED" -> "Too many requests. Please wait a moment."
        "NOT_ENOUGH_SEARCH_LENGTH" -> "Type at least 3 characters."
        "SOURCE_NOT_AVAILABLE" -> "Wargaming API is temporarily unavailable."
        "" -> "Unknown API error."
        else -> "API error: $code"
    }

    suspend fun searchPlayers(region: Region, query: String): List<PlayerHit> {
        val json = call(
            region, "account/list",
            mapOf("search" to query, "type" to if (query.length >= 3) "startswith" else "exact", "limit" to "12"),
        )
        val arr = json.optJSONArray("data") ?: return emptyList()
        return (0 until arr.length()).map {
            val o = arr.getJSONObject(it)
            PlayerHit(o.getLong("account_id"), o.getString("nickname"))
        }
    }

    suspend fun accountInfo(region: Region, accountId: Long): AccountInfo {
        val json = call(
            region, "account/info",
            mapOf(
                "account_id" to accountId.toString(),
                "fields" to "account_id,nickname,created_at,last_battle_time,global_rating,statistics.all",
            ),
        )
        val o = json.optJSONObject("data")?.optJSONObject(accountId.toString())
            ?: throw WgApiException("Player not found or profile is hidden.")
        val all = o.optJSONObject("statistics")?.optJSONObject("all") ?: JSONObject()
        return AccountInfo(
            accountId = accountId,
            nickname = o.optString("nickname"),
            createdAt = o.optLong("created_at"),
            lastBattle = o.optLong("last_battle_time"),
            globalRating = o.optInt("global_rating"),
            stats = parseStats(all),
            maxDamage = all.optInt("max_damage"),
            maxFrags = all.optInt("max_frags"),
            maxXp = all.optInt("max_xp"),
        )
    }

    suspend fun tankStats(region: Region, accountId: Long): List<TankStat> {
        val json = call(
            region, "tanks/stats",
            mapOf(
                "account_id" to accountId.toString(),
                "fields" to "tank_id,mark_of_mastery,last_battle_time,all",
            ),
        )
        val arr = json.optJSONObject("data")?.optJSONArray(accountId.toString()) ?: return emptyList()
        return (0 until arr.length()).mapNotNull {
            val o = arr.optJSONObject(it) ?: return@mapNotNull null
            TankStat(
                tankId = o.optInt("tank_id"),
                stats = parseStats(o.optJSONObject("all") ?: JSONObject()),
                mastery = o.optInt("mark_of_mastery"),
                lastBattle = o.optLong("last_battle_time"),
            )
        }.filter { it.stats.battles > 0 }
    }

    suspend fun clan(region: Region, accountId: Long): Clan? {
        val json = call(region, "clans/accountinfo", mapOf("account_id" to accountId.toString()))
        val c = json.optJSONObject("data")?.optJSONObject(accountId.toString())?.optJSONObject("clan")
            ?: return null
        return Clan(c.optString("tag"), c.optString("name"), c.optString("color").ifBlank { null })
    }

    suspend fun vehicles(region: Region, ids: List<Int>): List<Vehicle> {
        if (ids.isEmpty()) return emptyList()
        val json = call(
            region, "encyclopedia/vehicles",
            mapOf(
                "tank_id" to ids.joinToString(","),
                "fields" to "tank_id,name,short_name,tier,type,nation,is_premium,images.small_icon,images.big_icon",
            ),
        )
        val data = json.optJSONObject("data") ?: return emptyList()
        return data.keys().asSequence().mapNotNull { key ->
            val o = data.optJSONObject(key) ?: return@mapNotNull null
            val img = o.optJSONObject("images")
            Vehicle(
                tankId = o.optInt("tank_id", key.toIntOrNull() ?: 0),
                name = o.optString("name"),
                shortName = o.optString("short_name"),
                tier = o.optInt("tier"),
                type = o.optString("type"),
                nation = o.optString("nation"),
                isPremium = o.optBoolean("is_premium"),
                icon = img?.optString("small_icon")?.ifBlank { null },
                bigIcon = img?.optString("big_icon")?.ifBlank { null },
            )
        }.toList()
    }

    companion object {
        fun parseStats(o: JSONObject) = StatBlock(
            battles = o.optInt("battles"),
            wins = o.optInt("wins"),
            losses = o.optInt("losses"),
            draws = o.optInt("draws"),
            damageDealt = o.optLong("damage_dealt"),
            damageReceived = o.optLong("damage_received"),
            frags = o.optInt("frags"),
            spotted = o.optInt("spotted"),
            survived = o.optInt("survived_battles"),
            xp = o.optLong("xp"),
            shots = o.optInt("shots"),
            hits = o.optInt("hits"),
            capture = o.optInt("capture_points"),
            dropped = o.optInt("dropped_capture_points"),
        )
    }
}
