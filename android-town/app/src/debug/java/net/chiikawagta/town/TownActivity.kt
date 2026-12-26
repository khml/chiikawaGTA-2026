package net.chiikawagta.town

import android.app.AlertDialog
import android.os.Build
import android.os.Bundle
import android.webkit.WebView

class TownActivity : TownWebActivity() {
    private val prefs by lazy { getSharedPreferences("preview", MODE_PRIVATE) }
    private var foreground = false
    private var probe: RendererProbe? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (intent.action != "net.chiikawagta.town.PREVIEW_INFO") {
            openTown(Mode.WEBGL)
            return
        }
        val report = getString(
            R.string.device_report, Build.MANUFACTURER, Build.MODEL, Build.VERSION.RELEASE,
            WebView.getCurrentWebViewPackage()?.versionName ?: "?",
            packageManager.getPackageInfo(packageName, 0).versionName,
            prefs.getString("renderer", null) ?: getString(R.string.not_ready),
        )
        AlertDialog.Builder(this)
            .setTitle(R.string.preview_info)
            .setMessage(report)
            .setPositiveButton(R.string.try_auto) { _, _ -> openTown(Mode.AUTO) }
            .setNeutralButton(R.string.try_webgl) { _, _ -> openTown(Mode.WEBGL) }
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
    }

    override fun onTownInvalidated() {
        probe?.pause()
        probe = null
        prefs.edit().remove("renderer").apply()
    }

    override fun onTownLoaded(view: WebView, mode: Mode) {
        if (probe != null) return
        val label = getString(if (mode == Mode.WEBGL) R.string.mode_fixed else R.string.mode_auto)
        val status = "window.game?.renderer || (document.getElementById('loading-retry')?.hidden ? 'waiting' : 'failed')"
        probe = RendererProbe(
            read = { reply -> view.evaluateJavascript(status) { reply(it) } },
            schedule = { view.postDelayed(it, 500) },
            cancel = { view.removeCallbacks(it) },
            record = { name -> prefs.edit().putString("renderer", "$label ・ $name").apply() },
        )
        if (foreground) probe?.resume()
    }

    override fun onPause() {
        foreground = false
        probe?.pause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        foreground = true
        probe?.resume()
    }
}
