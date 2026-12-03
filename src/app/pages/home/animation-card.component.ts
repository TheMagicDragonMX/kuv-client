import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { PixelBurstComponent } from '../../components/pixel-burst/pixel-burst.component';
import { PixelLoaderComponent } from '../../components/pixel-loader/pixel-loader.component';
import { PIXEL_ICONS } from '../../components/pixel-icon/pixel-icons';
import { PlayWhenVisibleDirective, videoKey } from '../../components/play-when-visible.directive';
import { ART_SIDE, CommunityAnimation, Dot, LedColor, artOf, formatDate, formatLikes } from './home-data';

/**
 * The classes of an LED of each color: the color, and a glow of the same color. They are written
 * in full so Tailwind finds them.
 */
export const LED_CLASS: Record<LedColor, string> = {
	red: 'bg-led-red shadow-[0_0_6px_color-mix(in_srgb,var(--color-led-red)_60%,transparent)]',
	orange: 'bg-led-orange shadow-[0_0_6px_color-mix(in_srgb,var(--color-led-orange)_60%,transparent)]',
	yellow: 'bg-led-yellow shadow-[0_0_6px_color-mix(in_srgb,var(--color-led-yellow)_60%,transparent)]',
	green: 'bg-led-green shadow-[0_0_6px_color-mix(in_srgb,var(--color-led-green)_60%,transparent)]',
	cyan: 'bg-led-cyan shadow-[0_0_6px_color-mix(in_srgb,var(--color-led-cyan)_60%,transparent)]',
	blue: 'bg-led-blue shadow-[0_0_6px_color-mix(in_srgb,var(--color-led-blue)_60%,transparent)]',
	violet: 'bg-led-violet shadow-[0_0_6px_color-mix(in_srgb,var(--color-led-violet)_60%,transparent)]',
	pink: 'bg-led-pink shadow-[0_0_6px_color-mix(in_srgb,var(--color-led-pink)_60%,transparent)]',
};

/**
 * The class of an LED that is off.
 */
export const LED_OFF = 'bg-led-off';

/**
 * The heart of the like button, drawn in pixels on a grid of 7 by 6 squares. It is always full:
 * gray when the animation is not liked and the color of the likes when it is.
 */
export const HEART = PIXEL_ICONS.heart.path;

/**
 * The icons of the save and favorite buttons, drawn in pixels like the heart: the grid each is
 * drawn on (its view box) and the squares that are on.
 */
export const ICONS = { save: PIXEL_ICONS.save, favorite: PIXEL_ICONS.favorite };

/**
 * The look of an action button that is off, over the video: dark and see-through, so the
 * animation shows around it, with a faint pixel border.
 */
const ACTION_OFF = 'bg-black/45 text-white/85 [--frame-color:rgba(255,255,255,0.25)] hover:bg-black/65 hover:text-white';

/**
 * How a card was opened: under the pointer (it waits a moment before showing) or with the keyboard
 * (it shows at once).
 */
export type OpenedBy = 'pointer' | 'keyboard';

/**
 * Milliseconds between the LEDs of two neighbouring diagonals in the wave that plays when there is
 * no video, so the light runs across the picture.
 */
const WAVE_STEP_MS = 90;

/**
 * Width of the expanded card, in rem. The same as its `w-[34rem]` class.
 */
export const PANEL_REM = 34;

/**
 * Room, in pixels, left free at the side of the row for its arrow, so the expanded card does not
 * go under it.
 */
export const ARROW_ROOM = 48;

