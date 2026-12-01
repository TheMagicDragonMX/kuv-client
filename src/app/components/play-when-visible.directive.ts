import { DestroyRef, Directive, ElementRef, afterNextRender, effect, inject, input, signal } from '@angular/core';

/**
 * Part of the video that has to be on screen for it to load and play.
 */
const VISIBLE_SHARE = 0.25;

/**
 * Loads a muted, looping video only once it comes on screen, and plays it only while it is there.
 * The address goes in the directive (`[appPlayWhenVisible]="url"`), not in `src`: the video gets
 * it the first time it is seen, and from then on it loads whole, so it plays without waiting. A
 * list of cards with a video each would otherwise download and decode every one of them at once,
 * also the ones nobody sees (the ones further down, or further along a row that scrolls sideways).
 * Once loaded it keeps its address; when it scrolls away it only pauses. It replaces the
 * `autoplay` attribute; the video should have `muted` and `loop`. Without IntersectionObserver it
 * loads and plays at once, as `autoplay` would.
 */
@Directive({
	selector: 'video[appPlayWhenVisible]',
	standalone: true,
	host: { preload: 'none' },
})
export class PlayWhenVisibleDirective {
	/**
	 * The address of the video, given to it the first time it is on screen.
	 */
	readonly source = input.required<string>({ alias: 'appPlayWhenVisible' });

	/**
	 * True once the video has been on screen, so it has its address.
	 */
	private readonly seen = signal(false);

	/**
	 * The video element.
	 */
	private readonly video = inject<ElementRef<HTMLVideoElement>>(ElementRef).nativeElement;

	/**
	 * Gives the video its address once it has been seen (and a new one when it changes), and
	 * watches it once it is on the page, until it goes away.
	 */
	constructor () {
		const destroyRef = inject(DestroyRef);

		effect(() => {
			const source = this.source();

			if (this.seen() && this.video.getAttribute('src') !== source)
				this.video.src = source;
		});

		afterNextRender(() => {

			/**
			 * Browsers only let a video play by itself when it is muted, and the attribute alone is
			 * not always enough once Angular created the element.
			 */
			this.video.muted = true;

			if ('undefined' === typeof IntersectionObserver) {
				this.show();
				return;
			}

			const observer = new IntersectionObserver(([ entry ]) => {
				if (entry?.isIntersecting)
					this.show();

				else
					this.video.pause();
			}, { threshold: VISIBLE_SHARE });

			observer.observe(this.video);
			destroyRef.onDestroy(() => observer.disconnect());
		});
	}

	/**
	 * The video is on screen: gives it its address the first time, letting it load whole, and
	 * plays it.
	 */
	private show (): void {
		if (!this.seen()) {
			this.video.preload = 'auto';
			this.video.src = this.source();
			this.seen.set(true);
		}

		this.video.play()?.catch(() => undefined);
	}
}
