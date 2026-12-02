import { ChangeDetectionStrategy, Component, ElementRef, HostListener, afterNextRender, afterRenderEffect, inject, input, linkedSignal, output, signal, viewChild, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MenuSoundService } from '../../services/menu-sound.service';
import { ARROW_ROOM, AnimationCardComponent, PANEL_REM } from './animation-card.component';
import { AnimationEmptyCardComponent } from './animation-empty-card.component';
import { AnimationSkeletonCardComponent } from './animation-skeleton-card.component';
import { CommunityAnimation } from './home-data';

/**
 * Share of the visible width that the arrow buttons scroll by, so the last card seen stays in view.
 */
const PAGE_SHARE = 0.8;

/**
 * How many lines of cards a row has. The cards fill them column by column: the first on top, the
 * second below it, the third on top of the next column, and so on.
 */
const LINES = 2;

/**
 * How many skeleton cards a row shows while its animations load: more columns than fit on a wide
 * screen.
 */
const SKELETON_COUNT = 8 * LINES;

/**
 * A key that moves between the cards.
 */
type KeyMove = {

	/**
	 * Which card it goes to, from the position of the card it moves from and that of the last one.
	 */
	to: (from: number, last: number) => number;

	/**
	 * True when it also works while only the pointer is on a card (no focus in the row).
	 */
	byPointer: boolean;
};

/**
 * The keys that move between the cards.
 */
const KEY_TARGETS: Record<string, KeyMove> = {
	ArrowLeft: { to: (from) => from - LINES, byPointer: true },
	ArrowRight: { to: (from) => from + LINES, byPointer: true },
	ArrowUp: { to: (from) => from - from % LINES, byPointer: false },
	ArrowDown: { to: (from, last) => Math.min(from - from % LINES + LINES - 1, last), byPointer: false },
	Home: { to: () => 0, byPointer: false },
	End: { to: (_, last) => last, byPointer: false },
};

/**
 * A titled row of animation cards, in two lines that scroll together, that the user moves through
 * by hand: swiping on a touch screen,
 * with the scroll wheel, with the arrow buttons at the sides of the row (only on devices with a
 * mouse, and only drawn while the pointer is over the row), or from card to card with the keyboard.
 * The row has no scroll bar. Nothing moves by itself, and every card is in the row once.
 *
 * With the keyboard the row is one stop of the Tab key: its current card, which expands as it
 * would under the pointer. The left and right arrow keys move to the card before or after it in
 * the same line (at the end of a row with an odd number of cards, Right from the bottom line goes
 * to the last card, on top), and the row scrolls, smoothly, so that the expanded card is in view.
 * They move from the card that is open, so the pointer starts it too: once a card has opened under
 * the pointer, the arrows go on from it, without clicking first, and the focus follows. While the
 * focus is in the row, the up and down arrow keys move between the two lines, and Home and End go
 * to the first and last card (not while only the pointer is on it, where these keys scroll the
 * page as usual). Tab goes on to the buttons of the expanded card, and then out of
 * the row.
 */