/**
 * A card of the home page, with no frame: the animation itself playing in a loop (its video, only
 * while the card is on screen; without one, a drawing made of LEDs), floating on the page with the
 * shadow and the glow of its LEDs its video was recorded with, and below it its name, its author (with their small picture) and a
 * button to like it. While the video loads, pixels move around in its place. The video, the LEDs
 * and the picture of the author are decoration; the card is described by its text. Pressing the
 * card anywhere but on its like button opens the animation.
 *
 * With the pointer over its cube for a moment (not over the text below it), it expands into a wider
 * rectangle over the cards next to it, as tall as the card. Its background then turns, little by
 * little, into the animation playing:
 * its video, or (for the animations that have none yet) its LEDs, large, with a wave of light
 * running over them. Over it a black gradient on the left keeps the name, the author, the day it
 * was shared and its category easy to read, and the buttons (like, save, favorite) sit in the
 * bottom right corner. Pressing the background opens the animation.
 *
 * It grows to the right; only when the row has no room on that side does it grow to the left. It
 * also opens when it gets the keyboard focus: the row moves the focus from card to card with the
 * arrow keys, and only its current card is in the Tab order, with Tab going on to the like, save
 * and favorite buttons of the expanded card. Only one card of the page is open at a time: opening
 * one, with the pointer or the keyboard, closes the one that was open. On a touch screen it does not open: there is no pointer to hover. Only one of its two
 * videos plays at a time, and only while it can be seen: the card's while it is closed, the
 * expanded card's while it is open. Each starts at the frame the other stopped at, so the animation
 * goes on from where it was instead of starting over.
 */
