/**
 * LAYER: 3D view (stage).
 *
 * Everything in the 3D scene that is not the cube: fog, lights and the base the cube
 * stands on. Pure decoration; it holds no state and reacts to nothing.
 */

import * as THREE from 'three';
import { BACKGROUND, CUBE_HEIGHT, FACE_OFFSET, LED_DEPTH } from './view-settings';

/**
 * Height of the bottom of the cube: where the base ends at the top.
 */
const CUBE_BOTTOM = CUBE_HEIGHT - FACE_OFFSET;

/**
 * Side of the cube from the outside, with the LEDs that stand out of its faces (the panels are
 * inside the faces), which the base has to be a little wider than.
 */
const CUBE_OUTER_SIDE = (FACE_OFFSET + LED_DEPTH) * 2;

/**
 * Side of the base: just wider than the cube, so a narrow rim shows around it.
 */
const BASE_SIDE = CUBE_OUTER_SIDE + 0.1;

/**
 * Height of the base: a thin plate.
 */
const BASE_HEIGHT = 0.1;

/**
 * The 3D scene around the cube: lights, fog and the base it stands on.
 */
export class Stage {
	/**
	 * The scene the cube model is added to.
	 */
	readonly scene = new THREE.Scene();

	/**
	 * Sets up the fog, the lights and the base.
	 */
	constructor () {
		this.scene.fog = new THREE.Fog(BACKGROUND, 8, 18);
		this.addLights();
		this.addBase();
	}

	/**
	 * Sets the fog color, so the far end of the scene fades into the page background.
	 */
	setFogColor (color: string): void {
		this.scene.fog?.color.set(color);
	}

	/**
	 * Adds an object (the cube) to the scene.
	 */
	add (object: THREE.Object3D): void {
		this.scene.add(object);
	}

	/**
	 * Frees the geometries and materials of the stage.
	 */
	dispose (): void {
		this.scene.traverse((node) => {
			if (node instanceof THREE.Mesh) {
				node.geometry.dispose();
				node.material.dispose();
			}
		});
	}

	/**
	 * Adds ambient fill plus a key light and a bluish rim light for depth.
	 */
	private addLights (): void {
		this.scene.add(new THREE.AmbientLight(0xffffff, 0.95));

		const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
		keyLight.position.set(4, 6, 5);
		this.scene.add(keyLight);

		const rimLight = new THREE.DirectionalLight(0x7fb3ff, 0.8);
		rimLight.position.set(-5, 2, -4);
		this.scene.add(rimLight);
	}

	/**
	 * Adds the base the cube stands on: a thin plate just a little wider than the cube, so a
	 * narrow rim shows around its bottom.
	 */
	private addBase (): void {
		const base = new THREE.Mesh(
			new THREE.BoxGeometry(BASE_SIDE, BASE_HEIGHT, BASE_SIDE),
			new THREE.MeshStandardMaterial({ color: 0x3d4249, metalness: 0.45, roughness: 0.55 }),
		);
		base.position.y = CUBE_BOTTOM - BASE_HEIGHT / 2;
		this.scene.add(base);
	}
}
