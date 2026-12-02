/**
 * LAYER: 3D view (camera).
 *
 * The camera and everything that moves it: mouse/touch orbit and zoom, slow automatic
 * rotation, and the animated turn to look at one face head-on.
 *
 * It knows nothing about the cube's contents; it only orbits around a point.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Face } from '../state/cube-state';
import { FACE_AZIMUTH, SIDE_VIEW_POLAR, TOP_VIEW_POLAR, VIEW_TRANSITION_MS } from './view-settings';

/**
 * An in-progress camera move, interpolated from the starting angles to the target ones.
 */
type ViewTransition = {
	/**
	 * When the move started, in milliseconds.
	 */
	startTime: number;

	/**
	 * Horizontal angle the move starts from.
	 */
	fromTheta: number;

	/**
	 * Vertical angle the move starts from.
	 */
	fromPhi: number;

	/**
	 * Horizontal angle the move ends at.
	 */
	toTheta: number;

	/**
	 * Vertical angle the move ends at.
	 */
	toPhi: number;

	/**
	 * How long the move takes, in milliseconds.
	 */
	duration: number;
};

/**
 * Outward direction of each face, in `Face` order.
 */
const FACE_NORMALS: readonly THREE.Vector3[] = [
	new THREE.Vector3(0, 0, 1),
	new THREE.Vector3(1, 0, 0),
	new THREE.Vector3(-1, 0, 0),
	new THREE.Vector3(0, 0, -1),
	new THREE.Vector3(0, 1, 0),
];

/**
 * Milliseconds the camera may keep gliding after the user lets it go.
 */
const GLIDE_MS = 1000;

/**
 * Longest time, in seconds, one update of the controls may account for, so the camera does not
 * jump after the tab was in the background.
 */
const MAX_STEP_S = 0.1;

/**
 * Smallest change of the angles of the camera, in radians, that counts as the user turning it.
 * Below it, a grab is only a click or a zoom.
 */
const TURN_EPSILON = 0.002;

/**
 * Quarter of a turn, in radians: from one side face to the next.
 */
const QUARTER = Math.PI / 2;

/**
 * The side faces in the order they come into view turning to the right: the face on the right
 * of the one shown is the next one.
 */
const SIDES_TO_THE_RIGHT: readonly Face[] = [ Face.FRONT, Face.RIGHT, Face.BACK, Face.LEFT ];

/**
 * The camera and its controls, which can also be sent to look at a face.
 */
export class CameraRig {
	/**
	 * The camera that looks at the cube.
	 */
	readonly camera: THREE.PerspectiveCamera;

	/**
	 * Mouse/touch orbit and zoom around the cube, with slow auto-rotation.
	 */
	private readonly controls: OrbitControls;

	/**
	 * Camera move currently playing, or undefined when the camera is free.
	 */
	private transition?: ViewTransition;

	/**
	 * When the controls were last updated, from `performance.now()`, to turn by time and not by
	 * frame.
	 */
	private lastUpdate = performance.now();

	/**
	 * True while the user holds the camera (dragging or zooming).
	 */
	private held = false;

	/**
	 * The document the controls put their keyboard listener on, kept to take it off again.
	 */
	private readonly root: Node;

	/**
	 * Until when, from `performance.now()`, the camera may still be gliding after the user let it
	 * go (the damping of the controls).
	 */
	private glidingUntil = 0;

	/**
	 * @param domElement Element that receives the mouse and touch input (the canvas).
	 */
	/**
	 * Called when the user turns the camera by dragging it (not when they only zoom, and not when
	 * the camera turns by itself), once per grab.
	 */
	onUserTurn: (() => void) | null = null;

	/**
	 * The angles of the camera when the user grabbed it, or null when they have not grabbed it or
	 * already turned it in this grab.
	 */
	private grabbedAt: THREE.Spherical | null = null;