@Component({
	selector: 'app-animation-card',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [ NgTemplateOutlet, AvatarComponent, PixelBurstComponent, PixelLoaderComponent, PlayWhenVisibleDirective ],
	host: {
		class: 'group/card relative block',
		'[attr.data-open]': 'openedBy()',
		'(pointerleave)': 'pointerLeft()',
		'(focusin)': "open('keyboard')",
		'(focusout)': 'leave($event)',
	},
	template: `
		<!-- No frame and no background of its own: the cube floats on the page (its shadow and the glow of its LEDs are in the video), and the name, the author and the likes below it. The glow that follows the mouse stays off it, since it would show through the blended video. -->
		<article class="relative flex flex-col gap-2" data-no-glow>
			<!-- The picture, square. It lifts a little while the pointer is over the cube, before the expanded card shows. -->
			<div class="relative aspect-square w-full" aria-hidden="true">
				@if (previewSource(); as source) {
					<!-- The animation itself, playing in a loop while the card is on screen. It only starts loading the first time the card is seen, and stops while the expanded card covers it. If it cannot be loaded, the card shows the drawing instead. It is blended into the page, so the background it was recorded over goes away and only the cube shows: the lighter of the two in the dark theme, the darker in the light one. The lift is on the video itself, since a lift on what holds it would cut it off from the page it blends into. -->
					<video #preview [appPlayWhenVisible]="source" [active]="!isOpen()" class="relative block size-full object-cover mix-blend-lighten transition-transform duration-150 ease-[steps(2)] motion-reduce:transition-none group-has-[[data-cube-zone]:hover]/card:-translate-y-1 [.light_&]:mix-blend-darken" loop muted playsinline (loadeddata)="videoReady.set(true)" (error)="videoFailed.set(true)"></video>
				} @else {
					<div class="relative grid size-full grid-cols-8 content-center gap-1.25 p-4 transition-transform duration-150 ease-[steps(2)] motion-reduce:transition-none group-has-[[data-cube-zone]:hover]/card:-translate-y-1">
						@for (dot of dots(); track $index) {
							<div class="aspect-square rounded-full" [class]="classOf(dot)"></div>
						}
					</div>
				}

				<!-- Pixels moving around over the picture until the first frame of the video is ready; then they fade out, and stop moving once hidden. -->
				@if (previewSource()) {
					<app-pixel-loader
						class="absolute inset-0 transition-[opacity,visibility] duration-300 ease-out motion-reduce:transition-none"
						[class]="showLoader() ? 'visible opacity-100' : 'invisible opacity-0 [&_*]:[animation-play-state:paused]'"
					/>
				}
			</div>

			<!-- The name, the author and the likes, under the picture in a rounded box of their own (only a faint border of the page's text color, so it suits both themes), in the colors of the page's text. Only the text is boxed: the cube still floats on the page. -->
			<div class="flex flex-col gap-1 rounded-xl border border-slate-400/20 px-3 py-2.5">
				<h3 class="truncate text-base font-extrabold text-slate-100" [title]="animation().title">{{ animation().title }}</h3>
				<div class="flex items-center justify-between gap-2 text-sm text-slate-400">
					<span class="flex min-w-0 items-center gap-1.5">
						<app-avatar class="size-5 text-[0.7rem]" [name]="animation().author" [photo]="animation().authorPhoto ?? null" />
						<span class="truncate">{{ animation().author }}</span>
					</span>
					<!-- Above the button that covers the card, so it can be pressed. Out of the Tab order: the keyboard reaches the like button of the expanded card, which covers this one once the card has the focus. Pressing it does not focus it either: any focus inside the card opens the expanded card at once, which would cover the button before the click ended and open the animation instead of liking it. Short, so it does not stretch the box of the text. Red when liked: pink in the dark theme, a deeper red in the light one so it reads on the light page. -->
					<button
						type="button"
						tabindex="-1"
						class="relative z-10 -my-1 -mr-2 inline-flex motion-reduce:animate-none min-h-8 min-w-11 cursor-pointer items-center justify-center gap-1.5 px-3 font-bold transition duration-150 hover:bg-slate-500/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--login-focus) focus-visible:outline-dashed"
						[class]="liked() ? 'text-like [.light_&]:text-[#d61f45]' : 'text-slate-400'"
						[attr.aria-pressed]="liked()"
						[class.animate-like-bounce-a]="1 === presses() % 2"
						[class.animate-like-bounce-b]="0 < presses() && 0 === presses() % 2"
						[attr.aria-label]="'Me gusta: ' + animation().title"
						(pointerdown)="$event.preventDefault()"
						(click)="like()"
					>
						<ng-container *ngTemplateOutlet="likeContent" />
					</button>
				</div>
			</div>

			<!-- A button as large as the card, over everything but the like button: pressing anywhere on the card opens the animation, before it has even expanded. It is what the keyboard focuses: only the current card of the row is in the Tab order (the row moves it with the arrow keys), and focusing it expands the card. -->
			<button
				#main
				type="button"
				class="absolute inset-0 cursor-pointer focus-visible:outline-none"
				[attr.tabindex]="current() ? 0 : -1"
				[attr.aria-label]="'Visualizar: ' + animation().title"
				(click)="viewed.emit()"
			></button>

			<!-- Over the cube only (the square of the picture, not the text below it): the pointer coming onto it opens the card, and pressing it opens the animation, like the button under it. It is only for the pointer: the keyboard and screen readers use the button. -->
			<div
				data-cube-zone
				class="absolute inset-x-0 top-0 aspect-square cursor-pointer"
				aria-hidden="true"
				(pointerenter)="pointerEntered()"
				(pointerleave)="cubeLeft($event)"
				(click)="viewed.emit()"
			></div>
		</article>

		<!-- The expanded card. It is hidden until the card opens (data-open on the card: after a moment under the pointer, at once with the keyboard), and grows from the width of the card, as tall as it. Behind the video it is the color the video of the theme was recorded over, like the card. -->
		<div
			#panel
			class="pixel-frame invisible absolute top-0 z-20 h-full w-full overflow-hidden bg-(--stage) opacity-0 [--frame-color:var(--accent)] [--frame-extra:0_12px_24px_-6px_var(--login-drop)] [--frame-size:3px] transition-[width,opacity,visibility,translate] duration-200 ease-out motion-reduce:transition-none group-data-open/card:visible group-data-open/card:w-[34rem] group-data-open/card:-translate-y-1 group-data-open/card:opacity-100 group-data-[open=pointer]/card:delay-300"
			[class]="toLeft() ? 'right-0' : 'left-0'"
			role="group"
			[attr.aria-label]="animation().title"
		>
			<!-- The background: the animation playing. It fades in once the card has opened. Pressing it opens the animation. -->
			<button
				type="button"
				class="absolute inset-0 block size-full cursor-pointer overflow-hidden bg-(--stage) opacity-0 transition-opacity duration-700 ease-out group-data-open/card:opacity-100 group-data-[open=pointer]/card:delay-500 focus-visible:outline-2 focus-visible:-outline-offset-6 focus-visible:outline-(--login-focus) focus-visible:outline-dashed motion-reduce:transition-none"
				tabindex="-1"
				[attr.aria-label]="'Visualizar: ' + animation().title"
				title="Visualizar"
				(click)="viewed.emit()"
			>
				@if (animation().video; as source) {
					<!-- It only loads, and only plays, while the card is open (and on screen, with the page visible). -->
					<video #video [appPlayWhenVisible]="source" [active]="isOpen()" class="size-full object-cover" loop muted playsinline aria-hidden="true" (loadedmetadata)="takeFrame()"></video>
				} @else {
					<!-- No video yet: the LEDs of the picture, large, with a wave of light running over them. The wave only exists while the card is open, and not for users who asked for less motion. -->
					<div class="grid size-full place-items-center" aria-hidden="true">
						<div class="grid w-full grid-cols-8 gap-2 p-2">
							@for (dot of dots(); track $index) {
								<div
									class="aspect-square rounded-full motion-safe:group-data-open/card:animate-led-wave"
									[class]="classOf(dot)"
									[style.animation-delay.ms]="waveDelay($index)"
								></div>
							}
						</div>
					</div>
				}
			</button>

			<!-- A black gradient from the left, so the text over the animation can be read. Softer in the light theme, over the light video. -->
			<div class="pointer-events-none absolute inset-0 bg-linear-to-r from-black/90 via-black/55 via-50% to-transparent [.light_&]:from-black/70 [.light_&]:via-black/30" aria-hidden="true"></div>

			<!-- The details, on the left. They let the pointer through, so pressing them opens the animation too. -->
			<div class="pointer-events-none absolute inset-y-0 left-0 flex w-3/5 flex-col justify-center gap-2 p-5 text-white">
				<h3 class="line-clamp-3 text-xl leading-tight font-extrabold [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">{{ animation().title }}</h3>
				<span class="flex min-w-0 items-center gap-2 text-sm text-white/85">
					<app-avatar class="size-6 text-xs" [name]="animation().author" [photo]="animation().authorPhoto ?? null" />
					<span class="truncate">{{ animation().author }}</span>
				</span>
				<dl class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/70">
					<dt class="sr-only">Creado</dt>
					<dd><time class="font-semibold text-white/85" [attr.datetime]="animation().createdAt">{{ createdAt() }}</time></dd>
					<dt class="sr-only">Categoría</dt>
					<dd class="bg-white/15 px-2 py-0.5 font-bold text-white">{{ animation().category }}</dd>
				</dl>
			</div>

			<!-- The actions, in the bottom right corner, as large pixel icons in boxes with a pixel border. The ones that are on light up in the color of their LED. -->
			<div class="absolute right-3 bottom-3 flex items-center gap-1.5" role="group" aria-label="Acciones">
				<button
					type="button"
					[attr.tabindex]="current() ? 0 : -1"
					class="inline-flex h-11 min-w-11 cursor-pointer motion-reduce:animate-none items-center justify-center gap-1.5 pixel-frame px-3 text-sm font-bold transition duration-150 ease-[steps(2)] hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:outline-dashed motion-reduce:transition-none motion-reduce:hover:translate-y-0"
					[class]="liked() ? 'bg-led-pink/25 text-led-pink [--frame-color:color-mix(in_srgb,var(--color-led-pink)_60%,transparent)]' : actionOff"
					[attr.aria-pressed]="liked()"
					[class.animate-like-bounce-a]="1 === presses() % 2"
					[class.animate-like-bounce-b]="0 < presses() && 0 === presses() % 2"
					[attr.aria-label]="'Me gusta: ' + animation().title"
					[title]="liked() ? 'Te gusta' : 'Me gusta'"
					(click)="like()"
				>
					<!-- The heart, with the pixels that burst out from behind it when the user likes the animation. -->
					<span class="relative isolate inline-grid">
						<svg viewBox="0 0 7 6" class="h-[18px] w-[21px]" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path [attr.d]="heart" /></svg>
						<app-pixel-burst [play]="bursts()" />
					</span>
					{{ likes() }}
				</button>
				<button
					type="button"
					class="grid h-11 min-w-11 cursor-pointer place-items-center pixel-frame transition duration-150 ease-[steps(2)] hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:outline-dashed motion-reduce:transition-none motion-reduce:hover:translate-y-0"
					[class]="saved() ? 'bg-led-cyan/25 text-led-cyan [--frame-color:color-mix(in_srgb,var(--color-led-cyan)_60%,transparent)]' : actionOff"
					[attr.tabindex]="current() ? 0 : -1"
					[attr.aria-label]="'Guardar: ' + animation().title"
					[attr.aria-pressed]="saved()"
					[title]="saved() ? 'Guardado' : 'Guardar'"
					(click)="saveToggled.emit()"
				>
					<svg [attr.viewBox]="icons.save.box" class="h-[21px] w-[15px]" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path [attr.d]="icons.save.path" /></svg>
				</button>
				<button
					type="button"
					class="grid h-11 min-w-11 cursor-pointer place-items-center pixel-frame transition duration-150 ease-[steps(2)] hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:outline-dashed motion-reduce:transition-none motion-reduce:hover:translate-y-0"
					[class]="favorite() ? 'bg-led-yellow/25 text-led-yellow [--frame-color:color-mix(in_srgb,var(--color-led-yellow)_60%,transparent)]' : actionOff"
					[attr.tabindex]="current() ? 0 : -1"
					[attr.aria-label]="'Favorito: ' + animation().title"
					[attr.aria-pressed]="favorite()"
					[title]="favorite() ? 'En favoritos' : 'Agregar a favoritos'"
					(click)="favoriteToggled.emit()"
				>
					<svg [attr.viewBox]="icons.favorite.box" class="h-[21px] w-[21px]" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path [attr.d]="icons.favorite.path" /></svg>
				</button>
			</div>
		</div>

		<ng-template #likeContent>
			<!-- The heart, with the pixels that burst out from behind it when the user likes the animation. -->
			<span class="relative isolate inline-grid">
				<svg viewBox="0 0 7 6" class="h-[12px] w-[14px]" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">
					<path [attr.d]="heart" />
				</svg>
				<app-pixel-burst [play]="bursts()" />
			</span>
			{{ likes() }}
		</ng-template>
	`,
})
export class AnimationCardComponent {
	/**
	 * The card that is open, if any. Only one card of the page is open at a time: opening one
	 * closes this one, wherever it is, so the pointer and the keyboard never leave two open.
	 */
	private static openCard: AnimationCardComponent | null = null;

