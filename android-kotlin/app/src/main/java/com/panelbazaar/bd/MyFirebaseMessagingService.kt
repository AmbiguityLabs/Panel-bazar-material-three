package com.panelbazaar.bd

import android.content.Intent
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class MyFirebaseMessagingService : FirebaseMessagingService() {

    companion object {
        const val ACTION_FCM_TOKEN_UPDATED = "com.panelbazaar.bd.ACTION_FCM_TOKEN_UPDATED"
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        getSharedPreferences("pb_native_prefs", MODE_PRIVATE)
            .edit()
            .putString("fcm_token", token)
            .apply()
        sendBroadcast(
            Intent(ACTION_FCM_TOKEN_UPDATED).setPackage(packageName)
        )
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        val title = data["title"] ?: message.notification?.title ?: getString(R.string.app_name)
        val body = data["body"] ?: message.notification?.body ?: return

        NotificationHelper.showNotification(
            context = applicationContext,
            title = title,
            body = body,
            channelId = data["channel"] ?: NotificationHelper.CHANNEL_ANNOUNCEMENTS,
            targetPath = data["path"] ?: "/",
            imageUrl = data["image"] ?: message.notification?.imageUrl?.toString(),
            copyText = data["copy_text"],
            copyLabel = data["copy_label"],
            primaryActionLabel = data["action_label"]
        )
    }
}
