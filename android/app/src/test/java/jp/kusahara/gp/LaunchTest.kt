package jp.kusahara.gp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LaunchTest {
    @Test fun onlyTheFirstOpeningOfEachRequestedVersionStartsMeasurement() {
        assertEquals(RaceSite.PLAY, firstPage(false, 1, 0))
        assertEquals(RaceSite.MEASURE, firstPage(true, 2, 0))
        assertEquals(RaceSite.PLAY, firstPage(true, 2, 2))
        assertEquals(RaceSite.MEASURE, firstPage(true, 3, 2))
        assertEquals(RaceSite.PLAY, firstPage(false, 4, 3))
    }

    @Test fun processTimeIsReportedOnceForTheFirstPageOnly() {
        val launch = Launch(true)
        launch.navigate()
        assertEquals(1234L, launch.processMillis(3234, 2000))
        assertNull(launch.processMillis(3300, 2000))
        launch.navigate()
        assertNull(launch.processMillis(4000, 2000))
        assertNull(Launch(false).apply { navigate() }.processMillis(4200, 2000))
    }

    @Test fun interruptingStartupInvalidatesTheAttemptEvenBeforeTheFirstPage() {
        val launch = Launch(true)
        launch.interrupt()
        launch.navigate()
        assertEquals(true, launch.interrupted)
        assertNull(launch.processMillis(3300, 2000))
        launch.navigate()
        assertEquals(false, launch.interrupted)
        assertNull(launch.processMillis(3800, 2000))
    }
}
