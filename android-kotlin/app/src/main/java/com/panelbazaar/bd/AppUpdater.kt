package com.panelbazaar.bd

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.text.method.ScrollingMovementMethod
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.progressindicator.LinearProgressIndicator
import com.google.android.material.snackbar.Snackbar
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

object AppUpdater {
    private const val PREFS_NAME = "pb_native_prefs"
    private const val PREF_FORCE_UPDATE = "ota_force_update"
    private const val PREF_MIN_VERSION_CODE = "ota_min_version_code"
    private const val MAX_APK_BYTES = 150L * 1024L * 1024L
    private const val BUFFER_BYTES = 64 * 1024
    private const val MAX_REDIRECTS = 8
    private const val RESUME_RECHECK_INTERVAL_MS = 120_000L

    private val executor = Executors.newSingleThreadExecutor()

    @Volatile
    private var remoteOverride: UpdateInfo? = null

    @Volatile
    private var lastFetchedManifest: UpdateInfo? = null

    @Volatile
    private var adminForceUpdate: Boolean = false

    @Volatile
    private var adminMinVersionCode: Int = 0

    @Volatile
    private var lastPromptedVersionCode: Int = -1

    @Volatile
    private var lastCheckTimestampMs: Long = 0L

    @Volatile
    private var isDownloading: Boolean = false

    @Volatile
    private var currentPromptDialog: AlertDialog? = null

    @Volatile
    private var currentPromptWasForce: Boolean = false

    data class UpdateInfo(
        val versionCode: Int,
        val versionName: String,
        val apkUrl: String,
        val changelog: String,
        val forceUpdate: Boolean = false
    )

    private fun loadPersistedPolicy(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        adminForceUpdate = prefs.getBoolean(PREF_FORCE_UPDATE, adminForceUpdate)
        adminMinVersionCode = prefs.getInt(PREF_MIN_VERSION_CODE, adminMinVersionCode)
    }

