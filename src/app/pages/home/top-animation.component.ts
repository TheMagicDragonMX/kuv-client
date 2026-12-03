import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { PixelBurstComponent } from '../../components/pixel-burst/pixel-burst.component';
import { PixelLoaderComponent } from '../../components/pixel-loader/pixel-loader.component';
import { PlayWhenVisibleDirective, videoKey } from '../../components/play-when-visible.directive';
import { HEART, LED_CLASS, LED_OFF } from './animation-card.component';
import { ART_SIDE, CommunityAnimation, Dot, artOf, formatLikes } from './home-data';

/**
 * Milliseconds between the LEDs of two neighbouring diagonals in the wave that runs over the
 * drawing of an animation that has no video.
 */
const WAVE_STEP_MS = 90;

/**
 * The top animation of the home page: the most important one, shown above the categories, on the
 * stage of the page (the color its video was recorded over). On the left, the animation playing,
 * big and square, with no frame, so the cube seems to float on the stage (its video while it is on
 * screen; without one, its drawing in LEDs with a wave of light over it). Over its top, in the
 * middle, floats what goes inside the element (the page puts the mascot there). On the right, the
 * name of the animation, its author, its description, and side by side a button to see it and a
 * like button, which shows its likes and likes it or takes the like back. Pressing the card sees
 * it too.
 *
 * While the animation is being fetched the card and the text are blinking skeletons, like the
 * cards of the rows. When there is no top animation nothing is shown.
 */
@Component({
	selector: 'app-top-animation',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [ AvatarComponent, PixelBurstComponent, PixelLoaderComponent, PlayWhenVisibleDirective ],
	host: { class: 'block' },
	template: `
		<section class="grid items-center gap-6 md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] md:gap-10 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]" aria-labelledby="top-animation-title" [attr.aria-busy]="loading()">
			@if (loading()) {
				<!-- The appearance is on the wrapper and the blink on the card, so the two animations of the opacity do not override each other. -->
				<div class="animate-skeleton-in motion-reduce:animate-none" aria-hidden="true">
					<div class="aspect-square w-full animate-skeleton-blink bg-slate-400/15 motion-reduce:animate-none"></div>
				</div>
			} @else if (animation()) {
				<!-- No frame and no background of its own: the video's background is the stage's color, so only the cube shows. The glow that follows the mouse stays off it, since it would show through the blended video. Pressing the card opens the animation, but the button on the right is what the keyboard and screen readers use to open it: what the card shows is decoration. -->
				<div
					class="group/top relative aspect-square w-full cursor-pointer overflow-hidden"
					data-no-glow
					(click)="viewed.emit()"
				>
					<div class="contents" aria-hidden="true">
						@if (source(); as video) {
							<!-- Blended into the stage, so its background takes the light from the top of the stage and only the cube shows: the lighter of the two in the dark theme, the darker in the light one. -->
							<video [appPlayWhenVisible]="video" class="block size-full object-cover mix-blend-lighten [.light_&]:mix-blend-darken" loop muted playsinline (loadeddata)="videoReady.set(true)" (error)="videoFailed.set(true)"></video>

							<!-- Pixels moving around until the first frame of the video is ready; then they fade out and stop. -->
							<app-pixel-loader
								class="absolute inset-0 transition-[opacity,visibility] duration-300 ease-out motion-reduce:transition-none"
								[class]="videoReady() ? 'invisible opacity-0 [&_*]:[animation-play-state:paused]' : 'visible opacity-100'"
							/>
						} @else {
							<div class="grid size-full grid-cols-8 content-center gap-2 p-6 sm:gap-3 sm:p-8">
								@for (dot of dots(); track $index) {
									<div class="aspect-square rounded-full motion-safe:animate-led-wave" [class]="classOf(dot)" [style.animation-delay.ms]="waveDelay($index)"></div>
								}
							</div>
						}
					</div>

					<!-- What goes inside the element (the mascot, praising the animation) floats over the top of the video, in the middle. It lets the pointer through, so pressing it opens the animation too. -->
					<div class="pointer-events-none absolute inset-x-3 top-8 flex justify-center">
						<ng-content />
					</div>
				</div>
			}

			<div class="flex min-w-0 flex-col gap-6">
				@if (loading()) {
					<div class="flex animate-skeleton-in flex-col gap-4 motion-reduce:animate-none" role="status">
						<span class="sr-only">Cargando la animación destacada…</span>
						@for (width of skeletonLines; track $index) {
							<div class="animate-skeleton-blink bg-slate-400/25 motion-reduce:animate-none" [class]="width" [style.animation-delay.ms]="$index * 90" aria-hidden="true"></div>
						}
					</div>
				} @else if (animation(); as top) {
					<div class="flex min-w-0 flex-col items-start gap-4">
						<p class="font-display text-base font-semibold tracking-wide text-accent uppercase">Animación destacada</p>
						<h2 id="top-animation-title" class="pixel-outline font-display text-[clamp(1.8rem,5vw,2.6rem)] leading-tight font-bold [overflow-wrap:anywhere] [--outline-color:var(--login-outline)] [--outline-extra:2px_3px_0_var(--login-outline)]">{{ top.title }}</h2>
						<span class="flex min-w-0 items-center gap-2.5 font-bold">
							<app-avatar class="size-9 text-sm" [name]="top.author" [photo]="top.authorPhoto ?? null" />
							<span class="truncate"><span class="font-normal opacity-75">por</span> {{ top.author }}</span>
						</span>
						<p class="line-clamp-5 max-w-prose leading-relaxed whitespace-pre-line" [class.opacity-85]="!!top.description" [class.italic]="!top.description" [class.opacity-60]="!top.description">{{ top.description || 'Su autor no escribió una descripción.' }}</p>
						<!-- The actions, side by side and as tall as each other: quiet buttons (pixel-quiet), so they do not compete with the animation; the like button turns the color of the likes while the user likes it. -->
						<div class="mt-1 flex w-full items-stretch gap-3 sm:w-auto">
							<button type="button" class="pixel-frame pixel-quiet inline-flex h-9 flex-1 items-center justify-center gap-2 px-3.5 font-display text-base font-bold sm:flex-none" (click)="viewed.emit()">
								<svg viewBox="0 0 5 7" class="h-3.5 w-2.5" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 0h1v7H0z M1 1h1v5H1z M2 2h1v3H2z M3 3h1v1H3z" /></svg>
								Ver animación<span class="sr-only">: {{ top.title }}</span>
							</button>
							<button
								type="button"
								class="pixel-frame pixel-quiet inline-flex h-9 min-w-9 motion-reduce:animate-none items-center justify-center gap-1.5 px-2.5 font-display text-base font-bold [--quiet-tint:var(--like)]"
								[attr.aria-pressed]="liked()"
								[class.animate-like-bounce-a]="1 === presses() % 2"
								[class.animate-like-bounce-b]="0 < presses() && 0 === presses() % 2"
								[attr.aria-label]="'Me gusta: ' + top.title + ', ' + likes()"
								[title]="liked() ? 'Te gusta' : 'Me gusta'"
								(click)="like()"
							>
								<!-- The heart, with the pixels that burst out from behind it when the user likes the animation. -->
								<span class="relative isolate inline-grid">
									<svg viewBox="0 0 7 6" class="h-3.5 w-4" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path [attr.d]="heart" /></svg>
									<app-pixel-burst [play]="bursts()" />
								</span>
								{{ likes() }}
							</button>
						</div>
					</div>
				}
			</div>
		</section>
	`,
})
export class TopAnimationComponent {
	/**
	 * The top animation, or null when there is none (or while it is being fetched).
	 */
	readonly animation = input<CommunityAnimation | null>(null);

