/**
 * The shape of the pixel glow that follows the mouse, without any drawing: which squares of the
 * screen light up around a point, and how much. The squares sit on a fixed grid, so as the mouse
 * moves pixels light up and go out in place, like the LEDs of the cube, instead of a blob sliding.
 */

/**
 * Side of a square of the grid, in CSS pixels.
 */
export const CELL = 14;

/**
 * How far from the point the glow reaches, in CSS pixels.
 */
export const RADIUS = 150;

/**
 * How many brightness steps there are between the edge and the middle. Few steps is what makes
 * it look pixelated instead of smooth.
 */
export const LEVELS = 4;

/**
 * Part of the radius, from the middle, drawn in the inner color.
 */
export const INNER = 0.4;

/**
 * Attribute that keeps the glow off an element (like a video that should look clean): the glow
 * fades out as it nears it and is not drawn on it.
 */
export const NO_GLOW = 'data-no-glow';

/**
 * How far from an element with `NO_GLOW` the glow starts to fade, in CSS pixels.
 */
export const HOLE_FADE = 3 * CELL;

/**
 * A rectangle of the window, in CSS pixels, as `getBoundingClientRect` gives it.
 */
export type GlowHole = {
	/**
	 * Left edge.
	 */
	left: number;

	/**
	 * Top edge.
	 */
	top: number;

	/**
	 * Right edge.
	 */
	right: number;

	/**
	 * Bottom edge.
	 */
	bottom: number;
};

/**
 * A square that lights up.
 */
export type GlowCell = {
	/**
	 * Left edge of the square, in CSS pixels from the left of the window.
	 */
	x: number;

	/**
	 * Top edge of the square, in CSS pixels from the top of the window.
	 */
	y: number;

	/**
	 * How bright it is, in steps of `1 / LEVELS`, from more than 0 to 1 in the middle.
	 */
	strength: number;

	/**
	 * True when it is near the middle, which has the inner color.
	 */
	inner: boolean;
};

/**
 * The squares lit by a glow centered on a point.
 */
export function glowCells (centerX: number, centerY: number): GlowCell[] {
	const cells: GlowCell[] = [];
	const first = { column: Math.floor((centerX - RADIUS) / CELL), row: Math.floor((centerY - RADIUS) / CELL) };
	const last = { column: Math.floor((centerX + RADIUS) / CELL), row: Math.floor((centerY + RADIUS) / CELL) };

	for (let row = first.row; row <= last.row; row++)
		for (let column = first.column; column <= last.column; column++) {
			const distance = Math.hypot((column + 0.5) * CELL - centerX, (row + 0.5) * CELL - centerY) / RADIUS;

			if (1 <= distance)
				continue;

			cells.push({ x: column * CELL, y: row * CELL, strength: Math.ceil((1 - distance) * LEVELS) / LEVELS, inner: distance < INNER });
		}

	return cells;
}

/**
 * How much of its brightness the square at a point keeps near the elements the glow stays off:
 * nothing over them, all of it from `HOLE_FADE` away, and in between steps of `1 / LEVELS`, so the
 * edge stays pixelated.
 */
export function holeShare (x: number, y: number, holes: readonly GlowHole[]): number {
	let share = 1;

	for (const hole of holes) {
		const distance = Math.hypot(Math.max(hole.left - x, 0, x - hole.right), Math.max(hole.top - y, 0, y - hole.bottom));

		share = Math.min(share, Math.floor(Math.min(distance / HOLE_FADE, 1) * LEVELS) / LEVELS);
	}

	return share;
}
