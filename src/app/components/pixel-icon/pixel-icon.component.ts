import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PIXEL_ICONS, PixelIconName } from './pixel-icons';

/**
 * A pixel icon of the game-like screens, in the color of the text, as big as the box it is given
 * (give it a size with CSS). It is decoration, so it is hidden from screen readers; the button or
 * text around it says what it is.
 */
@Component({
	selector: 'app-pixel-icon',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { class: 'inline-block shrink-0', 'aria-hidden': 'true' },
	template: `<svg [attr.viewBox]="icon().box" class="block size-full" fill="currentColor" shape-rendering="crispEdges"><path [attr.d]="icon().path" /></svg>`,
})
export class PixelIconComponent {
	/**
	 * The name of the icon.
	 */
	readonly name = input.required<PixelIconName>();

	/**
	 * The grid and the squares of the icon.
	 */
	protected readonly icon = computed(() => PIXEL_ICONS[this.name()]);
}