	/**
	 * The animation the card shows.
	 */
	readonly animation = input.required<CommunityAnimation>();

	/**
	 * True when it is the current card of its row: the one the Tab key reaches.
	 */
	readonly current = input(false);

	/**
	 * True when the user already liked it.
	 */
	readonly liked = input(false);

	/**
	 * The user pressed the like button.
	 */
	readonly toggled = output<void>();

	/**
	 * True when the user saved it.
	 */
	readonly saved = input(false);

	/**
	 * True when it is one of the user's favorites.
	 */
	readonly favorite = input(false);

	/**
	 * The card opened: under the pointer, with the keyboard, or because its row moved to it.
	 */
	readonly opened = output<void>();

	/**
	 * The card closed.
	 */
	readonly closed = output<void>();

	/**
	 * The user pressed the card, or the animation in the expanded card, to see it.
	 */
	readonly viewed = output<void>();

	/**
	 * The user pressed the button to save it, or to take it out of what they saved.
	 */
	readonly saveToggled = output<void>();

	/**
	 * The user pressed the button to add it to their favorites, or to take it out.
	 */
	readonly favoriteToggled = output<void>();

	/**
	 * The pixel icons of the actions.
	 */
	protected readonly icons = ICONS;

	/**
	 * The look of an action button that is off.
	 */
	protected readonly actionOff = ACTION_OFF;

