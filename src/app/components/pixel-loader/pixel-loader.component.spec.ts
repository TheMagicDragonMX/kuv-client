import { TestBed } from '@angular/core/testing';
import { PixelLoaderComponent } from './pixel-loader.component';

/**
 * Creates a loader.
 */
function createLoader (): HTMLElement {
	const fixture = TestBed.createComponent(PixelLoaderComponent);
	fixture.detectChanges();

	return fixture.nativeElement as HTMLElement;
}

describe('PixelLoaderComponent', () => {
	it('sits in the middle of its space, hidden from screen readers', () => {
		const element = createLoader();

		expect(element.getAttribute('aria-hidden')).toBe('true');
		expect(element.classList.contains('place-items-center')).toBe(true);
		expect(element.firstElementChild?.classList.contains('w-3/5')).toBe(true);
	});

	it('has two white pixels going round a square in beats, always on opposite corners', () => {
		const movers = [ ...createLoader().querySelectorAll<HTMLElement>('.animate-pixel-beat') ];

		expect(movers).toHaveLength(2);
		expect(movers.every((pixel) => pixel.classList.contains('bg-white'))).toBe(true);
		expect(movers.map((pixel) => pixel.style.animationDelay)).toEqual([ '0s', '-1.4s' ]);
	});

	it('has three faint pixels in the back, behind the two that move', () => {
		const element = createLoader();
		const back = [ ...element.querySelectorAll<HTMLElement>('.animate-pixel-glimmer') ];
		const group = element.firstElementChild as HTMLElement;

		expect(back).toHaveLength(3);
		expect(back.every((pixel) => pixel.classList.contains('opacity-15'))).toBe(true);
		expect([ ...group.children ].indexOf(back[2])).toBeLessThan([ ...group.children ].indexOf(element.querySelector('.animate-pixel-beat')!.parentElement!));
	});

	it('fills every pixel with smaller cells in tones of gray, stretched over it', () => {
		for (const pixel of createLoader().querySelectorAll<HTMLElement>('.animate-pixel-beat, .animate-pixel-glimmer')) {
			expect(pixel.style.backgroundImage).toContain('data:image/svg+xml');
			expect(decodeURIComponent(pixel.style.backgroundImage)).toContain('#9ba5b2');
			expect(pixel.classList.contains('bg-size-[100%_100%]')).toBe(true);
		}
	});

	it('keeps the pixels still for users who asked for less motion', () => {
		for (const pixel of createLoader().querySelectorAll('.animate-pixel-beat, .animate-pixel-glimmer'))
			expect(pixel.classList.contains('motion-reduce:[animation-play-state:paused]')).toBe(true);
	});
});
