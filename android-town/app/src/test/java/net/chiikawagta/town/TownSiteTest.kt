package net.chiikawagta.town

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test

class TownSiteTest {
    @Test fun theWebViewAcceptsEveryFileProducedForTheTown() {
        val site = File(requireNotNull(System.getProperty("town.site")))
        assertTrue(site.resolve("index.html").isFile)
        val paths = site.walkTopDown().filter { it.isFile }.map { it.relativeTo(site).invariantSeparatorsPath }
        assertTrue(paths.any { it.endsWith(".glb") })
        for (path in paths) {
            val url = TownUrl.INDEX.substringBeforeLast('/') + "/" + path
            assertTrue(path, TownUrl.accepts(url, "GET", mainFrame = path == "index.html"))
        }
    }
}