	constructor (domElement: HTMLElement) {
		this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
		this.camera.position.set(0, 2.2, 7.5);

		this.root = domElement.getRootNode();
		this.controls = new OrbitControls(this.camera, domElement);
		this.controls.enableDamping = true;
		this.controls.enablePan = false;
		this.controls.enableZoom = true;
		this.controls.minDistance = 5.4;
		this.controls.maxDistance = 12;
		this.controls.minPolarAngle = Math.PI * 0.05;
		this.controls.maxPolarAngle = Math.PI * 0.75;
		this.controls.autoRotate = true;
		this.controls.autoRotateSpeed = 1.1;
		this.controls.target.set(0, 0.6, 0);

		/**
		 * Grabbing the cube cancels any camera animation that is still playing.
		 */
		this.controls.addEventListener('start', () => {
			this.transition = undefined;
			this.held = true;
			this.grabbedAt = this.angles();
		});

		/**
		 * A grab that changes the angles is the user turning the camera; one that only changes the
		 * distance is a zoom.
		 */
		this.controls.addEventListener('change', () => {
			const from = this.grabbedAt;

			if (!this.held || !from)
				return;

			const now = this.angles();

			if (Math.abs(now.theta - from.theta) > TURN_EPSILON || Math.abs(now.phi - from.phi) > TURN_EPSILON) {
				this.grabbedAt = null;
				this.onUserTurn?.();
			}
		});

		this.controls.addEventListener('end', () => {
			this.held = false;
			this.glidingUntil = performance.now() + GLIDE_MS;
		});
	}

	/**
	 * True while the only thing moving the camera is the slow automatic rotation: nobody holds it,
	 * it is not gliding after being let go and it is not turning to a face. The view can then draw
	 * fewer frames, because the camera moves so little from one to the next.
	 */
	spinningAlone (): boolean {
		return this.controls.autoRotate && !this.transition && !this.held && performance.now() > this.glidingUntil;
	}

	/**
	 * Smoothly orbits the camera until the given face is shown head-on, and stops the auto-rotation.
	 */
	lookAtFace (face: Face, duration = VIEW_TRANSITION_MS): void {
		const offset = this.camera.position.clone().sub(this.controls.target);
		const spherical = new THREE.Spherical().setFromVector3(offset);
		const toTheta = FACE_AZIMUTH[face];

		/**
		 * Top view keeps the current azimuth so the camera does not swing around for nothing.
		 */
		const targetTheta = face === Face.TOP ? spherical.theta : toTheta;

		/**
		 * Take the shortest way around instead of unwinding a full turn.
		 */
		const delta = Math.atan2(Math.sin(targetTheta - spherical.theta), Math.cos(targetTheta - spherical.theta));

		this.controls.autoRotate = false;
		this.transition = {
			startTime: performance.now(),
			fromTheta: spherical.theta,
			fromPhi: spherical.phi,
			toTheta: spherical.theta + delta,
			toPhi: face === Face.TOP ? TOP_VIEW_POLAR : SIDE_VIEW_POLAR,
			duration,
		};
	}

	/**
	 * The side face the camera is closest to looking at, by the angle around the cube.
	 */
	nearestSide (): Face {
		const theta = this.angles().theta;
		let nearest = Face.FRONT;
		let best = Infinity;

		for (const face of SIDES_TO_THE_RIGHT) {
			const away = Math.abs(Math.atan2(Math.sin(FACE_AZIMUTH[face] - theta), Math.cos(FACE_AZIMUTH[face] - theta)));

			if (away < best) {
				best = away;
				nearest = face;
			}
		}

		return nearest;
	}

	/**
	 * The side face next to one, on its right (`1`) or on its left (`-1`), as the camera sees them.
	 */
	sideNextTo (face: Face, direction: 1 | -1): Face {
		const index = Math.max(0, SIDES_TO_THE_RIGHT.indexOf(face));

		return SIDES_TO_THE_RIGHT[(index + direction + SIDES_TO_THE_RIGHT.length) % SIDES_TO_THE_RIGHT.length];
	}

	/**
	 * Smoothly turns the view of the top face a quarter of a turn, clockwise (`1`) or counterclockwise
	 * (`-1`), as seen on the screen: the camera goes round the cube while it looks down at the top,
	 * and ends square with a side, so the top shows straight.
	 */
	turnTop (direction: 1 | -1, duration = VIEW_TRANSITION_MS): void {
		const { theta, phi } = this.angles();
		const square = Math.round(theta / QUARTER) * QUARTER;

		this.controls.autoRotate = false;
		this.transition = {
			startTime: performance.now(),
			fromTheta: theta,
			fromPhi: phi,

			// The camera going round to the right (more theta) makes the picture turn clockwise.
			toTheta: square + direction * QUARTER,
			toPhi: TOP_VIEW_POLAR,
			duration,
		};
	}

