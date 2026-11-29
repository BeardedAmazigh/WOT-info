package com.wotinfo.app.ui

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

object Fmt {
    private val sym = DecimalFormatSymbols(Locale.US)
    private val int = DecimalFormat("#,##0", sym)
    private val d1 = DecimalFormat("#,##0.0", sym)
    private val d2 = DecimalFormat("#,##0.00", sym)

    fun n(v: Number): String = int.format(v.toDouble())
    fun d1(v: Double): String = d1.format(v)
    fun d2(v: Double): String = d2.format(v)
    fun pct(v: Double): String = d2.format(v) + "%"
    fun compact(v: Double): String = when {
        v >= 1_000_000 -> d1.format(v / 1_000_000) + "M"
        v >= 10_000 -> d1.format(v / 1_000) + "k"
        else -> int.format(v)
    }

    private val roman = listOf("", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI")
    fun tier(t: Int): String = roman.getOrElse(t) { t.toString() }

    /** Unix seconds -> "3h ago" style text. */
    fun ago(unixSeconds: Long): String = agoMs(unixSeconds * 1000)

    fun agoMs(ms: Long): String {
        if (ms <= 0) return "—"
        val s = (System.currentTimeMillis() - ms) / 1000
        return when {
            s < 60 -> "just now"
            s < 3600 -> "${s / 60}m ago"
            s < 86_400 -> "${s / 3600}h ago"
            s < 86_400 * 30 -> "${s / 86_400}d ago"
            s < 86_400 * 365 -> "${s / (86_400 * 30)}mo ago"
            else -> "${s / (86_400 * 365)}y ago"
        }
    }

    fun year(unixSeconds: Long): String =
        if (unixSeconds <= 0) "—" else java.text.SimpleDateFormat("MMM yyyy", Locale.US).format(java.util.Date(unixSeconds * 1000))

    fun date(ms: Long): String = java.text.SimpleDateFormat("d MMM, HH:mm", Locale.getDefault()).format(java.util.Date(ms))

    fun nation(n: String): String = when (n) {
        "ussr" -> "USSR"
        "usa" -> "USA"
        "uk" -> "UK"
        "czech" -> "Czech"
        "" -> "Other"
        else -> n.replaceFirstChar { it.uppercase() }
    }
}
