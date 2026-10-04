package ar.melomano.player

import ar.melomano.data.TrackSummary
import ar.melomano.data.json
import kotlinx.serialization.Serializable
import java.io.File
import java.util.concurrent.Executors

/**
 * Saves the queue in two files: the tracks (rewritten only when the queue changes) and the
 * position, which is small and saved often. Writes happen on a background thread.
 */
class QueueStore(dir: File) {
    private val queueFile = File(dir, "queue.json")
    private val positionFile = File(dir, "position.json")
    private val writer = Executors.newSingleThreadExecutor()

    @Serializable
    data class Position(val index: Int, val positionMs: Long, val repeatMode: Int)

    data class Saved(val tracks: List<TrackSummary>, val position: Position)

    /** `tracks` are already JSON (as they are in the items), so they are not encoded again. */
    fun saveQueue(tracks: List<String>) = write(queueFile, tracks.joinToString(",", "[", "]"))

    fun savePosition(position: Position) = write(positionFile, json.encodeToString(position))

    fun load(): Saved? = runCatching {
        val tracks = json.decodeFromString<List<TrackSummary>>(queueFile.readText())
        if (tracks.isEmpty()) return null
        val position = runCatching { json.decodeFromString<Position>(positionFile.readText()) }
            .getOrDefault(Position(0, 0, 0))
        val index = position.index.coerceIn(tracks.indices)
        Saved(tracks, position.copy(index = index, positionMs = position.positionMs.coerceAtLeast(0)))
    }.getOrNull()

    private fun write(file: File, content: String) = writer.execute {
        // Write and rename, so a crash never leaves half a file.
        val tmp = File(file.path + ".tmp")
        tmp.writeText(content)
        tmp.renameTo(file)
    }
}
