import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { PixelLoaderComponent } from '../../components/pixel-loader/pixel-loader.component';
import { PlayWhenVisibleDirective } from '../../components/play-when-visible.directive';
import { HEART, LED_CLASS, LED_OFF } from './animation-card.component';
import { ART_SIDE, CommunityAnimation, Dot, artOf, formatLikes } from './home-data';

/**
 * Milliseconds between the LEDs of two neighbouring diagonals in the wave that runs over the
 * drawing of an animation that has no video.
 */
const WAVE_STEP_MS = 90;

/**
 * The top animation of the home page: the most important one, shown above the categories. On the
 * left, a big square card with the animation playing (its video while it is on screen; without one,
 * its drawing in LEDs with a wave of light over it). On the right, what goes inside the element
 * (the page puts the mascot there), and below it the name of the animation, its author, its
 * description and a button to see it. Pressing the card sees it too, except on its like button, in
 * the bottom right corner, which shows its likes and likes it or takes the like back.
 *
 * While the animation is being fetched the card and the text are blinking skeletons, like the
 * cards of the rows. When there is no top animation only what goes inside the element is shown.
 */
@Component({
	selector: 'app-top-animation',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [ AvatarComponent, PixelLoaderComponent, PlayWhenVisibleDirective ],
	host: { class: 'block' },
	template: `
		<section class="grid items-center gap-6 md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] md:gap-10 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]" aria-labelledby="top-animation-title" [attr.aria-busy]="loading()">
			@if (loading()) {
				<!-- The appearance is on the wrapper and the blink on the card, so the two animations of the opacity do not override each other. -->
				<div class="animate-skeleton-in motion-reduce:animate-none" aria-hidden="true">
					<div class="pixel-frame aspect-square w-full animate-skeleton-blink bg-led-panel [--frame-color:var(--login-card-line)] [--frame-size:4px] motion-reduce:animate-none"></div>
				</div>
			} @else if (animation()) {
				<!-- Pressing the card opens the animation, but the button on the right is what the keyboard and screen readers use to open it: what the card shows is decoration, and only its like button is reached by them. -->
				<div
					class="group/top pixel-frame relative aspect-square w-full cursor-pointer overflow-hidden bg-led-panel transition-transform duration-150 ease-[steps(2)] [--frame-color:var(--login-card-line)] [--frame-extra:0_18px_36px_-12px_var(--login-drop)] [--frame-size:4px] hover:-translate-y-1 hover:[--frame-color:var(--accent)] motion-reduce:transition-none"
					(click)="viewed.emit()"
				>
					<div class="contents" aria-hidden="true">
						@if (source(); as video) {
							<video [appPlayWhenVisible]="video" class="block size-full object-cover" loop muted playsinline (loadeddata)="videoReady.set(true)" (error)="videoFailed.set(true)"></video>

							<!-- Pixels moving around until the first frame of the video is ready; then they fade out and stop. -->
							<app-pixel-loader
								class="absolute inset-0 bg-led-panel transition-[opacity,visibility] duration-300 ease-out motion-reduce:transition-none"
								[class]="videoReady() ? 'invisible opacity-0 [&_*]:[animation-play-state:paused]' : 'visible opacity-100'"
							/>
						} @else {
							<div class="grid size-full grid-cols-8 content-center gap-2 p-6 sm:gap-3 sm:p-8">
								@for (dot of dots(); track $index) {
									<div class="aspect-square rounded-full motion-safe:animate-led-wave" [class]="classOf(dot)" [style.animation-delay.ms]="waveDelay($index)"></div>
								}
							</div>
						}

						<span class="pixel-frame absolute top-3 left-3 inline-flex items-center gap-1.5 bg-black/60 px-2.5 py-1 font-display text-sm font-semibold text-led-yellow [--frame-color:color-mix(in_srgb,var(--color-led-yellow)_55%,transparent)] [--frame-size:2px]">
							<svg viewBox="0 0 7 7" class="size-3" fill="currentColor" shape-rendering="crispEdges"><path d="M3 0h1v2H3z M0 2h7v1H0z M1 3h5v1H1z M2 4h3v1H2z M1 5h2v1H1z M4 5h2v1H4z M0 6h2v1H0z M5 6h2v1H5z" /></svg>
							Destacada
						</span>
					</div>

					<!-- The likes, in the bottom right corner: a dark see-through box with a pixel border, which lights up pink while the user likes it. Pressing it does not open the animation. -->
					<button
						type="button"
						class="pixel-frame absolute right-3 bottom-3 inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 px-3.5 font-bold transition duration-150 ease-[steps(2)] [--frame-size:3px] hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:outline-dashed motion-reduce:transition-none motion-reduce:hover:translate-y-0"
						[class]="liked() ? 'bg-led-pink/25 text-led-pink [--frame-color:color-mix(in_srgb,var(--color-led-pink)_60%,transparent)]' : 'bg-black/55 text-white/85 [--frame-color:rgba(255,255,255,0.25)] hover:bg-black/70 hover:text-white'"
						[attr.aria-pressed]="liked()"
						[attr.aria-label]="'Me gusta: ' + animation()?.title + ', ' + likes()"
						[title]="liked() ? 'Te gusta' : 'Me gusta'"
						(click)="$event.stopPropagation(); toggled.emit()"
					>
						<svg viewBox="0 0 7 6" class="h-[15px] w-[18px]" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path [attr.d]="heart" /></svg>
						{{ likes() }}
					</button>
				</div>
			}

			<div class="flex min-w-0 flex-col gap-6">
				<ng-content />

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
						<!-- A quiet button, see-through with a faint pixel border that lights up in the accent under the pointer, so it does not compete with the animation. -->
						<button type="button" class="pixel-frame mt-1 inline-flex h-13 w-full cursor-pointer items-center justify-center gap-3 bg-slate-400/10 px-7 font-display text-[1.2rem] font-bold transition-colors duration-150 [--frame-color:var(--login-card-line)] [--frame-size:3px] hover:bg-slate-400/20 hover:[--frame-color:var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--login-focus) focus-visible:outline-dashed motion-reduce:transition-none sm:w-auto" (click)="viewed.emit()">
							<svg viewBox="0 0 5 7" class="h-4 w-3" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 0h1v7H0z M1 1h1v5H1z M2 2h1v3H2z M3 3h1v1H3z" /></svg>
							Ver animación<span class="sr-only">: {{ top.title }}</span>
						</button>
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
	 * The likes as written on the button, counting the user's own.
	 */
	protected readonly likes = computed(() => formatLikes((this.animation()?.likes ?? 0) + (this.liked() ? 1 : 0)));

	/**
	 * Widths of the skeleton lines that stand for the text while it loads: the label, the name, the
	 * author and the description.
	 */
	protected readonly skeletonLines = [ 'h-5 w-40', 'h-9 w-4/5', 'h-5 w-48', 'h-5 w-full', 'h-5 w-11/12', 'h-5 w-2/3' ];

	/**
	 * True once the video has its first frame, so the loader goes away. It starts over with another
	 * video.
	 */
	protected readonly videoReady = linkedSignal({ source: () => this.animation()?.video, computation: () => false });

	/**
	 * True when the video could not be loaded, so the drawing is shown instead. It starts over with
	 * another video.
	 */
	protected readonly videoFailed = linkedSignal({ source: () => this.animation()?.video, computation: () => false });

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
