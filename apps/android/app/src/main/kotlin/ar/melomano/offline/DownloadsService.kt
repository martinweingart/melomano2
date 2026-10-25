package ar.melomano.offline

import android.app.Notification
import android.app.PendingIntent
import android.content.Intent
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.offline.Download
import androidx.media3.exoplayer.offline.DownloadNotificationHelper
import androidx.media3.exoplayer.offline.DownloadService
import androidx.media3.exoplayer.scheduler.Scheduler
import ar.melomano.MainActivity
import ar.melomano.MelomanoApp
import ar.melomano.R

/**
 * Keeps the app alive while it downloads, with a notification that shows the progress. The
 * downloads themselves are in the DownloadManager of Downloads.
 */
@OptIn(UnstableApi::class)
class DownloadsService : DownloadService(
    NOTIFICATION_ID,
    DEFAULT_FOREGROUND_NOTIFICATION_UPDATE_INTERVAL,
    CHANNEL_ID,
    R.string.downloads_channel,
    /* channelDescriptionResourceId = */ 0,
) {
    private val notifications by lazy { DownloadNotificationHelper(this, CHANNEL_ID) }

    override fun getDownloadManager() = (application as MelomanoApp).downloads.manager

    // Without a scheduler, downloads waiting for the network go on when the app opens again.
    override fun getScheduler(): Scheduler? = null

    override fun getForegroundNotification(downloads: List<Download>, notMetRequirements: Int): Notification =
        notifications.buildProgressNotification(
            this,
            R.drawable.ic_download,
            PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE),
            /* message = */ "${downloads.size} por descargar",
            downloads,
            notMetRequirements,
        )

    private companion object {
        const val NOTIFICATION_ID = 2
        const val CHANNEL_ID = "downloads"
    }
}