@Component({
	selector: 'app-animation-row',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [ RouterLink, AnimationCardComponent, AnimationEmptyCardComponent, AnimationSkeletonCardComponent ],
	host: { class: 'block' },
	template: `
		<section class="flex flex-col gap-2" [attr.aria-labelledby]="'row-' + id()">
			<div class="flex items-center justify-between gap-4">
				<h2 class="pixel-outline font-display text-2xl font-semibold [--outline-color:var(--login-outline)] [--outline-extra:2px_3px_0_var(--login-outline)] sm:text-[1.75rem]" [id]="'row-' + id()">{{ title() }}</h2>
				<a routerLink="/gallery" class="inline-flex min-h-11 items-center px-3 font-display text-base font-semibold text-(--login-link) no-underline hover:bg-slate-400/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--login-focus) focus-visible:outline-dashed">
					Ver todo<span class="sr-only">: {{ title() }}</span>
				</a>
			</div>

			@if (animations().length) {
				<!-- The arrows are tall buttons with a pixel border at the sides of the row, in the middle of its height, with a pixel-art chevron (drawn on a 6 by 9 grid, 3 pixels a square, strokes 2 squares thick), and fade in when the pointer is over the row (or one has the keyboard focus), and fade out when it leaves or when there is nothing more in that direction. They are not drawn on touch screens, where the row is swiped. -->
				<div class="group/row relative -mx-4 sm:-mx-10">
					<button
						type="button"
						class="pixel-frame absolute top-1/2 left-1.5 z-10 hidden h-16 w-9 -translate-y-1/2 cursor-pointer place-items-center bg-slate-900/70 text-slate-100 opacity-0 transition-[opacity,background-color] duration-300 ease-in-out [--frame-color:var(--login-card-line)] [--frame-size:3px] group-focus-within/row:enabled:opacity-100 group-hover/row:enabled:opacity-100 hover:bg-slate-900/90 hover:[--frame-color:var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--login-focus) focus-visible:outline-dashed disabled:pointer-events-none motion-reduce:transition-none pointer-fine:grid"
						[attr.aria-label]="'Anteriores: ' + title()"
						[disabled]="atStart()"
						(click)="scroll(-1)"
					>
						<svg viewBox="0 0 6 9" class="h-[27px] w-[18px]" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M4 0h2v1H4z M3 1h2v1H3z M2 2h2v1H2z M1 3h2v1H1z M0 4h2v1H0z M1 5h2v1H1z M2 6h2v1H2z M3 7h2v1H3z M4 8h2v1H4z" /></svg>
					</button>
					<button
						type="button"
						class="pixel-frame absolute top-1/2 right-1.5 z-10 hidden h-16 w-9 -translate-y-1/2 cursor-pointer place-items-center bg-slate-900/70 text-slate-100 opacity-0 transition-[opacity,background-color] duration-300 ease-in-out [--frame-color:var(--login-card-line)] [--frame-size:3px] group-focus-within/row:enabled:opacity-100 group-hover/row:enabled:opacity-100 hover:bg-slate-900/90 hover:[--frame-color:var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--login-focus) focus-visible:outline-dashed disabled:pointer-events-none motion-reduce:transition-none pointer-fine:grid"
						[attr.aria-label]="'Siguientes: ' + title()"
						[disabled]="atEnd()"
						(click)="scroll(1)"
					>
						<svg viewBox="0 0 6 9" class="h-[27px] w-[18px]" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 0h2v1H0z M1 1h2v1H1z M2 2h2v1H2z M3 3h2v1H3z M4 4h2v1H4z M3 5h2v1H3z M2 6h2v1H2z M1 7h2v1H1z M0 8h2v1H0z" /></svg>
					</button>

					<!-- Two lines of cards, filled column by column. The padding leaves room for the lift and shadow of a card, which the scrolling would cut. The scroll bar is hidden: the row moves by swiping, the wheel, the keyboard or the arrows. -->
					<ul
						#scroller
						role="list"
						class="grid auto-cols-max grid-flow-col grid-rows-[auto_auto] snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 py-6 [scrollbar-width:none] sm:scroll-px-10 sm:px-10 [&::-webkit-scrollbar]:hidden"
						(scroll)="update()"
					>
						@for (animation of animations(); track animation.id) {
							<li class="w-60 snap-start sm:w-64">
								<app-animation-card class="h-full" [animation]="animation" [current]="$index === current()" [liked]="liked().has(animation.id)"
									[saved]="saved().has(animation.id)"
									[favorite]="favorites().has(animation.id)"
									(toggled)="toggled.emit(animation.id)"
									(viewed)="viewed.emit(animation.id)"
									(saveToggled)="saveToggled.emit(animation.id)"
									(favoriteToggled)="favoriteToggled.emit(animation.id)"
									(opened)="opened($index)"
									(closed)="closed($index)"
								/>
							</li>
						}
					</ul>
				</div>
			} @else if (loading()) {
				<!-- While the animations load, the row has empty cards that blink, laid out like the list (which they leave in its place when the animations arrive). They do not scroll. -->
				<div class="-mx-4 overflow-hidden sm:-mx-10" role="status" aria-busy="true">
					<span class="sr-only">Cargando animaciones…</span>
					<ul role="list" class="grid auto-cols-max grid-flow-col grid-rows-[auto_auto] gap-4 px-4 py-6 sm:px-10" aria-hidden="true">
						@for (skeleton of skeletons; track $index) {
							<li>
								<app-animation-skeleton-card [step]="waveStep($index)" />
							</li>
						}
					</ul>
				</div>
			} @else {
				<!-- With nothing to show, the row has one card that says so. -->
				<div class="py-6">
					<app-animation-empty-card [hint]="emptyHint()" />
				</div>
			}
		</section>
	`,
})
export class AnimationRowComponent {
	/**
	 * Identifies the row; the title of the section is labelled with it.
	 */
	readonly id = input.required<string>();

