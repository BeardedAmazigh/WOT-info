package com.wotinfo.app.data

import android.content.Context
import com.wotinfo.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

data class RecentPlayer(val region: Region, val accountId: Long, val nickname: String)

class Repository(context: Context) {
    private val ctx = context.applicationContext
    private val prefs = ctx.getSharedPreferences("tank_intel", Context.MODE_PRIVATE)
    val api = WgApi { appId }

    var appId: String
        get() = prefs.getString("app_id", null)?.ifBlank { null } ?: BuildConfig.WG_APP_ID
        set(v) = prefs.edit().putString("app_id", v.trim()).apply()

    var region: Region
        get() = runCatching { Region.valueOf(prefs.getString("region", "EU")!!) }.getOrDefault(Region.EU)
        set(v) = prefs.edit().putString("region", v.name).apply()

    // ---------- recent searches ----------
    fun recents(): List<RecentPlayer> {
        val arr = runCatching { JSONArray(prefs.getString("recents", "[]")) }.getOrNull() ?: return emptyList()
        return (0 until arr.length()).mapNotNull {
            val o = arr.optJSONObject(it) ?: return@mapNotNull null
            val r = runCatching { Region.valueOf(o.optString("r")) }.getOrNull() ?: return@mapNotNull null
            RecentPlayer(r, o.optLong("id"), o.optString("n"))
        }
    }

    fun addRecent(p: RecentPlayer) {
        val list = (listOf(p) + recents().filterNot { it.accountId == p.accountId && it.region == p.region }).take(8)
        val arr = JSONArray()
        list.forEach { arr.put(JSONObject().put("r", it.region.name).put("id", it.accountId).put("n", it.nickname)) }
        prefs.edit().putString("recents", arr.toString()).apply()
    }

    // ---------- vehicle encyclopedia cache ----------
    private val vehicleCache = HashMap<String, Vehicle>()
    private fun vehicleFile(r: Region) = File(ctx.filesDir, "vehicles_${r.name}.json")

