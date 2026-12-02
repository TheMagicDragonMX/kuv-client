import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CubeComponent, Face } from '../../cube';
import { CubeCameraControlsComponent } from './cube-camera-controls.component';

/**
 * A stand-in for a cube: its camera, and the moves the buttons ask for.
 */
function fakeCube () {
	const camera = signal<Face | 'spin' | 'still'>('spin');

	return { camera, turn: vi.fn(), showSide: vi.fn(), showFace: vi.fn() };
}

/**
 * Creates the controls for a stand-in cube.
 */
function createControls () {
	const cube = fakeCube();
	const fixture = TestBed.createComponent(CubeCameraControlsComponent);
	fixture.componentRef.setInput('cube', cube as unknown as CubeComponent);
	fixture.detectChanges();
	const buttons = (): HTMLButtonElement[] => [ ...(fixture.nativeElement as HTMLElement).querySelectorAll('button') ];

	return { cube, fixture, buttons };
}

describe('CubeCameraControlsComponent', () => {
	it('goes round the sides with the arrows, and shows a side or the top with the buttons in the middle', () => {
		const { cube, buttons } = createControls();

		buttons()[0].click();
		buttons()[3].click();
		buttons()[1].click();
		buttons()[2].click();

		expect(cube.turn.mock.calls).toEqual([ [ -1 ], [ 1 ] ]);
		expect(cube.showSide).toHaveBeenCalled();
		expect(cube.showFace).toHaveBeenCalledWith(Face.TOP);
	});

	it('presses the button of what is shown, and none once the cube was turned by hand', () => {
		const { cube, fixture, buttons } = createControls();
		const pressed = (): (string | null)[] => buttons().slice(1, 3).map((button) => button.getAttribute('aria-pressed'));

		expect(pressed()).toEqual([ 'false', 'false' ]);

		cube.camera.set(Face.RIGHT);
		fixture.detectChanges();
		expect(pressed()).toEqual([ 'true', 'false' ]);

		cube.camera.set(Face.TOP);
		fixture.detectChanges();
		expect(pressed()).toEqual([ 'false', 'true' ]);

		cube.camera.set('still');
		fixture.detectChanges();
		expect(pressed()).toEqual([ 'false', 'false' ]);
	});

	it('says that the arrows turn the top while it is shown, and go round the sides otherwise', () => {
		const { cube, fixture, buttons } = createControls();

		expect(buttons()[0].getAttribute('aria-label')).toContain('cara de la izquierda');

		cube.camera.set(Face.TOP);
		fixture.detectChanges();

		expect(buttons()[0].getAttribute('aria-label')).toContain('Girar la cara de arriba');
	});
});