	/**
	 * True while the top animation is being fetched, so skeletons are shown in its place.
	 */
	readonly loading = input(false);

	/**
	 * The user asked to see the top animation.
	 */
	readonly viewed = output<void>();

	/**
	 * True when the user likes the top animation.
	 */
	readonly liked = input(false);

	/**
	 * The user pressed the like button.
	 */
	readonly toggled = output<void>();

	/**
	 * The heart of the like button, drawn in pixels.
	 */
	protected readonly heart = HEART;

	/**
	 * How many times the user liked the top animation here, for the burst of pixels behind the
	 * heart: each like plays it.
	 */
	protected readonly bursts = signal(0);

	/**
	 * How many times the like button was pressed, liking or not: each press bounces it, switching
	 * between the two copies of the bounce so it plays again.
	 */
	protected readonly presses = signal(0);

	/**
	 * The likes as written on the button, counting the user's own.
	 */
	protected readonly likes = computed(() => formatLikes((this.animation()?.likes ?? 0) + (this.liked() ? 1 : 0)));

	/**
	 * Widths of the skeleton lines that stand for the text while it loads: the label, the name, the
	 * author and the description.
	 */
	protected readonly skeletonLines = [ 'h-5 w-40', 'h-9 w-4/5', 'h-5 w-48', 'h-5 w-full', 'h-5 w-11/12', 'h-5 w-2/3' ];

	/**
	 * The video of the animation, told apart without the access token of its address (see
	 * `videoKey`). It is a signal of its own, so what depends on it only changes when the video does,
	 * not every time the animation is given again, or with a renewed token.
	 */
	private readonly videoId = computed(() => videoKey(this.animation()?.video));

	/**
	 * True once the video has its first frame, so the loader goes away. It starts over with another
	 * video, but not when only the access token in its address is renewed: the video keeps playing
	 * then, and nothing would load to take the loader away again.
	 */
	protected readonly videoReady = linkedSignal({ source: this.videoId, computation: () => false });

	/**
	 * True when the video could not be loaded, so the drawing is shown instead. It starts over with
	 * another video, but not when only the access token in its address is renewed.
	 */
	protected readonly videoFailed = linkedSignal({ source: this.videoId, computation: () => false });

	/**
	 * The address of the video the card plays, or null to show the drawing.
	 */
	protected readonly source = computed(() => this.videoFailed() ? null : this.animation()?.video ?? null);

	/**
	 * The LEDs of the drawing of the animation.
	 */
	protected readonly dots = computed(() => {
		const top = this.animation();

		return top ? artOf(top.art) : [];
	});

	/**
	 * The user pressed the like button: likes the animation, or takes the like back. Either way the
	 * button bounces; liking it also bursts pixels out from behind the heart.
	 */
	protected like (): void {
		if (!this.liked())
			this.bursts.update((count) => count + 1);

		this.presses.update((count) => count + 1);

		this.toggled.emit();
	}

	/**
	 * The classes of an LED of the drawing: its color and glow, or off.
	 */
	protected classOf (dot: Dot): string {
		return dot ? LED_CLASS[dot] : LED_OFF;
	}

	/**
	 * How long the LED at a position waits before its wave starts, so the light runs from the top
	 * left corner to the bottom right.
	 */
	protected waveDelay (index: number): number {
		return (index % ART_SIDE + Math.floor(index / ART_SIDE)) * WAVE_STEP_MS;
	}
}
