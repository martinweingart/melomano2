package ar.melomano.ui

import java.text.NumberFormat
import java.util.Locale

private val numbers = NumberFormat.getIntegerInstance(Locale.forLanguageTag("es"))

/** 3:07, or 1:02:07 past an hour. */
fun formatDuration(ms: Long?): String {
    if (ms == null || ms < 0) return "–:––"
    val total = (ms + 500) / 1000
    val h = total / 3600
    val m = total % 3600 / 60
    val s = total % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%d:%02d".format(m, s)
}

/** 42 min, or 1 h 5 min. */
fun formatLength(ms: Long): String {
    val minutes = (ms + 30_000) / 60_000
    return if (minutes >= 60) "${minutes / 60} h ${minutes % 60} min" else "$minutes min"
}

fun plural(n: Int, one: String, many: String) = "${numbers.format(n)} ${if (n == 1) one else many}"

fun songs(n: Int) = plural(n, "canción", "canciones")

fun albums(n: Int) = plural(n, "álbum", "álbumes")

/** 350 MB, or 1,2 GB. */
fun formatSize(bytes: Long): String {
    val mb = bytes / 1_000_000.0
    return if (mb >= 1000) "%.1f GB".format(Locale.forLanguageTag("es"), mb / 1000) else "${mb.toLong()} MB"
}
