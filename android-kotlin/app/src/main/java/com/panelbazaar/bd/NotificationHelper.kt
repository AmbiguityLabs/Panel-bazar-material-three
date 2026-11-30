package com.panelbazaar.bd

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicInteger

object NotificationHelper {
    const val CHANNEL_ORDERS = "pb_orders"
    const val CHANNEL_ANNOUNCEMENTS = "pb_announcements"
    const val CHANNEL_URGENT = "pb_urgent"

    const val EXTRA_TARGET_PATH = "extra_target_path"
    const val EXTRA_COPY_TEXT = "extra_copy_text"
    const val EXTRA_NOTIF_ID = "extra_notif_id"

    private const val PREFS_NAME = "pb_native_prefs"
    private const val KEY_UNREAD_COUNT = "unread_badge_count"
    private const val GROUP_KEY = "pb_notifications_group"
    private const val SUMMARY_ID = 9001
    private val notifIdGenerator = AtomicInteger(1000)

    fun getUnreadBadgeCount(context: Context): Int {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getInt(KEY_UNREAD_COUNT, 0)
    }

    private fun incrementUnreadBadgeCount(context: Context): Int {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val next = (prefs.getInt(KEY_UNREAD_COUNT, 0) + 1).coerceAtMost(999)
        prefs.edit().putInt(KEY_UNREAD_COUNT, next).apply()
        return next
    }

