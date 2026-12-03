import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, retry, timeout } from 'rxjs';
import { PlayWhenVisibleDirective } from '../../components/play-when-visible.directive';
import { PREVIEW_BACKGROUNDS, PREVIEW_VIDEO_OPTIONS, PreviewVideos, RecordProgress } from '../../cube';
import { AdminCreation } from '../../models';
import { AuthSession } from '../../services/auth-session.service';
import { PreviewRecorder } from '../../services/preview-recorder.service';
import { ThemeService } from '../../services/theme.service';
import { SnackbarService } from '../../services/snackbar.service';
import { AdminService } from '../../services/middle/admin.service';
import { CreationsService } from '../../services/middle/creations.service';

/**
 * Which creations the list shows.
 */
export type AdminFilter = 'all' | 'missing' | 'done';

/**
 * Where a creation stands in the recording queue of this visit: waiting for its turn, being
 * recorded, being uploaded, done or failed. Creations that were never queued have none.
 */
export type RecordingStatus = 'queued' | 'recording' | 'uploading' | 'done' | 'failed';

/**
 * Milliseconds to wait for the program of a creation before giving up on that try. It is a small
 * file: a request that takes longer is stuck, often behind the other connections the browser keeps
 * open to the API, and without a limit it would keep the whole queue waiting forever.
 */
const PROGRAM_TIMEOUT_MS = 20_000;

/**
 * Milliseconds to wait for the upload of a preview before giving up on that try. The videos weigh
 * a megabyte or two, and a local API passes them on to the server, so it gets far more time than
 * the program.
 */
const UPLOAD_TIMEOUT_MS = 120_000;

/**
 * How many times a stuck or failed request of the queue is tried again before the creation is
 * marked as failed. Uploading again is safe: it replaces the same videos.
 */
const RETRIES = 1;

/**
 * The tabs that filter the list, and what each one says.
 */
const FILTERS: { value: AdminFilter; label: string }[] = [
	{ value: 'all', label: 'Todas' },
	{ value: 'missing', label: 'Sin video' },
	{ value: 'done', label: 'Con video' },
];

/**
 * The panel of the super admins. For now it lists every creation of every user, public or
 * private, each with its video playing (while its row is on screen), and records their preview
 * (its two videos), whoever owns them: one at
 * a time from its row, or all of them in a queue. Recording happens in this tab, the same way the
 * editor and the profile do it, and each preview is uploaded as soon as it is ready, so stopping
 * halfway keeps what was done. A preview uploads while the next creation is being recorded, so the
 * queue does not wait for the network.
 */
@Component({
	selector: 'app-admin',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [ PlayWhenVisibleDirective, RouterLink ],
	host: { '(window:beforeunload)': 'warnBeforeLeaving($event)' },
	templateUrl: './admin.component.html',
})
export class AdminPage implements OnInit {
	/**
	 * The tabs that filter the list.
	 */
	protected readonly filters = FILTERS;

	/**
	 * Every creation, the most recent first, or null until they are loaded.
	 */
	protected readonly creations = signal<AdminCreation[] | null>(null);

	/**
	 * Why the creations could not be loaded, or null.
	 */
	protected readonly loadProblem = signal<string | null>(null);

	/**
	 * Which creations the list shows.
	 */
	protected readonly filter = signal<AdminFilter>('all');

	/**
	 * The creations the list shows, after the filter.
	 */
	protected readonly visible = computed(() => {
		const creations = this.creations() ?? [];
		const filter = this.filter();

		if ('missing' === filter)
			return creations.filter((creation) => !creation.hasVideo);

		if ('done' === filter)
			return creations.filter((creation) => creation.hasVideo);

		return creations;
	});

	/**
	 * How many creations there are, and how many have their preview.
	 */
	protected readonly counts = computed(() => {
		const creations = this.creations() ?? [];
		const done = creations.filter((creation) => creation.hasVideo).length;

		return { all: creations.length, done, missing: creations.length - done };
	});

