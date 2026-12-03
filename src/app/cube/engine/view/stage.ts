/**
 * LAYER: 3D view (stage).
 *
 * Everything in the 3D scene that is not the cube: fog, lights, the base the cube stands on
 * and, for the videos, a soft shadow on the floor under it and the light of the LEDs on the floor
 * around it. Pure decoration; it holds no state and reacts to nothing.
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
 * Radius of the shadow on the floor. The base hides its middle, so only a soft ring shows around
 * the bottom of the cube; it is small enough that the camera of the videos keeps all of it in the
 * picture.
 */
const SHADOW_RADIUS = 1.9;

/**
 * Side, in pixels, of the picture the shadow is drawn from: a blurred disc, so a small one is
 * enough.
 */
const SHADOW_TEXTURE_SIDE = 128;

/**
 * Half the length of the glow on the floor from side to side, as the camera sees it. It is wider
 * than the shadow, so it spreads out on both sides of the cube, and still ends inside the picture
 * of the videos.
 */
const GLOW_HALF_WIDTH = 2.7;

/**
 * Half the depth of the glow on the floor, toward and away from the camera: no more than the
 * shadow, since the camera of the videos looks down on the floor and would cut off a deeper glow at
 * the bottom of the picture.
 */
const GLOW_HALF_DEPTH = 1.9;

/**
 * Side, in pixels, of the picture the glow is drawn from: a blurred disc, stretched into an ellipse
 * over the floor.
 */
const GLOW_TEXTURE_SIDE = 128;

/**
 * The 3D scene around the cube: lights, fog and the base it stands on.
 */
export class Stage {
	/**
	 * The scene the cube model is added to.
	 */
	readonly scene = new THREE.Scene();

	/**
	 * The shadow on the floor under the cube. Hidden until `showShadow` is called.
	 */
	private readonly shadow = this.createShadow();

	/**
	 * The light of the LEDs on the floor around the cube. Hidden until `showGlow` is called.
	 */
	private readonly glow = this.createGlow();

	/**
	 * Sets up the fog, the lights, the base and the hidden shadow and glow.
	 */
	constructor () {
		this.scene.fog = new THREE.Fog(BACKGROUND, 8, 18);
		this.addLights();
		this.addBase();
		this.scene.add(this.shadow);
		this.scene.add(this.glow);
	}

	/**
	 * Shows the glow of the LEDs on the floor around the cube, in a color and at most this opaque
	 * (0 to 1), or hides it with an opacity of 0. Added, it lights up what is under it (for a dark
	 * background); otherwise it tints it (for a light one, where added light would not show).
	 */
	showGlow (color: THREE.ColorRepresentation, opacity: number, added: boolean): void {
		const blending = added ? THREE.AdditiveBlending : THREE.NormalBlending;

		if (blending !== this.glow.material.blending) {
			this.glow.material.blending = blending;
			this.glow.material.needsUpdate = true;
		}

		this.glow.material.color.set(color);
		this.glow.material.opacity = opacity;
		this.glow.visible = 0 < opacity;
	}

	/**
	 * Turns the glow on the floor so its long side faces a camera at this angle around the vertical
	 * axis (0 = looking from +Z): it then always spreads from side to side in the picture.
	 */
	turnGlow (azimuth: number): void {
		this.glow.rotation.y = azimuth;
	}

	/**
	 * Shows the soft shadow on the floor under the cube, in a color and at most this opaque (0 to
	 * 1), or hides it with an opacity of 0.
	 */
	showShadow (color: string, opacity: number): void {
		this.shadow.material.color.set(color);
		this.shadow.material.opacity = opacity;
		this.shadow.visible = 0 < opacity;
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
		this.shadow.material.map?.dispose();
		this.glow.material.map?.dispose();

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

	/**
	 * Makes the shadow on the floor: a flat disc just under the base, dark in the middle and fading
	 * out to its edge. The fog leaves it alone, so it is as dark at every distance, and it does not
	 * hide what is behind it.
	 */
	private createShadow (): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
		const canvas = document.createElement('canvas');
		canvas.width = SHADOW_TEXTURE_SIDE;
		canvas.height = SHADOW_TEXTURE_SIDE;

		const context = canvas.getContext('2d');
		const middle = SHADOW_TEXTURE_SIDE / 2;

		if (context) {
			const gradient = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
			gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
			gradient.addColorStop(0.7, 'rgba(255, 255, 255, 0.75)');
			gradient.addColorStop(0.85, 'rgba(255, 255, 255, 0.3)');
			gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
			context.fillStyle = gradient;
			context.fillRect(0, 0, SHADOW_TEXTURE_SIDE, SHADOW_TEXTURE_SIDE);
		}

		const shadow = new THREE.Mesh(
			new THREE.PlaneGeometry(SHADOW_RADIUS * 2, SHADOW_RADIUS * 2),
			new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, fog: false }),
		);

		/**
		 * Lying flat, a hair under the bottom of the base so the two never flicker over each other.
		 */
		shadow.rotation.x = -Math.PI / 2;
		shadow.position.y = CUBE_BOTTOM - BASE_HEIGHT - 0.001;
		shadow.visible = false;

		return shadow;
	}

	/**
	 * Makes the glow on the floor: a flat ellipse, a hair over the shadow so it is drawn on top of
	 * it, bright in the middle and fading softly out to its edge, like a blurred light. The fog
	 * leaves it alone and it does not hide what is behind it.
	 */
	private createGlow (): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
		const canvas = document.createElement('canvas');
		canvas.width = GLOW_TEXTURE_SIDE;
		canvas.height = GLOW_TEXTURE_SIDE;

		const context = canvas.getContext('2d');
		const middle = GLOW_TEXTURE_SIDE / 2;

		if (context) {
			const gradient = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
			gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
			gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.9)');
			gradient.addColorStop(0.75, 'rgba(255, 255, 255, 0.5)');
			gradient.addColorStop(0.9, 'rgba(255, 255, 255, 0.15)');
			gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
			context.fillStyle = gradient;
			context.fillRect(0, 0, GLOW_TEXTURE_SIDE, GLOW_TEXTURE_SIDE);
		}

		const glow = new THREE.Mesh(
			new THREE.PlaneGeometry(GLOW_HALF_WIDTH * 2, GLOW_HALF_DEPTH * 2),
			new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, fog: false }),
		);

		/**
		 * Lying flat (turned around the vertical axis first, so `turnGlow` only changes the angle
		 * around it), between the shadow and the bottom of the base, and drawn after the shadow.
		 */
		glow.rotation.order = 'YXZ';
		glow.rotation.x = -Math.PI / 2;
		glow.position.y = CUBE_BOTTOM - BASE_HEIGHT - 0.0005;
		glow.renderOrder = 1;
		glow.visible = false;

		return glow;
	}
}
