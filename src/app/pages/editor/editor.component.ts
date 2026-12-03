import { Component, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
	CreateCommand,
	CubeComponent,
	DEFAULT_BRIGHTNESS,
	Environment,
	ObjectMove,
	PREVIEW_VIDEO_OPTIONS,
	RecordProgress,
	recordPreviewVideos,
} from '../../cube';
import { CubeCameraControlsComponent } from '../../components/cube-camera-controls/cube-camera-controls.component';
import { CubeSendComponent } from '../../components/cube-send/cube-send.component';
import { PixelIconComponent } from '../../components/pixel-icon/pixel-icon.component';
import { AuthSession } from '../../services/auth-session.service';
import { CreationsService } from '../../services/middle/creations.service';
import { CustomProject, ProjectStorageService } from '../../services/project-storage.service';
import { BackgroundPanelComponent } from './background-panel.component';
import { backgroundsOf } from './backgrounds';
import { BlocksTabComponent } from './blocks-tab.component';
import { ObjectsPanelComponent } from './objects-panel.component';
import { ProgramAreaComponent } from './program-area.component';

/**
 * The editor: a cube on one side, and on the other a panel with four tabs: the blocks, the
 * objects they move, the background and the program (the JSON the blocks are turned into, read
 * only).
 */
@Component({
	selector: 'app-editor',
	standalone: true,
	imports: [
		RouterLink,
		FormsModule,
		CubeComponent,
		ProgramAreaComponent,
		BackgroundPanelComponent,
		BlocksTabComponent,
		ObjectsPanelComponent,
		CubeSendComponent,
		CubeCameraControlsComponent,
		PixelIconComponent,
	],
	templateUrl: './editor.component.html',
})
export class EditorPage implements OnInit {
	@ViewChild('blocks', { static: false })
	protected blocksRef?: BlocksTabComponent;

	@ViewChild('cube', { static: false })
	protected cubeRef?: CubeComponent;

	@ViewChild('exportPreviewHost', { static: false })
	private exportPreviewHostRef?: ElementRef<HTMLDivElement>;

	private readonly projectStorage = inject(ProjectStorageService);
	private readonly creationsService = inject(CreationsService);
	private readonly authSession = inject(AuthSession);
	private readonly route = inject(ActivatedRoute);
	private readonly router = inject(Router);

	/**
	 * Whether someone is signed in.
	 */
	protected readonly signedIn = this.authSession.signedIn;

	/**
	 * Identifier of the creation currently loaded from the API, or null if new.
	 */
	protected readonly currentCreationId = signal<number | null>(null);

	/**
	 * The project saved in this browser that is open (for someone who is not signed in), or null
	 * when it is a new one. Saving it again replaces it, with its new video, instead of adding a copy.
	 */
	private readonly currentLocalProject = signal<Pick<CustomProject, 'id' | 'createdAt'> | null>(null);

	/**
	 * The tabs of the side panel.
	 */
	protected readonly tabs = [
		{ id: 'blocks', label: 'Blocks' },
		{ id: 'objects', label: 'Objects' },
		{ id: 'background', label: 'Background' },
		{ id: 'program', label: 'Program' },
	] as const;

	/**
	 * The tab being shown.
	 */
	protected readonly tab = signal<(typeof this.tabs)[number]['id']>('blocks');

	/**
	 * The objects of the program, made in the Objects tab and moved by the blocks.
	 */
	protected readonly objects = signal<CreateCommand[]>([]);

	/**
	 * Names of the objects the user has hidden to see what is behind them.
	 */
	protected readonly hiddenObjects = signal<string[]>([]);

	/**
	 * The object being handled: the one the cube drags, picked in the Objects tab or on the cube.
	 */
	protected readonly selectedObject = signal<string | null>(null);

	/**
	 * The stage of the cube, edited by the background panel. It starts with the objects brighter than
	 * the background.
	 */
	protected readonly environment = signal<Environment>({ brightness: { ...DEFAULT_BRIGHTNESS } });

	/**
	 * Names of the backgrounds made in the Background tab, which the background blocks switch to.
	 */
	protected readonly backgroundNames = computed(() => backgroundsOf(this.environment()).map((background) => background.name));

	/**
	 * The cube stops its slow rotation while the user works on the blocks or the objects, so the
	 * face being edited does not turn away. The camera buttons turn it to a face.
	 */
	protected holdCube (cube: CubeComponent): void {
		if ('blocks' === this.tab() || 'objects' === this.tab())
			cube.holdStill();
	}

	/**
	 * The user dragged an object on the cube: its starting place is now the cell it was dropped on.
	 */
	protected moveObject (move: ObjectMove): void {
		this.objects.update((objects) => objects.map((object) => object.name === move.name
			? { ...object, face: move.face, x: move.x, y: move.y }
			: object));
	}

