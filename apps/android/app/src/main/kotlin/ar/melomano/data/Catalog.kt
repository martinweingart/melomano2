package ar.melomano.data

import kotlinx.serialization.Serializable
import java.text.Normalizer

/**
 * The whole library as the server sends it (GET /api/catalog). Artists come by name, albums
 * by title, tracks by artist, album and number, and genres and playlists by name.
 */
@Serializable
data class CatalogData(
    val libraryId: String,
    /** The ones with a folder in the server. */
    val sections: List<Section> = emptyList(),
    val artists: List<Ref>,
    val albums: List<CatalogAlbum>,
    val tracks: List<CatalogTrack>,
    val genres: List<Ref>,
    val playlists: List<CatalogPlaylist>,
)

@Serializable
data class CatalogAlbum(
    val id: Long,
    val title: String,
    val section: Section,
    val artistId: Long,
    val year: Int?,
    val coverId: String?,
)

/** `coverId` is its own cover: without one it shows its album's. */
@Serializable
data class CatalogTrack(
    val id: Long,
    val title: String,
    val artistId: Long,
    val albumId: Long,
    val discNumber: Int?,
    val trackNumber: Int?,
    val year: Int?,
    val durationMs: Long?,
    val coverId: String?,
    val addedAt: Long,
    val genreIds: List<Long>,
)

@Serializable
data class CatalogPlaylist(val id: Long, val name: String, val description: String?, val items: List<CatalogPlaylistItem>)

@Serializable
data class CatalogPlaylistItem(val id: Long, val trackId: Long)

enum class AlbumSort { TITLE, ARTIST, YEAR, RECENT }
enum class ArtistSort { NAME, RECENT }
enum class TrackSort { ARTIST, TITLE, ALBUM, RECENT }

/**
 * The library in memory, which every screen reads, with or without the server. It never
 * changes: a new one replaces it (see CatalogStore). Listings, orders and search give the
 * same as the server's API, which other clients use (decision 0013).
 *
 * Creating it and the first use of each order take a moment with a big library: not on the
 * main thread (see `prepare`).
 */
class Catalog(data: CatalogData) {
    private class Entry(val track: TrackSummary, val source: CatalogTrack, val titleKey: String)

    val libraryId = data.libraryId

    /** Whether there is a place for classical music, and so two modes. */
    val hasClassical = Section.CLASSICAL in data.sections || data.albums.any { it.section == Section.CLASSICAL }

    private val albumData = data.albums.associateBy { it.id }
    private val artistRefs = data.artists.associateBy { it.id }
    private val artistRank = data.artists.ranks { it.id }
    private val albumRank = data.albums.ranks { it.id }

    /** By artist, album and number. Tracks of an unknown artist or album cannot happen. */
    private val entries: List<Entry> = data.tracks.mapNotNull { source ->
        val artist = artistRefs[source.artistId] ?: return@mapNotNull null
        val album = albumData[source.albumId] ?: return@mapNotNull null
        Entry(
            TrackSummary(
                id = source.id,
                title = source.title,
                artist = artist,
                album = AlbumRef(album.id, album.title),
                discNumber = source.discNumber,
                trackNumber = source.trackNumber,
                year = source.year,
                durationMs = source.durationMs,
                coverId = source.coverId ?: album.coverId,
            ),
            source,
            sortKey(source.title),
        )
    }
    private val entryById = entries.associateBy { it.track.id }

    private val inAlbum = compareBy<Entry, Int?>(nullsLast()) { it.source.trackNumber }
    private val byAlbum = compareBy<Entry> { albumRank[it.source.albumId] }
        .thenBy { it.source.discNumber ?: 1 }
        .then(inAlbum)
        .thenBy { it.titleKey }
        .thenBy { it.track.id }

    private val entriesByAlbum = entries.sortedWith(byAlbum)
    private val albumEntries = entriesByAlbum.groupBy { it.source.albumId }

    private val albums: Map<Long, AlbumSummary> = data.albums.mapNotNull { album ->
        val tracks = albumEntries[album.id] ?: return@mapNotNull null
        AlbumSummary(
            id = album.id,
            title = album.title,
            section = album.section,
            artist = artistRefs[album.artistId] ?: return@mapNotNull null,
            year = album.year,
            trackCount = tracks.size,
            durationMs = tracks.sumOf { it.source.durationMs ?: 0 },
            coverId = album.coverId,
        )
    }.associateBy { it.id }

