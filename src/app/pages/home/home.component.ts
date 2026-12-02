import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, WritableSignal, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { MascotMood } from '../../components/kuv-mascot/kuv-mascot.component';
import { MascotSaysComponent } from '../../components/mascot-says/mascot-says.component';
import { WipeLinkDirective } from '../../components/wipe-link.directive';
import { FeedCreation, FeedParams } from '../../models';
import { AuthSession } from '../../services/auth-session.service';
import { MenuSoundService } from '../../services/menu-sound.service';
import { CreationsService } from '../../services/middle/creations.service';
import { FeedService } from '../../services/middle/feed.service';
import { PixelWipeService } from '../../services/pixel-wipe.service';
import { SnackbarService } from '../../services/snackbar.service';
import { Theme, ThemeService } from '../../services/theme.service';
import { AnimationRowComponent } from './animation-row.component';
import { CommunityAnimation, HomeSection, artFor } from './home-data';
import { TopAnimationComponent } from './top-animation.component';

/**
 * How many animations the home page asks for in each row.
 */
const ROW_LIMIT = 20;

/**
 * A row of the home page and where its animations come from.
 */
type SectionSource = {
	/**
	 * Identifies the row.
	 */
	id: string;

	/**
	 * What the row is called.
	 */
	title: string;

	/**
	 * What the row says when it has no animations: how they get there.
	 */
	emptyHint: string;

	/**
	 * Asks the API for the animations of the row.
	 */
	load: (feed: FeedService, params: FeedParams) => Observable<FeedCreation[]>;
};

/**
 * The rows of the home page, in order, each with its own endpoint.
 */
const SECTIONS: SectionSource[] = [
	{ id: 'nuevas', title: 'Nuevas animaciones', emptyHint: 'Cuando alguien comparta una, aparecerá aquí.', load: (feed, params) => feed.newCreations(params) },
	{ id: 'mes', title: 'Las más gustadas del mes', emptyHint: 'Las que reciban me gusta estos días aparecerán aquí.', load: (feed, params) => feed.monthCreations(params) },
	{ id: 'siempre', title: 'Las favoritas de siempre', emptyHint: 'Las que reciban me gusta aparecerán aquí.', load: (feed, params) => feed.allTimeCreations(params) },
	{ id: 'siguiendo', title: 'De quienes sigues', emptyHint: 'Sigue a otras personas para ver aquí lo que crean.', load: (feed, params) => feed.followingCreations(params) },
];

/**
 * What the mascot can say about the top animation, praising it. One is picked at random each time
 * the page opens. They are short, so they fit on one line of its bubble.
 */
const PRAISES = [
	'¿Qué te parece? Impresionante, ¿no?',
	'¡Mira nada más qué maravilla!',
	'¡Esta me encanta! ¿Y a ti?',
	'¡Qué brillo! ¿Verdad que sí?',
	'Uf, ¡esta sí que está genial!',
	'¿Ya la viste? ¡Está increíble!',
	'¡Pura magia de LEDs!',
	'¡Así se ilumina un cubo!',
];

/**
 * Side, in CSS pixels, of the pixels the stage thins out in at its bottom. The same as those of
 * the glow that follows the mouse.
 */
const FRINGE_CELL = 14;

/**
 * Part of the pixels drawn in each row below the stage, from the top: fewer and fewer, so the
 * stage thins out into the page.
 */
const FRINGE_ROWS = [ 0.85, 0.55, 0.3, 0.12 ];

/**
 * Columns of pixels in the drawing of the fringe, which repeats along the width of the page.
 */
const FRINGE_COLUMNS = 61;

/**
 * The pixels below the stage, as a mask: a picture of `FRINGE_COLUMNS` by as many rows as
 * `FRINGE_ROWS`, which repeats sideways. The pixels are chosen by a fixed random sequence, so they
 * are the same on every visit.
 */
