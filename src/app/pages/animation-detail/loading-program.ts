import { FaceName, LoadedProgramFile } from '../../cube';

/**
 * The loader of the home cards (`app-pixel-loader`) as a program for the cube, to show on every face
 * while the program of a creation is on its way. It is an ordinary program, made only of existing
 * blocks: its frames are backgrounds of the environment, and its script shows the next one every
 * `FRAME_SECONDS`, forever. This file has no UI.
 *
 * Like the loader, two white pixels with notched corners, made of smaller cells in tones of gray, go
 * round a square in four eased beats, resting on each corner, always on opposite corners; each grows
 * a little on beats one and two and shrinks on three and four. Behind them, three faint pixels
 * breathe slowly.
 */

/**
 * LEDs along one side of a face.
 */
const SIDE = 64;

/**
 * Seconds a bar of the loader lasts: four beats, one side of the square each.
 */
const BAR_SECONDS = 2.8;

/**
 * Frames in a bar. With `BAR_SECONDS` they give `FRAME_SECONDS`.
 */
const FRAMES = 28;

/**
 * Seconds each frame is shown.
 */
export const FRAME_SECONDS = BAR_SECONDS / FRAMES;

/**
 * The part of the face the loader takes, in the middle, like the loader in its card.
 */
const LOADER_SHARE = 3 / 5;

/**
 * Size of a moving pixel, as a part of the loader.
 */
const MOVER_SHARE = 0.35;

/**
 * Where the square the pixels go round starts, as a part of the loader.
 */
const MOVER_START = 0.15;

/**
 * Part of a beat the pixels spend moving; the rest they rest on a corner.
 */
const MOVING_SHARE = 0.7;

/**
 * How big a moving pixel is on each corner, from the one it starts on, going clockwise.
 */
const CORNER_SCALES = [ 0.65, 0.825, 1, 0.825 ];

/**
 * The corners of the square, clockwise from the top left, as how many pixel sizes right and down.
 */
const CORNERS: [ number, number ][] = [ [ 0, 0 ], [ 1, 0 ], [ 1, 1 ], [ 0, 1 ] ];

/**
 * The gray tones of the small cells inside a pixel, from the lightest to the darkest, as colors of
 * the cube (0xRRGGBB).
 */
const TONES: Record<string, number> = {
	w: 0xffffff,
	l: 0xe4e9ef,
	m: 0xc5cdd7,
	d: 0x9ba5b2,
};

/**
 * The small cells inside a pixel, row after row, by tone (`.` is a corner, cut off). The same as
 * those of the loader of the cards.
 */
const CELLS = [
	'.wwl.',
	'wwlwm',
	'wlmlm',
	'lmlmd',
	'.mdd.',
];

/**
 * The faint pixels in the back: where each is and how big, as parts of the loader, and when it
 * breathes, as a part of the bar, so they do not do it together.
 */
const BACK = [
	{ left: -0.06, top: 0, size: 0.26, phase: 0 },
	{ left: 0.84, top: 0.34, size: 0.22, phase: 0.43 },
	{ left: 0.68, top: 0.8, size: 0.18, phase: 0.86 },
];

/**
 * How bright the faint pixels are at the dimmest and the brightest of their breath.
 */
const BACK_LEVELS = [ 0.08, 0.22 ];

/**
 * The ease of a moving pixel: slow to start, fast in the middle, slow to stop, like the
 * `cubic-bezier(0.65, 0, 0.35, 1)` of the loader.
 */
function ease (part: number): number {
	return 0.5 > part ? 4 * part * part * part : 1 - (-2 * part + 2) ** 3 / 2;
}

/**
 * A color dimmed to a share of its brightness.
 */
function dim (color: number, level: number): number {
	const channel = (shift: number): number => Math.round((color >> shift & 0xff) * level);

	return channel(16) << 16 | channel(8) << 8 | channel(0);
}

/**
 * Draws a pixel of the loader on a face: a square of `side` LEDs whose top left corner is at `x`,
 * `y`, with its notched corners and its cells of gray, dimmed to `level`. A brighter LED already
 * there is kept.
 */
