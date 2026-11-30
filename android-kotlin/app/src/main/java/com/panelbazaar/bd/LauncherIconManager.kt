package com.panelbazaar.bd

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager

object LauncherIconManager {

    private const val PREFS_NAME = "pb_native_prefs"
    private const val KEY_ACTIVE_STYLE = "active_launcher_icon_style"

    private val ALIAS_MAP = linkedMapOf(
        "default" to ".LauncherDefault",
        "gold" to ".LauncherGold",
        "cyber" to ".LauncherCyber",
        "crimson" to ".LauncherCrimson",
        "royal" to ".LauncherRoyal",
        "obsidian" to ".LauncherObsidian",
    )

    fun applyIconStyle(context: Context, rawStyle: String?) {
        val style = rawStyle?.trim()?.lowercase()?.takeIf { ALIAS_MAP.containsKey(it) } ?: "default"
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val current = prefs.getString(KEY_ACTIVE_STYLE, "default") ?: "default"
        if (current == style) return

        val pm = context.packageManager
        val pkg = context.packageName
        val targetClass = ALIAS_MAP[style] ?: ".LauncherDefault"

        try {
            // Enable the target alias BEFORE disabling others so launcher never removes the shortcut
            pm.setComponentEnabledSetting(
                ComponentName(pkg, "$pkg$targetClass"),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP
            )

            ALIAS_MAP.forEach { (key, cls) ->
                if (key != style) {
                    pm.setComponentEnabledSetting(
                        ComponentName(pkg, "$pkg$cls"),
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    )
                }
            }

            prefs.edit().putString(KEY_ACTIVE_STYLE, style).apply()
        } catch (_: Throwable) {
            // Ignore on devices/launchers that restrict dynamic alias switching
        }
    }
}
