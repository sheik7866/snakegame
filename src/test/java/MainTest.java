import java.awt.GraphicsEnvironment;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assumptions.assumeFalse;

class MainTest {
    @Test
    @DisplayName("Check the main program")
    public void testMain() {
        // Main opens the game window and starts the game thread, so it needs a display.
        // Without one the test is skipped instead of failing with a HeadlessException.
        assumeFalse(GraphicsEnvironment.isHeadless(), "Main opens a window and needs a display");

        Main m = new Main();
        m.main(null);
    }
}
