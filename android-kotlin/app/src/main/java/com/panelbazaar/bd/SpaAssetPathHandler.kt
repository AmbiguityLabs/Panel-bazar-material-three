package com.panelbazaar.bd

import android.content.Context
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

/**
 * Serves the bundled web app (APK assets) as a single-page app:
 *  - existing files are served directly with explicit MIME types & CORS headers
 *    so <script type="module" crossorigin> never fails on OEM WebViews
 *  - unknown paths without a file extension (e.g. /orders, /topup/123) fall back to index.html
 *  - requests under /api/ have no backend in standalone mode, so fail fast with JSON 404
 */
class SpaAssetPathHandler(context: Context) : WebViewAssetLoader.PathHandler {
    private val assetManager = context.applicationContext.assets

    override fun handle(path: String): WebResourceResponse? {
        val clean = path.substringBefore('?').substringBefore('#').trimStart('/')
        if (clean == "api" || clean.startsWith("api/")) {
            return WebResourceResponse(
                "application/json",
                "utf-8",
                404,
                "Not Found",
                mapOf(
                    "Cache-Control" to "no-store",
                    "Access-Control-Allow-Origin" to "*"
                ),
                ByteArrayInputStream("{\"error\":\"No backend in standalone app\"}".toByteArray())
            )
        }

        if (clean.isNotEmpty()) {
            openAssetResponse(clean)?.let { return it }
        }

        val lastSegment = clean.substringAfterLast('/')
        return if (clean.isEmpty() || !lastSegment.contains('.')) {
            openAssetResponse("index.html")
        } else {
            WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                mapOf(
                    "Cache-Control" to "no-store",
                    "Access-Control-Allow-Origin" to "*"
                ),
                ByteArrayInputStream(ByteArray(0))
            )
        }
    }

    private fun openAssetResponse(assetPath: String): WebResourceResponse? {
        return try {
            val stream = assetManager.open(assetPath)
            val ext = assetPath.substringAfterLast('.', "").lowercase()
            val mime = mimeTypeForExtension(ext)
            val encoding = if (isTextMime(mime)) "utf-8" else null
            val cacheControl = if (assetPath == "index.html" || ext == "html") {
                "no-store"
            } else {
                "public, max-age=31536000, immutable"
            }
            WebResourceResponse(
                mime,
                encoding,
                200,
                "OK",
                mapOf(
                    "Access-Control-Allow-Origin" to "*",
                    "Cache-Control" to cacheControl,
                    "X-Content-Type-Options" to "nosniff"
                ),
                stream
            )
        } catch (_: Throwable) {
            null
        }
    }

    private fun mimeTypeForExtension(ext: String): String = when (ext) {
        "html", "htm" -> "text/html"
        "js", "mjs", "cjs" -> "application/javascript"
        "css" -> "text/css"
        "json", "webmanifest" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "gif" -> "image/gif"
        "ico" -> "image/x-icon"
        "woff2" -> "font/woff2"
        "woff" -> "font/woff"
        "ttf" -> "font/ttf"
        "otf" -> "font/otf"
        "wasm" -> "application/wasm"
        "txt" -> "text/plain"
        "xml" -> "application/xml"
        else -> "application/octet-stream"
    }

    private fun isTextMime(mime: String): Boolean =
        mime.startsWith("text/") ||
            mime == "application/javascript" ||
            mime == "application/json" ||
            mime == "image/svg+xml" ||
            mime == "application/xml"
}