    private fun loadVehicleCache(r: Region) {
        if (vehicleCache.keys.any { it.startsWith(r.name + ":") }) return
        val f = vehicleFile(r)
        if (!f.exists()) return
        runCatching {
            val arr = JSONArray(f.readText())
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val v = Vehicle(
                    o.getInt("id"), o.optString("name"), o.optString("short"), o.optInt("tier"),
                    o.optString("type"), o.optString("nation"), o.optBoolean("prem"),
                    o.optString("icon").ifBlank { null }, o.optString("big").ifBlank { null },
                )
                vehicleCache["${r.name}:${v.tankId}"] = v
            }
        }
    }

    private fun saveVehicleCache(r: Region) {
        val arr = JSONArray()
        vehicleCache.filterKeys { it.startsWith(r.name + ":") }.values.forEach { v ->
            arr.put(
                JSONObject().put("id", v.tankId).put("name", v.name).put("short", v.shortName)
                    .put("tier", v.tier).put("type", v.type).put("nation", v.nation).put("prem", v.isPremium)
                    .put("icon", v.icon ?: "").put("big", v.bigIcon ?: ""),
            )
        }
        runCatching { vehicleFile(r).writeText(arr.toString()) }
    }

    private suspend fun vehicles(r: Region, ids: List<Int>): Map<Int, Vehicle> = withContext(Dispatchers.IO) {
        loadVehicleCache(r)
        val missing = ids.filter { "${r.name}:$it" !in vehicleCache }
        if (missing.isNotEmpty()) {
            missing.chunked(100).forEach { chunk ->
                runCatching { api.vehicles(r, chunk) }.getOrNull()?.forEach { vehicleCache["${r.name}:${it.tankId}"] = it }
            }
            saveVehicleCache(r)
        }
        ids.mapNotNull { id -> vehicleCache["${r.name}:$id"]?.let { id to it } }.toMap()
    }

    // ---------- WN8 expected values ----------
    @Volatile private var expectedCache: Map<Int, Expected>? = null

    private suspend fun expected(): Map<Int, Expected> = withContext(Dispatchers.IO) {
        expectedCache?.let { return@withContext it }
        val f = File(ctx.filesDir, "wn8exp.json")
        val fresh = f.exists() && System.currentTimeMillis() - f.lastModified() < 3L * 24 * 3600 * 1000
        val text = if (fresh) f.readText() else {
            runCatching { Http.get(Wn8.EXPECTED_URL).also { f.writeText(it) } }.getOrNull()
                ?: if (f.exists()) f.readText() else null
        }
        val parsed = text?.let { runCatching { Wn8.parseExpected(it) }.getOrNull() }.orEmpty()
        if (parsed.isNotEmpty()) expectedCache = parsed
        parsed
    }

    // ---------- snapshots (local session tracking) ----------
    private fun snapFile(r: Region, id: Long) = File(ctx.filesDir, "snap_${r.name}_$id.json")

    private fun statsToJson(s: StatBlock) = JSONArray().apply {
        listOf(
            s.battles, s.wins, s.losses, s.draws, s.damageDealt, s.damageReceived, s.frags, s.spotted,
            s.survived, s.xp, s.shots, s.hits, s.capture, s.dropped,
        ).forEach { put(it) }
    }

    private fun statsFromJson(a: JSONArray): StatBlock {
        fun l(i: Int) = a.optLong(i)
        fun n(i: Int) = a.optInt(i)
        return StatBlock(n(0), n(1), n(2), n(3), l(4), l(5), n(6), n(7), n(8), l(9), n(10), n(11), n(12), n(13))
    }

    private fun loadSnapshots(r: Region, id: Long): List<Snapshot> {
        val f = snapFile(r, id)
        if (!f.exists()) return emptyList()
        return runCatching {
            val arr = JSONArray(f.readText())
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                val tanks = HashMap<Int, StatBlock>()
                o.optJSONObject("tanks")?.let { t -> t.keys().forEach { k -> tanks[k.toInt()] = statsFromJson(t.getJSONArray(k)) } }
                Snapshot(
                    time = o.getLong("t"),
                    stats = statsFromJson(o.getJSONArray("s")),
                    wn8 = if (o.has("w")) o.getDouble("w") else null,
                    tanks = tanks,
                )
            }
        }.getOrDefault(emptyList())
    }

    private fun saveSnapshots(r: Region, id: Long, list: List<Snapshot>) {
        val arr = JSONArray()
        list.forEach { s ->
            val o = JSONObject().put("t", s.time).put("s", statsToJson(s.stats))
            s.wn8?.let { o.put("w", it) }
            val t = JSONObject()
            s.tanks.forEach { (k, v) -> t.put(k.toString(), statsToJson(v)) }
            o.put("tanks", t)
            arr.put(o)
        }
        runCatching { snapFile(r, id).writeText(arr.toString()) }
    }

    // ---------- full profile ----------
    suspend fun loadProfile(region: Region, accountId: Long): PlayerProfile = coroutineScope {
        val infoD = async { api.accountInfo(region, accountId) }
        val tanksD = async { api.tankStats(region, accountId) }
        val clanD = async { runCatching { api.clan(region, accountId) }.getOrNull() }
        val expD = async { runCatching { expected() }.getOrDefault(emptyMap()) }

        val info = infoD.await()
        val tanks = tanksD.await()
        val exp = expD.await()
        val veh = vehicles(region, tanks.map { it.tankId })

        val rows = tanks.map { t -> TankRow(t, veh[t.tankId], Wn8.forTank(t.stats, exp[t.tankId])) }
        val pairs = tanks.mapNotNull { t -> exp[t.tankId]?.let { t.stats to it } }
        val ratios = Wn8.ratios(pairs)
        val wn8 = Wn8.calc(pairs)

        val snaps = withContext(Dispatchers.IO) {
            val old = loadSnapshots(region, accountId)
            val last = old.lastOrNull()
            val list = if (last == null || last.stats.battles != info.stats.battles) {
                (old + Snapshot(System.currentTimeMillis(), info.stats, wn8, tanks.associate { it.tankId to it.stats })).takeLast(25)
            } else old
            if (list !== old) saveSnapshots(region, accountId, list)
            list
        }

        PlayerProfile(region, info, clanD.await(), rows, wn8, ratios, snaps, exp)
    }
}