    // An artist has the albums and tracks they perform on plus the ones of their own albums,
    // so "Various Artists" lists its compilations. In the order of `entriesByAlbum`.
    private val artistEntries: Map<Long, List<Entry>> = buildMap<Long, MutableList<Entry>> {
        for (entry in entriesByAlbum) {
            val artist = entry.source.artistId
            val albumArtist = albumData.getValue(entry.source.albumId).artistId
            getOrPut(artist) { mutableListOf() } += entry
            if (albumArtist != artist) getOrPut(albumArtist) { mutableListOf() } += entry
        }
    }

    private val artists: Map<Long, ArtistSummary> = data.artists.mapNotNull { artist ->
        val tracks = artistEntries[artist.id] ?: return@mapNotNull null
        ArtistSummary(artist.id, artist.name, tracks.distinctBy { it.source.albumId }.size, tracks.size)
    }.associateBy { it.id }

    private val genreRefs = data.genres

    private val playlistDetails: Map<Long, PlaylistDetail> = data.playlists.map { playlist ->
        val items = playlist.items.mapNotNull { item -> entryById[item.trackId]?.let { PlaylistItem(item.id, it.track) } }
        PlaylistDetail(
            id = playlist.id,
            name = playlist.name,
            description = playlist.description,
            trackCount = items.size,
            durationMs = items.sumOf { it.track.durationMs ?: 0 },
            coverId = items.firstNotNullOfOrNull { it.track.coverId },
            items = items,
        )
    }.associateBy { it.id }

    val playlists: List<PlaylistSummary> = playlistDetails.values.map {
        PlaylistSummary(it.id, it.name, it.description, it.trackCount, it.durationMs, it.coverId)
    }

    // Listings

    private val sortedAlbums = AlbumSort.entries.associateWith { sort ->
        lazy {
            val byYear = compareBy<AlbumSummary, Int?>(nullsLast()) { it.year }.thenBy { albumRank[it.id] }
            val all = albums.values
            when (sort) {
                AlbumSort.TITLE -> all.toList()
                AlbumSort.ARTIST -> all.sortedWith(compareBy<AlbumSummary> { artistRank[it.artist.id] }.then(byYear))
                AlbumSort.YEAR -> all.sortedWith(byYear)
                AlbumSort.RECENT -> all.newestFirst({ it.id }) { album -> albumEntries.getValue(album.id) }
            }
        }
    }

    private val sortedArtists = ArtistSort.entries.associateWith { sort ->
        lazy {
            val all = artists.values
            when (sort) {
                ArtistSort.NAME -> all.toList()
                ArtistSort.RECENT -> all.newestFirst({ it.id }) { artist ->
                    artistEntries.getValue(artist.id).filter { it.source.artistId == artist.id }
                }
            }
        }
    }

    private val sortedTracks = TrackSort.entries.associateWith { sort ->
        lazy {
            when (sort) {
                TrackSort.ARTIST -> entries
                TrackSort.TITLE -> entries.sortedWith(
                    compareBy<Entry> { it.titleKey }.thenBy { artistRank[it.source.artistId] }.thenBy { it.track.id },
                )
                TrackSort.ALBUM -> entriesByAlbum
                TrackSort.RECENT -> entries.sortedWith(
                    compareByDescending<Entry> { it.source.addedAt }.thenByDescending { it.track.id },
                )
            }.map { it.track }
        }
    }

    private fun <T> Collection<T>.newestFirst(id: (T) -> Long, tracks: (T) -> List<Entry>): List<T> {
        // An artist with no tracks of their own goes last.
        val added = associateWith { item -> tracks(item).maxOfOrNull { it.source.addedAt } ?: 0 }
        return sortedWith(compareByDescending<T> { added.getValue(it) }.thenByDescending(id))
    }

    private fun allAlbums(sort: AlbumSort): List<AlbumSummary> = sortedAlbums.getValue(sort).value

    private fun allArtists(sort: ArtistSort): List<ArtistSummary> = sortedArtists.getValue(sort).value

    private fun allTracks(sort: TrackSort): List<TrackSummary> = sortedTracks.getValue(sort).value

