package ar.melomano.offline

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.Transaction
import androidx.room.Upsert
import ar.melomano.data.AlbumRef
import ar.melomano.data.Ref
import ar.melomano.data.TrackSummary
import kotlinx.coroutines.flow.Flow

/** What the user downloaded: a song, an album or a playlist. */
enum class Kind { TRACK, ALBUM, PLAYLIST }

/** A track's metadata, kept while some collection has it. */
@Entity(tableName = "tracks")
data class TrackEntity(
    @PrimaryKey val id: Long,
    val title: String,
    val artistId: Long,
    val artistName: String,
    val albumId: Long,
    val albumTitle: String,
    val discNumber: Int?,
    val trackNumber: Int?,
    val year: Int?,
    val durationMs: Long?,
    val coverId: String?,
) {
    fun toSummary() = TrackSummary(
        id = id,
        title = title,
        artist = Ref(artistId, artistName),
        album = AlbumRef(albumId, albumTitle),
        discNumber = discNumber,
        trackNumber = trackNumber,
        year = year,
        durationMs = durationMs,
        coverId = coverId,
    )
}

fun TrackSummary.toEntity() = TrackEntity(
    id = id,
    title = title,
    artistId = artist.id,
    artistName = artist.name,
    albumId = album.id,
    albumTitle = album.title,
    discNumber = discNumber,
    trackNumber = trackNumber,
    year = year,
    durationMs = durationMs,
    coverId = coverId,
)

/** A download the user asked for. `id` is the server's id of the track, album or playlist. */
@Entity(tableName = "collections", primaryKeys = ["kind", "id"])
data class CollectionEntity(
    val kind: Kind,
    val id: Long,
    val title: String,
    val subtitle: String?,
    val coverId: String?,
    val addedAt: Long,
)

/** The tracks of a collection, in order. A track can be in several, or twice in a playlist. */
@Entity(
    tableName = "collection_tracks",
    primaryKeys = ["kind", "collectionId", "position"],
    foreignKeys = [
        ForeignKey(
            entity = CollectionEntity::class,
            parentColumns = ["kind", "id"],
            childColumns = ["kind", "collectionId"],
            onDelete = ForeignKey.CASCADE,
        ),
    ],
    indices = [Index("trackId")],
)
data class CollectionTrackEntity(val kind: Kind, val collectionId: Long, val position: Int, val trackId: Long)

data class CollectionSummary(
    val kind: Kind,
    val id: Long,
    val title: String,
    val subtitle: String?,
    val coverId: String?,
    val trackCount: Int,
)

@Dao
abstract class OfflineDao {
    @Query(
        """SELECT c.kind, c.id, c.title, c.subtitle, c.coverId, count(t.trackId) AS trackCount
        FROM collections c LEFT JOIN collection_tracks t ON t.kind = c.kind AND t.collectionId = c.id
        GROUP BY c.kind, c.id ORDER BY c.addedAt DESC""",
    )
    abstract fun collections(): Flow<List<CollectionSummary>>

    @Query("SELECT * FROM collections")
    abstract suspend fun collectionList(): List<CollectionEntity>

    @Query(
        """SELECT t.* FROM collection_tracks c JOIN tracks t ON t.id = c.trackId
        WHERE c.kind = :kind AND c.collectionId = :id ORDER BY c.position""",
    )
    abstract fun tracksOf(kind: Kind, id: Long): Flow<List<TrackEntity>>

    /** Every downloaded track once, by artist, album, disc and number. */
    @Query(
        """SELECT * FROM tracks ORDER BY artistName COLLATE LOCALIZED, albumTitle COLLATE LOCALIZED,
        discNumber, trackNumber, title COLLATE LOCALIZED""",
    )
    abstract fun allTracks(): Flow<List<TrackEntity>>

    @Query("SELECT id FROM tracks")
    abstract suspend fun trackIds(): List<Long>

    @Query("SELECT DISTINCT coverId FROM tracks WHERE coverId IS NOT NULL")
    abstract suspend fun coverIds(): List<String>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    protected abstract suspend fun insertTracks(tracks: List<TrackEntity>)

    @Insert
    protected abstract suspend fun insertEntries(entries: List<CollectionTrackEntity>)

    @Upsert
    protected abstract suspend fun upsertCollection(collection: CollectionEntity)

    @Query("DELETE FROM collection_tracks WHERE kind = :kind AND collectionId = :id")
    protected abstract suspend fun deleteEntries(kind: Kind, id: Long)

    @Query("DELETE FROM collections WHERE kind = :kind AND id = :id")
    abstract suspend fun deleteCollection(kind: Kind, id: Long)

    @Query("DELETE FROM collections")
    abstract suspend fun deleteAll()

    @Query("SELECT id FROM tracks WHERE id NOT IN (SELECT trackId FROM collection_tracks)")
    abstract suspend fun orphanIds(): List<Long>

    @Query("DELETE FROM tracks WHERE id NOT IN (SELECT trackId FROM collection_tracks)")
    abstract suspend fun deleteOrphans()

    /** Saves a collection with these tracks, replacing the ones it had. */
    @Transaction
    open suspend fun save(collection: CollectionEntity, tracks: List<TrackSummary>) {
        upsertCollection(collection)
        deleteEntries(collection.kind, collection.id)
        insertTracks(tracks.distinctBy { it.id }.map { it.toEntity() })
        insertEntries(tracks.mapIndexed { i, track -> CollectionTrackEntity(collection.kind, collection.id, i, track.id) })
    }
}

@Database(
    entities = [TrackEntity::class, CollectionEntity::class, CollectionTrackEntity::class],
    version = 1,
)
abstract class OfflineDb : RoomDatabase() {
    abstract fun dao(): OfflineDao
}
