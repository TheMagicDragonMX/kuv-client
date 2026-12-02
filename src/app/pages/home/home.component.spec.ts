import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { environment } from '@environment';
import { FeedCreation } from '../../models';
import { CurrentUser } from '../../services/current-user.service';
import { SnackbarService } from '../../services/snackbar.service';
import { ThemeService } from '../../services/theme.service';
import { EMPTY_SECTIONS } from './home-data';
import { HomePage } from './home.component';

/**
 * Two creations as the API answers them: the first has a video and an author with a picture.
 */
const CREATIONS: FeedCreation[] = [
	{ id: 7, title: 'Corazón que late', description: 'Un corazón rosa que late en cada cara.', authorId: 1, authorUsername: 'lunapixel', authorPhoto: '/users/1/photo?v=1', hasVideo: true, createdAt: '2026-10-28T10:00:00Z', likes: 4, likedByViewer: true },
	{ id: 6, title: 'Lluvia de LEDs', description: null, authorId: 2, authorUsername: 'toño_dev', authorPhoto: null, hasVideo: false, createdAt: '2026-10-27T10:00:00Z', likes: 0, likedByViewer: false },
];

/**
 * Creates the page, and answers the request for the newest animations with the creations (or does
 * not answer it when none are given). The request for the top animation is answered with `top`
 * (null is the API's 204), or with nothing when the newest are answered and `top` is not given; it
 * is left pending otherwise.
 */
function createPage (creations?: FeedCreation[], top?: FeedCreation | null) {
	TestBed.configureTestingModule({ providers: [ provideRouter([]), provideHttpClient(), provideHttpClientTesting() ] });

	const fixture = TestBed.createComponent(HomePage);
	const http = TestBed.inject(HttpTestingController);
	fixture.detectChanges();

	const request = http.expectOne((candidate) => candidate.url === `${environment.apiUrl}/feed/new`);
	const topRequest = http.expectOne((candidate) => candidate.url === `${environment.apiUrl}/feed/top`);

	if (undefined !== top || creations) {
		topRequest.flush(top ?? null, top ? {} : { status: 204, statusText: 'No Content' });
		fixture.detectChanges();
	}

	if (creations) {
		request.flush(creations);
		fixture.detectChanges();
	}

	return { fixture, http, request, topRequest, element: fixture.nativeElement as HTMLElement };
}

