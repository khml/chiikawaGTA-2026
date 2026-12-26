package net.chiikawagta.town

// ページの読み込み後も、端末によっては3D描画の準備に時間がかかる。
internal class RendererProbe(
    private val read: ((String?) -> Unit) -> Unit,
    private val schedule: (Runnable) -> Unit,
    private val cancel: (Runnable) -> Unit,
    private val record: (String) -> Unit,
) {
    private var active: Runnable? = null
    private var finished = false

    fun pause() {
        active?.let(cancel)
        active = null
    }

    fun resume() {
        if (finished || active != null) return
        active = Attempt()
        active?.run()
    }

    private inner class Attempt : Runnable {
        override fun run() {
            if (active !== this) return
            read { result ->
                // 同じURLに戻っても、休止や再読込の前に発行した問い合わせの返答は使えない。
                if (active !== this) return@read
                if (result == "\"waiting\"") {
                    schedule(this)
                    return@read
                }
                active = null
                finished = true
                when (result) {
                    "\"webgl\"" -> record("WebGL 2")
                    "\"webgpu\"" -> record("WebGPU")
                }
            }
        }
    }
}
