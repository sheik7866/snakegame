import java.awt.event.KeyAdapter;
import java.awt.event.KeyEvent;

 public class KeyboardListener extends KeyAdapter{
 	
 		public void keyPressed(KeyEvent e){
 		    switch(e.getKeyCode()){
 		    	case 39:	// -> Right 
 		    				ThreadsController.requestDirection(1);
 		    				break;
 		    	case 38:	// -> Top
 		    				ThreadsController.requestDirection(3);
 		    				break;
 		    	case 37: 	// -> Left 
 		    				ThreadsController.requestDirection(2);
 		    				break;
 		    	case 40:	// -> Bottom
 		    				ThreadsController.requestDirection(4);
 		    				break;
 		    	
 		    	default: 	break;
 		    }
 		}
 	
 }