const FRINGE = (() => {
	let seed = 7;
	const random = (): number => {
		seed = (seed * 16807) % 2147483647;

		return seed / 2147483647;
	};
	const squares: string[] = [];

	FRINGE_ROWS.forEach((share, row) => {
		for (let column = 0; column < FRINGE_COLUMNS; column++)
			if (share > random())
				squares.push(`M${column * FRINGE_CELL} ${row * FRINGE_CELL}h${FRINGE_CELL}v${FRINGE_CELL}h-${FRINGE_CELL}z`);
	});

	const width = FRINGE_COLUMNS * FRINGE_CELL;
	const height = FRINGE_ROWS.length * FRINGE_CELL;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="${squares.join('')}"/></svg>`;

	return { mask: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, size: `${width}px ${height}px`, height };
})();

/**
 * Milliseconds the mascot keeps a mood after reacting to something, before it calms down again.
 */
const MOOD_TIME = 1600;

/**
 * The home page: the animations the community made for the cube, and the way to make one's own.
 * Below the title is the top animation, big, with the mascot over it; below that, rows to look
 * through: the newest animations, the most liked of the month, the most liked ever and the newest
 * of the people the user follows, each row from its own endpoint and loading on its own. It looks like the menus of the login: the mascot greets the
 * user from its bubble and reacts to what they do, the buttons have pixel borders and every action
 * has a sound.
 */
@Component({
	selector: 'app-home',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [ AnimationRowComponent, MascotSaysComponent, TopAnimationComponent, WipeLinkDirective ],
	templateUrl: './home.component.html',
})
export class HomePage {
	/**
	 * The top animation, shown big above the rows, or null when there is none. Its video is the one
	 * recorded over the background of the theme, which is the color of the stage it is shown on.
	 */
	protected readonly top = computed(() => {
		const creation = this.topCreation();

		return creation ? this.toAnimation(creation, this.theme()) : null;
	});

	/**
	 * True when the user likes the top animation.
	 */
	protected readonly topLiked = computed(() => {
		const top = this.top();

		return !!top && this.liked().has(top.id);
	});

	/**
	 * True while the top animation is being fetched.
	 */
	protected readonly topLoading = signal(true);

	/**
	 * The creations of each row that has them, as the API gave them, by the ID of the row. A row
	 * that is not in it is still being fetched.
	 */
	protected readonly rows = signal<Readonly<Record<string, FeedCreation[]>>>({});

	/**
	 * The rows of the page. The videos of their cards are the ones recorded over the background of
	 * the theme, which is the color of the cards, so they change with it.
	 */
	protected readonly sections = computed<HomeSection[]>(() => {
		const rows = this.rows();
		const theme = this.theme();

		return SECTIONS.map((source) => ({
			id: source.id,
			title: source.title,
			emptyHint: source.emptyHint,
			animations: (rows[source.id] ?? []).map((creation) => this.toAnimation(creation, theme)),
			loading: !(source.id in rows),
		}));
	});

	/**
	 * The mask of the pixels the stage thins out in at its bottom, its size and its height.
	 */
	protected readonly fringe = FRINGE;

	/**
	 * The animations the user liked, by their ID. It starts with the ones the API says they liked,
	 * and changes at once when they press a like button, before the API answers.
	 */
	protected readonly liked = signal<ReadonlySet<string>>(new Set());

	/**
	 * The animations the user saved for later, by their ID.
	 */
	protected readonly saved = signal<ReadonlySet<string>>(new Set());

	/**
	 * The animations the user put into their favorites, by their ID.
	 */
	protected readonly favorites = signal<ReadonlySet<string>>(new Set());

	/**
	 * How the mascot feels: happy for a moment when the user keeps an animation.
	 */
	protected readonly mood = signal<MascotMood>('calm');

	/**
	 * What the mascot says over the top animation, on one line: a phrase praising it, picked at
	 * random when the page opens.
	 */
	protected readonly praise = PRAISES[Math.floor(Math.random() * PRAISES.length)];

	/**
	 * Shows the user a short message.
	 */
	private readonly snackbar = inject(SnackbarService);

	/**
	 * The sounds of the menus.
	 */
	private readonly sound = inject(MenuSoundService);

	/**
	 * Covers the change of page with pixels.
	 */
	private readonly wipe = inject(PixelWipeService);

	/**
	 * The top creation as the API gave it, or null when there is none.
	 */
	private readonly topCreation = signal<FeedCreation | null>(null);

	/**
	 * The theme of the app, which chooses the videos of the top animation and of the cards.
	 */
	private readonly theme = inject(ThemeService).theme;

	/**
	 * Router for navigating to the animation details page.
	 */
	private readonly router = inject(Router);

	/**
	 * Reads the categories of the feed.
	 */
	private readonly feed = inject(FeedService);

	/**
	 * Builds the address of the videos and thumbnails.
	 */
	private readonly creations = inject(CreationsService);

	/**
	 * The session, for the token a video needs in its address.
	 */
	private readonly session = inject(AuthSession);

	/**
	 * The animations whose like is being sent to the API, by their ID. A press on their like button
	 * waits until the API has answered, so a like and its taking back never cross on the way.
	 */
	private readonly sendingLikes = new Set<string>();

	/**
	 * The timer that calms the mascot down, while one is pending.
	 */
	private calming: ReturnType<typeof setTimeout> | undefined;

	/**
	 * True once the user was told that the page could not connect, so a failed row does not say it
	 * again.
	 */
	private toldOffline = false;

	/**
	 * Asks for the top animation and the animations of each row, and clears the timer of the mascot
	 * when the page goes away.
	 */
	constructor () {
		inject(DestroyRef).onDestroy(() => clearTimeout(this.calming));

		this.feed.topCreation().subscribe({
			next: (creation) => {
				this.topCreation.set(creation);
				this.topLoading.set(false);
				this.noteLikes(creation ? [ creation ] : []);
			},
			error: (error: HttpErrorResponse) => {
				this.topLoading.set(false);
				this.snackbar.show(0 === error.status
					? 'No se pudo conectar para cargar la animación destacada.'
					: 'No se pudo cargar la animación destacada.');
			},
		});

		for (const source of SECTIONS)
			this.loadRow(source);
	}

	/**
	 * Goes to the detail and visualizer page of the chosen animation, behind the pixel wipe and with
	 * the sound of the menu.
	 */
	protected view (id: string): void {
		this.sound.move();
		void this.wipe.run(() => this.router.navigate([ '/animation', id ]));
	}

	/**
	 * Goes to the detail and visualizer page of the top animation, like a card of the rows does.
	 */
	protected viewTop (): void {
		const top = this.top();

		if (top)
			this.view(top.id);
	}

	/**
	 * Likes the top animation, or takes the like back, like the heart of a card of the rows does.
	 */
	protected likeTop (): void {
		const top = this.top();

		if (top)
			this.toggleLike(top.id);
	}

	/**
	 * Likes the animation, or takes the like back if the user already liked it. The card changes at
	 * once and the API is told; if it fails, the card goes back to how it was and the user is told.
	 */
	protected toggleLike (id: string): void {
		if (this.sendingLikes.has(id))
			return;

		const liking = !this.liked().has(id);
		const params = { id: Number(id) };

		this.toggle(this.liked, id);
		this.sendingLikes.add(id);

		(liking ? this.creations.likeCreation(params) : this.creations.unlikeCreation(params)).subscribe({
			next: () => this.sendingLikes.delete(id),
			error: (error: HttpErrorResponse) => {
				this.sendingLikes.delete(id);
				this.put(this.liked, id, !liking);
				this.snackbar.show(0 === error.status
					? 'No se pudo conectar para guardar tu me gusta.'
					: liking ? 'No se pudo dar me gusta a la animación.' : 'No se pudo quitar el me gusta.');
			},
		});
	}

	/**
	 * Adds the animation to a list of the user (liked, saved or favorites), or takes it out if it
	 * was already in it. Adding it makes the mascot happy.
	 */
	protected toggle (list: WritableSignal<ReadonlySet<string>>, id: string): void {
		const added = !list().has(id);

		this.put(list, id, added);

		if (added) {
			this.sound.start();
			this.react('happy');
		}

		else
			this.sound.move();
	}

	/**
	 * Asks the API for the animations of a row. When it fails the row is left empty and the user is
	 * told; when it fails because there is no connection, only the first row that fails tells them.
	 */
	private loadRow (source: SectionSource): void {
		source.load(this.feed, { limit: ROW_LIMIT }).subscribe({
			next: (creations) => {
				this.rows.update((rows) => ({ ...rows, [source.id]: creations }));
				this.noteLikes(creations);
			},
			error: (error: HttpErrorResponse) => {
				this.rows.update((rows) => ({ ...rows, [source.id]: [] }));

				if (0 !== error.status)
					this.snackbar.show(`No se pudo cargar «${source.title}».`);

				else if (!this.toldOffline) {
					this.toldOffline = true;
					this.snackbar.show('No se pudo conectar para cargar las animaciones.');
				}
			},
		});
	}

	/**
	 * Puts the animation into a list of the user, or takes it out of it.
	 */
	private put (list: WritableSignal<ReadonlySet<string>>, id: string, present: boolean): void {
		list.update((ids) => {
			const next = new Set(ids);

			if (present)
				next.add(id);

			else
				next.delete(id);

			return next;
		});
	}

	/**
	 * Notes which of these creations the user already liked, as the API says.
	 */
	private noteLikes (creations: FeedCreation[]): void {
		for (const creation of creations)
			if (creation.likedByViewer)
				this.put(this.liked, String(creation.id), true);
	}

	/**
	 * Gives the mascot a mood for a moment.
	 */
	private react (mood: MascotMood): void {
		clearTimeout(this.calming);
		this.mood.set(mood);
		this.calming = setTimeout(() => this.mood.set('calm'), MOOD_TIME);
	}

	/**
	 * A creation of the feed as the card shows it. Its likes are the ones of other people, since the
	 * card adds the user's own while they like it. There are no categories in the API yet, so that
	 * gets a stand-in, and so does the thumbnail of a creation that has none (its `art`). Its video
	 * is the one recorded over the background of `theme`.
	 */
	private toAnimation (creation: FeedCreation, theme: Theme): CommunityAnimation {
		const token = this.session.accessToken();

		return {
			id: String(creation.id),
			title: creation.title,
			description: creation.description,
			author: creation.authorUsername,
			authorPhoto: creation.authorPhoto,
			video: creation.hasVideo ? this.creations.videoUrl({ id: creation.id, token, theme }) : null,
			thumbnail: creation.hasVideo ? this.creations.thumbnailUrl({ id: creation.id, token }) : null,
			likes: creation.likes - (creation.likedByViewer ? 1 : 0),
			createdAt: creation.createdAt.slice(0, 10),
			category: 'Nuevas',
			art: artFor(creation.id),
		};
	}
}
