package jp.kusahara.gp

internal fun firstPage(benchmark: Boolean, version: Int, lastAttempt: Int) =
    if (benchmark && version != lastAttempt) RaceSite.MEASURE else RaceSite.PLAY

/** 画面の再作成、再測定、プレイへの移動に、前の起動時間を持ち越さない。 */
internal class Launch(private val cold: Boolean) {
    private var pages = 0
    private var reported = false
    var interrupted = false
        private set

    fun navigate() {
        if (pages++ > 0) interrupted = false
    }

    fun interrupt() {
        interrupted = true
    }

    fun processMillis(now: Long, started: Long): Long? {
        if (!cold || pages != 1 || reported || interrupted) return null
        reported = true
        return now - started
    }
}
