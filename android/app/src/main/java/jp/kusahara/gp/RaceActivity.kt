package jp.kusahara.gp

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.SystemClock
import android.view.Gravity
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.content.edit
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

class RaceActivity : ComponentActivity() {
    companion object {
        private val firstActivity = AtomicBoolean(true)
    }

    private val launch = Launch(firstActivity.getAndSet(false))
    private lateinit var game: WebView
    private var unavailable = false

    // ゲーム本体は同梱したJavaScript。許可するページと素材はRaceSiteに限定する。
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val frame = FrameLayout(this)
        ViewCompat.setOnApplyWindowInsetsListener(frame) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        game = WebView(this)
        frame.addView(game)
        setContentView(frame)
        game.isSaveEnabled = false
        game.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        game.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
                launch.navigate()
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                unavailable = true
                frame.removeView(view)
                view.destroy()
                // 描画環境の問題が続くと、自動で再作成するたびに同じ停止を繰り返す。
                if (!isFinishing && !isDestroyed) {
                    layoutInflater.inflate(R.layout.renderer_stopped, frame)
                    frame.findViewById<Button>(R.id.retry_title).setOnClickListener {
                        it.isEnabled = false
                        recreate()
                    }
                }
                return true
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !request.isForMainFrame || !RaceSite.page(request.url.toString())

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                if (!RaceSite.allows(request.url.toString(), request.isForMainFrame, request.method)) {
                    return failure(403, "Forbidden")
                }
                val response = loader.shouldInterceptRequest(request.url)
                if (response?.data != null) return response
                view.post {
                    if (!isDestroyed && !unavailable) setContentView(TextView(this@RaceActivity).apply {
                        gravity = Gravity.CENTER
                        setText(R.string.missing_files)
                    })
                }
                return failure(404, "Not Found")
            }
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (unavailable) {
                    finish()
                    return
                }
                game.evaluateJavascript("window.raceHost?.back()") { handled ->
                    if (handled != "true" && !isFinishing) finish()
                }
            }
        })
        listenForTitle()
        val prefs = getSharedPreferences("race", MODE_PRIVATE)
        val page = firstPage(BuildConfig.MEASURE_FIRST, BuildConfig.VERSION_CODE, prefs.getInt("attempt", 0))
        // 途中で閉じても、次に遊ぶときは表題へ進める。
        if (page == RaceSite.MEASURE) prefs.edit { putInt("attempt", BuildConfig.VERSION_CODE) }
        game.loadUrl(page)
    }

    private fun listenForTitle() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(game, "RaceStartup", setOf(RaceSite.ORIGIN)) { view, message, _, main, reply ->
            if (unavailable || isDestroyed || isFinishing) return@addWebMessageListener
            if (!main || message.data != "title" || !RaceSite.page(view.url.orEmpty())) return@addWebMessageListener
            val page = view.url
            // HTMLの読み込み後もモデルの展開と描画が続く。4台を描いたフレームを表示できるまで待つ。
            view.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
                override fun onComplete(requestId: Long) {
                    view.postOnAnimation {
                        if (isDestroyed || unavailable || view.url != page) return@postOnAnimation
                        val millis = launch.processMillis(SystemClock.elapsedRealtime(), Process.getStartElapsedRealtime())
                        if (millis != null) reportFullyDrawn()
                        val details = JSONObject()
                            .put("version", BuildConfig.VERSION_NAME)
                            .put("android", Build.VERSION.RELEASE)
                            .put("webView", WebView.getCurrentWebViewPackage()?.versionName ?: "不明")
                            .put("model", Build.MODEL)
                            .put("processMs", millis)
                            .put("interrupted", launch.interrupted)
                        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
                            reply.postMessage(details.toString())
                        }
                    }
                }
            })
        }
    }

    private fun failure(status: Int, reason: String) =
        WebResourceResponse("text/plain", "utf-8", status, reason, emptyMap(), null)

    override fun onPause() {
        launch.interrupt()
        if (!unavailable) {
            game.evaluateJavascript("window.raceHost?.interrupt()", null)
            game.onPause()
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (!unavailable) game.onResume()
    }

    override fun onDestroy() {
        if (!unavailable) {
            (game.parent as? FrameLayout)?.removeView(game)
            game.destroy()
        }
        super.onDestroy()
    }
}
