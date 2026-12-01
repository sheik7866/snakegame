import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Food is rolled with (int)(Math.random()*20). A bound of 19 could never return
 * row or column 19, so the last row and column could never hold food.
 *
 * The grid is built directly instead of through Window, so no display is needed.
 */
class FoodSpawnTest {

    /** Enough draws that a reachable cell being missed for 2000 rolls is impossible in practice. */
    private static final int SAMPLES = 2000;

    private ThreadsController controller;

    @BeforeEach
    void setUp() {
        Window.Grid = buildGrid();
        controller = new ThreadsController(new Tuple(10, 10));
    }

    @Test
    @DisplayName("Food always lands inside the grid")
    void foodStaysInsideTheGrid() {
        for (int i = 0; i < SAMPLES; i++) {
            Tuple food = controller.getValAleaNotInSnake();
            assertTrue(food.x >= 0 && food.x < Window.height, "row " + food.x + " is outside the grid");
            assertTrue(food.y >= 0 && food.y < Window.width, "column " + food.y + " is outside the grid");
        }
    }

    @Test
    @DisplayName("Food can spawn in the last row and the last column")
    void foodCanSpawnOnTheLastRowAndColumn() {
        int lastRow = Window.height - 1;
        int lastColumn = Window.width - 1;
        int maxRow = -1;
        int maxColumn = -1;

        for (int i = 0; i < SAMPLES; i++) {
            Tuple food = controller.getValAleaNotInSnake();
            maxRow = Math.max(maxRow, food.x);
            maxColumn = Math.max(maxColumn, food.y);
        }

        assertEquals(lastRow, maxRow, "row " + lastRow + " never received food");
        assertEquals(lastColumn, maxColumn, "column " + lastColumn + " never received food");
    }

    private static ArrayList<ArrayList<DataOfSquare>> buildGrid() {
        ArrayList<ArrayList<DataOfSquare>> grid = new ArrayList<ArrayList<DataOfSquare>>();
        for (int i = 0; i < Window.height; i++) {
            ArrayList<DataOfSquare> row = new ArrayList<DataOfSquare>();
            for (int j = 0; j < Window.width; j++) {
                row.add(new DataOfSquare(2));
            }
            grid.add(row);
        }
        return grid;
    }
}
