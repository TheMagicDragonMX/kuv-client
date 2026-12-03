import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * One pixel of the burst: where it flies to from the middle (in pixels of the page), how big it
 * is, and how strong its color is.
 */
type BurstPixel = {
	/**
	 * How far it flies to the right (negative: to the left).
	 */
	dx: number;

	/**
	 * How far it flies down (negative: up).
	 */
	dy: number;

	/**
	 * Its side, in pixels of the page.
	 */
	size: number;

	/**
	 * How opaque it is, from 0 to 1, so some pixels are fainter than others.
	 */
	opacity: number;
};

/**
 * How many pixels fly out in each burst.
 */
const PIXEL_COUNT = 10;

/**
 * The closest and the farthest a pixel flies from the middle, in pixels of the page.
 */
const DISTANCE = { min: 12, max: 26 };

/**
 * A number between two others, at random.
 */
function between (min: number, max: number): number {
	return min + Math.random() * (max - min);
}

/**
 * The pixels of one burst, at random: each flies in its own direction, to its own distance, with
 * its own size and strength, so no two bursts look alike.
 */
function scatter (): BurstPixel[] {
	return Array.from({ length: PIXEL_COUNT }, () => {
		const angle = between(0, Math.PI * 2);
		const distance = between(DISTANCE.min, DISTANCE.max);

		return {
			dx: Math.round(Math.cos(angle) * distance),
			dy: Math.round(Math.sin(angle) * distance),
			size: Math.round(between(2, 4)),
			opacity: Math.round(between(0.5, 1) * 100) / 100,
		};
	});
}

/**
 * A burst of little square pixels that fly out from the middle of whatever holds it, in its text
 * color, shrink and fade, like a pixel explosion, each time to new random places. It plays each
 * time `play` goes up, from the start even if the one before has not ended; at 0 it shows nothing. It sits behind what holds it
 * (put it in an element with `position: relative`), lets the pointer through, is hidden from
 * screen readers, and does not play for users who asked for less motion. To be behind what is next
 * to it, what holds it has to make a stacking context of its own (`isolate`).
 */
@Component({
	selector: 'app-pixel-burst',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { class: 'pointer-events-none absolute inset-0 -z-10 grid place-items-center motion-reduce:hidden', 'aria-hidden': 'true' },
	template: `
		<!-- A new list each time it plays, so the pixels are made again and their animation starts over. -->
		@for (burst of bursts(); track burst.key) {
			@for (pixel of burst.pixels; track $index) {
				<span
					class="col-start-1 row-start-1 animate-pixel-burst bg-current"
					[style.width.px]="pixel.size"
					[style.height.px]="pixel.size"
					[style.--burst-opacity]="pixel.opacity"
					[style.--burst-x.px]="pixel.dx"
					[style.--burst-y.px]="pixel.dy"
				></span>
			}
		}
	`,
})
export class PixelBurstComponent {
	/**
	 * How many times it has been asked to play: each time it goes up, a burst plays.
	 */
	readonly play = input(0);

	/**
	 * The burst to show, as a list of one: a key that changes each time it plays and its pixels,
	 * scattered anew. None before the first time.
	 */
	protected readonly bursts = computed(() => 0 < this.play() ? [ { key: this.play(), pixels: scatter() } ] : []);
}