describe('HomePage', () => {
	afterEach(() => TestBed.inject(HttpTestingController).verify());

	it('has one title, and a row for the new animations and one for each other section', () => {
		const { element } = createPage(CREATIONS);

		expect(element.querySelectorAll('h1')).toHaveLength(1);
		expect(element.querySelectorAll('app-animation-row')).toHaveLength(1 + EMPTY_SECTIONS.length);
		expect(element.querySelector('app-animation-row h2')?.textContent).toContain('Nuevas animaciones');
	});

	it('asks the API for the newest animations and shows them in the first row, with the other rows empty', () => {
		const { element, request } = createPage(CREATIONS);
		const rows = [ ...element.querySelectorAll('app-animation-row') ];

		expect(request.request.params.get('limit')).toBe('20');
		expect(rows[0].querySelectorAll('app-animation-card')).toHaveLength(2);
		expect(rows[0].querySelector('app-animation-card')?.textContent).toContain('lunapixel');

		for (const row of rows.slice(1)) {
			expect(row.querySelectorAll('app-animation-card')).toHaveLength(0);
			expect(row.querySelectorAll('app-animation-empty-card')).toHaveLength(1);
		}
	});

	it('gives the video only to the animations that have one', () => {
		const { element } = createPage(CREATIONS);
		const videos = [ ...element.querySelectorAll('app-animation-row:first-of-type app-animation-card') ].map((card) => card.querySelector('video')?.getAttribute('src') ?? null);

		expect(videos[0]).toContain('/creations/7/video');
		expect(videos[1]).toBeNull();
	});

	it('shows skeleton cards until the animations arrive, and then that there are none if there are none', () => {
		const { fixture, request, element } = createPage();
		const first = (): Element => element.querySelector('app-animation-row') as Element;

		expect(first().querySelectorAll('app-animation-skeleton-card').length).toBeGreaterThan(0);
		expect(first().querySelector('app-animation-empty-card')).toBeNull();

		request.flush([]);
		fixture.detectChanges();

		expect(first().querySelector('app-animation-skeleton-card')).toBeNull();
		expect(first().querySelector('app-animation-empty-card')?.textContent).toContain('Aún no hay animaciones');
	});

	it('says the animations could not be loaded when the request fails', () => {
		const { fixture, request, element } = createPage();
		const snackbar = TestBed.inject(SnackbarService);

		request.flush(null, { status: 500, statusText: 'Server Error' });
		fixture.detectChanges();

		expect(snackbar.messages()[0]?.text).toContain('No se pudieron cargar');
		expect(element.querySelector('app-animation-empty-card')?.textContent).toContain('Aún no hay animaciones');
		snackbar.clear();
	});

	it('leads to the editor to make an animation', () => {
		const { element } = createPage(CREATIONS);
		const link = [ ...element.querySelectorAll('main a') ].find((anchor) => anchor.textContent?.includes('Crear animación'));

		expect(link?.getAttribute('href')).toBe('/editor');
	});

	it('has the mascot greet the user by name once the profile is known', () => {
		const { fixture, element } = createPage();
		const bubble = (): string => element.querySelector('app-mascot-says')?.textContent ?? '';

		expect(bubble()).toContain('¡Hola!');

		TestBed.inject(CurrentUser).set({ id: 1, username: 'ana', email: 'ana@example.com', bio: null, photo: null, followers: 0, following: 0, followsYou: false, youFollow: false, isYou: true, isSuperAdmin: false });
		fixture.detectChanges();

		expect(bubble()).toContain('¡Hola, ana!');
	});

	it('brings no header of its own: the layout around it has it', () => {
		const { element } = createPage(CREATIONS);

		expect(element.querySelector('app-site-header')).toBeNull();
	});

	it('marks the animations the user already liked, counting their like once', () => {
		const { element } = createPage(CREATIONS);
		const buttons = [ ...element.querySelectorAll('app-animation-card') ].map((card) => card.querySelector('button') as HTMLButtonElement);

		expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual([ 'true', 'false' ]);
		expect(buttons[0].textContent?.trim()).toBe('4');
	});

	it('likes an animation through the API and takes the like back on the second press', () => {
		const { fixture, http, element } = createPage(CREATIONS);
		const button = (): HTMLButtonElement => element.querySelectorAll('app-animation-card')[1].querySelector('button') as HTMLButtonElement;
		const like = `${environment.apiUrl}/creations/6/like`;

		button().click();
		fixture.detectChanges();

		expect(button().getAttribute('aria-pressed')).toBe('true');
		expect(button().textContent?.trim()).toBe('1');

		// A press while the like is on its way is left alone.
		button().click();
		http.expectOne({ method: 'PUT', url: like }).flush(null, { status: 204, statusText: 'No Content' });
		fixture.detectChanges();

		expect(button().getAttribute('aria-pressed')).toBe('true');

		button().click();
		fixture.detectChanges();
		http.expectOne({ method: 'DELETE', url: like }).flush(null, { status: 204, statusText: 'No Content' });

		expect(button().getAttribute('aria-pressed')).toBe('false');
		expect(button().textContent?.trim()).toBe('0');
	});

	it('puts the like back as it was and says so when the API fails', () => {
		const { fixture, http, element } = createPage(CREATIONS);
		const snackbar = TestBed.inject(SnackbarService);
		const button = (): HTMLButtonElement => element.querySelectorAll('app-animation-card')[1].querySelector('button') as HTMLButtonElement;

		button().click();
		http.expectOne({ method: 'PUT', url: `${environment.apiUrl}/creations/6/like` }).flush(null, { status: 500, statusText: 'Server Error' });
		fixture.detectChanges();

		expect(button().getAttribute('aria-pressed')).toBe('false');
		expect(snackbar.messages()[0]?.text).toContain('me gusta');
		snackbar.clear();
	});

	it('navigates to the animation details page when clicked to view', () => {
		const { element } = createPage(CREATIONS);
		const router = TestBed.inject(Router);
		const spy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

		(element.querySelector('app-animation-card button[aria-label^="Visualizar"]') as HTMLButtonElement).click();

		expect(spy).toHaveBeenCalledWith([ '/animation', '7' ]);
	});

	it('saves an animation and adds it to the favorites, and takes them back', () => {
		const { fixture, element } = createPage(CREATIONS);
		const button = (name: string): HTMLButtonElement => element.querySelector(`app-animation-card button[aria-label^="${name}"]`) as HTMLButtonElement;

		for (const name of [ 'Guardar', 'Favorito' ]) {
			button(name).click();
			fixture.detectChanges();
			expect(button(name).getAttribute('aria-pressed'), name).toBe('true');

			button(name).click();
			fixture.detectChanges();
			expect(button(name).getAttribute('aria-pressed'), name).toBe('false');
		}
	});

	describe('the top animation', () => {
		it('shows skeletons while it loads, and then the animation big, with its author, its description and the mascot next to it', () => {
			const { fixture, topRequest, element } = createPage();
			const top = (): HTMLElement => element.querySelector('app-top-animation') as HTMLElement;

			expect(top().querySelector('[role="status"]')?.textContent).toContain('Cargando');
			expect(top().querySelector('app-mascot-says')).not.toBeNull();

			topRequest.flush(CREATIONS[0]);
			fixture.detectChanges();

			expect(top().querySelector('[role="status"]')).toBeNull();
			expect(top().querySelector('h2')?.textContent).toContain('Corazón que late');
			expect(top().textContent).toContain('lunapixel');
			expect(top().textContent).toContain('Un corazón rosa que late en cada cara.');
			expect(top().querySelector('video')?.getAttribute('src')).toContain('/creations/7/video');
			expect(top().querySelector('app-mascot-says')).not.toBeNull();
		});

		it('has the mascot praise it with a phrase picked at random, on one line', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0);
			const { element } = createPage(CREATIONS, CREATIONS[0]);
			const bubble = element.querySelector('app-mascot-says p') as HTMLElement;

			expect(bubble.textContent).toContain('¿Qué te parece? Impresionante, ¿no?');
			expect(bubble.classList.contains('truncate')).toBe(true);
			vi.restoreAllMocks();
		});

		it('plays the video recorded over the background of the theme, which is the color of the stage', () => {
			const { fixture, element } = createPage(CREATIONS, CREATIONS[0]);
			const theme = TestBed.inject(ThemeService);
			const video = (): string => element.querySelector('app-top-animation video')?.getAttribute('src') ?? '';
			const first = theme.theme();

			expect(video()).toContain(`theme=${first}`);

			theme.toggle();
			fixture.detectChanges();

			expect(video()).toContain(`theme=${theme.theme()}`);
			expect(theme.theme()).not.toBe(first);
			expect(element.querySelector('app-animation-card video')?.getAttribute('src') ?? 'theme=dark').toContain('theme=dark');
			theme.toggle();
		});

		it('says when its author wrote no description, and draws its LEDs when it has no video', () => {
			const { element } = createPage(CREATIONS, CREATIONS[1]);
			const top = element.querySelector('app-top-animation') as HTMLElement;

			expect(top.textContent).toContain('no escribió una descripción');
			expect(top.querySelector('video')).toBeNull();
			expect(top.querySelectorAll('.group\\/top .rounded-full')).toHaveLength(64);
		});

		it('goes to the animation details page from its button and from its card', () => {
			const { element } = createPage(CREATIONS, CREATIONS[0]);
			const spy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
			const top = element.querySelector('app-top-animation') as HTMLElement;
			const button = [ ...top.querySelectorAll('button') ].find((candidate) => candidate.textContent?.includes('Ver animación')) as HTMLButtonElement;

			button.click();
			expect(spy).toHaveBeenLastCalledWith([ '/animation', '7' ]);

			(top.querySelector('.group\\/top') as HTMLElement).click();
			expect(spy).toHaveBeenCalledTimes(2);
		});

		it('shows its likes in a button on the card that likes it without opening it', () => {
			const { fixture, http, element } = createPage(CREATIONS, CREATIONS[0]);
			const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
			const button = (): HTMLButtonElement => element.querySelector('app-top-animation .group\\/top button') as HTMLButtonElement;

			expect(button().getAttribute('aria-pressed')).toBe('true');
			expect(button().textContent?.trim()).toBe('4');

			button().click();
			fixture.detectChanges();
			http.expectOne({ method: 'DELETE', url: `${environment.apiUrl}/creations/7/like` }).flush(null, { status: 204, statusText: 'No Content' });
			fixture.detectChanges();

			expect(button().getAttribute('aria-pressed')).toBe('false');
			expect(button().textContent?.trim()).toBe('3');
			expect(navigate).not.toHaveBeenCalled();

			// The card of the same animation in the row follows the like.
			expect(element.querySelector('app-animation-card button')?.getAttribute('aria-pressed')).toBe('false');
		});

		it('leaves only the mascot when it cannot be loaded', () => {
			const { fixture, topRequest, element } = createPage();
			const snackbar = TestBed.inject(SnackbarService);

			topRequest.flush(null, { status: 500, statusText: 'Server Error' });
			fixture.detectChanges();

			const top = element.querySelector('app-top-animation') as HTMLElement;

			expect(snackbar.messages()[0]?.text).toContain('animación destacada');
			expect(top.querySelector('h2')).toBeNull();
			expect(top.querySelector('[role="status"]')).toBeNull();
			expect(top.querySelector('app-mascot-says')).not.toBeNull();
			snackbar.clear();
		});

		it('shows no animation when the API has none (204)', () => {
			const { element } = createPage(CREATIONS, null);
			const top = element.querySelector('app-top-animation') as HTMLElement;

			expect(top.querySelector('h2')).toBeNull();
			expect(top.querySelector('app-mascot-says')).not.toBeNull();
		});
	});
});