	/**
	 * IDs of the creations waiting for their turn, in order.
	 */
	protected readonly queue = signal<number[]>([]);

	/**
	 * The creation being recorded, or null.
	 */
	protected readonly current = signal<AdminCreation | null>(null);

	/**
	 * How far the recording of the current creation has got.
	 */
	protected readonly progress = signal<RecordProgress | null>(null);

	/**
	 * Where each creation queued in this visit stands, by creation ID.
	 */
	protected readonly statuses = signal<Record<number, RecordingStatus>>({});

	/**
	 * How many creations the running batch has, counting the ones already recorded, to say "3 of
	 * 12". It starts again when the queue empties.
	 */
	protected readonly batchSize = signal(0);

	/**
	 * How many of the running batch are done recording, well or not (the last one may still be
	 * uploading), to say which one is being recorded.
	 */
	protected readonly batchFinished = signal(0);

	/**
	 * True once stopping was asked for: the queue is emptied, and the creation being recorded is
	 * the last one.
	 */
	protected readonly stopping = signal(false);

	/**
	 * How many previews are being uploaded: at most one, while the next creation is recorded.
	 */
	private readonly uploads = signal(0);

	/**
	 * True while the queue is being worked through: recording, waiting, or still uploading the last
	 * preview.
	 */
	protected readonly running = computed(() => null !== this.current() || 0 < this.queue().length || 0 < this.uploads());

	/**
	 * True from when the queue starts being worked through until its last upload ends, so adding
	 * creations meanwhile does not start a second loop over it.
	 */
	private working = false;

	/**
	 * The color behind the videos: the one the video of the current theme was recorded over, so the
	 * square and the video blend into one.
	 */
	protected readonly videoBackground = computed(() => PREVIEW_BACKGROUNDS[this.theme.theme()]);

	/**
	 * When the videos of each creation recorded in this visit were made, by creation ID. It goes at
	 * the end of the address, so the row loads the new video instead of keeping the one it had.
	 */
	private readonly versions = signal<Record<number, number>>({});

	/**
	 * IDs of the creations whose video did not load, which show the cube icon instead.
	 */
	private readonly brokenVideos = signal<ReadonlySet<number>>(new Set());

	/**
	 * The address of the video of each creation that has one and could be loaded, by creation ID:
	 * the recording made for the current theme.
	 */
	protected readonly videoUrls = computed(() => {
		const theme = this.theme.theme();
		const token = this.session.accessToken();
		const versions = this.versions();
		const broken = this.brokenVideos();
		const urls: Record<number, string> = {};

		for (const creation of this.creations() ?? []) {
			if (!creation.hasVideo || broken.has(creation.id))
				continue;

			const url = this.creationsService.videoUrl({ id: creation.id, token, theme });

			urls[creation.id] = creation.id in versions ? `${url}&v=${versions[creation.id]}` : url;
		}

		return urls;
	});

	/**
	 * Where the cube is shown while a creation is recorded.
	 */
	private readonly recordingHost = viewChild<ElementRef<HTMLDivElement>>('recordingHost');

	/**
	 * Lists every creation and replaces their previews.
	 */
	private readonly admin = inject(AdminService);

	/**
	 * Reads the program of each creation.
	 */
	private readonly creationsService = inject(CreationsService);

	/**
	 * The access token, for the addresses of the videos.
	 */
	private readonly session = inject(AuthSession);

	/**
	 * The theme of the app, which chooses the video each row plays.
	 */
	private readonly theme = inject(ThemeService);

	/**
	 * Tells how the recordings went.
	 */
	private readonly snackbar = inject(SnackbarService);

	/**
	 * Records the previews.
	 */
	private readonly recorder = inject(PreviewRecorder);

	ngOnInit (): void {
		this.load();
	}

