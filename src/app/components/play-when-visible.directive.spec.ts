import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PlayWhenVisibleDirective, videoKey } from './play-when-visible.directive';

/**
 * A page with one video that plays only while it is on screen.
 */
@Component({
	standalone: true,
	imports: [ PlayWhenVisibleDirective ],
	template: `<video [appPlayWhenVisible]="source()" [active]="active()" loop muted playsinline></video>`,
})
class HostPage {
	/**
	 * The address of the video.
	 */
	readonly source = signal('clip.mp4');

	/**
	 * Whether the page wants the video playing.
	 */
	readonly active = signal(true);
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

	/**
	 * The page, rendered, with its video and spies on playing and pausing it.
	 */
	async function createPage () {
		const fixture = TestBed.createComponent(HostPage);
		fixture.detectChanges();
		await fixture.whenStable();

		const video = fixture.nativeElement.querySelector('video') as HTMLVideoElement;
		const play = vi.spyOn(video, 'play').mockResolvedValue();
		const pause = vi.spyOn(video, 'pause').mockImplementation(() => undefined);

		/**
		 * Tells the directive whether the video is on screen, and lets it react.
		 */
		const show = async (visible: boolean): Promise<void> => {
			report(visible);
			await fixture.whenStable();
		};

		return { fixture, video, play, pause, show };
	}

	it('loads nothing until the video is on screen, then loads it whole and plays it', async () => {
		const { video, play, show } = await createPage();

		expect(video.hasAttribute('src')).toBe(false);
		expect(video.getAttribute('preload')).toBe('none');
		expect(video.hasAttribute('autoplay')).toBe(false);

		await show(true);
		expect(video.getAttribute('src')).toBe('clip.mp4');
		expect(video.preload).toBe('auto');
		expect(play).toHaveBeenCalled();
	});

	it('pauses the video when it leaves the screen, keeping it loaded, and plays it again when it comes back', async () => {
		const { video, play, pause, show } = await createPage();

		await show(true);
		play.mockClear();
		await show(false);
		expect(pause).toHaveBeenCalled();
		expect(play).not.toHaveBeenCalled();
		expect(video.getAttribute('src')).toBe('clip.mp4');

		await show(true);
		expect(play).toHaveBeenCalled();
	});

	it('pauses the video while the page is hidden, and plays it again when it is back', async () => {
		const { fixture, play, pause, show } = await createPage();
		let state: DocumentVisibilityState = 'visible';
		vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => state);

		await show(true);
		play.mockClear();

		state = 'hidden';
		document.dispatchEvent(new Event('visibilitychange'));
		await fixture.whenStable();
		expect(pause).toHaveBeenCalled();
		expect(play).not.toHaveBeenCalled();

		state = 'visible';
		document.dispatchEvent(new Event('visibilitychange'));
		await fixture.whenStable();
		expect(play).toHaveBeenCalled();
	});

	it('neither loads nor plays the video while the page turns it off, even on screen', async () => {
		const { fixture, video, play, pause, show } = await createPage();

		fixture.componentInstance.active.set(false);
		await show(true);
		expect(video.hasAttribute('src')).toBe(false);
		expect(play).not.toHaveBeenCalled();

		fixture.componentInstance.active.set(true);
		await fixture.whenStable();
		expect(video.getAttribute('src')).toBe('clip.mp4');
		expect(play).toHaveBeenCalled();

		play.mockClear();
		fixture.componentInstance.active.set(false);
		await fixture.whenStable();
		expect(pause).toHaveBeenCalled();
		expect(play).not.toHaveBeenCalled();
	});

	it('takes a new address the next time it is seen, but loads nothing before', async () => {
		const { fixture, video, show } = await createPage();

		fixture.componentInstance.source.set('other.mp4');
		await fixture.whenStable();
		expect(video.hasAttribute('src')).toBe(false);

		await show(true);
		expect(video.getAttribute('src')).toBe('other.mp4');

		fixture.componentInstance.source.set('other.mp4?v=2');
		await fixture.whenStable();
		expect(video.getAttribute('src')).toBe('other.mp4?v=2');
	});

	it('keeps playing the video it has when only the access token of its address changes', async () => {
		const { fixture, video, show } = await createPage();

		fixture.componentInstance.source.set('clip.mp4?theme=dark&access_token=old');
		await show(true);
		expect(video.getAttribute('src')).toBe('clip.mp4?theme=dark&access_token=old');

		fixture.componentInstance.source.set('clip.mp4?theme=dark&access_token=new');
		await fixture.whenStable();
		expect(video.getAttribute('src')).toBe('clip.mp4?theme=dark&access_token=old');

		fixture.componentInstance.source.set('clip.mp4?theme=light&access_token=new');
		await fixture.whenStable();
		expect(video.getAttribute('src')).toBe('clip.mp4?theme=light&access_token=new');
	});

	it('tells videos apart by their address without the access token', () => {
		expect(videoKey('https://api.test/creations/1/video?theme=dark&access_token=a')).toBe(videoKey('https://api.test/creations/1/video?theme=dark&access_token=b'));
		expect(videoKey('https://api.test/creations/1/video?theme=dark')).not.toBe(videoKey('https://api.test/creations/1/video?theme=light'));
		expect(videoKey(null)).toBeNull();
	});
});
