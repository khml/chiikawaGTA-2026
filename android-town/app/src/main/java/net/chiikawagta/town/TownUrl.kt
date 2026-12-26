package net.chiikawagta.town

internal object TownUrl {
    const val HOST = "appassets.androidplatform.net"
    const val PATH = "/assets/town/"
    private const val BASE = "https://$HOST$PATH"
    const val INDEX = "${BASE}index.html"
    const val WEBGL = "$INDEX#renderer=webgl"

    private val asset = Regex("""assets/(town-[a-f0-9]{10}\.js|physics-[a-f0-9]{10}\.wasm|[A-Za-z0-9_]+-[a-f0-9]{10}\.glb)""")

    fun isPage(url: String) = url == INDEX || url == WEBGL

    // デコード前のURLで照合し、区切りの別表現や別ホストへの取り違えを防ぐ。
    fun accepts(url: String, method: String, mainFrame: Boolean): Boolean {
        if (method != "GET") return false
        if (mainFrame) return isPage(url)
        return url.startsWith(BASE) && asset.matches(url.removePrefix(BASE))
    }
}
