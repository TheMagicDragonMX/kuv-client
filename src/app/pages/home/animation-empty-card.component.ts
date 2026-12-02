import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ART_SIDE } from './home-data';

/**
 * Number of LEDs in the picture of the empty card.
 */
const LED_COUNT = ART_SIDE * ART_SIDE;

/**
 * The card a row shows in place of its animations when it has none: the same size and look as an
 * animation card, with every LED of its picture off, and over its bottom, on a shadow, a few words
 * saying why there is nothing (the row can say how the animations get there). While the animations are still being fetched the row shows skeleton
 * cards instead.
 */
@Component({
	selector: 'app-animation-empty-card',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { class: 'block w-60 sm:w-64' },
	template: `
		<article class="pixel-frame relative aspect-4/5 overflow-hidden bg-led-panel [--frame-color:rgba(159,176,196,0.14)] [--frame-size:3px]">
			<div class="grid grid-cols-8 gap-1.25 p-4" aria-hidden="true">
				@for (led of leds; track $index) {
					<div class="aspect-square rounded-full bg-led-off"></div>
				}
			</div>
			<div class="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-linear-to-t from-black/90 via-black/60 to-transparent px-4 pt-12 pb-3">
				<h3 class="text-base font-extrabold text-white">Aún no hay animaciones</h3>
				<p class="text-sm text-slate-300">{{ hint() ?? 'Cuando haya, aparecerán aquí.' }}</p>
			</div>
		</article>
	`,
})
export class AnimationEmptyCardComponent {
	/**
	 * What the card says below "there are none", or null for the usual words.
	 */
	readonly hint = input<string | null>(null);

	/**
	 * One entry for each LED of the picture, to draw them with a loop.
	 */
	protected readonly leds = Array.from({ length: LED_COUNT });
}
