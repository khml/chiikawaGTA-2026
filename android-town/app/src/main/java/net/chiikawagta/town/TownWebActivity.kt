package net.chiikawagta.town

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.os.Build
import android.os.Bundle
import android.view.WindowInsets
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout

abstract class TownWebActivity : Activity() {
    protected enum class Mode(val url: String) { WEBGL(TownUrl.WEBGL), AUTO(TownUrl.INDEX) }

    private lateinit var surface: FrameLayout
    private var town: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        surface = FrameLayout(this)
        if (Build.VERSION.SDK_INT >= 30) {
            if (Build.VERSION.SDK_INT < 35) {
                @Suppress("DEPRECATION")
                window.setDecorFitsSystemWindows(false)
            }
            surface.setOnApplyWindowInsetsListener { view, insets ->
                val edges = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom)
                WindowInsets.CONSUMED
            }
        }
        setContentView(surface)
    }

    protected open fun onTownInvalidated() = Unit
    protected open fun onTownLoaded(view: WebView, mode: Mode) = Unit

    @SuppressLint("SetJavaScriptEnabled")
    protected fun openTown(mode: Mode) {
        onTownInvalidated()
        val view = WebView(this)
        town = view
        surface.addView(view)
        view.settings.apply {
            // 同梱したプログラムと、町の端末内セーブにだけ使う。
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        view.webViewClient = TownClient(
            assets,
            onReload = { if (town === view) onTownInvalidated() },
            pageReady = { url ->
                if (town === view && url == mode.url && view.url == url) onTownLoaded(view, mode)
            },
            onFailure = { reason -> if (town === view) showError(reason, mode) },
        )
        view.loadUrl(mode.url)
    }

    private fun showError(reason: String, mode: Mode) {
        onTownInvalidated()
        releaseView()
        if (isFinishing || isDestroyed) return
        AlertDialog.Builder(this)
            .setMessage(getString(R.string.load_failed, reason))
            .setPositiveButton(R.string.retry) { _, _ -> openTown(mode) }
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
    }

    override fun onPause() {
        town?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        town?.onResume()
    }

    private fun releaseView() {
        val view = town ?: return
        town = null
        surface.removeView(view)
        view.destroy()
    }

    override fun onDestroy() {
        releaseView()
        super.onDestroy()
    }
}
