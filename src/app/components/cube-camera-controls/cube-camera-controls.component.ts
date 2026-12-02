import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CubeComponent, Face } from '../../cube';
import { PixelIconComponent } from '../pixel-icon/pixel-icon.component';

/**
 * The camera controls of a cube, as a panel of quiet pixel buttons: in the middle, one button
 * shows a side face and one the top; at the ends, the arrows go round the sides (the face on the
 * left or on the right of the one shown), or turn the top a quarter while it is shown. The button
 * of what is shown is pressed; turning the cube by hand leaves them all off.
 */
@Component({
	selector: 'app-cube-camera-controls',
	standalone: true,
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [ PixelIconComponent ],
	host: { class: 'block' },
	template: `
		<div class="pixel-frame flex items-center gap-2 bg-(--surface) p-2 backdrop-blur-[10px] [--frame-color:var(--login-card-line)] [--frame-size:3px]" role="group" aria-label="Cámara">
			<button type="button" class="pixel-frame pixel-quiet grid size-9 place-items-center" [title]="leftLabel()" [attr.aria-label]="leftLabel()" (click)="cube().turn(-1)">
				<app-pixel-icon name="back" class="h-3.5 w-2.5" />
			</button>
			<button type="button" class="pixel-frame pixel-quiet inline-flex h-9 items-center gap-2 px-3 font-display text-sm font-semibold" title="Ver un lado del cubo" [attr.aria-pressed]="sideShown()" (click)="cube().showSide()">
				<app-pixel-icon name="side" class="size-3.5" />
				Lado
			</button>
			<button type="button" class="pixel-frame pixel-quiet inline-flex h-9 items-center gap-2 px-3 font-display text-sm font-semibold" title="Ver la cara de arriba" [attr.aria-pressed]="topShown()" (click)="cube().showFace(top)">
				<app-pixel-icon name="top" class="size-3.5" />
				Arriba
			</button>
			<button type="button" class="pixel-frame pixel-quiet grid size-9 place-items-center" [title]="rightLabel()" [attr.aria-label]="rightLabel()" (click)="cube().turn(1)">
				<app-pixel-icon name="next" class="h-3.5 w-2.5" />
			</button>
		</div>
	`,
})
export class CubeCameraControlsComponent {
	/**
	 * The cube whose camera the buttons move.
	 */
	readonly cube = input.required<CubeComponent>();

	/**
	 * The top face, for the button that shows it.
	 */
	protected readonly top = Face.TOP;

	/**
	 * True while the camera shows the top face.
	 */
	protected readonly topShown = computed(() => Face.TOP === this.cube().camera());

	/**
	 * True while the camera shows a side face head-on.
	 */
	protected readonly sideShown = computed(() => {
		const camera = this.cube().camera();

		return 'spin' !== camera && 'still' !== camera && Face.TOP !== camera;
	});

	/**
	 * What the left arrow does, said in words.
	 */
	protected readonly leftLabel = computed(() => this.topShown() ? 'Girar la cara de arriba a la izquierda' : 'Ver la cara de la izquierda');

	/**
	 * What the right arrow does, said in words.
	 */
	protected readonly rightLabel = computed(() => this.topShown() ? 'Girar la cara de arriba a la derecha' : 'Ver la cara de la derecha');
}
