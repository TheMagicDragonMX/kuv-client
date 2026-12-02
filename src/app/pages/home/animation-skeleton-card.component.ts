import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Milliseconds between the appearance of two neighbouring skeleton cards, so they show one after
 * the other.
 */
export const SKELETON_STEP_MS = 90;

/**
 * A card a row shows while its animations are being fetched: the same size, frame and color as an
 * animation card, with nothing inside, blinking softly. It appears a moment after the card before
 * it (its `index` says how long), and its blink starts that much later too, so the light runs along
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
		<div class="pixel-frame aspect-4/5 animate-skeleton-blink bg-led-panel [--frame-color:var(--login-card-line)] [--frame-size:3px] motion-reduce:animate-none" [style.animation-delay.ms]="delay()"></div>
	`,
})
export class AnimationSkeletonCardComponent {
	/**
	 * Position of the card in its row, which says how long it waits before appearing.
	 */
	readonly index = input(0);

	/**
	 * Milliseconds the card waits before appearing and blinking.
	 */
	protected readonly delay = computed(() => this.index() * SKELETON_STEP_MS);
}
