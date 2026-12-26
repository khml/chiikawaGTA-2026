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

class TownActivity : Activity() {
    private var town: WebView? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val surface = FrameLayout(this)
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
        val view = WebView(this)
        town = view
        surface.addView(view)
        setContentView(surface)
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
        val preview = Preview(this)
        view.webViewClient = TownClient(assets, preview::observe, ::showError)
        preview.start(view)
    }

    private fun showError(reason: String) {
        if (isFinishing || isDestroyed || town == null) return
        releaseView()
        AlertDialog.Builder(this)
            .setMessage(getString(R.string.load_failed, reason))
            .setPositiveButton(R.string.retry) { _, _ -> recreate() }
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
        (view.parent as? FrameLayout)?.removeView(view)
        view.destroy()
    }

    override fun onDestroy() {
        releaseView()
        super.onDestroy()
    }
}
