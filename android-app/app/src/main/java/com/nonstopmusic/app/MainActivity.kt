package com.nonstopmusic.app

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private val appUrl = "https://play.non-stop-music.workers.dev/?mode=standalone&app=apk"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.parseColor("#090a0f")
        window.navigationBarColor = Color.parseColor("#090a0f")

        webView = WebView(this)
        webView.setBackgroundColor(Color.parseColor("#090a0f"))
        setContentView(webView)

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.userAgentString = settings.userAgentString + " NonStopMusicAPK/1.0"

        webView.addJavascriptInterface(AndroidYouTubeBridge(), "AndroidYouTubeBridge")

        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                if (url.startsWith("https://play.non-stop-music.workers.dev") ||
                    url.startsWith("https://accounts.google.com")) {
                    return false
                }
                return false
            }
        }

        webView.loadUrl(appUrl)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (this::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    /**
     * Native Phone-IP YouTube InnerTube Resolver
     * Runs directly from the user's mobile/Wi-Fi IP so YouTube datacenter bot-blocks do not apply.
     */
    inner class AndroidYouTubeBridge {

        @JavascriptInterface
        fun isNativeApk(): Boolean = true

        @JavascriptInterface
        fun resolveAudioUrl(videoId: String): String {
            if (videoId.isBlank()) return ""
            val cleanId = videoId.removePrefix("yt_").trim()
            if (cleanId.length != 11) return ""

            // Try IOS InnerTube client first, then ANDROID_VR from phone IP
            val iosUrl = fetchInnerTubeAudio(
                cleanId,
                clientName = "IOS",
                clientVersion = "19.29.1",
                userAgent = "com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)",
                extraFields = """"deviceMake":"Apple","deviceModel":"iPhone16,2","osName":"iPhone","osVersion":"17.5.1""""
            )
            if (iosUrl.isNotEmpty()) return iosUrl

            return fetchInnerTubeAudio(
                cleanId,
                clientName = "ANDROID_VR",
                clientVersion = "1.60.19",
                userAgent = "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
                extraFields = """"androidSdkVersion":32,"deviceMake":"Oculus","deviceModel":"Quest 3","osName":"Android","osVersion":"12L""""
            )
        }

        private fun fetchInnerTubeAudio(
            videoId: String,
            clientName: String,
            clientVersion: String,
            userAgent: String,
            extraFields: String
        ): String {
            return try {
                val url = URL("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 7000
                    readTimeout = 7000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("User-Agent", userAgent)
                }
                val body = """{"videoId":"$videoId","context":{"client":{"clientName":"$clientName","clientVersion":"$clientVersion",$extraFields}}}"""
                OutputStreamWriter(conn.outputStream).use { it.write(body) }

                if (conn.responseCode !in 200..299) return ""
                val text = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(text)
                val formats = json.optJSONObject("streamingData")?.optJSONArray("adaptiveFormats") ?: return ""

                var bestUrl = ""
                var bestBitrate = -1
                for (i in 0 until formats.length()) {
                    val f = formats.getJSONObject(i)
                    val mime = f.optString("mimeType", "")
                    val streamUrl = f.optString("url", "")
                    if (mime.startsWith("audio/") && streamUrl.startsWith("http")) {
                        val bitrate = f.optInt("bitrate", 0)
                        // Prefer audio/mp4 (AAC) for universal Android WebView compatibility
                        val bonus = if (mime.startsWith("audio/mp4")) 500000 else 0
                        if (bitrate + bonus > bestBitrate) {
                            bestBitrate = bitrate + bonus
                            bestUrl = streamUrl
                        }
                    }
                }
                bestUrl
            } catch (_: Exception) {
                ""
            }
        }
    }
}
