import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The shape of a pixel: a square with its corners cut off by a step, like the pixel frames of the
 * app.
 */
const NOTCHED = '[clip-path:polygon(20%_0,80%_0,80%_20%,100%_20%,100%_80%,80%_80%,80%_100%,20%_100%,20%_80%,0_80%,0_20%,20%_20%)]';

/**
 * The gray tones of the small cells inside a pixel, from the lightest to the darkest.
 */
const TONES: Record<string, string> = {
	w: '#ffffff',
	l: '#e4e9ef',
	m: '#c5cdd7',
	d: '#9ba5b2',
};

/**
 * The small cells inside a pixel, row after row, by tone (`.` is a corner, cut off by the notched
 * shape). It is lit from the top left and shaded towards the bottom right, a little unevenly, like
 * pixel art.
 */
const CELLS = [
	'.wwl.',
	'wwlwm',
	'wlmlm',
	'lmlmd',
	'.mdd.',
];

/**
 * The texture of a pixel: its small cells as a picture, crisp at any size.
 */
const TEXTURE = (() => {
	const rects = CELLS.flatMap((row, y) => [ ...row ].map((tone, x) => '.' === tone ? '' : `<rect x="${x}" y="${y}" width="1" height="1" fill="${TONES[tone]}"/>`)).join('');
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CELLS.length} ${CELLS.length}" shape-rendering="crispEdges">${rects}</svg>`;

	return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();

/**
 * The two pixels going round the square. The second is half a bar (two beats, 1.4 seconds) ahead,
 * so they are always on opposite corners, and one grows while the other shrinks.
 */
const MOVERS = [
	{ delay: 0 },
	{ delay: -1.4 },
];

/**
 * The three faint pixels in the back: where each is and how big (in percent of the loader), and
 * when it breathes, so they do not do it together. One is a little above on the left, one on the
 * right and one a little below on the right.
 */
const BACK = [
	{ left: -6, top: 0, size: 26, delay: 0 },
	{ left: 84, top: 34, size: 22, delay: -1.2 },
	{ left: 68, top: 80, size: 18, delay: -2.4 },
];

/**
 * A loader made of white pixels with notched corners, each made of smaller cells in tones of gray
 * so it looks pixelated: two that go round a square in four eased
 * beats, like a metronome counting a 4/4 bar, resting on each corner, always on opposite corners;
 * each grows a little on beats one and two and shrinks on three and four. Behind them, three faint
 * pixels breathe slowly. It sits in the middle of the space it is given, three fifths of its width.
 * It is decoration, so it is hidden from screen readers; whoever shows it says what is loading. For
 * users who asked for less motion the pixels stay still.
 */
@Component({
	selector: 'app-pixel-loader',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { class: 'grid place-items-center', 'aria-hidden': 'true' },
	template: `
		<div class="relative aspect-square w-3/5">
			@for (pixel of back; track $index) {
				<div
					class="absolute bg-white bg-size-[100%_100%] opacity-15 animate-pixel-glimmer motion-reduce:[animation-play-state:paused]"
					[class]="notched"
					[style.background-image]="texture"
					[style.left.%]="pixel.left"
					[style.top.%]="pixel.top"
					[style.width.%]="pixel.size"
					[style.height.%]="pixel.size"
					[style.animation-delay.s]="pixel.delay"
				></div>
			}

			<!-- The glow is on the group of the two, since the notched shape of each pixel would cut its own off. -->
			<div class="absolute inset-0 drop-shadow-[0_0_4px_rgb(255_255_255/0.45)]">
				@for (pixel of movers; track $index) {
					<div
						class="absolute top-[15%] left-[15%] size-[35%] bg-white bg-size-[100%_100%] animate-pixel-beat motion-reduce:[animation-play-state:paused]"
						[class]="notched"
						[style.background-image]="texture"
						[style.animation-delay.s]="pixel.delay"
					></div>
				}
			</div>
		</div>
	`,
})
export class PixelLoaderComponent {
	/**
	 * The class that gives a pixel its notched corners.
	 */
	protected readonly notched = NOTCHED;

	/**
	 * The texture of the pixels: smaller cells in tones of gray.
	 */
	protected readonly texture = TEXTURE;

	/**
	 * The two pixels going round the square.
	 */
	protected readonly movers = MOVERS;

	/**
	 * The faint pixels in the back.
	 */
	protected readonly back = BACK;
}
