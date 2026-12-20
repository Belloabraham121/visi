// The ball the figure folds into while it works: its shape, its surface and how it moves. Numbers the shader
// knows each by, and how far each shape reaches as a share of the radius. No React, no DOM.

export const BALL_SHAPES = { orb: 0, drop: 1, gem: 2, cube: 3, star: 4, blob: 5, pebble: 6 } as const;
export type BallShapeName = keyof typeof BALL_SHAPES;
export const BALL_SHAPE_NAMES = Object.keys(BALL_SHAPES) as BallShapeName[];

/** The least and the most each shape reaches from its middle, as shares of the radius. The walk that finds the ball needs both. */
export const BALL_BOUNDS: Record<BallShapeName, readonly [number, number]> = {
  orb: [1, 1],
  drop: [0.93, 1.66],
  gem: [0.9, 1.08],
  cube: [0.92, 1.33],
  star: [0.7, 1.29],
  blob: [0.75, 1.26],
  pebble: [0.82, 1.38],
};

export const BALL_SURFACES = { spikes: 0, glass: 1, bubbles: 2, circuit: 3, galaxy: 4, magma: 5 } as const;
export type BallSurfaceName = keyof typeof BALL_SURFACES;
export const BALL_SURFACE_NAMES = Object.keys(BALL_SURFACES) as BallSurfaceName[];

export const BALL_MOTIONS = { spin: 0, pulse: 1, bounce: 2, jelly: 3, orbit: 4, charge: 5 } as const;
export type BallMotionName = keyof typeof BALL_MOTIONS;
export const BALL_MOTION_NAMES = Object.keys(BALL_MOTIONS) as BallMotionName[];

export type BallLook = { shape: BallShapeName; surface: BallSurfaceName; motion: BallMotionName };
export const BALL_DEFAULT: BallLook = { shape: "orb", surface: "spikes", motion: "spin" };

/** Seconds a charge takes to fill. */
export const CHARGE_TIME = 4;