	/**
	 * How far the camera has to turn to look at a face head-on, in radians (the azimuth and the
	 * polar angle taken together).
	 */
	angleTo (face: Face): number {
		const spherical = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
		const toTheta = Face.TOP === face ? spherical.theta : FACE_AZIMUTH[face];
		const around = Math.atan2(Math.sin(toTheta - spherical.theta), Math.cos(toTheta - spherical.theta));
		const down = (Face.TOP === face ? TOP_VIEW_POLAR : SIDE_VIEW_POLAR) - spherical.phi;

		return Math.hypot(around, down);
	}

	/**
	 * Keeps the camera where it is: stops the automatic rotation and any turn in progress.
	 */
	hold (): void {
		this.transition = undefined;
		this.controls.autoRotate = false;
	}

	/**
	 * How much a face looks at the camera: 1 head-on, 0 edge-on, negative when it is turned away.
	 */
	facing (face: Face): number {
		const toCamera = this.camera.position.clone().sub(this.controls.target).normalize();

		return FACE_NORMALS[face].dot(toCamera);
	}

	/**
	 * Goes back to the slow continuous rotation around the cube.
	 */
	spin (): void {
		this.transition = undefined;
		this.controls.autoRotate = true;
	}

	/**
	 * Fits the camera to a new size of the viewport.
	 */
	resize (width: number, height: number): void {
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
	}

	/**
	 * Advances the camera by one frame: the current transition (if any) and the controls.
	 * @returns Whether the camera moved, so the view knows the frame must be drawn. A still
	 * camera (looking at a face, nothing being dragged) returns false.
	 */
	update (): boolean {
		const now = performance.now();
		const passed = Math.min(MAX_STEP_S, (now - this.lastUpdate) / 1000);
		this.lastUpdate = now;
		this.advanceTransition();

		/**
		 * The controls compare the camera with where it was last time they reported a move, so this
		 * also catches the moves `advanceTransition` just made. They get the time that passed, so
		 * the automatic rotation turns as fast on a 144 Hz screen as on a 60 Hz one.
		 */
		return this.controls.update(passed);
	}

	/**
	 * Removes the input listeners.
	 *
	 * The controls find the document for their keyboard listener through the canvas
	 * (`getRootNode`). Angular takes the canvas off the page before the view is destroyed, so by
	 * then the canvas leads to itself instead of the document, the listener stays on the document
	 * and keeps the controls, the camera and the canvas alive after each visit. The canvas is
	 * pointed back to the document it was on, so the listener comes off.
	 */
	dispose (): void {
		const element = this.controls.domElement;

		if (element && !element.isConnected)
			element.getRootNode = () => this.root;

		this.controls.dispose();
	}

	/**
	 * The angles of the camera around its target: `theta` around the vertical axis (0 looks from
	 * +Z) and `phi` down from it.
	 */
	private angles (): THREE.Spherical {
		return new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
	}

	/**
	 * Moves the camera one step along the current transition, if any.
	 */
	private advanceTransition (): void {
		if (!this.transition) 
			return;
		

		const { startTime, fromTheta, fromPhi, toTheta, toPhi, duration } = this.transition;
		const progress = Math.min((performance.now() - startTime) / duration, 1);

		/**
		 * Ease in and out so the motion starts and ends gently. It is a half cosine: the speed
		 * rises and falls smoothly and never gets above about one and a half times the average,
		 * where a cubic curve is three times as fast in the middle and sets off too slowly.
		 */
		const eased = (1 - Math.cos(Math.PI * progress)) / 2;

		const offset = this.camera.position.clone().sub(this.controls.target);
		const radius = offset.length();
		offset.setFromSphericalCoords(
			radius,
			fromPhi + (toPhi - fromPhi) * eased,
			fromTheta + (toTheta - fromTheta) * eased,
		);
		this.camera.position.copy(this.controls.target).add(offset);

		if (1 === progress) 
			this.transition = undefined;
		
	}
}