	/**
	 * What the row is called.
	 */
	readonly title = input.required<string>();

	/**
	 * The animations of the row, in order.
	 */
	readonly animations = input.required<readonly CommunityAnimation[]>();

	/**
	 * True while the animations are still being fetched, so the row shows skeleton cards.
	 */
	readonly loading = input(false);

	/**
	 * What the row says below "there are none" when it has no animations, or null for the usual
	 * words.
	 */
	readonly emptyHint = input<string | null>(null);

	/**
	 * The ids of the animations the user liked.
	 */
	readonly liked = input<ReadonlySet<string>>(new Set());

	/**
	 * The user pressed the like button of an animation: its id.
	 */
	readonly toggled = output<string>();

	/**
	 * The ids of the animations the user saved.
	 */
	readonly saved = input<ReadonlySet<string>>(new Set());

	/**
	 * The ids of the user's favorite animations.
	 */
	readonly favorites = input<ReadonlySet<string>>(new Set());

	/**
	 * The user asked to see an animation: its id.
	 */
	readonly viewed = output<string>();

	/**
	 * The user saved an animation or took it out of what they saved: its id.
	 */
	readonly saveToggled = output<string>();

	/**
	 * The user added an animation to their favorites or took it out: its id.
	 */
	readonly favoriteToggled = output<string>();

	/**
	 * One entry for each skeleton card, to draw them with a loop.
	 */
	protected readonly skeletons = Array.from({ length: SKELETON_COUNT });

	/**
	 * True while the row is scrolled all the way to the start.
	 */
	protected readonly atStart = signal(true);

	/**
	 * True while the row is scrolled all the way to the end.
	 */
	protected readonly atEnd = signal(false);

	/**
	 * Position of the current card: the one the Tab key reaches, and the arrow keys move from. It
	 * goes back to the first when the animations change.
	 */
	protected readonly current = linkedSignal({ source: () => this.animations(), computation: () => 0 });

	/**
	 * Position of the card that is open, or null when none of the row is.
	 */
	private readonly open = signal<number | null>(null);

	/**
	 * The cards of the row, in order.
	 */
	private readonly cards = viewChildren(AnimationCardComponent);

	/**
	 * The list that scrolls. It does not exist while the row has no animations.
	 */
	private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

	/**
	 * The sounds of the menus.
	 */
	private readonly sound = inject(MenuSoundService);

	/**
	 * Works out which arrow buttons can be used once the row is on screen.
	 */
	constructor () {
		afterNextRender(() => this.update());

		/**
		 * The list can appear after the row does, when the animations arrive, so the arrows are worked
		 * out again each time they change.
		 */
		afterRenderEffect(() => {
			this.animations();
			this.update();
		});
	}

	/**
	 * When the skeleton card at a position appears: its column plus its line, so they appear in a
	 * diagonal wave from the top left corner.
	 */
	protected waveStep (index: number): number {
		return Math.floor(index / LINES) + index % LINES;
	}

	/**
	 * Works out again which arrow buttons can be used, when the window changes size.
	 */
	@HostListener('window:resize')
	protected onResize (): void {
		this.update();
	}

