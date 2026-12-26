package net.chiikawagta.town

import android.content.res.AssetManager
import android.graphics.Bitmap
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import java.io.IOException

internal class TownClient(
    private val assets: AssetManager,
    private val onReload: () -> Unit,
    private val pageReady: (String) -> Unit,
    private val onFailure: (String) -> Unit,
) : WebViewClient() {
    override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) = onReload()

    override fun onPageFinished(view: WebView, url: String) = pageReady(url)

    private val loader = WebViewAssetLoader.Builder()
        .setDomain(TownUrl.HOST)
        .addPathHandler(TownUrl.PATH, ::open)
        .build()

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
        !request.isForMainFrame || !TownUrl.accepts(request.url.toString(), request.method, mainFrame = true)

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
        if (!TownUrl.accepts(request.url.toString(), request.method, request.isForMainFrame)) {
            return errorPage(403, "Forbidden", "同梱した町のファイルだけを開けます。")
        }
        // null はWebViewにネットワークでの再取得を許すため、欠落にも明示的に応答する。
        return loader.shouldInterceptRequest(request.url) ?: missing()
    }

    private fun open(path: String): WebResourceResponse {
        val type = when (path.substringAfterLast('.')) {
            "html" -> "text/html"
            "js" -> "application/javascript"
            "wasm" -> "application/wasm"
            "glb" -> "model/gltf-binary"
            else -> return missing()
        }
        val stream = try {
            assets.open("town/$path")
        } catch (_: IOException) {
            return missing()
        }
        val headers = mapOf(
            "Cache-Control" to "no-store",
            "Content-Security-Policy" to "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'",
        )
        val encoding = if (type == "text/html" || type == "application/javascript") "UTF-8" else null
        return WebResourceResponse(type, encoding, 200, "OK", headers, stream)
    }

    private fun missing() = errorPage(404, "Not Found", "町のファイルが見つかりません。試作APKを確認してください。")

    private fun errorPage(status: Int, reason: String, message: String) =
        WebResourceResponse("text/plain", "UTF-8", status, reason, emptyMap(), message.byteInputStream())

    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
        if (request.isForMainFrame) onFailure(error.description.toString())
    }

    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        // 描画プロセスを失ったWebViewは再利用できない。再試行の案内はAndroid側で出す。
        onFailure(view.context.getString(R.string.renderer_gone))
        return true
    }
}
