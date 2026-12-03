import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AnimationCardComponent } from './animation-card.component';
import { CommunityAnimation } from './home-data';

/**
 * An animation to show.
 */
const ANIMATION: CommunityAnimation = { id: 'corazon', title: 'Corazón que late', author: 'lunapixel', likes: 1200, createdAt: '2026-10-28', category: 'Arte', art: 'heart' };

/**
 * Creates a card for the animation.
 */
function createCard (liked = false) {
	const fixture = TestBed.createComponent(AnimationCardComponent);
	fixture.componentRef.setInput('animation', ANIMATION);
	fixture.componentRef.setInput('liked', liked);
	fixture.detectChanges();

	return { fixture, element: fixture.nativeElement as HTMLElement };
}

describe('AnimationCardComponent', () => {
	it('shows the name, the author and the likes', () => {
		const { element } = createCard();

		expect(element.textContent).toContain('Corazón que late');
		expect(element.textContent).toContain('lunapixel');
		expect(element.querySelector('button')?.textContent).toContain('1.2k');
	});

	it('likes the animation from the like button under the cube, without opening the card or the animation', () => {
		const { fixture, element } = createCard();
		const like = element.querySelector('article button[aria-pressed]') as HTMLButtonElement;
		let toggled = 0;
		let viewed = 0;
		fixture.componentInstance.toggled.subscribe(() => toggled++);
		fixture.componentInstance.viewed.subscribe(() => viewed++);

		const press = new PointerEvent('pointerdown', { cancelable: true });
		like.dispatchEvent(press);
		like.click();
		fixture.detectChanges();

		expect(press.defaultPrevented).toBe(true);
		expect(toggled).toBe(1);
		expect(viewed).toBe(0);
		expect(element.hasAttribute('data-open')).toBe(false);
	});

	it('bursts pixels out from behind the heart when the user likes the animation, not when they take the like back', () => {
		const { fixture, element } = createCard();
		const like = element.querySelector('article button[aria-pressed]') as HTMLButtonElement;
		const pixels = (): number => like.querySelectorAll('app-pixel-burst span').length;

		expect(pixels()).toBe(0);

		like.click();
		fixture.detectChanges();
		expect(pixels()).toBe(10);

		fixture.componentRef.setInput('liked', true);
		fixture.detectChanges();
		const burst = like.querySelector('app-pixel-burst span');

		like.click();
		fixture.detectChanges();
		expect(like.querySelector('app-pixel-burst span')).toBe(burst);
	});

	it('bounces the like button each time it is pressed, liking or taking the like back', () => {
		const { fixture, element } = createCard();
		const like = element.querySelector('article button[aria-pressed]') as HTMLButtonElement;
		const bounce = (): string[] => [ ...like.classList ].filter((name) => name.startsWith('animate-like-bounce'));

		expect(bounce()).toEqual([]);

		like.click();
		fixture.detectChanges();
		expect(bounce()).toEqual([ 'animate-like-bounce-a' ]);

		fixture.componentRef.setInput('liked', true);
		like.click();
		fixture.detectChanges();
		expect(bounce()).toEqual([ 'animate-like-bounce-b' ]);
	});

	it('draws the 64 LEDs of the picture and hides them from screen readers', () => {
		const { element } = createCard();
		const picture = element.querySelector('[aria-hidden="true"]') as HTMLElement;

		expect(picture.querySelectorAll('.grid-cols-8 .rounded-full')).toHaveLength(64);
		expect(picture.querySelectorAll('.grid-cols-8 .bg-led-pink').length).toBeGreaterThan(0);
	});

	it('plays the video of the animation in a loop, muted, instead of the drawing when there is one', () => {
		const fixture = TestBed.createComponent(AnimationCardComponent);
		fixture.componentRef.setInput('animation', { ...ANIMATION, video: 'corazon.webm' });
		fixture.detectChanges();
		const element = fixture.nativeElement as HTMLElement;
		const picture = element.querySelector('article [aria-hidden="true"]') as HTMLElement;
		const video = picture.querySelector('video') as HTMLVideoElement;

		expect(video.getAttribute('src')).toBe('corazon.webm');
		expect(video.loop).toBe(true);
		expect(video.muted).toBe(true);
		expect(picture.querySelectorAll('.grid-cols-8')).toHaveLength(0);
	});

	/**
	 * A card for an animation with a video, with its picture, video and loader.
	 */
	function createLoadingCard () {
		const fixture = TestBed.createComponent(AnimationCardComponent);
		fixture.componentRef.setInput('animation', { ...ANIMATION, video: 'corazon.webm' });
		fixture.detectChanges();
		const element = fixture.nativeElement as HTMLElement;
		const picture = element.querySelector('article [aria-hidden="true"]') as HTMLElement;

		return { fixture, picture, video: picture.querySelector('video') as HTMLVideoElement, loader: () => picture.querySelector('app-pixel-loader') as HTMLElement };
	}

	it('moves pixels around over the video while it loads', () => {
		const { loader } = createLoadingCard();

		expect(loader().classList.contains('opacity-100')).toBe(true);
		expect(loader().querySelectorAll('.animate-pixel-beat').length).toBeGreaterThan(0);
	});

	it('fades the pixels out, and stops them, once the video has its first frame', () => {
		const { fixture, video, loader } = createLoadingCard();

		video.dispatchEvent(new Event('loadeddata'));
		fixture.detectChanges();

		expect(loader().classList.contains('opacity-0')).toBe(true);
		expect(loader().classList.contains('invisible')).toBe(true);
	});

	it('keeps the pixels away when only the access token in the address of the video is renewed', () => {
		const { fixture, video, loader } = createLoadingCard();

		video.dispatchEvent(new Event('loadeddata'));
		fixture.componentRef.setInput('animation', { ...ANIMATION, video: 'corazon.webm?access_token=new' });
		fixture.detectChanges();

		expect(loader().classList.contains('invisible')).toBe(true);
	});

	it('shows the drawing instead when the video cannot be loaded', () => {
		const { fixture, picture, video } = createLoadingCard();

		video.dispatchEvent(new Event('error'));
		fixture.detectChanges();

		expect(picture.querySelector('video')).toBeNull();
		expect(picture.querySelectorAll('.grid-cols-8 .rounded-full')).toHaveLength(64);
	});

	it('opens the animation when the card is pressed, but not when its like button is', () => {
		const { fixture, element } = createCard();
		let viewed = 0;
		let liked = 0;
		fixture.componentInstance.viewed.subscribe(() => viewed++);
		fixture.componentInstance.toggled.subscribe(() => liked++);

		const cover = element.querySelector('article > button') as HTMLButtonElement;

		cover.click();
		expect(viewed).toBe(1);
		expect(cover.getAttribute('aria-label')).toBe('Visualizar: Corazón que late');
		expect(cover.classList.contains('inset-0')).toBe(true);
		expect(cover.classList.contains('cursor-pointer')).toBe(true);

		const like = element.querySelector('article button') as HTMLButtonElement;

		like.click();
		expect(liked).toBe(1);
		expect(viewed).toBe(1);
		expect(like.classList.contains('z-10')).toBe(true);
	});

	it('is in the Tab order only while it is the current card of its row, through the button that covers it', () => {
		const { fixture, element } = createCard();
		const cover = element.querySelector('article > button') as HTMLButtonElement;

		expect(cover.getAttribute('tabindex')).toBe('-1');

		fixture.componentRef.setInput('current', true);
		fixture.detectChanges();
		expect(cover.getAttribute('tabindex')).toBe('0');
		expect((element.querySelector('article button') as HTMLButtonElement).getAttribute('tabindex')).toBe('-1');
	});

	it('takes the focus, on the button that covers it, without scrolling to it', () => {
		const { fixture, element } = createCard();
		const cover = element.querySelector('article > button') as HTMLButtonElement;
		let options: FocusOptions | undefined;
		cover.focus = (given?: FocusOptions) => {
			options = given;
		};

		fixture.componentInstance.focus();

		expect(options).toEqual({ preventScroll: true });
	});

	it('says whether it is liked, and names the animation on the button', () => {
		const { element } = createCard(true);
		const button = element.querySelector('button') as HTMLButtonElement;

		expect(button.getAttribute('aria-pressed')).toBe('true');
		expect(button.getAttribute('aria-label')).toBe('Me gusta: Corazón que late');
	});

	it('counts the like of the user', () => {
		const { fixture } = createCard();
		fixture.componentRef.setInput('animation', { ...ANIMATION, likes: 845 });
		fixture.componentRef.setInput('liked', true);
		fixture.detectChanges();

		expect(fixture.nativeElement.querySelector('button').textContent).toContain('846');
	});

	it('tells when the like button is pressed', () => {
		const { fixture, element } = createCard();
		let pressed = 0;
		fixture.componentInstance.toggled.subscribe(() => pressed += 1);

		(element.querySelector('button') as HTMLButtonElement).click();

		expect(pressed).toBe(1);
	});

	it('shows the author without an @, with a small picture of them before the name', () => {
		const { element } = createCard();
		const author = element.querySelector('app-avatar') as HTMLElement;

		expect(element.textContent).not.toContain('@');
		expect(author.textContent?.trim()).toBe('L');
		expect(author.nextElementSibling?.textContent?.trim()).toBe('lunapixel');
		expect(author.classList.contains('size-5')).toBe(true);
	});

	it('shows the photo of the author when they have one', () => {
		const { fixture, element } = createCard();
		fixture.componentRef.setInput('animation', { ...ANIMATION, authorPhoto: 'data:image/png;base64,AAAA' });
		fixture.detectChanges();

		expect(element.querySelector('app-avatar img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
	});

	it('draws the heart in pixels, always full: gray when not liked and in the color of the likes when liked', () => {
		const notLiked = createCard(false).element.querySelector('button') as HTMLButtonElement;
		const liked = createCard(true).element.querySelector('button') as HTMLButtonElement;

		for (const button of [ notLiked, liked ]) {
			const heart = button.querySelector('svg') as SVGElement;

			expect(heart.getAttribute('viewBox')).toBe('0 0 7 6');
			expect(heart.getAttribute('shape-rendering')).toBe('crispEdges');
			expect(heart.getAttribute('fill')).toBe('currentColor');
			expect(heart.querySelector('path')?.getAttribute('d')).toContain('M0 2h7v1H0z');
		}

		expect(notLiked.classList.contains('text-slate-400')).toBe(true);
		expect(notLiked.classList.contains('text-like')).toBe(false);
		expect(liked.classList.contains('text-like')).toBe(true);
		expect(liked.classList.contains('text-slate-400')).toBe(false);
	});

	describe('expanded', () => {
		/**
		 * The rectangle the card expands into.
		 */
		function panelOf (element: HTMLElement): HTMLElement {
			return element.querySelector('[role="group"]') as HTMLElement;
		}

		/**
		 * The button of the expanded card whose label starts with a name.
		 */
		function buttonOf (element: HTMLElement, name: string): HTMLButtonElement {
			return panelOf(element).querySelector(`button[aria-label^="${name}"]`) as HTMLButtonElement;
		}

		it('is a dark screen as tall as the card: the animation as background, a gradient, the details and the actions', () => {
			const { element } = createCard();
			const panel = panelOf(element);
			const [ background, gradient, details, actions ] = [ ...panel.children ] as HTMLElement[];

			expect(panel.classList.contains('h-full')).toBe(true);
			expect(background).toBe(buttonOf(element, 'Visualizar'));
			expect(background.classList.contains('inset-0')).toBe(true);
			expect(gradient.classList.contains('bg-linear-to-r')).toBe(true);
			expect(gradient.classList.contains('from-black/90')).toBe(true);
			expect(gradient.classList.contains('pointer-events-none')).toBe(true);
			expect(details.querySelector('h3')?.textContent).toContain('Corazón que late');
			expect(actions.getAttribute('aria-label')).toBe('Acciones');
		});

		it('fades the animation in as background once it has opened, and opens the animation when it is pressed', () => {
			const { fixture, element } = createCard();
			const background = buttonOf(element, 'Visualizar');
			let viewed = 0;
			fixture.componentInstance.viewed.subscribe(() => viewed += 1);

			for (const name of [ 'opacity-0', 'group-data-open/card:opacity-100', 'group-data-[open=pointer]/card:delay-500', 'duration-700' ])
				expect(background.classList.contains(name), name).toBe(true);

			background.click();

			expect(viewed).toBe(1);
		});

		it('plays the LEDs, large, as a wave while it has no video, and only while the card is open', () => {
			const { element } = createCard();
			const background = buttonOf(element, 'Visualizar');
			const leds = [ ...background.querySelectorAll('.rounded-full') ] as HTMLElement[];

			expect(background.querySelector('video')).toBeNull();
			expect(leds).toHaveLength(64);
			expect(leds[0].style.animationDelay).toBe('0ms');
			expect(leds[1].style.animationDelay).toBe('90ms');
			expect(leds[9].style.animationDelay).toBe('180ms');
			expect(leds[0].classList.contains('motion-safe:group-data-open/card:animate-led-wave')).toBe(true);
			expect(leds[0].classList.contains('animate-led-wave')).toBe(false);
		});

		/**
		 * A card for an animation with a video, once it has rendered, with its two videos and a
		 * record of which of them are playing.
		 */
		async function createVideoCard () {
			const { fixture, element } = createCard();
			fixture.componentRef.setInput('animation', { ...ANIMATION, video: 'corazon.webm' });
			fixture.detectChanges();
			await fixture.whenStable();

			const preview = element.querySelector('article video') as HTMLVideoElement;
			const video = buttonOf(element, 'Visualizar').querySelector('video') as HTMLVideoElement;
			const playing = new Set<HTMLVideoElement>([ preview ]);

			for (const each of [ preview, video ]) {
				vi.spyOn(each, 'play').mockImplementation(() => {
					playing.add(each);

					return Promise.resolve();
				});
				vi.spyOn(each, 'pause').mockImplementation(() => {
					playing.delete(each);
				});
			}

			return { fixture, element, preview, video, playing };
		}

		it('plays one of its two videos at a time: the card\'s while it is closed, the expanded card\'s while it is open', async () => {
			const { fixture, element, preview, video, playing } = await createVideoCard();

			expect(preview.getAttribute('src')).toBe('corazon.webm');
			expect(video.hasAttribute('src')).toBe(false);
			expect(video.muted).toBe(true);
			expect(video.loop).toBe(true);
			expect(buttonOf(element, 'Visualizar').querySelectorAll('.rounded-full')).toHaveLength(0);

			element.querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			await fixture.whenStable();
			expect(video.getAttribute('src')).toBe('corazon.webm');
			expect([ ...playing ]).toEqual([ video ]);

			element.dispatchEvent(new PointerEvent('pointerleave'));
			await fixture.whenStable();
			expect([ ...playing ]).toEqual([ preview ]);
		});

		it('hands the frame over: the expanded card goes on from where the card was, and the card from where the expanded card got to', async () => {
			const { fixture, element, preview, video } = await createVideoCard();
			Object.defineProperty(video, 'readyState', { get: () => 1 });

			preview.currentTime = 2;
			element.querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			await fixture.whenStable();
			expect(video.currentTime).toBe(2);

			video.currentTime = 0;
			video.dispatchEvent(new Event('loadedmetadata'));
			expect(video.currentTime).toBe(2);

			video.currentTime = 5;
			element.dispatchEvent(new PointerEvent('pointerleave'));
			expect(preview.currentTime).toBe(5);
		});

		it('shows the name, the author, the day and the category on the left, in white over the gradient', () => {
			const { element } = createCard();
			const details = panelOf(element).children[2] as HTMLElement;

			expect(details.classList.contains('left-0')).toBe(true);
			expect(details.classList.contains('text-white')).toBe(true);
			expect(details.classList.contains('pointer-events-none')).toBe(true);
			expect(details.textContent).toContain('lunapixel');
			expect(details.textContent).not.toContain('@');
			expect(details.querySelector('app-avatar')).not.toBeNull();
			expect(details.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-28');
			expect(details.querySelector('time')?.textContent?.trim()).toMatch(/^28 oct\.? 2026$/);
			expect(details.querySelector('dl')?.textContent).toContain('Arte');
		});

		it('puts like, save and favorite in the bottom right corner', () => {
			const { element } = createCard(true);
			const like = buttonOf(element, 'Me gusta');
			const save = buttonOf(element, 'Guardar');
			const favorite = buttonOf(element, 'Favorito');
			const actions = like.parentElement as HTMLElement;

			expect(panelOf(element).querySelectorAll('button')).toHaveLength(4);
			expect([ ...actions.querySelectorAll('button') ]).toEqual([ like, save, favorite ]);
			expect(actions.classList.contains('right-3')).toBe(true);
			expect(actions.classList.contains('bottom-3')).toBe(true);
			expect(like.getAttribute('aria-pressed')).toBe('true');

			for (const button of [ like, save, favorite ]) {
				expect(button.classList.contains('h-11'), button.getAttribute('aria-label') ?? '').toBe(true);
				expect(button.querySelector('svg')?.getAttribute('shape-rendering')).toBe('crispEdges');
			}

			for (const button of [ save, favorite ])
				expect(button.textContent?.trim()).toBe('');
		});

		it('tells when like, see, save or favorite is pressed in it', () => {
			const { fixture, element } = createCard();
			const pressed: string[] = [];
			fixture.componentInstance.toggled.subscribe(() => pressed.push('like'));
			fixture.componentInstance.viewed.subscribe(() => pressed.push('view'));
			fixture.componentInstance.saveToggled.subscribe(() => pressed.push('save'));
			fixture.componentInstance.favoriteToggled.subscribe(() => pressed.push('favorite'));

			for (const name of [ 'Me gusta', 'Visualizar', 'Guardar', 'Favorito' ])
				buttonOf(element, name).click();

			expect(pressed).toEqual([ 'like', 'view', 'save', 'favorite' ]);
		});

		it('lights like, save and favorite in the color of their LED when they are on, and leaves them dark when not', () => {
			const { fixture, element } = createCard();
			const like = buttonOf(element, 'Me gusta');
			const save = buttonOf(element, 'Guardar');
			const favorite = buttonOf(element, 'Favorito');

			for (const button of [ like, save, favorite ])
				expect(button.classList.contains('bg-black/45')).toBe(true);

			fixture.componentRef.setInput('liked', true);
			fixture.componentRef.setInput('saved', true);
			fixture.componentRef.setInput('favorite', true);
			fixture.detectChanges();

			expect(like.classList.contains('text-led-pink')).toBe(true);
			expect(save.getAttribute('aria-pressed')).toBe('true');
			expect(save.classList.contains('text-led-cyan')).toBe(true);
			expect(favorite.getAttribute('aria-pressed')).toBe('true');
			expect(favorite.classList.contains('text-led-yellow')).toBe(true);
		});

		it('puts like, save and favorite in the Tab order while it is the current card, but not the animation, which the card itself is', () => {
			const { fixture, element } = createCard();

			for (const name of [ 'Me gusta', 'Guardar', 'Favorito', 'Visualizar' ])
				expect(buttonOf(element, name).getAttribute('tabindex'), name).toBe('-1');

			fixture.componentRef.setInput('current', true);
			fixture.detectChanges();

			for (const name of [ 'Me gusta', 'Guardar', 'Favorito' ])
				expect(buttonOf(element, name).getAttribute('tabindex'), name).toBe('0');

			expect(buttonOf(element, 'Visualizar').getAttribute('tabindex')).toBe('-1');
		});

		it('grows the way that fits where the card will be once the row has scrolled to it', () => {
			const { fixture, element } = createCard();
			const list = document.createElement('ul');
			list.setAttribute('role', 'list');
			list.appendChild(element);
			document.body.appendChild(list);
			list.getBoundingClientRect = () => ({ left: 0, right: 1000 }) as DOMRect;
			element.getBoundingClientRect = () => ({ left: 900 }) as DOMRect;

			fixture.componentInstance.open('keyboard', 700);
			fixture.detectChanges();

			expect(panelOf(element).classList.contains('left-0')).toBe(true);
			list.remove();
		});

		it('is hidden until the card opens: after a moment under the pointer, at once with the keyboard', () => {
			const { fixture, element } = createCard();
			const panel = panelOf(element);

			for (const name of [ 'invisible', 'opacity-0', 'w-full', 'group-data-open/card:visible', 'group-data-open/card:w-[34rem]', 'group-data-[open=pointer]/card:delay-300' ])
				expect(panel.classList.contains(name), name).toBe(true);

			expect(element.hasAttribute('data-open')).toBe(false);

			element.querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			fixture.detectChanges();
			expect(element.getAttribute('data-open')).toBe('pointer');

			element.dispatchEvent(new PointerEvent('pointerleave'));
			fixture.detectChanges();
			expect(element.hasAttribute('data-open')).toBe(false);

			(element.querySelector('article > button') as HTMLButtonElement).dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
			fixture.detectChanges();
			expect(element.getAttribute('data-open')).toBe('keyboard');
		});

		it('opens only from the cube: not from the text, and closing when the pointer goes on to the text before it shows', () => {
			const { fixture, element } = createCard();
			const cube = element.querySelector('[data-cube-zone]') as HTMLElement;
			const text = element.querySelector('h3') as HTMLElement;

			text.dispatchEvent(new PointerEvent('pointerenter'));
			element.dispatchEvent(new PointerEvent('pointerenter'));
			fixture.detectChanges();
			expect(element.hasAttribute('data-open')).toBe(false);

			cube.dispatchEvent(new PointerEvent('pointerenter'));
			cube.dispatchEvent(new PointerEvent('pointerleave', { relatedTarget: text }));
			fixture.detectChanges();
			expect(element.hasAttribute('data-open')).toBe(false);

			cube.dispatchEvent(new PointerEvent('pointerenter'));
			cube.dispatchEvent(new PointerEvent('pointerleave', { relatedTarget: panelOf(element) }));
			fixture.detectChanges();
			expect(element.getAttribute('data-open')).toBe('pointer');
		});

		it('is the only open card of the page: opening one closes the one that was open, and says so', () => {
			const first = createCard();
			const second = createCard();
			let opened = 0;
			let closed = 0;
			first.fixture.componentInstance.opened.subscribe(() => opened++);
			first.fixture.componentInstance.closed.subscribe(() => closed++);

			first.element.querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			first.fixture.detectChanges();
			expect(opened).toBe(1);

			second.fixture.componentInstance.open('keyboard');
			first.fixture.detectChanges();
			second.fixture.detectChanges();

			expect(closed).toBe(1);
			expect(first.element.hasAttribute('data-open')).toBe(false);
			expect(second.element.getAttribute('data-open')).toBe('keyboard');
		});

		it('lets go of the focus of another card when the pointer comes onto it, so the pointer takes over', () => {
			const first = createCard();
			const second = createCard();
			document.body.append(first.element, second.element);
			const cover = first.element.querySelector('article > button') as HTMLButtonElement;
			cover.removeAttribute('tabindex');
			cover.focus();
			expect(document.activeElement).toBe(cover);

			second.element.querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));

			expect(document.activeElement).not.toBe(cover);
			first.element.remove();
			second.element.remove();
		});

		it('grows to the left when the row has no room for it on the right', () => {
			const { fixture, element } = createCard();
			const list = document.createElement('ul');
			list.setAttribute('role', 'list');
			list.appendChild(element);
			document.body.appendChild(list);
			list.getBoundingClientRect = () => ({ left: 0, right: 1000 }) as DOMRect;

			element.getBoundingClientRect = () => ({ left: 100, right: 308 }) as DOMRect;
			element.querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			fixture.detectChanges();
			expect(panelOf(element).classList.contains('left-0')).toBe(true);

			element.dispatchEvent(new PointerEvent('pointerleave'));
			element.getBoundingClientRect = () => ({ left: 700, right: 908 }) as DOMRect;
			element.querySelector('[data-cube-zone]')?.dispatchEvent(new PointerEvent('pointerenter'));
			fixture.detectChanges();
			expect(panelOf(element).classList.contains('right-0')).toBe(true);

			list.remove();
		});
	});
});