	/**
	 * Loads every creation.
	 */
	protected load (): void {
		this.loadProblem.set(null);

		this.admin.allCreations().subscribe({
			next: (creations) => this.creations.set(creations),
			error: () => this.loadProblem.set('No se pudieron cargar las creaciones.'),
		});
	}

	/**
	 * Remembers that the video of a creation did not load, so its row shows the cube icon.
	 */
	protected videoFailed (id: number): void {
		this.brokenVideos.update((broken) => new Set(broken).add(id));
	}

	/**
	 * Records the preview of one creation: right away, or after the ones already queued.
	 */
	protected generate (creation: AdminCreation): void {
		this.enqueue([ creation.id ]);
	}

	/**
	 * Records the preview of every creation that has none.
	 */
	protected generateMissing (): void {
		this.enqueue((this.creations() ?? []).filter((creation) => !creation.hasVideo).map((creation) => creation.id));
	}

	/**
	 * Records the preview of every creation again, the ones that have it too, after asking: it
	 * takes a while and replaces every video.
	 */
	protected regenerateAll (): void {
		const creations = this.creations() ?? [];

		if (!confirm(`¿Grabar otra vez las ${creations.length} creaciones? Se reemplazarán los videos que ya tienen.`))
			return;

		this.enqueue(creations.map((creation) => creation.id));
	}

	/**
	 * Takes a creation out of the queue before its turn.
	 */
	protected unqueue (id: number): void {
		this.queue.update((queue) => queue.filter((queued) => id !== queued));
		this.batchSize.update((size) => size - 1);
		this.statuses.update((statuses) => {
			const next = { ...statuses };
			delete next[id];

			return next;
		});
	}

	/**
	 * Empties the queue. The creation being recorded finishes and is uploaded: a recording cannot
	 * be cut halfway.
	 */
	protected stop (): void {
		const queued = this.queue();

		this.stopping.set(true);
		this.queue.set([]);
		this.batchSize.update((size) => size - queued.length);
		this.statuses.update((statuses) => {
			const next = { ...statuses };

			for (const id of queued)
				delete next[id];

			return next;
		});
	}

	/**
	 * Asks the browser to warn before leaving while previews are being recorded: leaving would lose
	 * the one being recorded and the rest of the queue.
	 */
	protected warnBeforeLeaving (event: BeforeUnloadEvent): void {
		if (this.running())
			event.preventDefault();
	}

	/**
	 * Adds creations to the end of the queue (the ones not in it already) and starts working
	 * through it when it was idle.
	 */
	private enqueue (ids: number[]): void {
		if (!this.recorder.supported()) {
			this.snackbar.error('Este navegador no puede grabar video.');
			return;
		}

		const current = this.current()?.id;
		const waiting = new Set(this.queue());
		const added = ids.filter((id) => id !== current && !waiting.has(id));

		if (0 === added.length)
			return;

		this.queue.update((queue) => [ ...queue, ...added ]);
		this.batchSize.update((size) => size + added.length);
		this.statuses.update((statuses) => {
			const next = { ...statuses };

			for (const id of added)
				next[id] = 'queued';

			return next;
		});

		if (!this.working)
			void this.work();
	}