    // Details: null if it is not in the library (any more)

    fun track(id: Long): TrackSummary? = entryById[id]?.track

    fun album(id: Long): AlbumDetail? = albums[id]?.let { album ->
        AlbumDetail(
            id = album.id,
            title = album.title,
            section = album.section,
            artist = album.artist,
            year = album.year,
            trackCount = album.trackCount,
            durationMs = album.durationMs,
            coverId = album.coverId,
            tracks = albumEntries.getValue(id).map { it.track },
        )
    }

    /** The artist's albums go by year. */
    fun artist(id: Long): ArtistDetail? = artists[id]?.let { artist ->
        val ids = artistEntries.getValue(id).mapTo(mutableSetOf()) { it.source.albumId }
        ArtistDetail(id, artist.name, artist.albumCount, artist.trackCount, allAlbums(AlbumSort.YEAR).filter { it.id in ids })
    }

    /** By album. */
    fun artistTracks(id: Long): List<TrackSummary> = artistEntries[id].orEmpty().map { it.track }

    fun playlist(id: Long): PlaylistDetail? = playlistDetails[id]

    /** Albums, artists, genres and playlists with some of these tracks. */
    fun withSomeOf(trackIds: Set<Long>): Containers {
        val found = trackIds.mapNotNull { entryById[it] }
        return Containers(
            albums = found.mapTo(mutableSetOf()) { it.source.albumId },
            artists = found.flatMapTo(mutableSetOf()) {
                artistIdsOf(it)
            },
            genres = found.flatMapTo(mutableSetOf()) { it.source.genreIds },
            playlists = playlistDetails.values.filter { playlist -> playlist.items.any { it.track.id in trackIds } }
                .mapTo(mutableSetOf()) { it.id },
        )
    }

    class Containers(val albums: Set<Long>, val artists: Set<Long>, val genres: Set<Long>, val playlists: Set<Long>)

    private val views = listOf(Section.MAIN, Section.CLASSICAL).associateWith { View(it) }

    /** What a mode (MAIN or CLASSICAL) shows. */
    fun view(mode: Section): View = views.getValue(mode)

    /** Albums on trial, the last added first. They are in no listing, whatever the mode. */
    val trial: List<AlbumSummary> by lazy { allAlbums(AlbumSort.RECENT).filter { it.section == Section.TRIAL } }

