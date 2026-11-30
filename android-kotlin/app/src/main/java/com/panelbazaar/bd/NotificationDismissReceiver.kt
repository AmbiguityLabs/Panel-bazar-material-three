package com.panelbazaar.bd

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class NotificationDismissReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        NotificationHelper.clearUnreadBadge(context, cancelAll = false)
    }
}