	/**
	 * The video of the animation, told apart without the access token of its address (see
	 * `videoKey`). It is a signal of its own, so what depends on it only changes when the video does,
	 * not every time the animation is given again, or with a renewed token.
	 */
	private readonly videoId = computed(() => videoKey(this.animation().video));

	/**
	 * True once the card's video has its first frame, so the loader can go. It starts over when the
	 * animation gets another video, but not when only the access token in its address is renewed:
	 * the video keeps playing then, and nothing would load to take the loader away again.
	 */
	protected readonly videoReady = linkedSignal({ source: this.videoId, computation: () => false });

	/**
	 * True when the card's video could not be loaded, so the card shows the drawing instead. It
	 * starts over when the animation gets another video, but not when only the access token in its
	 * address is renewed.
	 */
	protected readonly videoFailed = linkedSignal({ source: this.videoId, computation: () => false });

	/**
	 * The address of the video the card plays, or null to show the drawing.
	 */
	protected readonly previewSource = computed(() => this.videoFailed() ? null : this.animation().video ?? null);

	/**
	 * True while the loader is shown: until the video has its first frame.
	 */
	protected readonly showLoader = computed(() => null !== this.previewSource() && !this.videoReady());

	/**
	 * How the card was opened, or null while it is closed. It is on the card as `data-open`, which
	 * shows the expanded card.
	 */
	protected readonly openedBy = signal<OpenedBy | null>(null);