    /**
     * The listings and the search of a section. Artists and genres are the ones with
     * something in it; an artist's counts and page include all of their albums anyway.
     */
    inner class View(private val section: Section) {
        private val found by lazy { entries.filter { sectionOf(it) == section } }
        private val artistIds by lazy { found.flatMapTo(mutableSetOf()) { artistIdsOf(it) } }
        private val genreEntriesHere: Map<Long, List<Entry>> by lazy {
            buildMap<Long, MutableList<Entry>> {
                for (entry in found) for (genre in entry.source.genreIds) getOrPut(genre) { mutableListOf() } += entry
            }
        }

        private val albumLists = AlbumSort.entries.associateWith { sort ->
            lazy { allAlbums(sort).filter { it.section == section } }
        }
        private val artistLists = ArtistSort.entries.associateWith { sort ->
            lazy { allArtists(sort).filter { it.id in artistIds } }
        }
        private val trackLists = TrackSort.entries.associateWith { sort ->
            lazy { allTracks(sort).filter { sectionOf(entryById.getValue(it.id)) == section } }
        }

        fun albums(sort: AlbumSort): List<AlbumSummary> = albumLists.getValue(sort).value

        fun artists(sort: ArtistSort): List<ArtistSummary> = artistLists.getValue(sort).value

        fun tracks(sort: TrackSort): List<TrackSummary> = trackLists.getValue(sort).value

        val genres: List<GenreSummary> by lazy {
            genreRefs.mapNotNull { genre -> genreEntriesHere[genre.id]?.let { GenreSummary(genre.id, genre.name, it.size) } }
        }

        fun genre(id: Long): GenreDetail? = genres.find { it.id == id }?.let { genre ->
            val tracks = genreEntriesHere.getValue(id)
            val albumIds = tracks.mapTo(mutableSetOf()) { it.source.albumId }
            val performers = tracks.mapTo(mutableSetOf()) { it.source.artistId }
            GenreDetail(
                id = id,
                name = genre.name,
                albums = albums(AlbumSort.ARTIST).filter { it.id in albumIds },
                artists = artists(ArtistSort.NAME).filter { it.id in performers },
                tracks = tracks.map { it.track },
            )
        }

        private val searchable by lazy {
            // Albums on trial are found in both modes.
            fun isFound(entry: Entry) = sectionOf(entry).let { it == section || it == Section.TRIAL }
            val artistIds = this@Catalog.entries.filter(::isFound).flatMapTo(mutableSetOf()) { artistIdsOf(it) }
            Index(
                artists = allArtists(ArtistSort.NAME).filter { it.id in artistIds }.map { Searchable(it, it.name) },
                albums = allAlbums(AlbumSort.TITLE).filter { it.section == section || it.section == Section.TRIAL }
                    .map { Searchable(it, it.title) },
                tracks = allTracks(TrackSort.TITLE).filter { isFound(entryById.getValue(it.id)) }
                    .map { Searchable(it, it.title) },
                genres = genres.map { Searchable(it, it.name) },
                playlists = playlists.map { Searchable(it, it.name) },
            )
        }

        /**
         * Each kind by its own name, which has to have every word of the query, as the start of
         * one of its words. First the ones that are the query, then the ones that start with it.
         */
        fun search(query: String, limit: Int): SearchResults {
            val words = searchWords(query).map { " $it" }
            if (words.isEmpty()) return SearchResults(emptyList(), emptyList(), emptyList(), emptyList(), emptyList())
            return with(searchable) {
                SearchResults(
                    artists.matching(words, limit),
                    albums.matching(words, limit),
                    tracks.matching(words, limit),
                    genres.matching(words, limit),
                    playlists.matching(words, limit),
                )
            }
        }

        internal fun prepare() {
            AlbumSort.entries.forEach(::albums)
            ArtistSort.entries.forEach(::artists)
            TrackSort.entries.forEach(::tracks)
            searchable
        }
    }

    private fun sectionOf(entry: Entry) = albumData.getValue(entry.source.albumId).section

    /** The performer and the album artist. */
    private fun artistIdsOf(entry: Entry) =
        listOf(entry.source.artistId, albumData.getValue(entry.source.albumId).artistId)

    private class Searchable<T>(val item: T, name: String) {
        /** " the dark side": every word after a space, so a prefix of a word is " " + prefix. */
        val words = searchWords(name).joinToString("") { " $it" }
    }

    private class Index(
        val artists: List<Searchable<ArtistSummary>>,
        val albums: List<Searchable<AlbumSummary>>,
        val tracks: List<Searchable<TrackSummary>>,
        val genres: List<Searchable<GenreSummary>>,
        val playlists: List<Searchable<PlaylistSummary>>,
    )

    private fun <T> List<Searchable<T>>.matching(words: List<String>, limit: Int): List<T> {
        val phrase = words.joinToString("")
        return filter { candidate -> words.all { it in candidate.words } }
            // Stable: ties stay in alphabetical order.
            .sortedBy {
                when {
                    it.words == phrase -> 0
                    it.words.startsWith("$phrase ") -> 1
                    it.words.startsWith(phrase) -> 2
                    else -> 3
                }
            }
            .take(limit)
            .map { it.item }
    }

    /** Computes what is kept for later, so no screen has to wait for it. */
    fun prepare() {
        for (view in views.values) view.prepare()
        trial
    }
}

private fun <T> List<T>.ranks(id: (T) -> Long): Map<Long, Int> =
    buildMap(size) { this@ranks.forEachIndexed { i, item -> put(id(item), i) } }

private val MARKS = Regex("\\p{M}+")
private val SPACES = Regex("\\s+")
private val WORD = Regex("[\\p{L}\\p{N}]+")

/** Without accents or case, to sort alphabetically. The same as the server's (normalize.ts). */
internal fun sortKey(text: String): String =
    // Most names are plain ASCII, which has nothing to take apart.
    (if (text.all { it.code < 128 }) text else Normalizer.normalize(text, Normalizer.Form.NFD).replace(MARKS, "")).trim().replace(SPACES, " ").lowercase()

private fun searchWords(text: String): List<String> = WORD.findAll(sortKey(text)).map { it.value }.toList()
