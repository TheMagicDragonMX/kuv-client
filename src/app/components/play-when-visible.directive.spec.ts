import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PlayWhenVisibleDirective } from './play-when-visible.directive';

/**
 * A page with one video that plays only while it is on screen.
 */
@Component({
	standalone: true,
	imports: [ PlayWhenVisibleDirective ],
	template: `<video [appPlayWhenVisible]="source()" loop muted playsinline></video>`,
})
class HostPage {
	/**
	 * The address of the video.
	 */
	readonly source = signal('clip.mp4');
}

describe('PlayWhenVisibleDirective', () => {
	/**
	 * What the fake observer tells the directive, as the browser would when the video scrolls.
	 */
	let report: (visible: boolean) => void;

	beforeEach(() => {
		vi.stubGlobal('IntersectionObserver', class {
			constructor (callback: (entries: { isIntersecting: boolean }[]) => void) {
				report = (visible) => callback([ { isIntersecting: visible } ]);
			}

			observe (): void {
				/**
				 * The test reports by hand.
				 */
			}

			disconnect (): void {
				/**
				 * Nothing to stop.
				 */
			}
		});
	});

	afterEach(() => vi.unstubAllGlobals());

	it('loads nothing until the video is on screen, then loads it whole and plays it', async () => {
		const fixture = TestBed.createComponent(HostPage);
		fixture.detectChanges();
		await fixture.whenStable();

		const video = fixture.nativeElement.querySelector('video') as HTMLVideoElement;
		const play = vi.spyOn(video, 'play').mockResolvedValue();

		expect(video.hasAttribute('src')).toBe(false);
		expect(video.getAttribute('preload')).toBe('none');
		expect(video.hasAttribute('autoplay')).toBe(false);

		report(true);
		expect(video.getAttribute('src')).toBe('clip.mp4');
		expect(video.preload).toBe('auto');
		expect(play).toHaveBeenCalledTimes(1);
	});

	it('pauses the video when it leaves the screen, keeping it loaded, and plays it again when it comes back', async () => {
		const fixture = TestBed.createComponent(HostPage);
		fixture.detectChanges();
		await fixture.whenStable();

		const video = fixture.nativeElement.querySelector('video') as HTMLVideoElement;
		const play = vi.spyOn(video, 'play').mockResolvedValue();
		const pause = vi.spyOn(video, 'pause').mockImplementation(() => undefined);

		report(true);
		report(false);
		expect(pause).toHaveBeenCalledTimes(1);
		expect(video.getAttribute('src')).toBe('clip.mp4');

		report(true);
		expect(play).toHaveBeenCalledTimes(2);
	});

	it('takes a new address once it is loaded, but not before it is seen', async () => {
		const fixture = TestBed.createComponent(HostPage);
		fixture.detectChanges();
		await fixture.whenStable();

		const video = fixture.nativeElement.querySelector('video') as HTMLVideoElement;
		vi.spyOn(video, 'play').mockResolvedValue();

		fixture.componentInstance.source.set('other.mp4');
		fixture.detectChanges();
		await fixture.whenStable();
		expect(video.hasAttribute('src')).toBe(false);

		report(true);
		expect(video.getAttribute('src')).toBe('other.mp4');

		fixture.componentInstance.source.set('other.mp4?v=2');
		fixture.detectChanges();
		await fixture.whenStable();
		expect(video.getAttribute('src')).toBe('other.mp4?v=2');
	});
});