	/**
	 * Notes how far the row is scrolled, to disable the arrow that has nowhere to go.
	 */
	protected update (): void {
		const list = this.scroller()?.nativeElement;

		if (!list)
			return;

		this.atStart.set(1 > list.scrollLeft);
		this.atEnd.set(list.scrollLeft + list.clientWidth >= list.scrollWidth - 1);
	}

	/**
	 * Scrolls the row by most of its visible width, to the right (1) or to the left (-1), with the
	 * sound of the menu. It does not animate for users who asked for less motion.
	 */
	protected scroll (direction: 1 | -1): void {
		const list = this.scroller()?.nativeElement;

		if (!list)
			return;

		const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

		this.sound.move();

		list.scrollBy({ left: direction * list.clientWidth * PAGE_SHARE, behavior: calm ? 'auto' : 'smooth' });
	}

	/**
	 * A card opened: it is now the open one and the current one.
	 */
	protected opened (index: number): void {
		this.open.set(index);
		this.current.set(index);
	}

	/**
	 * A card closed: if it was the open one, none is now.
	 */
	protected closed (index: number): void {
		if (index === this.open())
			this.open.set(null);
	}

	/**
	 * Moves to another card when the left or right arrow is pressed (or Home or End, while the
	 * focus is in the row), from the card that is open or else from the one that has the focus. It
	 * listens on the whole page because a card opened under the pointer has no focus yet; then it
	 * only acts while nothing else has the focus, so typing in a field is left alone. Arrows with
	 * Alt, Ctrl or Meta are left to the browser.
	 */
	@HostListener('document:keydown', [ '$event' ])
	protected navigate (event: KeyboardEvent): void {
		const list = this.scroller()?.nativeElement;
		const move = KEY_TARGETS[event.key];

		if (!list || !move || event.altKey || event.ctrlKey || event.metaKey)
			return;

		const focused = document.activeElement;
		const items = [ ...list.children ];
		const inside = items.findIndex((item) => item.contains(focused));
		const idle = !focused || document.body === focused;
		const open = this.open();

		if (-1 === inside && !(idle && null !== open && move.byPointer))
			return;

		const from = open ?? inside;
		const last = items.length - 1;

		event.preventDefault();

		const to = Math.min(Math.max(move.to(from, last), 0), last);

		if (to !== from)
			this.focusCard(to);
	}

	/**
	 * Opens a card, which closes the one that was open, and gives it the focus, with the sound of the
	 * menu. The row first scrolls, smoothly unless the user asked for less motion, as little as it
	 * takes for the expanded card to be in view: the card as close to its left edge as the snapping
	 * allows, and the expanded card clear of the arrow on the right. When the expanded card cannot
	 * fit on the right (at the end of the row), it grows to the left.
	 */
	private focusCard (index: number): void {
		const list = this.scroller()?.nativeElement;
		const item = list?.children[index] as HTMLElement | undefined;

		if (!list || !item)
			return;

		const padding = parseFloat(getComputedStyle(list).paddingLeft) || 0;
		const panel = PANEL_REM * parseFloat(getComputedStyle(document.documentElement).fontSize || '16');
		const start = item.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
		const max = list.scrollWidth - list.clientWidth;

		/**
		 * Where the row can stop: with a card at its left edge (the row snaps to them), or at its end.
		 */
		const stops = [ ...list.children ].map((child) => child.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft - padding);
		const own = start - padding;
		const least = start + Math.max(item.offsetWidth, panel) + ARROW_ROOM - list.clientWidth;

		let scroll = list.scrollLeft;

		if (own < scroll)
			scroll = own;

		else if (least > scroll)
			scroll = stops.find((stop) => stop >= least && stop <= own) ?? own;

		scroll = Math.min(Math.max(scroll, 0), max);

		const shift = scroll - list.scrollLeft;

		if (shift) {
			const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

			list.scrollTo({ left: scroll, behavior: calm ? 'auto' : 'smooth' });
		}

		const card = this.cards()[index];

		this.sound.move();
		card?.open('keyboard', shift);
		card?.focus();
	}
}