	/**
	 * True while the card is open: the expanded card's video plays and the card's own one waits.
	 */
	protected readonly isOpen = computed(() => null !== this.openedBy());

	/**
	 * True when the expanded card grows to the left, because there is no room on the right.
	 */
	protected readonly toLeft = signal(false);

	/**
	 * The day it was shared, as it is shown.
	 */
	protected readonly createdAt = computed(() => formatDate(this.animation().createdAt));

	/**
	 * The pixel heart of the like button.
	 */
	protected readonly heart = HEART;

	/**
	 * The LEDs of the picture, row after row.
	 */
	protected readonly dots = computed(() => artOf(this.animation().art));

	/**
	 * How many times the user liked the animation on this card, for the burst of pixels behind the
	 * hearts: each like plays it.
	 */
	protected readonly bursts = signal(0);

	/**
	 * How many times a like button of this card was pressed, liking or not: each press bounces the
	 * buttons, switching between the two copies of the bounce so it plays again.
	 */
	protected readonly presses = signal(0);

	/**
	 * The likes as written on the card, counting the user's own.
	 */
	protected readonly likes = computed(() => formatLikes(this.animation().likes + (this.liked() ? 1 : 0)));

	/**
	 * The video of the expanded card, when the animation has one.
	 */
	private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');

	/**
	 * The video playing in the card itself, when the animation has one.
	 */
	private readonly preview = viewChild<ElementRef<HTMLVideoElement>>('preview');

	/**
	 * The button that covers the card, which the keyboard focuses.
	 */
	private readonly main = viewChild.required<ElementRef<HTMLButtonElement>>('main');

	/**
	 * The expanded card, to tell whether the pointer went into it.
	 */
	private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

	/**
	 * The element of the card, to measure where it is.
	 */
	private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

	/**
	 * Forgets the card as the open one when it goes away.
	 */
	constructor () {
		inject(DestroyRef).onDestroy(() => {
			if (this === AnimationCardComponent.openCard)
				AnimationCardComponent.openCard = null;
		});
	}

	/**
	 * Opens the card, closing the one that was open (anywhere on the page): decides which way it
	 * grows and hands the animation over to the video of the expanded card, at the frame the card's
	 * video is at. When the row is about to scroll to it, `shift` is by how many pixels: the card
	 * will end up that much further left, and the expanded card grows the right way for where it
	 * will be. Nothing happens if it is already open.
	 */
	open (how: OpenedBy, shift = 0): void {
		if (this.isOpen())
			return;

		if (AnimationCardComponent.openCard && this !== AnimationCardComponent.openCard)
			AnimationCardComponent.openCard.close();

		AnimationCardComponent.openCard = this;
		this.placePanel(shift);
		this.takeFrame();
		this.openedBy.set(how);
		this.opened.emit();
	}

