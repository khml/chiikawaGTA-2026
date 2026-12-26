package net.chiikawagta.town

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Build
import android.os.Bundle
import android.view.WindowInsets
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout

class TownActivity : Activity() {
    private lateinit var town: WebView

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
        town = WebView(this)
        surface.addView(town)
        setContentView(surface)
        town.settings.apply {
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
        town.webViewClient = TownClient(assets, preview::observe)
        preview.start(town)
    }

    override fun onPause() {
        town.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        town.onResume()
    }

    override fun onDestroy() {
        (town.parent as? FrameLayout)?.removeView(town)
        town.destroy()
        super.onDestroy()
    }
}
