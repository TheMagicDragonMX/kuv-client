import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { provideRouter } from '@angular/router';
import { AnimationRowComponent } from './animation-row.component';
import { SKELETON_STEP_MS } from './animation-skeleton-card.component';
import { SAMPLE_ANIMATIONS as COMMUNITY } from './home-fixtures';

/**
 * Creates a row with the first animations.
 */
function createRow (liked: ReadonlySet<string> = new Set()) {
	TestBed.configureTestingModule({ providers: [ provideRouter([]) ] });

	const fixture = TestBed.createComponent(AnimationRowComponent);
	fixture.componentRef.setInput('id', 'hoy');
	fixture.componentRef.setInput('title', 'Más gustadas hoy');
	fixture.componentRef.setInput('animations', COMMUNITY.slice(0, 3));
	fixture.componentRef.setInput('liked', liked);
	fixture.detectChanges();

	return { fixture, element: fixture.nativeElement as HTMLElement, row: fixture.componentInstance as unknown as { scroll(direction: 1 | -1): void } };
}

describe('AnimationRowComponent', () => {
	it('is a region named by its title, with each card once', () => {
		const { element } = createRow();
		const region = element.querySelector('section') as HTMLElement;

		expect(region.getAttribute('aria-labelledby')).toBe('row-hoy');
		expect(element.querySelector('#row-hoy')?.textContent).toContain('Más gustadas hoy');
		expect(element.querySelectorAll('li')).toHaveLength(3);
	});

	it('lays the cards out in two lines, filled column by column', () => {
		const { element } = createRow();
		const list = element.querySelector('ul') as HTMLElement;

		expect([ 'grid', 'grid-flow-col', 'grid-rows-[auto_auto]' ].every((name) => list.classList.contains(name)), list.className).toBe(true);
	});

	it('shows one card that says there is nothing, instead of the list, when it has no animations', () => {
		TestBed.configureTestingModule({ providers: [ provideRouter([]) ] });
		const fixture = TestBed.createComponent(AnimationRowComponent);
		fixture.componentRef.setInput('id', 'hoy');
		fixture.componentRef.setInput('title', 'Más gustadas hoy');
		fixture.componentRef.setInput('animations', []);
		fixture.detectChanges();
		const element = fixture.nativeElement as HTMLElement;

		expect(element.querySelector('ul')).toBeNull();
		expect(element.querySelectorAll('app-animation-empty-card')).toHaveLength(1);
		expect(element.querySelector('app-animation-empty-card')?.textContent).toContain('Aún no hay animaciones');

		fixture.componentRef.setInput('animations', COMMUNITY);
		fixture.detectChanges();

		expect(element.querySelector('app-animation-empty-card')).toBeNull();
		expect(element.querySelectorAll('li')).toHaveLength(3);
	});

	it('shows blinking skeleton cards, one after the other, while it loads, and drops them when the animations arrive', () => {
		TestBed.configureTestingModule({ providers: [ provideRouter([]) ] });
		const fixture = TestBed.createComponent(AnimationRowComponent);
		fixture.componentRef.setInput('id', 'nuevas');
		fixture.componentRef.setInput('title', 'Nuevas animaciones');
		fixture.componentRef.setInput('animations', []);
		fixture.componentRef.setInput('loading', true);
		fixture.detectChanges();
		const element = fixture.nativeElement as HTMLElement;
		const skeletons = [ ...element.querySelectorAll<HTMLElement>('app-animation-skeleton-card') ];

		expect(skeletons.length).toBeGreaterThan(1);
		expect(element.querySelector('app-animation-empty-card')).toBeNull();
		expect(element.querySelector('[role="status"]')?.textContent).toContain('Cargando');
		// A diagonal wave from the top left corner: the cards are filled column by column, two to a column.
		expect(skeletons.map((skeleton) => skeleton.style.animationDelay).slice(0, 4)).toEqual([ '0ms', `${SKELETON_STEP_MS}ms`, `${SKELETON_STEP_MS}ms`, `${2 * SKELETON_STEP_MS}ms` ]);
		expect(() => (fixture.componentInstance as unknown as { scroll(direction: 1 | -1): void }).scroll(1)).not.toThrow();

		fixture.componentRef.setInput('animations', COMMUNITY);
		fixture.componentRef.setInput('loading', false);
		fixture.detectChanges();

		expect(element.querySelector('app-animation-skeleton-card')).toBeNull();
		expect(element.querySelectorAll('app-animation-card')).toHaveLength(3);
	});

	it('has a link to see everything that says which row it is of', () => {
		const { element } = createRow();
		const link = element.querySelector('a') as HTMLAnchorElement;

		expect(link.getAttribute('href')).toBe('/gallery');
		expect(link.textContent).toContain('Ver todo');
		expect(link.textContent).toContain('Más gustadas hoy');
	});

	it('marks the cards the user liked', () => {
		const { element } = createRow(new Set([ COMMUNITY[1].id ]));
		const pressed = [ ...element.querySelectorAll('li') ].map((item) => item.querySelector('button')?.getAttribute('aria-pressed'));

		expect(pressed).toEqual([ 'false', 'true', 'false' ]);
	});

	it('tells which animation was seen, saved or added to the favorites', () => {
		const { fixture, element } = createRow();
		const events: string[] = [];
		fixture.componentInstance.viewed.subscribe((id) => events.push(`view ${id}`));
		fixture.componentInstance.saveToggled.subscribe((id) => events.push(`save ${id}`));
		fixture.componentInstance.favoriteToggled.subscribe((id) => events.push(`favorite ${id}`));
		const card = element.querySelectorAll('li')[1];

		for (const name of [ 'Visualizar', 'Guardar', 'Favorito' ])
			(card.querySelector(`button[aria-label^="${name}"]`) as HTMLButtonElement).click();

		expect(events).toEqual([ `view ${COMMUNITY[1].id}`, `save ${COMMUNITY[1].id}`, `favorite ${COMMUNITY[1].id}` ]);
	});

	it('marks the cards the user saved or made favorite', () => {
		TestBed.configureTestingModule({ providers: [ provideRouter([]) ] });
		const fixture = TestBed.createComponent(AnimationRowComponent);
		fixture.componentRef.setInput('id', 'hoy');
		fixture.componentRef.setInput('title', 'Más gustadas hoy');
		fixture.componentRef.setInput('animations', COMMUNITY.slice(0, 2));
		fixture.componentRef.setInput('saved', new Set([ COMMUNITY[0].id ]));
		fixture.componentRef.setInput('favorites', new Set([ COMMUNITY[1].id ]));
		fixture.detectChanges();
		const element = fixture.nativeElement as HTMLElement;
		const pressed = (name: string) => [ ...element.querySelectorAll(`button[aria-label^="${name}"]`) ].map((button) => button.getAttribute('aria-pressed'));

		expect(pressed('Guardar')).toEqual([ 'true', 'false' ]);
		expect(pressed('Favorito')).toEqual([ 'false', 'true' ]);
	});

	it('tells which animation was liked', () => {
		const { fixture, element } = createRow();
		const ids: string[] = [];
		fixture.componentInstance.toggled.subscribe((id) => ids.push(id));

		(element.querySelectorAll('li')[2].querySelector('button') as HTMLButtonElement).click();

		expect(ids).toEqual([ COMMUNITY[2].id ]);
	});

	it('scrolls by most of its width with the arrows, without animating if the user asked for less motion', () => {
		const { element, row } = createRow();
		const list = element.querySelector('ul') as HTMLElement;
		const scrolls: ScrollToOptions[] = [];
		Object.defineProperty(list, 'clientWidth', { value: 500 });
		list.scrollBy = ((options: ScrollToOptions) => scrolls.push(options)) as typeof list.scrollBy;
		window.matchMedia = ((query: string) => ({ matches: query.includes('reduce') })) as typeof window.matchMedia;

		row.scroll(1);
		row.scroll(-1);

		expect(scrolls).toEqual([ { left: 400, behavior: 'auto' }, { left: -400, behavior: 'auto' } ]);
	});

	it('disables the arrow that has nowhere to go', () => {
		const { fixture, element } = createRow();
		const [ back, next ] = [ ...element.querySelectorAll('section button[aria-label]') ] as HTMLButtonElement[];
		const list = element.querySelector('ul') as HTMLElement;
		Object.defineProperty(list, 'clientWidth', { value: 300 });
		Object.defineProperty(list, 'scrollWidth', { value: 900 });

		list.scrollLeft = 0;
		list.dispatchEvent(new Event('scroll'));
		fixture.detectChanges();

		expect(back.disabled).toBe(true);
		expect(next.disabled).toBe(false);

		list.scrollLeft = 600;
		list.dispatchEvent(new Event('scroll'));
		fixture.detectChanges();

		expect(back.disabled).toBe(false);
		expect(next.disabled).toBe(true);
	});

	it('puts the arrows at the sides of the row as tall buttons with a pixel border in the middle, with a pixel-art chevron, hidden until the pointer is over it, and hides the scroll bar', () => {
		const { element } = createRow();
		const list = element.querySelector('ul') as HTMLElement;
		const arrows = [ ...(list.parentElement as HTMLElement).querySelectorAll(':scope > button') ] as HTMLButtonElement[];

		expect(arrows.map((arrow) => arrow.getAttribute('aria-label'))).toEqual([ 'Anteriores: Más gustadas hoy', 'Siguientes: Más gustadas hoy' ]);

		for (const arrow of arrows) {
			expect(arrow.classList.contains('opacity-0')).toBe(true);
			expect(arrow.classList.contains('group-hover/row:enabled:opacity-100')).toBe(true);
			expect(arrow.classList.contains('group-focus-within/row:enabled:opacity-100')).toBe(true);
			expect(arrow.classList.contains('pointer-fine:grid')).toBe(true);

			// They fade, they do not switch: a visible/hidden switch would make them vanish at once.
			expect(arrow.classList.contains('duration-300')).toBe(true);
			expect(arrow.classList.contains('transition-[opacity,background-color]')).toBe(true);
			expect(arrow.classList.contains('disabled:pointer-events-none')).toBe(true);
			expect(arrow.classList.contains('disabled:invisible')).toBe(false);
		}

		expect(arrows[0].classList.contains('left-1.5')).toBe(true);
		expect(arrows[1].classList.contains('right-1.5')).toBe(true);

		for (const arrow of arrows)
			expect([ 'top-1/2', '-translate-y-1/2', 'h-16', 'w-9', 'pixel-frame' ].every((name) => arrow.classList.contains(name)), arrow.className).toBe(true);

		for (const arrow of arrows) {
			const icon = arrow.querySelector('svg') as SVGElement;

			expect(icon.getAttribute('shape-rendering')).toBe('crispEdges');
			expect(icon.getAttribute('viewBox')).toBe('0 0 6 9');
			expect(arrow.querySelectorAll('path')).toHaveLength(1);
		}

		expect(list.classList.contains('[scrollbar-width:none]')).toBe(true);
	});

	describe('with the keyboard', () => {
		/**
		 * The buttons that cover the cards of the row, which the keyboard focuses.
		 */
		function coversOf (element: HTMLElement): HTMLButtonElement[] {
			return [ ...element.querySelectorAll<HTMLButtonElement>('app-animation-card article > button') ];
		}

		/**
		 * Presses a key on an element of the row.
		 */
		function press (target: HTMLElement, key: string): KeyboardEvent {
			const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
			target.dispatchEvent(event);

			return event;
		}

		it('is a single stop of the Tab key: the first card', () => {
			const { element } = createRow();

			expect(coversOf(element).map((cover) => cover.getAttribute('tabindex'))).toEqual([ '0', '-1', '-1' ]);
		});

		it('moves the focus to the next and the previous card of the same line with the arrows, and makes it the one Tab reaches', () => {
			const { fixture, element } = createRow();
			document.body.appendChild(element);
			const covers = (): HTMLButtonElement[] => coversOf(element);

			covers()[0].focus();
			const event = press(covers()[0], 'ArrowRight');
			fixture.detectChanges();

			expect(event.defaultPrevented).toBe(true);
			expect(document.activeElement).toBe(covers()[2]);
			expect(covers().map((cover) => cover.getAttribute('tabindex'))).toEqual([ '-1', '-1', '0' ]);

			press(covers()[2], 'ArrowLeft');
			fixture.detectChanges();
			expect(document.activeElement).toBe(covers()[0]);
			element.remove();
		});

		it('goes to the last card with End and the first with Home, and stays put at either end', () => {
			const { fixture, element } = createRow();
			document.body.appendChild(element);
			const covers = (): HTMLButtonElement[] => coversOf(element);

			covers()[0].focus();
			press(covers()[0], 'ArrowLeft');
			expect(document.activeElement).toBe(covers()[0]);

			press(covers()[0], 'End');
			fixture.detectChanges();
			expect(document.activeElement).toBe(covers()[2]);

			press(covers()[2], 'ArrowRight');
			expect(document.activeElement).toBe(covers()[2]);

			press(covers()[2], 'Home');
			fixture.detectChanges();
			expect(document.activeElement).toBe(covers()[0]);
			element.remove();
		});

		it('moves between the two lines with the up and down arrows, and stays put on the line it is already on', () => {
			const { fixture, element } = createRow();
			document.body.appendChild(element);
			const covers = (): HTMLButtonElement[] => coversOf(element);

			covers()[0].focus();
			press(covers()[0], 'ArrowUp');
			expect(document.activeElement).toBe(covers()[0]);

			press(covers()[0], 'ArrowDown');
			fixture.detectChanges();
			expect(document.activeElement).toBe(covers()[1]);

			press(covers()[1], 'ArrowDown');
			expect(document.activeElement).toBe(covers()[1]);

			press(covers()[1], 'ArrowRight');
			fixture.detectChanges();
			expect(document.activeElement).toBe(covers()[2]);

			// The last column has no card below: down stays on the top one.
			press(covers()[2], 'ArrowDown');
			expect(document.activeElement).toBe(covers()[2]);

			press(covers()[2], 'ArrowLeft');
			press(covers()[0], 'ArrowDown');
			press(covers()[1], 'ArrowUp');
			fixture.detectChanges();
			expect(document.activeElement).toBe(covers()[0]);
			element.remove();
		});

		it('leaves the up and down arrows to scroll the page while only the pointer is on a card', () => {
			const { element } = createRow();
			document.body.appendChild(element);
			(document.activeElement as HTMLElement | null)?.blur();

			element.querySelector('app-animation-card [data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));

			expect(press(document.body, 'ArrowDown').defaultPrevented).toBe(false);
			expect(press(document.body, 'ArrowUp').defaultPrevented).toBe(false);
			element.remove();
		});

		it('goes on from the card under the pointer, without clicking first, and the focus follows', () => {
			const { fixture, element } = createRow();
			document.body.appendChild(element);
			const cards = [ ...element.querySelectorAll<HTMLElement>('app-animation-card') ];
			(document.activeElement as HTMLElement | null)?.blur();

			cards[1].querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			fixture.detectChanges();
			expect(cards[1].getAttribute('data-open')).toBe('pointer');

			const event = press(document.body, 'ArrowRight');
			fixture.detectChanges();

			expect(event.defaultPrevented).toBe(true);
			expect(document.activeElement).toBe(coversOf(element)[2]);
			expect(cards[2].getAttribute('data-open')).toBe('keyboard');
			expect(cards[1].hasAttribute('data-open')).toBe(false);
			element.remove();
		});

		it('keeps one card open at a time when the keyboard moves while the pointer stays on another card', () => {
			const { fixture, element } = createRow();
			document.body.appendChild(element);
			const cards = [ ...element.querySelectorAll<HTMLElement>('app-animation-card') ];
			(document.activeElement as HTMLElement | null)?.blur();

			cards[0].querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			press(document.body, 'ArrowRight');
			press(document.activeElement as HTMLElement, 'ArrowRight');
			fixture.detectChanges();

			expect(cards.map((card) => card.getAttribute('data-open'))).toEqual([ null, null, 'keyboard' ]);

			cards[0].dispatchEvent(new PointerEvent('pointerleave'));
			fixture.detectChanges();
			expect(cards[2].getAttribute('data-open')).toBe('keyboard');

			cards[1].querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			fixture.detectChanges();
			expect(cards.map((card) => card.getAttribute('data-open'))).toEqual([ null, 'pointer', null ]);
			element.remove();
		});

		it('leaves Home and End to the page while only the pointer is on a card, and keys alone while a field has the focus', () => {
			const { element } = createRow();
			document.body.appendChild(element);
			const field = document.createElement('input');
			document.body.appendChild(field);
			const cards = [ ...element.querySelectorAll<HTMLElement>('app-animation-card') ];
			(document.activeElement as HTMLElement | null)?.blur();

			cards[0].querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			expect(press(document.body, 'End').defaultPrevented).toBe(false);

			field.focus();
			expect(press(field, 'ArrowRight').defaultPrevented).toBe(false);
			field.remove();
			element.remove();
		});

		it('leaves arrows with Alt, Ctrl or Meta to the browser', () => {
			const { element } = createRow();
			document.body.appendChild(element);
			coversOf(element)[0].focus();

			const event = new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true, cancelable: true });
			coversOf(element)[0].dispatchEvent(event);

			expect(event.defaultPrevented).toBe(false);
			element.remove();
		});

		it('scrolls, smoothly, so that the expanded card of the card it moves to is in view', () => {
			const { element } = createRow();
			const list = element.querySelector('ul') as HTMLElement;
			const items = [ ...list.children ] as HTMLElement[];
			const scrollTo = vi.fn();
			const fontSize = parseFloat(getComputedStyle(document.documentElement).fontSize || '16');

			list.scrollTo = scrollTo as unknown as typeof list.scrollTo;
			window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
			Object.defineProperty(list, 'clientWidth', { value: 700 });
			Object.defineProperty(list, 'scrollWidth', { value: 3000 });
			list.getBoundingClientRect = () => ({ left: 0, right: 700 }) as DOMRect;
			items.forEach((item, index) => {
				item.getBoundingClientRect = () => ({ left: index * 500 }) as DOMRect;
			});

			document.body.appendChild(element);
			coversOf(element)[0].focus();
			press(coversOf(element)[0], 'ArrowRight');
			element.remove();

			// Right goes to the next card of the same line: the third one.
			const least = 1000 + 34 * fontSize + 48 - 700;

			expect(scrollTo).toHaveBeenCalledTimes(1);
			expect(scrollTo.mock.calls[0][0].behavior).toBe('smooth');
			expect(scrollTo.mock.calls[0][0].left).toBe([ 0, 500, 1000 ].find((stop) => least <= stop && 1000 >= stop) ?? 1000);
		});
	});
});
