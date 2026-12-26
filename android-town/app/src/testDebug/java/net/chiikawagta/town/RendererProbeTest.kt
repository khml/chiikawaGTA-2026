package net.chiikawagta.town

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RendererProbeTest {
    private val replies = ArrayDeque<(String?) -> Unit>()
    private val queue = mutableListOf<Runnable>()
    private val reports = mutableListOf<String>()
    private fun probe() = RendererProbe(
        read = { replies.addLast(it) },
        schedule = { queue.add(it) },
        cancel = { queue.remove(it) },
        record = { reports.add(it) },
    )

    @Test fun aSlowLaunchKeepsOneCheckUntilTheRendererIsKnown() {
        val page = probe()
        page.resume()
        repeat(150) {
            page.resume()
            replies.removeFirst()("\"waiting\"")
            assertEquals(1, queue.size)
            queue.removeAt(0).run()
        }
        replies.removeFirst()("\"webgpu\"")
        page.pause()
        page.resume()
        assertEquals(listOf("WebGPU"), reports)
        assertTrue(replies.isEmpty() && queue.isEmpty())
    }

    @Test fun pausingCancelsScheduledChecksAndDiscardsLateRepliesEvenAfterResuming() {
        val page = probe()
        page.resume()
        replies.removeFirst()("\"waiting\"")
        val delayed = queue.single()
        page.pause()
        assertTrue(queue.isEmpty())
        delayed.run()
        assertTrue(replies.isEmpty())
        page.resume()
        page.pause()
        page.resume()
        replies.removeFirst()("\"waiting\"")
        replies.removeFirst()("\"webgl\"")
        assertTrue(queue.isEmpty())
        assertEquals(listOf("WebGL 2"), reports)
    }

    @Test fun reloadingTheSamePageCannotReplaceTheNewResultWithAnOlderOne() {
        val old = probe()
        old.resume()
        old.pause()
        probe().resume()
        replies.removeLast()("\"webgl\"")
        replies.removeFirst()("\"webgpu\"")
        assertEquals(listOf("WebGL 2"), reports)
    }

    @Test fun aFailedLaunchDoesNotPollOrReportARenderer() {
        val page = probe()
        page.resume()
        replies.removeFirst()("\"failed\"")
        page.pause()
        page.resume()
        assertTrue(queue.isEmpty() && replies.isEmpty() && reports.isEmpty())
    }
}