function drawPixel (face: number[], x: number, y: number, side: number, level: number): void {
	const left = Math.round(x);
	const top = Math.round(y);
	const size = Math.max(1, Math.round(side));

	for (let row = 0; row < size; row++)
		for (let column = 0; column < size; column++) {
			const tone = CELLS[Math.floor(row / size * CELLS.length)][Math.floor(column / size * CELLS.length)];
			const ledX = left + column;
			const ledY = top + row;

			if ('.' === tone || 0 > ledX || 0 > ledY || ledX >= SIDE || ledY >= SIDE)
				continue;

			const color = dim(TONES[tone], level);
			const index = ledY * SIDE + ledX;

			if (color > face[index])
				face[index] = color;
		}
}

/**
 * Where a moving pixel is and how big, at a point of the bar (from 0 to 1): the corner it comes from
 * and the one it goes to, by how far along the beat it is.
 */
function mover (part: number): { x: number; y: number; scale: number } {
	const beats = part * CORNERS.length;
	const beat = Math.floor(beats) % CORNERS.length;
	const along = ease(Math.min(1, (beats - Math.floor(beats)) / MOVING_SHARE));
	const next = (beat + 1) % CORNERS.length;
	const [ fromX, fromY ] = CORNERS[beat];
	const [ toX, toY ] = CORNERS[next];

	return {
		x: fromX + (toX - fromX) * along,
		y: fromY + (toY - fromY) * along,
		scale: CORNER_SCALES[beat] + (CORNER_SCALES[next] - CORNER_SCALES[beat]) * along,
	};
}

/**
 * The picture of a face at a frame of the bar.
 */
function frame (index: number): number[] {
	const face = new Array<number>(SIDE * SIDE).fill(0);
	const loader = SIDE * LOADER_SHARE;
	const origin = (SIDE - loader) / 2;
	const part = index / FRAMES;

	for (const pixel of BACK) {
		const breath = (1 - Math.cos(2 * Math.PI * (part + pixel.phase))) / 2;

		drawPixel(face, origin + pixel.left * loader, origin + pixel.top * loader, pixel.size * loader, BACK_LEVELS[0] + (BACK_LEVELS[1] - BACK_LEVELS[0]) * breath);
	}

	/**
	 * The two moving pixels: the second half a bar ahead, so they are always on opposite corners.
	 */
	for (const offset of [ 0, 0.5 ]) {
		const { x, y, scale } = mover((part + offset) % 1);
		const size = MOVER_SHARE * loader;
		const side = size * scale;

		drawPixel(face, origin + (MOVER_START + x * MOVER_SHARE) * loader + (size - side) / 2, origin + (MOVER_START + y * MOVER_SHARE) * loader + (size - side) / 2, side, 1);
	}

	return face;
}

/**
 * The faces the loader shows on: all of them.
 */
const FACES: FaceName[] = [ 'FRONT', 'RIGHT', 'BACK', 'LEFT', 'TOP' ];

/**
 * The loader as a program file: the frames as backgrounds, the same picture on every face, and a
 * script that goes on to the next one every `FRAME_SECONDS`. It is made the first time it is asked
 * for.
 */
export const loadingProgram = (() => {
	let made: LoadedProgramFile | null = null;

	return (): LoadedProgramFile => {
		if (made)
			return made;

		const backgrounds = Array.from({ length: FRAMES }, (_, index) => {
			const picture = frame(index);

			return { name: `loader-${index}`, images: Object.fromEntries(FACES.map((face) => [ face, picture ])) };
		});

		made = {
			program: {
				version: 1,
				scripts: [ { trigger: { type: 'start' }, blocks: [ { op: 'forever', body: [ { op: 'wait', seconds: FRAME_SECONDS }, { op: 'nextBackground' } ] } ] } ],
			},
			environment: {
				background: backgrounds[0].images,
				backgrounds,
				startBackground: backgrounds[0].name,
			},
		};

		return made;
	};
})();
