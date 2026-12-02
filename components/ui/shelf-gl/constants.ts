/** Physical millimeters to Three.js world units (100 mm = 2.0 units). */
export const MM = 0.02;

/**
 * Viva Elite single-disc Blu-ray case dimensions (in mm).
 * Width is tuned to 118 mm with a 16.5 mm crown so the front artwork window (~0.739 aspect)
 * stays unmistakably Blu-ray while keeping full-height 2:3 theatrical posters unclipped.
 */
export const CASE_MM = {
  width: 118,
  height: 171.5,
  depth: 12.5,
  /** Tall translucent blue Blu-ray header crown above the artwork sleeve. */
  crownHeight: 16.5,
  /** Molded bottom translucent blue lip below the artwork sleeve. */
  bottomRim: 3.5,
  /** Molded right translucent blue rim & thumb-opening edge. */
  rightRim: 3.6,
  /** Outer rounded corner radius on the right side (top-right / bottom-right). */
  outerCornerRadius: 4.8,
  /** Smooth spine shoulder radius on the left edge (top-left / bottom-left). */
  spineCornerRadius: 2.8,
  /** Clamshell parting seam groove width along top, right, and bottom opening edges. */
  seamGap: 0.34,
  /** How far the crown & perimeter rims step proud of the recessed artwork pocket. */
  pocketStep: 0.6,
  /** Molded outer bevel size on translucent shell edges. */
  shellBevel: 1.05,
  /** Cylindrical fillet radius where the wrapped paper jacket curves around the spine. */
  jacketFillet: 2.4,
  /** Distance (mm) right of front-left spine fillet where the molded living-hinge furrow sits. */
  hingeGrooveOffset: 2.6,
  /** Thumb-grip opening scoop height on the right rim. */
  thumbScoopHeight: 42,
  /** Thumb-grip cutout inset depth into the right rim. */
  thumbScoopDepth: 1.55,
} as const;

export const CASE_W = CASE_MM.width * MM;
export const CASE_H = CASE_MM.height * MM;
export const CASE_D = CASE_MM.depth * MM;

export const CROWN_H = CASE_MM.crownHeight * MM;
export const BOTTOM_RIM = CASE_MM.bottomRim * MM;
export const RIGHT_RIM = CASE_MM.rightRim * MM;
export const POCKET_STEP = CASE_MM.pocketStep * MM;
export const SEAM_GAP = CASE_MM.seamGap * MM;

/** Vertical bounds of the artwork sleeve window (in case-local Y). */
export const ART_Y_TOP = CASE_H / 2 - CROWN_H;
export const ART_Y_BOT = -CASE_H / 2 + BOTTOM_RIM;
export const ART_H = ART_Y_TOP - ART_Y_BOT;

/** Horizontal bounds of the front artwork window (from spine wrap edge to right blue rim). */
export const ART_X_RIGHT = CASE_W / 2 - RIGHT_RIM;
export const ART_FRONT_W = CASE_W - RIGHT_RIM;

/** Z coordinate of the recessed artwork jacket face (slightly inside outer shell face). */
export const JACKET_Z = CASE_D / 2 - POCKET_STEP;

/** Carousel shelf spacing & hero pose tunings. */
export const SHELF = {
  /** World-unit gap between adjacent packed cases (~1.9 mm real shelf cadence). */
  caseGap: 0.038,
  /** Extra horizontal breathing room for the open hero case so spine + right rim read clearly. */
  openWidthFactor: 1.13,
  /** Spine-out yaw (radians): +90 deg so the left spine faces the viewer. */
  spineYaw: Math.PI / 2,
  /** Resting 3/4 hero yaw (radians): ~17.5 deg reveals curved spine wrap, hinge crease & right rim. */
  heroYaw: (17.5 * Math.PI) / 180,
  /** Forward Z step for the focused case. */
  heroZ: 0.66,
  /** Subtle upward Y lift for the focused case. */
  heroLift: 0.052,
  /** Carousel spring natural frequency. */
  carouselOmega: 13,
  /** Hover tilt spring natural frequency. */
  tiltOmega: 15,
  /** Maximum interactive hover tilt (radians). */
  maxTiltX: (8.5 * Math.PI) / 180,
  maxTiltY: (15.5 * Math.PI) / 180,
  maxTiltZ: (1.25 * Math.PI) / 180,
} as const;
