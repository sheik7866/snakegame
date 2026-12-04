/**
 * Screen position of the switch hint ring, in CSS pixels inside the pitch
 * wrapper. The 3D scene writes it every frame; the HUD reads it to redraw the
 * ring above the touch controls, which are DOM and would cover it otherwise.
 */
export const switchHintScreen = {
  x: 0,
  y: 0,
  /** False when there is no hint, or the man is off screen. */
  visible: false
};
