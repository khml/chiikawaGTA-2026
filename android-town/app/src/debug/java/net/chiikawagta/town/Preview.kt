package net.chiikawagta.town

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.os.Build
import android.webkit.WebView

internal class Preview(private val activity: Activity) {
    private val prefs = activity.getSharedPreferences("preview", Context.MODE_PRIVATE)

    fun start(view: WebView) {
        if (activity.intent.action != "net.chiikawagta.town.PREVIEW_INFO") {
            view.loadUrl(TownUrl.WEBGL)
            return
        }
        val report = activity.getString(
            R.string.device_report, Build.MANUFACTURER, Build.MODEL, Build.VERSION.RELEASE,
            WebView.getCurrentWebViewPackage()?.versionName ?: "?",
            activity.packageManager.getPackageInfo(activity.packageName, 0).versionName,
            prefs.getString("renderer", null) ?: activity.getString(R.string.not_ready),
        )
        AlertDialog.Builder(activity)
            .setTitle(R.string.preview_info)
            .setMessage(report)
            .setPositiveButton(R.string.try_auto) { _, _ -> view.loadUrl(TownUrl.INDEX) }
            .setNeutralButton(R.string.try_webgl) { _, _ -> view.loadUrl(TownUrl.WEBGL) }
            .setNegativeButton(android.R.string.cancel) { _, _ -> activity.finish() }
            .setOnCancelListener { activity.finish() }
            .show()
    }

    // ページの読み込みが終わった時点では、3D描画の方式がまだ確定していないことがある。
    fun observe(view: WebView, url: String) {
        if (!TownUrl.isPage(url)) return
        prefs.edit().remove("renderer").apply()
        val mode = activity.getString(if (url == TownUrl.WEBGL) R.string.mode_fixed else R.string.mode_auto)
        fun check() {
            if (activity.isDestroyed || activity.isFinishing || !view.isAttachedToWindow || view.url != url) return
            val status = "window.game?.renderer || (document.getElementById('loading-retry')?.hidden ? 'waiting' : 'failed')"
            view.evaluateJavascript(status) { result ->
                if (!view.isAttachedToWindow || view.url != url) return@evaluateJavascript
                val name = when (result) {
                    "\"webgl\"" -> "WebGL 2"
                    "\"webgpu\"" -> "WebGPU"
                    "\"waiting\"" -> {
                        view.postDelayed({ check() }, 500)
                        return@evaluateJavascript
                    }
                    else -> return@evaluateJavascript
                }
                prefs.edit().putString("renderer", "$mode ・ $name").apply()
            }
        }
        check()
    }
}
