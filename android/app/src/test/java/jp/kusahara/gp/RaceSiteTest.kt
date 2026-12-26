package jp.kusahara.gp

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RaceSiteTest {
    @Test fun onlyRacePagesCanOpenInTheMainFrame() {
        for (url in listOf(RaceSite.PLAY, RaceSite.MEASURE, "${RaceSite.MEASURE}?play", "${RaceSite.MEASURE}#bench")) {
            assertTrue(url, RaceSite.allows(url, true, "GET"))
            assertFalse(url, RaceSite.allows(url, false, "GET"))
        }
    }

    @Test fun modelsAndCodeAreLocalGetOnlySubresources() {
        for (name in listOf("usagi-0123456789.glb", "race-0123456789.js")) {
            val url = RaceSite.ROOT + "assets/" + name
            assertTrue(RaceSite.allows(url, false, "GET"))
            assertFalse(RaceSite.allows(url, true, "GET"))
            assertFalse(RaceSite.allows(url, false, "POST"))
        }
    }

    @Test fun outsideUrlsOtherFilesAndEscapedPathsAreBlocked() {
        for (url in listOf(
            "file:///sdcard/game.html", "content://files/race", "javascript:alert(1)",
            "https://example.org/", "http://appassets.androidplatform.net/assets/race/index.html",
            RaceSite.ORIGIN + "@example.org/assets/race/index.html",
            RaceSite.ROOT + "../index.html", RaceSite.ROOT + "assets/%2e%2e/index.html",
            RaceSite.ROOT + "assets/town-0123456789.js", RaceSite.PLAY + "?target=abc"
        )) {
            for (main in listOf(true, false)) assertFalse(url, RaceSite.allows(url, main, "GET"))
        }
    }
}
