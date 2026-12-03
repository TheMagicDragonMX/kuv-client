import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, ElementRef, afterNextRender, effect, inject, input, signal } from '@angular/core';

/**
 * Part of the video that has to be on screen for it to load and play.
 */
const VISIBLE_SHARE = 0.25;

/**
 * The query parameter that carries the access token in the address of a video. The session renews
 * the token now and then, which changes the address but not the video.
 */
const TOKEN_PARAM = 'access_token';

/**
 * What tells one video from another: its address without the access token, or null when there is
 * no address. Two addresses that only differ in their token give the same key, so a renewed token
 * neither reloads a video nor makes a page think its video is loading again.
 */
export function videoKey (address: string | null | undefined): string | null {
	if (!address)
		return null;

	const url = new URL(address, 'http://video.invalid');
	url.searchParams.delete(TOKEN_PARAM);

	/**
	 * Built by hand, since some URL implementations keep a lone `?` once the last parameter is gone.
	 */
	const query = url.searchParams.toString();

	return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`;
}

/**
 * Loads a muted, looping video only once it comes on screen, and plays it only while someone can
 * see it: while it is on screen, the page is not hidden (another tab, a minimized window) and the
 * page did not turn it off (`active`). Otherwise it is paused, so nothing is decoded for nobody.
 *
 * The address goes in the directive (`[appPlayWhenVisible]="url"`), not in `src`: the video gets
 * it the first time it is on screen and active, and from then on it loads whole, so it plays
 * without waiting. A list of cards with a video each would otherwise download and decode every one
 * of them at once, also the ones nobody sees (further down, or further along a row that scrolls
 * sideways). Once loaded it keeps what it has; when it stops being seen it only pauses. A new
 * address is taken the next time it is seen, unless only its access token changed: that is still
 * the same video, so the one already loaded keeps playing instead of starting over.
 *
 * It replaces the `autoplay` attribute; the video should have `muted` and `loop`. Without
 * IntersectionObserver it counts as always on screen, as `autoplay` would.
 */
@Directive({
	selector: 'video[appPlayWhenVisible]',
	standalone: true,
	host: { preload: 'none' },
})
export class PlayWhenVisibleDirective {
	/**
	 * The address of the video, given to it the first time it is seen.
	 */
	readonly source = input.required<string>({ alias: 'appPlayWhenVisible' });

	/**
	 * False when the page does not want the video playing even if it is on screen: for example
	 * while something covers it. It is not loaded until it is true.
	 */
	readonly active = input(true);

	/**
	 * True while enough of the video is on screen.
	 */
	private readonly onScreen = signal(false);

	/**
	 * True while the page can be seen: not in a background tab or a minimized window.
	 */
	private readonly pageVisible = signal(true);

	/**
	 * The video element.
	 */
	private readonly video = inject<ElementRef<HTMLVideoElement>>(ElementRef).nativeElement;

	/**
	 * Loads and plays the video, or pauses it, whenever whether it can be seen changes, and watches
	 * the screen and the page once it is on the page, until it goes away.
	 */
	constructor () {
		const document = inject(DOCUMENT);
		const destroyRef = inject(DestroyRef);

		effect(() => this.update());

		afterNextRender(() => {

			/**
			 * Browsers only let a video play by itself when it is muted, and the attribute alone is
			 * not always enough once Angular created the element.
			 */
			this.video.muted = true;

			const visibility = (): void => this.pageVisible.set('hidden' !== document.visibilityState);

			visibility();
			document.addEventListener('visibilitychange', visibility);
			destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', visibility));

			if ('undefined' === typeof IntersectionObserver) {
				this.onScreen.set(true);
				return;
			}

			const observer = new IntersectionObserver(([ entry ]) => this.onScreen.set(entry?.isIntersecting ?? false), { threshold: VISIBLE_SHARE });

			observer.observe(this.video);
			destroyRef.onDestroy(() => observer.disconnect());
		});
	}

	/**
	 * Gives the video its address when it is wanted and does not have that video yet (letting it
	 * load whole), then plays it while it can be seen and pauses it otherwise.
	 */
	private update (): void {
		const source = this.source();
		const wanted = this.active() && this.onScreen();

		if (wanted && videoKey(this.video.getAttribute('src')) !== videoKey(source)) {
			this.video.preload = 'auto';
			this.video.src = source;
		}

		if (wanted && this.pageVisible() && this.video.hasAttribute('src'))
			this.video.play()?.catch(() => undefined);

		else
			this.video.pause();
	}
}
