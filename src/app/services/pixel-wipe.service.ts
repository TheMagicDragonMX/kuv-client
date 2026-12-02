import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

/**
 * Side, in CSS pixels, of the squares of the wipe.
 */
const CELL = 26;

/**
 * Milliseconds the screen takes to fill with squares, from the first one starting to grow to the
 * last one being whole.
 */
const COVER_TIME = 520;

/**
 * Milliseconds the squares take to go away, from the first one starting to shrink to the last one
 * being gone.
 */
const UNCOVER_TIME = 640;

/**
 * Milliseconds a single square takes to grow to its whole size, or to shrink away.
 */
const PIXEL_TIME = 200;

/**
 * Longest step, in milliseconds, the animation takes between two frames. A frame can come late
 * while the new page is being built; without this the animation would jump ahead and the squares
 * would all vanish at once.
 */
const MAX_STEP = 1000 / 30;

/**
 * Part of the squares lit in an LED color instead of the color of the page.
 */
const SPARKLE = 0.1;

/**
 * The LED colors of the lit squares.
 */
const LEDS = [ '#5BE3F5', '#FF7AC6', '#FFD84D', '#6EF29A', '#A98BFF' ];

/**
 * How much of its LED color a lit square has; the rest is the color of the page, so the lit
 * squares are a soft tint that does not pull the eye.
 */
const LED_STRENGTH = 0.32;

/**
 * A color written as `#rrggbb` (or `#rgb`) as its red, green and blue, or null when it is written
 * another way.
 */
function channels (color: string): [ number, number, number ] | null {
	const hex = color.trim().replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, '#$1$1$2$2$3$3');
	const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);

	return match ? [ parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16) ] : null;
}

/**
 * A color made of `share` of `color` and the rest of `ground`. When either is not written as a hex
 * color, `color` is given back as it is.
 */
function mix (color: string, ground: string, share: number): string {
	const top = channels(color);
	const bottom = channels(ground);

	if (!top || !bottom)
		return color;

	const [ red, green, blue ] = top.map((value, index) => Math.round(value * share + bottom[index] * (1 - share)));

	return `rgb(${red}, ${green}, ${blue})`;
}

/**
 * A square of the wipe: where it is, its color, and when it starts to grow or shrink.
 */
type Cell = {
	/**
	 * Left edge of its place, in CSS pixels.
	 */
	x: number;

	/**
	 * Top edge of its place, in CSS pixels.
	 */
	y: number;

	/**
	 * The color it is filled with.
	 */
	color: string;

	/**
	 * Milliseconds after the start of the step when it starts to grow (or shrink).
	 */
	delay: number;
};

/**
 * Ease of a square growing: fast at first, slowing down as it reaches its size.
 */
const easeOut = (part: number): number => 1 - (1 - part) * (1 - part);

/**
 * Ease of a square shrinking: slow at first, faster as it goes away.
 */
const easeIn = (part: number): number => part * part;

@Injectable({ providedIn: 'root' })
export class PixelWipeService {
	/**
	 * The document the canvas goes in.
	 */
	private readonly document = inject(DOCUMENT);

	/**
	 * Covers the screen, runs `change` (and waits for it, when it gives a promise, like a
	 * navigation), then uncovers the new page. Resolves when the screen is clear.
	 */
	async run (change: () => unknown): Promise<void> {
		const view = this.document.defaultView;

		if (!view || view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
			await change();
			return;
		}

		const canvas = this.document.createElement('canvas');
		const context = canvas.getContext('2d');

		if (!context) {
			await change();
			return;
		}

		canvas.width = view.innerWidth;
		canvas.height = view.innerHeight;
		canvas.setAttribute('aria-hidden', 'true');
		canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:60;pointer-events:none';
		this.document.body.appendChild(canvas);

		const columns = Math.ceil(canvas.width / CELL);
		const count = columns * Math.ceil(canvas.height / CELL);
		const ground = getComputedStyle(this.document.documentElement).getPropertyValue('--page').trim() || '#0b0f14';
		const tints = LEDS.map((led) => mix(led, ground, LED_STRENGTH));

		/**
		 * Every square, with its color: the color of the page, or now and then a soft LED tint.
		 */
		const squares: Cell[] = Array.from({ length: count }, (_, cell) => ({
			x: (cell % columns) * CELL,
			y: Math.floor(cell / columns) * CELL,
			color: SPARKLE > Math.random() ? tints[Math.floor(Math.random() * tints.length)] : ground,
			delay: 0,
		}));

		/**
		 * The squares in a new random order, each starting a little after the one before it. The
		 * starts follow `spread`, so they bunch up at the beginning or at the end of the step.
		 */
		const ordered = (time: number, spread: (part: number) => number): Cell[] => this.shuffled(count).map((cell, rank) => ({
			...squares[cell],
			delay: spread(rank / count) * (time - PIXEL_TIME),
		}));

		/**
		 * Draws every square at the size it has at `elapsed`: from nothing to whole while covering,
		 * from whole to nothing while uncovering. A square grows and shrinks from its center, in
		 * whole pixels, so it stays sharp.
		 */
		const draw = (list: Cell[], elapsed: number, size: (part: number) => number): void => {
			context.clearRect(0, 0, canvas.width, canvas.height);

			for (const cell of list) {
				const side = Math.round(CELL * size(Math.min(1, Math.max(0, (elapsed - cell.delay) / PIXEL_TIME))));

				if (0 >= side)
					continue;

				const inset = (CELL - side) / 2;
				context.fillStyle = cell.color;
				context.fillRect(Math.round(cell.x + inset), Math.round(cell.y + inset), side, side);
			}
		};

		const cover = ordered(COVER_TIME, easeIn);
		await this.animate(COVER_TIME, (elapsed) => draw(cover, elapsed, easeOut));

		try {
			await change();
		}

		finally {
			/**
			 * Lets the new page paint its first frames behind the squares before they go away.
			 */
			await this.nextFrame();
			await this.nextFrame();

			/**
			 * The same squares, with the same colors, go away in another order.
			 */
			const uncover = ordered(UNCOVER_TIME, easeOut);
			await this.animate(UNCOVER_TIME, (elapsed) => draw(uncover, elapsed, (part) => 1 - easeIn(part)));
			canvas.remove();
		}
	}

	/**
	 * Calls `draw` on every frame with the milliseconds the animation has run, until it has run for
	 * `duration`. The time moves on at most `MAX_STEP` a frame, so a late frame slows the animation
	 * down instead of skipping part of it.
	 */
	private animate (duration: number, draw: (elapsed: number) => void): Promise<void> {
		return new Promise((resolve) => {
			let last = performance.now();
			let elapsed = 0;

			const step = (now: number): void => {
				elapsed = Math.min(duration, elapsed + Math.min(MAX_STEP, Math.max(0, now - last)));
				last = now;
				draw(elapsed);

				if (duration > elapsed)
					requestAnimationFrame(step);

				else
					resolve();
			};

			requestAnimationFrame(step);
		});
	}

	/**
	 * Resolves on the next frame.
	 */
	private nextFrame (): Promise<void> {
		return new Promise((resolve) => requestAnimationFrame(() => resolve()));
	}

	/**
	 * The numbers from 0 to `count - 1` in random order.
	 */
	private shuffled (count: number): number[] {
		const list = [ ...Array(count).keys() ];

		for (let index = count - 1; 0 < index; index--) {
			const other = Math.floor(Math.random() * (index + 1));
			[ list[index], list[other] ] = [ list[other], list[index] ];
		}

		return list;
	}
}
