package net.chiikawagta.town

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TownUrlTest {
    private val base = "https://appassets.androidplatform.net/assets/town/"

    @Test fun onlyTheTownPageCanOpenAtTheTopLevel() {
        for (hash in listOf("", "#renderer=webgl")) {
            assertTrue(TownUrl.accepts("${base}index.html$hash", "GET", true))
        }
        for (path in listOf("index.html#bench=goal", "index.html?debug", "assets/town-1234abcdef.js", "../race/index.html")) {
            assertFalse(TownUrl.accepts(base + path, "GET", true))
        }
        assertFalse(TownUrl.accepts(TownUrl.INDEX, "POST", true))
    }

    @Test fun onlyHashedGameFilesAreSubresources() {
        for (file in listOf("town-12345abcde.js", "physics-0123456789.wasm", "villager_bookseller-eac77fbee0.glb")) {
            assertTrue(TownUrl.accepts("${base}assets/$file", "GET", false))
            assertFalse(TownUrl.accepts("${base}assets/$file", "POST", false))
        }
        for (path in listOf("index.html", "assets/town.js", "assets/race-0123456789.js",
                "assets/../index.html", "assets/%2e%2e/town-0123456789.js", "assets/town-0123456789.js?redirect")) {
            assertFalse(path, TownUrl.accepts(base + path, "GET", false))
        }
    }

    @Test fun lookalikeOriginsAndLocalUrlsAreDeniedForBothFramesAndResources() {
        for (origin in listOf("http://appassets.androidplatform.net", "https://appassets.androidplatform.net.example.org",
                "https://appassets.androidplatform.net@example.org", "https://example.org", "file:///android_asset",
                "content://net.chiikawagta.town", "data:text/plain,", "javascript:")) {
            assertFalse(origin, TownUrl.accepts("$origin/assets/town/index.html", "GET", true))
            assertFalse(origin, TownUrl.accepts("$origin/assets/town/assets/town-0123456789.js", "GET", false))
        }
    }
}
