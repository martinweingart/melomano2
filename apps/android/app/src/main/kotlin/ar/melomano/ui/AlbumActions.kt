package ar.melomano.ui

import ar.melomano.MelomanoApp
import ar.melomano.data.AlbumSummary
import ar.melomano.data.Catalog
import ar.melomano.data.MoveAlbum
import ar.melomano.data.Section

val Section.label
    get() = when (this) {
        Section.MAIN -> "Discos"
        Section.CLASSICAL -> "Clásica"
        Section.TRIAL -> "En prueba"
    }

/** Moving an album between the folders of the server, and deleting it. Only with the server. */
class AlbumActions(private val app: MelomanoApp, private val ui: UiActions) {
    /** Where an album can go from its section. */
    fun destinations(catalog: Catalog, from: Section): List<Section> =
        listOfNotNull(Section.MAIN, Section.CLASSICAL.takeIf { catalog.hasClassical }).filter { it != from }

    fun moveLabel(from: Section, to: Section) =
        "${if (from == Section.TRIAL) "Conservar en" else "Mover a"} ${to.label}"

    fun move(id: Long, title: String, to: Section) = ui.withServer {
        ui.notify("Moviendo «$title»…")
        ui.inBackground {
            app.slowApi().moveAlbum(id, MoveAlbum(to))
            app.catalog.sync()
            ui.notify("«$title» ahora está en ${to.label}")
        }
    }

    fun confirmDelete(id: Long, title: String, artist: String) = ui.withServer {
        ui.overlays.confirm = Confirmation(
            title = "¿Borrar «$title»?",
            text = "El disco de $artist se borra del server, de las playlists y de este teléfono. " +
                "Los archivos quedan 30 días en la papelera del server.",
            button = "Borrar",
        ) { delete(id, title) }
    }

    private fun delete(id: Long, title: String) = ui.inBackground {
        app.slowApi().deleteAlbum(id)
        ui.player.removeAlbum(id)
        // Before the catalog changes: its page would have nothing to show.
        ui.nav.leaveAlbum(id)
        app.catalog.sync()
        ui.notify("«$title» borrado")
    }

    /** For the "⋯" menu. */
    fun menu(catalog: Catalog, id: Long, title: String, artist: String, section: Section): List<MenuAction> =
        destinations(catalog, section).map { to -> MenuAction(moveLabel(section, to)) { move(id, title, to) } } +
            MenuAction("Borrar disco…") { confirmDelete(id, title, artist) }

    /** The "⋯" menu of an album in a list. */
    fun openMenu(catalog: Catalog, album: AlbumSummary) {
        ui.overlays.actions = ActionSheet(
            album.title,
            album.artist.name,
            menu(catalog, album.id, album.title, album.artist.name, album.section),
        )
    }
}