    private fun persistPolicy(context: Context, forceUpdate: Boolean, minVersionCode: Int) {
        adminForceUpdate = forceUpdate
        adminMinVersionCode = minVersionCode.coerceAtLeast(0)
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_FORCE_UPDATE, adminForceUpdate)
            .putInt(PREF_MIN_VERSION_CODE, adminMinVersionCode)
            .apply()
    }

    private fun isEffectiveForceUpdate(info: UpdateInfo): Boolean {
        if (info.forceUpdate) return true
        if (adminForceUpdate) return true
        if (adminMinVersionCode > 0 && BuildConfig.VERSION_CODE < adminMinVersionCode) return true
        return false
    }

    private fun resolveBestUpdateInfo(): UpdateInfo? {
        val override = remoteOverride
        val fetched = lastFetchedManifest
        return when {
            override != null && override.apkUrl.startsWith("https://") &&
                (fetched == null || override.versionCode >= fetched.versionCode) -> override
            else -> fetched
        }
    }

    fun syncRemoteConfig(
        activity: Activity,
        versionCode: Int,
        versionName: String,
        apkUrl: String,
        changelog: String,
        forceUpdate: Boolean,
        minVersionCode: Int
    ) {
        persistPolicy(activity, forceUpdate, minVersionCode)
        val cleanUrl = apkUrl.trim()
        if (versionCode > 0 && cleanUrl.startsWith("https://")) {
            remoteOverride = UpdateInfo(
                versionCode = versionCode,
                versionName = versionName.trim().ifEmpty { "1.0.$versionCode" },
                apkUrl = cleanUrl,
                changelog = changelog.trim(),
                forceUpdate = forceUpdate
            )
        } else if (cleanUrl.isEmpty()) {
            remoteOverride = null
        }

        val best = resolveBestUpdateInfo() ?: return
        if (best.versionCode <= BuildConfig.VERSION_CODE) return

        val mustForce = isEffectiveForceUpdate(best)
        val shouldUpgradePrompt = mustForce && (!currentPromptWasForce || currentPromptDialog?.isShowing != true)
        val shouldFreshPrompt = lastPromptedVersionCode != best.versionCode

        if (shouldUpgradePrompt || shouldFreshPrompt) {
            lastPromptedVersionCode = best.versionCode
            activity.runOnUiThread {
                if (!activity.isFinishing && !activity.isDestroyed && !isDownloading) {
                    promptInstall(activity, best)
                }
            }
        }
    }

    fun installRemoteUpdate(
        activity: Activity,
        versionCode: Int,
        versionName: String,
        apkUrl: String,
        changelog: String,
        forceUpdate: Boolean
    ) {
        loadPersistedPolicy(activity)
        val cleanUrl = apkUrl.trim()
        if (!cleanUrl.startsWith("https://")) {
            checkForUpdate(activity, silentIfLatest = false)
            return
        }
        val info = UpdateInfo(
            versionCode = if (versionCode > 0) versionCode else BuildConfig.VERSION_CODE + 1,
            versionName = versionName.trim().ifEmpty { "Latest" },
            apkUrl = cleanUrl,
            changelog = changelog.trim(),
            forceUpdate = forceUpdate
        )
        remoteOverride = info
        activity.runOnUiThread {
            if (!activity.isFinishing && !activity.isDestroyed) {
                promptInstall(activity, info)
            }
        }
    }

    fun onHostResume(activity: Activity) {
        loadPersistedPolicy(activity)
        val best = resolveBestUpdateInfo()
        if (best != null &&
            best.versionCode > BuildConfig.VERSION_CODE &&
            isEffectiveForceUpdate(best) &&
            !isDownloading &&
            currentPromptDialog?.isShowing != true
        ) {
            activity.runOnUiThread {
                if (!activity.isFinishing && !activity.isDestroyed) {
                    promptInstall(activity, best)
                }
            }
            return
        }
        val now = System.currentTimeMillis()
        if (now - lastCheckTimestampMs >= RESUME_RECHECK_INTERVAL_MS && !isDownloading) {
            checkForUpdate(activity, silentIfLatest = true)
        }
    }

    fun checkForUpdate(activity: Activity, silentIfLatest: Boolean = true) {
        loadPersistedPolicy(activity)
        lastCheckTimestampMs = System.currentTimeMillis()

        val manifestUrl = BuildConfig.UPDATE_MANIFEST_URL.trim()
        val githubFallbackUrl = "https://api.github.com/repos/${BuildConfig.GITHUB_REPO}/releases/latest"

        executor.execute {
            val fetched = (if (manifestUrl.startsWith("https://")) fetchManifest(manifestUrl) else null)
                ?: fetchManifest(githubFallbackUrl)

            if (fetched != null) {
                lastFetchedManifest = fetched
            }

            val bestInfo = resolveBestUpdateInfo()

            activity.runOnUiThread {
                if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
                if (bestInfo == null) {
                    if (!silentIfLatest) {
                        showFeedback(activity, "Could not check for updates right now")
                    }
                    return@runOnUiThread
                }
                if (bestInfo.versionCode <= BuildConfig.VERSION_CODE) {
                    if (!silentIfLatest) {
                        showFeedback(activity, "You are on the latest version (v${BuildConfig.VERSION_NAME})")
                    }
                    return@runOnUiThread
                }

                val mustForce = isEffectiveForceUpdate(bestInfo)
                if (silentIfLatest && !mustForce && lastPromptedVersionCode == bestInfo.versionCode) {
                    return@runOnUiThread
                }
                if (isDownloading) return@runOnUiThread
                if (currentPromptDialog?.isShowing == true && currentPromptWasForce == mustForce) {
                    return@runOnUiThread
                }
                lastPromptedVersionCode = bestInfo.versionCode
                promptInstall(activity, bestInfo)
            }
        }
    }

    private fun openHttpsFollowingRedirects(rawUrl: String, connectMs: Int, readMs: Int): HttpURLConnection? {
        var currentUrl = rawUrl.trim()
        for (hop in 0..MAX_REDIRECTS) {
            if (!currentUrl.startsWith("https://")) return null
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = connectMs
                readTimeout = readMs
                instanceFollowRedirects = false
                useCaches = false
                setRequestProperty("User-Agent", "PanelBazaarBD/${BuildConfig.VERSION_NAME} (Android)")
                setRequestProperty("Accept-Encoding", "identity")
                setRequestProperty("Connection", "keep-alive")
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val location = conn.getHeaderField("Location")?.trim()
                conn.disconnect()
                if (location.isNullOrBlank()) return null
                currentUrl = if (location.startsWith("https://")) {
                    location
                } else {
                    URL(URL(currentUrl), location).toString()
                }
                continue
            }
            return conn
        }
        return null
    }

    private fun fetchManifest(manifestUrl: String): UpdateInfo? {
        var conn: HttpURLConnection? = null
        return try {
            conn = openHttpsFollowingRedirects(manifestUrl, 8000, 10000) ?: return null
            if (conn.responseCode !in 200..299) return null
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val json = JSONObject(body)

            if (json.has("assets") && json.has("tag_name") && !json.has("versionCode")) {
                val assets = json.optJSONArray("assets") ?: return null
                var apkUrl = ""
                var manifestAssetUrl = ""
                for (i in 0 until assets.length()) {
                    val asset = assets.optJSONObject(i) ?: continue
                    val name = asset.optString("name", "").lowercase(Locale.US)
                    val dlUrl = asset.optString("browser_download_url", "").trim()
                    if (name == "update-manifest.json" && dlUrl.startsWith("https://")) {
                        manifestAssetUrl = dlUrl
                    } else if (name.endsWith(".apk") && dlUrl.startsWith("https://") && apkUrl.isEmpty()) {
                        apkUrl = dlUrl
                    }
                }
                if (manifestAssetUrl.isNotEmpty() && manifestAssetUrl != manifestUrl) {
                    val nested = fetchManifest(manifestAssetUrl)
                    if (nested != null) return nested
                }
                if (apkUrl.isEmpty()) return null
                val tag = json.optString("tag_name", "").trim()
                val versionCode = parseVersionCodeFromText(json.optString("name", ""))
                    .takeIf { it > 0 }
                    ?: parseVersionCodeFromText(tag)
                if (versionCode <= 0) return null
                val versionName = tag.removePrefix("v").ifEmpty { "1.0.$versionCode" }
                val changelog = json.optString("body", "").trim()
                return UpdateInfo(versionCode, versionName, apkUrl, changelog, false)
            }

            val versionCode = json.optInt("versionCode", 0)
            val versionName = json.optString("versionName", "").trim()
            val apkUrl = json.optString("apkUrl", "").trim()
            val changelog = json.optString("changelog", "").trim()
            val forceUpdate = json.optBoolean("forceUpdate", false)
            if (versionCode <= 0 || !apkUrl.startsWith("https://")) return null
            UpdateInfo(versionCode, versionName.ifEmpty { "1.0.$versionCode" }, apkUrl, changelog, forceUpdate)
        } catch (_: Throwable) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    private fun parseVersionCodeFromText(raw: String): Int {
        val cleaned = raw.trim()
        val match = Regex("(\\d+)\\.(\\d+)\\.(\\d+)").find(cleaned)
        if (match != null) {
            return match.groupValues[3].toIntOrNull() ?: 0
        }
        return Regex("(\\d+)").findAll(cleaned).lastOrNull()?.groupValues?.get(1)?.toIntOrNull() ?: 0
    }

    private fun showFeedback(activity: Activity, message: String) {
        val root = activity.findViewById<View>(android.R.id.content)
        if (root != null) {
            Snackbar.make(root, message, Snackbar.LENGTH_SHORT)
                .setBackgroundTint(ContextCompat.getColor(activity, R.color.m3_surface_container_high))
                .setTextColor(ContextCompat.getColor(activity, R.color.m3_on_surface))
                .show()
        } else {
            Toast.makeText(activity, message, Toast.LENGTH_SHORT).show()
        }
    }

    private fun showMaterial3Dialog(
        activity: Activity,
        contentView: View,
        cancelable: Boolean
    ): AlertDialog {
        val dialog = MaterialAlertDialogBuilder(
            activity,
            R.style.ThemeOverlay_PanelBazaar_Material3_AlertDialog
        )
            .setView(contentView)
            .setCancelable(cancelable)
            .create()
        dialog.show()
        return dialog
    }

    private fun promptInstall(activity: Activity, info: UpdateInfo) {
        try {
            currentPromptDialog?.dismiss()
        } catch (_: Throwable) {}

        val isForce = isEffectiveForceUpdate(info)
        currentPromptWasForce = isForce

        val view = LayoutInflater.from(activity).inflate(R.layout.dialog_update_prompt, null)
        val iconCard = view.findViewById<MaterialCardView>(R.id.updateIconCard)
        val iconImage = view.findViewById<ImageView>(R.id.updateIconImage)
        val policyLabel = view.findViewById<TextView>(R.id.updatePolicyLabel)
        val titleTv = view.findViewById<TextView>(R.id.updateTitleText)
        val currentVerTv = view.findViewById<TextView>(R.id.updateCurrentVersionText)
        val nextVerTv = view.findViewById<TextView>(R.id.updateNextVersionText)
        val bodyTv = view.findViewById<TextView>(R.id.updateBodyText)
        val changelogCard = view.findViewById<MaterialCardView>(R.id.updateChangelogCard)
        val changelogTv = view.findViewById<TextView>(R.id.updateChangelogText)
        val updateBtn = view.findViewById<MaterialButton>(R.id.updateNowBtn)
        val laterBtn = view.findViewById<MaterialButton>(R.id.updateLaterBtn)

        iconCard.setCardBackgroundColor(
            ContextCompat.getColor(
                activity,
                if (isForce) R.color.m3_tertiary_container else R.color.m3_primary_container
            )
        )
        iconImage.setImageResource(
            if (isForce) R.drawable.ic_warning_circle else R.drawable.ic_update_download
        )
        iconImage.imageTintList = ColorStateList.valueOf(
            ContextCompat.getColor(
                activity,
                if (isForce) R.color.m3_on_tertiary_container else R.color.m3_on_primary_container
            )
        )

        policyLabel.text = if (isForce) "REQUIRED SECURITY & FEATURE UPDATE" else "NEW APP VERSION AVAILABLE"
        policyLabel.setTextColor(
            ContextCompat.getColor(
                activity,
                if (isForce) R.color.m3_tertiary else R.color.m3_primary
            )
        )
        titleTv.text = if (isForce) "Update Required" else "Update Ready to Install"

        currentVerTv.text = "Installed  v${BuildConfig.VERSION_NAME}"
        nextVerTv.text = "v${info.versionName}"

        bodyTv.text = if (isForce) {
            "Please update now to keep using Panel Bazaar BD. Your account login, wallet balance, and key vault remain completely safe."
        } else {
            "Install the latest release right inside the app without losing your login session or saved keys."
        }

        if (info.changelog.isNotEmpty()) {
            changelogCard.visibility = View.VISIBLE
            changelogTv.text = info.changelog
            changelogTv.movementMethod = ScrollingMovementMethod()
        } else {
            changelogCard.visibility = View.GONE
        }

        var dialogRef: AlertDialog? = null
        updateBtn.setOnClickListener {
            currentPromptDialog = null
            try { dialogRef?.dismiss() } catch (_: Throwable) {}
            startUpdateFlow(activity, info)
        }

        if (!isForce) {
            laterBtn.visibility = View.VISIBLE
            laterBtn.setOnClickListener {
                currentPromptDialog = null
                try { dialogRef?.dismiss() } catch (_: Throwable) {}
            }
        } else {
            laterBtn.visibility = View.GONE
        }

        val dialog = showMaterial3Dialog(activity, view, cancelable = !isForce)
        dialogRef = dialog
        if (isForce) {
            dialog.setCanceledOnTouchOutside(false)
            dialog.setOnKeyListener { _, keyCode, _ ->
                keyCode == KeyEvent.KEYCODE_BACK
            }
        }
        currentPromptDialog = dialog
    }

    private fun startUpdateFlow(activity: Activity, info: UpdateInfo) {
        val isForce = isEffectiveForceUpdate(info)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            Toast.makeText(
                activity,
                "Allow app installs from this source, then return to complete the update",
                Toast.LENGTH_LONG
            ).show()
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${activity.packageName}")
            )
            activity.startActivity(intent)
            return
        }

        if (isDownloading) {
            showFeedback(activity, "Update download already in progress…")
            return
        }

        isDownloading = true
        val cancelled = AtomicBoolean(false)

        val view = LayoutInflater.from(activity).inflate(R.layout.dialog_update_progress, null)
        val titleTv = view.findViewById<TextView>(R.id.progressTitleText)
        val subTv = view.findViewById<TextView>(R.id.progressSubText)
        val pctTv = view.findViewById<TextView>(R.id.progressPercentText)
        val progressBar = view.findViewById<LinearProgressIndicator>(R.id.updateProgressBar)
        val statusText = view.findViewById<TextView>(R.id.progressStatusText)
        val cancelBtn = view.findViewById<MaterialButton>(R.id.progressCancelBtn)

        titleTv.text = "Downloading v${info.versionName}"
        progressBar.isIndeterminate = true

        var dialogRef: AlertDialog? = null
        if (!isForce) {
            cancelBtn.visibility = View.VISIBLE
            cancelBtn.setOnClickListener {
                cancelled.set(true)
                try { dialogRef?.dismiss() } catch (_: Throwable) {}
            }
        } else {
            cancelBtn.visibility = View.GONE
        }

        val dialog = showMaterial3Dialog(activity, view, cancelable = false)
        dialogRef = dialog

        executor.execute {
            val apkFile = downloadApk(activity, info.apkUrl, cancelled) { downloadedBytes, totalBytes, bytesPerSec ->
                activity.runOnUiThread {
                    if (activity.isFinishing || activity.isDestroyed || !dialog.isShowing) return@runOnUiThread
                    val dlMb = String.format(Locale.US, "%.2f", downloadedBytes / (1024.0 * 1024.0))
                    val speedStr = formatSpeed(bytesPerSec)
                    if (totalBytes > 0) {
                        val pct = ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
                        val totalMb = String.format(Locale.US, "%.2f", totalBytes / (1024.0 * 1024.0))
                        progressBar.setProgressCompat(pct, !progressBar.isIndeterminate && progressBar.isAttachedToWindow)
                        pctTv.text = "$pct%"
                        subTv.text = "Transferring update package…"
                        statusText.text = "$dlMb MB / $totalMb MB  ·  $speedStr"
                    } else {
                        if (!progressBar.isIndeterminate) {
                            val wasVisible = progressBar.visibility == View.VISIBLE
                            if (wasVisible) progressBar.visibility = View.INVISIBLE
                            progressBar.isIndeterminate = true
                            if (wasVisible) progressBar.visibility = View.VISIBLE
                        }
                        pctTv.text = "…"
                        statusText.text = "$dlMb MB downloaded  ·  $speedStr"
                    }
                }
            }

            activity.runOnUiThread {
                isDownloading = false
                if (dialog.isShowing) {
                    try {
                        dialog.dismiss()
                    } catch (_: Throwable) {}
                }
                if (activity.isFinishing || activity.isDestroyed || cancelled.get()) return@runOnUiThread

                if (apkFile == null) {
                    showDownloadErrorCard(activity, info, isForce)
                    return@runOnUiThread
                }

                installApkFile(activity, apkFile)
            }
        }
    }

    private fun showDownloadErrorCard(activity: Activity, info: UpdateInfo, isForce: Boolean) {
        val view = LayoutInflater.from(activity).inflate(R.layout.dialog_update_error, null)
        val msgTv = view.findViewById<TextView>(R.id.updateErrorMessageText)
        val retryBtn = view.findViewById<MaterialButton>(R.id.updateRetryBtn)
        val closeBtn = view.findViewById<MaterialButton>(R.id.updateErrorCloseBtn)

        msgTv.text = "Could not finish downloading v${info.versionName}. Please verify your internet connection and retry."

        var errDialogRef: AlertDialog? = null
        retryBtn.setOnClickListener {
            try { errDialogRef?.dismiss() } catch (_: Throwable) {}
            startUpdateFlow(activity, info)
        }

        if (!isForce) {
            closeBtn.visibility = View.VISIBLE
            closeBtn.setOnClickListener {
                try { errDialogRef?.dismiss() } catch (_: Throwable) {}
            }
        } else {
            closeBtn.visibility = View.GONE
        }

        errDialogRef = showMaterial3Dialog(activity, view, cancelable = !isForce)
    }

    private fun installApkFile(activity: Activity, apkFile: File) {
        val apkUri = FileProvider.getUriForFile(
            activity,
            "${activity.packageName}.fileprovider",
            apkFile
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        activity.startActivity(installIntent)
    }

    private fun formatSpeed(bytesPerSec: Long): String {
        return if (bytesPerSec >= 1024L * 1024L) {
            String.format(Locale.US, "%.1f MB/s", bytesPerSec / (1024.0 * 1024.0))
        } else {
            "${(bytesPerSec / 1024L).coerceAtLeast(1L)} KB/s"
        }
    }

    private fun downloadApk(
        activity: Activity,
        apkUrl: String,
        cancelled: AtomicBoolean,
        onProgress: (downloaded: Long, total: Long, speedBps: Long) -> Unit
    ): File? {
        if (!apkUrl.startsWith("https://")) return null
        var conn: HttpURLConnection? = null
        return try {
            val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
            val outFile = File(updatesDir, "update.apk")
            if (outFile.exists()) outFile.delete()

            conn = openHttpsFollowingRedirects(apkUrl, 15000, 45000) ?: return null
            if (conn.responseCode !in 200..299) return null
            val contentLength = conn.contentLengthLong
            if (contentLength > MAX_APK_BYTES) return null

            var total = 0L
            val startTimeMs = System.currentTimeMillis()
            var lastUiUpdateMs = 0L

            BufferedInputStream(conn.inputStream, BUFFER_BYTES).use { input ->
                FileOutputStream(outFile).use { output ->
                    val buf = ByteArray(BUFFER_BYTES)
                    var verifiedHeader = false
                    while (true) {
                        if (cancelled.get()) {
                            outFile.delete()
                            return null
                        }
                        val read = input.read(buf)
                        if (read <= 0) break
                        if (!verifiedHeader) {
                            if (read < 2 || buf[0] != 0x50.toByte() || buf[1] != 0x4B.toByte()) {
                                outFile.delete()
                                return null
                            }
                            verifiedHeader = true
                        }
                        total += read
                        if (total > MAX_APK_BYTES) {
                            outFile.delete()
                            return null
                        }
                        output.write(buf, 0, read)

                        val nowMs = System.currentTimeMillis()
                        if (nowMs - lastUiUpdateMs >= 200L) {
                            lastUiUpdateMs = nowMs
                            val elapsedSec = ((nowMs - startTimeMs).coerceAtLeast(250L)) / 1000.0
                            val speed = (total / elapsedSec).toLong()
                            onProgress(total, contentLength, speed)
                        }
                    }
                    output.flush()
                }
            }
            if (outFile.length() == 0L) null else outFile
        } catch (_: Throwable) {
            null
        } finally {
            conn?.disconnect()
        }
    }
}
