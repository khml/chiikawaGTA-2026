package jp.kusahara.gp

internal object RaceSite {
    const val ORIGIN = "https://appassets.androidplatform.net"
    const val ROOT = "$ORIGIN/assets/race/"
    const val PLAY = "${ROOT}index.html"
    const val MEASURE = "${ROOT}bench.html"
    private val model = Regex("(chiikawa|usagi|hachiware|momonga)-[0-9a-f]{10}\\.glb")
    private val program = Regex("race-[0-9a-f]{10}\\.js")

    fun page(url: String): Boolean = url == PLAY || url == MEASURE ||
        url == "$PLAY?play" || url == "$MEASURE?play" || url == "$MEASURE#bench"

    fun allows(url: String, mainFrame: Boolean, method: String): Boolean {
        if (method != "GET") return false
        if (mainFrame) return page(url)
        val prefix = "${ROOT}assets/"
        if (!url.startsWith(prefix)) return false
        val name = url.removePrefix(prefix)
        return program.matches(name) || model.matches(name)
    }
}