    fun clearUnreadBadge(context: Context, cancelAll: Boolean = true) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_UNREAD_COUNT, 0)
            .apply()
        val nm = NotificationManagerCompat.from(context)
        if (cancelAll) {
            nm.cancelAll()
        } else {
            nm.cancel(SUMMARY_ID)
        }
    }

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        val orders = NotificationChannel(
            CHANNEL_ORDERS,
            context.getString(R.string.channel_orders_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = context.getString(R.string.channel_orders_desc)
            enableVibration(true)
            setShowBadge(true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) setAllowBubbles(true)
        }

        val announcements = NotificationChannel(
            CHANNEL_ANNOUNCEMENTS,
            context.getString(R.string.channel_announcements_name),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = context.getString(R.string.channel_announcements_desc)
            setShowBadge(true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) setAllowBubbles(true)
        }

        val urgent = NotificationChannel(
            CHANNEL_URGENT,
            context.getString(R.string.channel_urgent_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = context.getString(R.string.channel_urgent_desc)
            enableVibration(true)
            setShowBadge(true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) setAllowBubbles(true)
        }

        manager.createNotificationChannels(listOf(orders, announcements, urgent))
    }

    fun sanitizePath(rawPath: String?): String {
        val trimmed = (rawPath ?: "").trim()
        if (trimmed.isEmpty() || !trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.contains("..")) {
            return "/"
        }
        return trimmed
    }

    private fun normalizeChannel(channelId: String?): String {
        return when (channelId?.trim()) {
            CHANNEL_ORDERS -> CHANNEL_ORDERS
            CHANNEL_URGENT -> CHANNEL_URGENT
            else -> CHANNEL_ANNOUNCEMENTS
        }
    }

    private fun fetchBitmapSafe(imageUrl: String?): Bitmap? {
        val raw = (imageUrl ?: "").trim()
        if (!raw.startsWith("https://")) return null
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(raw).openConnection() as HttpURLConnection).apply {
                connectTimeout = 4000
                readTimeout = 4000
                instanceFollowRedirects = true
            }
            if (conn.responseCode !in 200..299) return null
            val bytes = conn.inputStream.use { it.readBytes() }
            if (bytes.isEmpty() || bytes.size > 4 * 1024 * 1024) return null
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sampleSize = 1
            while (bounds.outWidth / sampleSize > 1024 || bounds.outHeight / sampleSize > 1024) {
                sampleSize *= 2
            }
            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
        } catch (_: Throwable) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    @SuppressLint("MissingPermission")
    fun showNotification(
        context: Context,
        title: String,
        body: String,
        channelId: String? = CHANNEL_ANNOUNCEMENTS,
        targetPath: String? = "/",
        imageUrl: String? = null,
        copyText: String? = null,
        copyLabel: String? = null,
        primaryActionLabel: String? = null
    ) {
        ensureChannels(context)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val resolvedChannel = normalizeChannel(channelId)
        val notifId = notifIdGenerator.incrementAndGet()
        val unreadCount = incrementUnreadBadgeCount(context)
        val safePath = sanitizePath(targetPath)
        val accentColor = ContextCompat.getColor(context, R.color.brand_accent)

        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_TARGET_PATH, safePath)
        }
        val openPendingIntent = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val dismissIntent = Intent(context, NotificationDismissReceiver::class.java)
        val dismissPendingIntent = PendingIntent.getBroadcast(
            context,
            SUMMARY_ID,
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val publicNotification = NotificationCompat.Builder(context, resolvedChannel)
            .setSmallIcon(R.drawable.ic_stat_notification)
            .setColor(accentColor)
            .setContentTitle(context.getString(R.string.public_notification_title))
            .setContentText(context.getString(R.string.public_notification_text))
            .setNumber(unreadCount)
            .build()

        val bitmap = fetchBitmapSafe(imageUrl)
        val builder = NotificationCompat.Builder(context, resolvedChannel)
            .setSmallIcon(R.drawable.ic_stat_notification)
            .setColor(accentColor)
            .setContentTitle(title.ifBlank { context.getString(R.string.app_name) })
            .setContentText(body)
            .setNumber(unreadCount)
            .setBadgeIconType(NotificationCompat.BADGE_ICON_SMALL)
            .setGroup(GROUP_KEY)
            .setAutoCancel(true)
            .setContentIntent(openPendingIntent)
            .setDeleteIntent(dismissPendingIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicNotification)
            .setPriority(
                if (resolvedChannel == CHANNEL_ANNOUNCEMENTS) {
                    NotificationCompat.PRIORITY_DEFAULT
                } else {
                    NotificationCompat.PRIORITY_HIGH
                }
            )

        if (bitmap != null) {
            builder
                .setLargeIcon(bitmap)
                .setStyle(
                    NotificationCompat.BigPictureStyle()
                        .bigPicture(bitmap)
                        .bigLargeIcon(null as Bitmap?)
                        .setSummaryText(body)
                )
        } else {
            builder.setStyle(
                NotificationCompat.BigTextStyle()
                    .bigText(body)
            )
        }

        val openLabel = (primaryActionLabel ?: "").trim().ifEmpty {
            if (safePath.startsWith("/keys")) "Open My Keys" else "Open App"
        }
        builder.addAction(0, openLabel, openPendingIntent)

        val cleanCopy = (copyText ?: "").trim()
        if (cleanCopy.isNotEmpty()) {
            val copyIntent = Intent(context, NotificationActionReceiver::class.java).apply {
                putExtra(EXTRA_COPY_TEXT, cleanCopy)
                putExtra(EXTRA_NOTIF_ID, notifId)
            }
            val copyPendingIntent = PendingIntent.getBroadcast(
                context,
                notifId + 100000,
                copyIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val actionLabel = (copyLabel ?: "").trim().ifEmpty { "Copy" }
            builder.addAction(0, actionLabel, copyPendingIntent)
        }

        val nm = NotificationManagerCompat.from(context)
        nm.notify(notifId, builder.build())

        val summary = NotificationCompat.Builder(context, resolvedChannel)
            .setSmallIcon(R.drawable.ic_stat_notification)
            .setColor(accentColor)
            .setContentTitle(context.getString(R.string.app_name))
            .setContentText("$unreadCount new update${if (unreadCount == 1) "" else "s"}")
            .setNumber(unreadCount)
            .setBadgeIconType(NotificationCompat.BADGE_ICON_SMALL)
            .setGroup(GROUP_KEY)
            .setGroupSummary(true)
            .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
            .setAutoCancel(true)
            .setContentIntent(openPendingIntent)
            .setDeleteIntent(dismissPendingIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicNotification)
            .build()
        nm.notify(SUMMARY_ID, summary)
    }
}
