package jp.kusahara.gp

import android.annotation.SuppressLint
import android.os.Bundle
import android.view.Gravity
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

class RaceActivity : ComponentActivity() {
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
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                unavailable = true
                frame.removeView(view)
                view.destroy()
                if (!isFinishing) recreate()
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
                if (unavailable) return
                game.evaluateJavascript("window.raceHost?.back()") { handled ->
                    if (handled != "true" && !isFinishing) finish()
                }
            }
        })
        game.loadUrl(RaceSite.PLAY)
    }

    private fun failure(status: Int, reason: String) =
        WebResourceResponse("text/plain", "utf-8", status, reason, emptyMap(), null)

    override fun onPause() {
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