	/**
	 * Closes the card: hands the animation back to the card's video, at the frame the expanded
	 * card's video got to. Nothing happens if it is already closed.
	 */
	close (): void {
		if (!this.isOpen())
			return;

		const video = this.video()?.nativeElement;
		const preview = this.preview()?.nativeElement;

		if (video && preview && 0 < video.readyState)
			preview.currentTime = video.currentTime;

		if (this === AnimationCardComponent.openCard)
			AnimationCardComponent.openCard = null;

		this.openedBy.set(null);
		this.closed.emit();
	}

	/**
	 * Gives the card the keyboard focus, on the button that covers it, without scrolling to it: the
	 * row scrolls itself.
	 */
	focus (): void {
		this.main().nativeElement.focus({ preventScroll: true });
	}

	/**
	 * The user pressed a like button: likes the animation, or takes the like back. Either way the
	 * buttons bounce; liking it also bursts pixels out from behind the hearts.
	 */
	protected like (): void {
		if (!this.liked())
			this.bursts.update((count) => count + 1);

		this.presses.update((count) => count + 1);

		this.toggled.emit();
	}

	/**
	 * The pointer came onto the cube of the card: it opens, and takes over from the keyboard, so a card that has
	 * the focus somewhere else lets go of it (and closes). From here the arrow keys move from this
	 * card.
	 */
	protected pointerEntered (): void {
		const focused = document.activeElement;

		if (focused instanceof HTMLElement && focused.closest('.group\\/card') && !this.element.nativeElement.contains(focused))
			focused.blur();

		this.open('pointer');
	}

	/**
	 * The pointer left the cube: the card closes when the pointer went to the text below it before
	 * the expanded card showed, since only the cube opens it. When the expanded card shows, it
	 * covers the cube and the pointer goes into it; then the card stays open until the pointer
	 * leaves it.
	 */
	protected cubeLeft (event: PointerEvent): void {
		if (!this.panel().nativeElement.contains(event.relatedTarget as Node | null))
			this.pointerLeft();
	}

	/**
	 * The pointer left the card: it closes, unless the keyboard is using it (one of its buttons has
	 * the keyboard focus).
	 */
	protected pointerLeft (): void {
		if (!this.element.nativeElement.querySelector(':focus-visible'))
			this.close();
	}

	/**
	 * The keyboard focus moved: closes the card when it went somewhere outside it, unless the
	 * pointer is still on it.
	 */
	protected leave (event: FocusEvent): void {
		const card = this.element.nativeElement;

		if (!card.contains(event.relatedTarget as Node | null) && !card.matches(':hover'))
			this.close();
	}

	/**
	 * Moves the video of the expanded card to the frame the card's video stopped at, while the card
	 * is opening or open. It is called again when that video has loaded, since a video that has not
	 * loaded yet cannot be moved.
	 */
	protected takeFrame (): void {
		const video = this.video()?.nativeElement;
		const preview = this.preview()?.nativeElement;

		if (video && preview)
			video.currentTime = preview.currentTime;
	}

	/**
	 * Decides which way the expanded card grows: to the right, unless the row it is in (the list
	 * that scrolls) has no room for it on that side, leaving space for the arrow of the row. `shift`
	 * is how far the row is about to scroll, in pixels.
	 */
	protected placePanel (shift = 0): void {
		const card = this.element.nativeElement;
		const left = card.getBoundingClientRect().left - shift;
		const row = card.closest('[role="list"]') ?? card.parentElement;

		if (!row)
			return;

		const width = PANEL_REM * parseFloat(getComputedStyle(document.documentElement).fontSize || '16');
		const room = row.getBoundingClientRect().right - left;

		this.toLeft.set(room < width + ARROW_ROOM);
	}

	/**
	 * When an LED of the large picture lights up in the wave: the farther along its diagonal, the
	 * later, so the light runs from the top left corner to the bottom right.
	 */
	protected waveDelay (index: number): number {
		return (index % ART_SIDE + Math.floor(index / ART_SIDE)) * WAVE_STEP_MS;
	}

	/**
	 * The classes of one LED.
	 */
	protected classOf (dot: Dot): string {
		return dot ? LED_CLASS[dot] : LED_OFF;
	}
}
