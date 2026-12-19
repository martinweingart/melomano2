package ar.melomano.data

import android.content.Context
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** The part of the library being browsed, MAIN or CLASSICAL. It stays for the next time. */
class ModeSetting(context: Context) {
    private val prefs = context.getSharedPreferences("mode", Context.MODE_PRIVATE)
    private val _mode = MutableStateFlow(if (prefs.getBoolean(KEY_CLASSICAL, false)) Section.CLASSICAL else Section.MAIN)
    val mode: StateFlow<Section> = _mode

    fun set(mode: Section) {
        prefs.edit { putBoolean(KEY_CLASSICAL, mode == Section.CLASSICAL) }
        _mode.value = mode
    }

    private companion object {
        const val KEY_CLASSICAL = "classical"
    }
}
