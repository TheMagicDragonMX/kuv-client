import { TestBed } from '@angular/core/testing';
import { PixelBurstComponent } from './pixel-burst.component';

/**
 * Creates a burst, played this many times.
 */
function createBurst (play: number) {
	const fixture = TestBed.createComponent(PixelBurstComponent);
	fixture.componentRef.setInput('play', play);
	fixture.detectChanges();

	return { fixture, element: fixture.nativeElement as HTMLElement };
}

describe('PixelBurstComponent', () => {
	it('shows nothing before it plays', () => {
		const { element } = createBurst(0);

		expect(element.querySelectorAll('span')).toHaveLength(0);
	});

	it('flies ten pixels out, each to its own place, hidden from screen readers and letting the pointer through', () => {
		const { element } = createBurst(1);
		const pixels = [ ...element.querySelectorAll<HTMLElement>('span') ];

		expect(pixels).toHaveLength(10);
		expect(pixels.every((pixel) => pixel.classList.contains('animate-pixel-burst'))).toBe(true);
		expect(pixels.every((pixel) => '' !== pixel.style.getPropertyValue('--burst-x') && '' !== pixel.style.getPropertyValue('--burst-y'))).toBe(true);
		expect(element.getAttribute('aria-hidden')).toBe('true');
		expect(element.classList.contains('pointer-events-none')).toBe(true);
		expect(element.classList.contains('motion-reduce:hidden')).toBe(true);
	});

	it('throws its pixels to new random places each time it plays', () => {
		const random = vi.spyOn(Math, 'random').mockReturnValue(0.1);
		const { fixture, element } = createBurst(1);
		const places = (): string => [ ...element.querySelectorAll<HTMLElement>('span') ].map((pixel) => `${pixel.style.getPropertyValue('--burst-x')} ${pixel.style.getPropertyValue('--burst-y')}`).join();
		const first = places();

		random.mockReturnValue(0.7);
		fixture.componentRef.setInput('play', 2);
		fixture.detectChanges();

		expect(places()).not.toBe(first);
		random.mockRestore();
	});

	it('makes its pixels again each time it plays, so the animation starts over', () => {
		const { fixture, element } = createBurst(1);
		const first = element.querySelector('span');

		fixture.componentRef.setInput('play', 2);
		fixture.detectChanges();

		expect(element.querySelectorAll('span')).toHaveLength(10);
		expect(element.querySelector('span')).not.toBe(first);
	});
});
