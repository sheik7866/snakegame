import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.awt.Component;
import java.awt.event.KeyEvent;
import java.util.ArrayList;

import javax.swing.JPanel;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

/**
 * Guards the 180 degree turn: keys pressed faster than the game ticks must never
 * make the snake move straight back into itself.
 *
 * The grid is built directly instead of through Window, so no JFrame is created
 * and the test runs without a display.
 */
class KeyboardListenerTest {

    private final Component source = new JPanel();
    private final KeyboardListener listener = new KeyboardListener();
    private ThreadsController controller;

    @BeforeEach
    void setUp() {
        Window.Grid = new ArrayList<ArrayList<DataOfSquare>>();
        for (int row = 0; row < Window.height; row++) {
            ArrayList<DataOfSquare> squares = new ArrayList<DataOfSquare>();
            for (int col = 0; col < Window.width; col++) {
                squares.add(new DataOfSquare(2));
            }
            Window.Grid.add(squares);
        }
        // A fresh controller moves right and records that as the applied direction.
        controller = new ThreadsController(new Tuple(10, 10));
    }

    @Test
    @DisplayName("Right, then up and left before the next move: the left turn is rejected")
    void rapidUpThenLeftCannotReverseTheSnake() {
        assertEquals(1, ThreadsController.directionSnake, "the snake starts moving right");

        press(KeyEvent.VK_UP);
        press(KeyEvent.VK_LEFT);

        assertEquals(3, ThreadsController.directionSnake,
                "up then left while moving right must stay a turn upwards, not a reversal");
    }

    @Test
    @DisplayName("A single left while moving right is rejected")
    void leftWhileMovingRightIsRejected() {
        press(KeyEvent.VK_LEFT);

        assertEquals(1, ThreadsController.directionSnake);
    }

    @Test
    @DisplayName("Left is accepted once the upward move has been applied")
    void leftIsAcceptedAfterTheUpMove() {
        press(KeyEvent.VK_UP);
        controller.moveInterne(ThreadsController.directionSnake);

        press(KeyEvent.VK_LEFT);

        assertEquals(2, ThreadsController.directionSnake);
    }

    @Test
    @DisplayName("Replaying right, up, left never puts the head on its own body")
    void replayedKeysNeverCauseSelfCollision() {
        controller.moveInterne(ThreadsController.directionSnake);
        press(KeyEvent.VK_UP);
        press(KeyEvent.VK_LEFT);

        for (int tick = 0; tick < 3; tick++) {
            controller.moveInterne(ThreadsController.directionSnake);
            assertFalse(headIsOnBody(), "head " + controller.headSnakePos.x + "," + controller.headSnakePos.y
                    + " landed on the body on tick " + tick);
        }
    }

    private boolean headIsOnBody() {
        for (int i = 0; i < controller.positions.size() - 1; i++) {
            Tuple t = controller.positions.get(i);
            if (t.x == controller.headSnakePos.x && t.y == controller.headSnakePos.y) {
                return true;
            }
        }
        return false;
    }

    private void press(int keyCode) {
        listener.keyPressed(new KeyEvent(source, KeyEvent.KEY_PRESSED,
                System.currentTimeMillis(), 0, keyCode, KeyEvent.CHAR_UNDEFINED));
    }
}