	/**
	 * Records the creations of the queue one after another, until it is empty or stopped, and then
	 * says how it went. Each preview uploads while the next creation is recorded; before starting
	 * another upload it waits for the one before, so at most two previews are kept in memory.
	 */
	private async work (): Promise<void> {
		let recorded = 0;
		let failed = 0;
		let uploading: Promise<boolean> | null = null;

		/**
		 * Counts how one creation went, once its upload (or its recording, when that failed) ended.
		 */
		const tally = (worked: boolean): void => {
			if (worked)
				recorded += 1;

			else
				failed += 1;
		};

		this.working = true;
		this.stopping.set(false);

		for (let id = this.queue()[0]; undefined !== id; id = this.queue()[0]) {
			this.queue.update((queue) => queue.slice(1));

			const creation = this.creations()?.find((candidate) => id === candidate.id);

			if (!creation)
				continue;

			const videos = await this.record(creation);

			/**
			 * The count of the header follows the recordings: the upload goes on behind the next one.
			 */
			this.batchFinished.update((finished) => finished + 1);

			if (!videos) {
				tally(false);
				continue;
			}

			if (uploading)
				tally(await uploading);

			uploading = this.upload(creation, videos);
		}

		if (uploading)
			tally(await uploading);

		this.working = false;
		this.batchSize.set(0);
		this.batchFinished.set(0);
		this.stopping.set(false);

		if (0 < failed)
			this.snackbar.error(`Se grabaron ${recorded} y fallaron ${failed}. Puedes intentar las que fallaron otra vez.`);

		else if (1 < recorded)
			this.snackbar.success(`Se grabaron las ${recorded} creaciones.`);

		else if (1 === recorded)
			this.snackbar.success('Video generado.');
	}

	/**
	 * Records the preview of one creation: reads its program and runs it on the cube with the usual
	 * preset (the same as the editor's). Answers the videos, or null when it failed.
	 */
	private async record (creation: AdminCreation): Promise<PreviewVideos | null> {
		this.current.set(creation);
		this.progress.set({ currentSecond: 1, totalSeconds: PREVIEW_VIDEO_OPTIONS.durationSeconds, percent: 0 });
		this.setStatus(creation.id, 'recording');

		try {
			const detail = await firstValueFrom(this.creationsService.getCreation({ id: creation.id }).pipe(
				timeout(PROGRAM_TIMEOUT_MS),
				retry(RETRIES),
			));
			const { program, environment } = this.creationsService.parseCreation(detail);

			/**
			 * Lets the page draw the place for the cube before the recording needs it.
			 */
			await new Promise((resolve) => setTimeout(resolve, 50));

			return await this.recorder.record(
				program,
				{ environment, previewHost: this.recordingHost()?.nativeElement },
				(progress) => this.progress.set(progress),
			);
		}

		catch (error) {
			console.error(`The preview of creation ${creation.id} could not be recorded`, error);
			this.setStatus(creation.id, 'failed');

			return null;
		}

		finally {
			this.current.set(null);
			this.progress.set(null);
		}
	}

	/**
	 * Uploads the recorded preview of a creation, replacing its videos, and shows the new one in its
	 * row. Answers whether it worked.
	 */
	private async upload (creation: AdminCreation, videos: PreviewVideos): Promise<boolean> {
		this.uploads.update((count) => count + 1);
		this.setStatus(creation.id, 'uploading');

		try {
			await firstValueFrom(this.admin.setPreview({ id: creation.id }, { videos }).pipe(
				timeout(UPLOAD_TIMEOUT_MS),
				retry(RETRIES),
			));

			this.creations.update((creations) => creations?.map((candidate) => creation.id === candidate.id ? { ...candidate, hasVideo: true } : candidate) ?? null);
			this.versions.update((versions) => ({ ...versions, [creation.id]: Date.now() }));
			this.brokenVideos.update((broken) => {
				const next = new Set(broken);
				next.delete(creation.id);

				return next;
			});
			this.setStatus(creation.id, 'done');

			return true;
		}

		catch (error) {
			console.error(`The preview of creation ${creation.id} could not be uploaded`, error);
			this.setStatus(creation.id, 'failed');

			return false;
		}

		finally {

			/**
			 * The videos are only needed until they are uploaded, and a long queue would keep every
			 * one of them in memory otherwise.
			 */
			URL.revokeObjectURL(videos.dark.url);
			URL.revokeObjectURL(videos.light.url);
			this.uploads.update((count) => count - 1);
		}
	}

	/**
	 * Says where a creation stands in the queue.
	 */
	private setStatus (id: number, status: RecordingStatus): void {
		this.statuses.update((statuses) => ({ ...statuses, [id]: status }));
	}
}