	// --- Export & Save Modal ---
	protected readonly showExportModal = signal(false);
	protected readonly exportTitle = signal('Mi Creación');
	protected readonly exportDescription = signal('');
	protected readonly isExporting = signal(false);
	protected readonly exportProgress = signal<RecordProgress | null>(null);
	protected readonly exportSuccess = signal(false);
	protected readonly saveError = signal<string | null>(null);
	protected readonly exportIsPublic = signal(true);

	async ngOnInit (): Promise<void> {
		const projectId = this.route.snapshot.queryParamMap.get('project');
		if (projectId) 
			try {
				const numericId = parseInt(projectId, 10);
				if (!isNaN(numericId) && this.signedIn()) {
					this.creationsService.getCreation({ id: numericId }).subscribe({
						next: (creation) => {
							this.currentCreationId.set(creation.id);
							this.exportTitle.set(creation.title);
							this.exportDescription.set(creation.description ?? '');
							this.exportIsPublic.set(creation.isPublic);

							try {
								const { program, environment } = this.creationsService.parseCreation(creation);

								if (environment)
									this.environment.set(environment);

								setTimeout(() => {
									this.blocksRef?.loadProgram(program);
									this.cubeRef?.run(program);
								}, 100);
							} catch (e) {
								console.error('Error reading the program file:', e);
							}
						},
						error: async () => {
							const project = await this.projectStorage.get(projectId);
							if (project) {
								this.currentLocalProject.set({ id: project.id, createdAt: project.createdAt });
								this.exportTitle.set(project.title);
								this.exportDescription.set(project.description);
								if (project.environment)
									this.environment.set(project.environment);

								setTimeout(() => {
									this.blocksRef?.loadProgram(project.program);
									this.cubeRef?.run(project.program);
								}, 100);
							}
						},
					});
					return;
				}

				const project = await this.projectStorage.get(projectId);
				if (project) {
					this.currentLocalProject.set({ id: project.id, createdAt: project.createdAt });
					this.exportTitle.set(project.title);
					this.exportDescription.set(project.description);
					if (project.environment)
						this.environment.set(project.environment);


					setTimeout(() => {
						this.blocksRef?.loadProgram(project.program);
						this.cubeRef?.run(project.program);
					}, 100);
				}
			}
			catch (err) {
				console.error('Error loading project into editor:', err);
			}
		
	}

	protected openExportModal (): void {
		this.exportSuccess.set(false);
		this.exportProgress.set(null);
		this.saveError.set(null);
		this.showExportModal.set(true);
	}

	protected closeExportModal (): void {
		if (this.isExporting()) 
			return;
		
		this.showExportModal.set(false);
	}

	protected async startExport (): Promise<void> {
		const program = this.blocksRef?.program();
		if (!program) {
			alert('El programa aún no está listo para exportar.');
			return;
		}

		this.isExporting.set(true);
		this.saveError.set(null);
		this.exportProgress.set({ currentSecond: 1, totalSeconds: PREVIEW_VIDEO_OPTIONS.durationSeconds, percent: 0 });

		await new Promise((resolve) => setTimeout(resolve, 50));

		try {
			const result = await recordPreviewVideos(
				program,
				{
					environment: this.environment(),
					previewHost: this.exportPreviewHostRef?.nativeElement,
				},
				(prog) => {
					this.exportProgress.set(prog);
				},
			);

			if (this.signedIn()) {
				const payload = {
					title: this.exportTitle().trim() || 'Sin título',
					description: this.exportDescription().trim(),
					program,
					environment: this.environment(),
					isPublic: this.exportIsPublic(),
					videos: result,
				};

				const currentId = this.currentCreationId();
				if (null !== currentId) {
					const updated = await firstValueFrom(this.creationsService.updateCreation({ id: currentId }, payload));
					this.currentCreationId.set(updated.id);
				} else {
					const created = await firstValueFrom(this.creationsService.createCreation(payload));
					this.currentCreationId.set(created.id);
				}
			} else {
				/**
				 * Not signed in: saved in this browser. The open project keeps its ID, so the new video
				 * replaces the one it had; a new project gets one.
				 */
				const now = Date.now();
				const local = this.currentLocalProject() ?? { id: 'proj_' + now, createdAt: now };

				await this.projectStorage.save({
					id: local.id,
					title: this.exportTitle().trim() || 'Sin título',
					description: this.exportDescription().trim(),
					createdAt: local.createdAt,
					durationSeconds: PREVIEW_VIDEO_OPTIONS.durationSeconds,
					program,
					environment: this.environment(),
					isPublic: this.exportIsPublic(),
					videoBlob: result.dark.blob,
					videoMimeType: result.dark.mimeType,
				});
				this.currentLocalProject.set(local);
			}

			this.exportSuccess.set(true);
		} catch (error) {
			console.error('Error saving creation:', error);
			this.saveError.set('Hubo un error al guardar tu creación: ' + (error as Error).message);
		} finally {
			this.isExporting.set(false);
		}
	}

	protected goToProfile (): void {
		this.showExportModal.set(false);
		void this.router.navigate([ '/profile' ]);
	}

	protected goToGallery (): void {
		this.showExportModal.set(false);
		this.router.navigate([ '/gallery' ]);
	}
}
