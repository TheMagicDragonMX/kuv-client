import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Milliseconds between two steps of the appearance of the skeleton cards, so they show one after
 * the other.
 */
export const SKELETON_STEP_MS = 90;

/**
 * A card a row shows while its animations are being fetched: shaped like an animation card (a
 * square where the cube goes and two lines where its name and author go), blinking softly. It appears a moment after the cards before
 * it (its `step` says how long), and its blink starts that much later too, so the light runs along
 * the row. It is decoration: the row says in words that it is loading.
 */
@Component({
	selector: 'app-animation-skeleton-card',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'block w-60 animate-skeleton-in motion-reduce:animate-none sm:w-64',
		'aria-hidden': 'true',
		'[style.animation-delay.ms]': 'delay()',
	},
	template: `
		<!-- The blink is on the card and the appearance on the host, so the two animations of the opacity do not override each other. -->
		<div class="flex animate-skeleton-blink flex-col gap-2 motion-reduce:animate-none" [style.animation-delay.ms]="delay()">
			<div class="aspect-square bg-slate-400/15"></div>
			<div class="mx-1 h-4 w-3/4 bg-slate-400/15"></div>
			<div class="mx-1 h-4 w-1/2 bg-slate-400/15"></div>
		</div>
	`,
})
export class AnimationSkeletonCardComponent {
	/**
	 * When the card appears, counted in steps from the first card of its row.
	 */
	readonly step = input(0);

	/**
	 * Milliseconds the card waits before appearing and blinking.
	 */
	protected readonly delay = computed(() => this.step() * SKELETON_STEP_MS);
}
