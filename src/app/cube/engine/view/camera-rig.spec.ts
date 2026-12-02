import * as THREE from 'three';
import { vi } from 'vitest';
import { Face } from '../state/cube-state';
import { CameraRig } from './camera-rig';
import { SIDE_VIEW_POLAR, TOP_VIEW_POLAR } from './view-settings';

describe('CameraRig', () => {
	it('takes its keyboard listener off the document even when the canvas already left the page', () => {
		const canvas = document.createElement('canvas');
		document.body.appendChild(canvas);

		const added = vi.spyOn(document, 'addEventListener');
		const rig = new CameraRig(canvas);
		const listener = added.mock.calls.find(([ type ]) => 'keydown' === type)?.[1];
		const removed = vi.spyOn(document, 'removeEventListener');

		/**
		 * Angular takes the canvas off the page before the view is destroyed.
		 */
		canvas.remove();
		rig.dispose();

		expect(listener).toBeDefined();
		expect(removed.mock.calls.some(([ type, handler ]) => 'keydown' === type && listener === handler)).toBe(true);

		added.mockRestore();
		removed.mockRestore();
	});

	describe('the controls of the page of a creation', () => {
		/**
		 * A rig on a canvas, with its camera placed at an angle around the cube (0 looks from the
		 * front) and the controls it listens to.
		 */
		function rigAt (theta: number, phi = SIDE_VIEW_POLAR) {
			const rig = new CameraRig(document.createElement('canvas'));
			const { controls } = rig as unknown as { controls: { target: THREE.Vector3; dispatchEvent: (event: { type: string }) => void } };

			rig.camera.position.copy(controls.target).add(new THREE.Vector3().setFromSphericalCoords(7, phi, theta));

			return { rig, controls };
		}

		/**
		 * The angles of the camera of a rig around the cube.
		 */
		function anglesOf (rig: CameraRig, controls: { target: THREE.Vector3 }): THREE.Spherical {
			return new THREE.Spherical().setFromVector3(rig.camera.position.clone().sub(controls.target));
		}

		it('knows the side face it is closest to, and the ones next to each, as the camera sees them', () => {
			expect(rigAt(0.3).rig.nearestSide()).toBe(Face.FRONT);
			expect(rigAt(Math.PI / 2 - 0.2).rig.nearestSide()).toBe(Face.RIGHT);
			expect(rigAt(-Math.PI + 0.1).rig.nearestSide()).toBe(Face.BACK);

			const { rig } = rigAt(0);

			expect([ Face.FRONT, Face.RIGHT, Face.BACK, Face.LEFT ].map((face) => rig.sideNextTo(face, 1))).toEqual([ Face.RIGHT, Face.BACK, Face.LEFT, Face.FRONT ]);
			expect(rig.sideNextTo(Face.FRONT, -1)).toBe(Face.LEFT);
		});

		it('turns the view of the top a quarter, ending square with a side and looking down', () => {
			const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
			const { rig, controls } = rigAt(0.2, TOP_VIEW_POLAR);

			rig.turnTop(1, 100);
			now.mockReturnValue(1200);
			rig.update();

			const angles = anglesOf(rig, controls);

			expect(angles.theta).toBeCloseTo(Math.PI / 2, 3);
			expect(angles.phi).toBeCloseTo(TOP_VIEW_POLAR, 3);
			now.mockRestore();
		});

		it('says when the user turns it by hand, once per grab, and not when they only zoom', () => {
			const { rig, controls } = rigAt(0);
			const turned = vi.fn();

			rig.onUserTurn = turned;

			controls.dispatchEvent({ type: 'start' });
			rig.camera.position.sub(controls.target).multiplyScalar(1.2).add(controls.target);
			controls.dispatchEvent({ type: 'change' });
			controls.dispatchEvent({ type: 'end' });

			expect(turned).not.toHaveBeenCalled();

			controls.dispatchEvent({ type: 'start' });
			rig.camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.3).add(controls.target);
			controls.dispatchEvent({ type: 'change' });
			rig.camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.3).add(controls.target);
			controls.dispatchEvent({ type: 'change' });

			expect(turned).toHaveBeenCalledTimes(1);
		});
	});
});
