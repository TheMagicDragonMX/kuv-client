/**
 * LAYER: recorder.
 *
 * Records a Program running on a 3D Cube into an MP4/WebM video with a smooth 360-degree orbit.
 * Runs completely client-side. The recording is offline: the engine is stepped frame by frame at
 * a fixed rate (it never reads a clock), each frame is drawn with WebGL and encoded with WebCodecs,
 * and mediabunny writes the frames into the file. So every video has exactly its frames, takes
 * as long as the computer needs (usually less than the video lasts), and does not depend on the
 * screen's refresh rate or on the tab being visible.
 *
 * The video has a solid background (not every browser can record transparency), so the preview of
 * a creation is recorded twice in the same pass, once over the background of each theme of the app.
 * A soft shadow on the floor under the cube is part of the video, made for each background, so the
 * page showing it needs no shadow of its own. So is the light of the LEDs on the floor around the
 * cube: a soft glow in the color of the LEDs that are on, which changes with them.
 * The same pass takes its thumbnail: the face of the cube with the most LEDs on, at the frame where
 * one had the most.
 */

import type { BufferTarget, CanvasSource, Mp4OutputFormat, Output, VideoCodec, WebMOutputFormat } from 'mediabunny';
import * as THREE from 'three';
import { CubeEngine } from '../engine/cube-engine';
import { Environment } from '../environment/environment';
import { CubeState, FACE_COUNT, FACE_RESOLUTION, Face } from '../state/cube-state';
import { Program } from '../program/program';
import { CubeModel } from '../view/cube-model';
import { Stage } from '../view/stage';
import { BACKGROUND, SIDE_VIEW_POLAR } from '../view/view-settings';

/**
 * Options for recording a cube animation to video.
 */
export type RecordCubeOptions = {
	/**
	 * Total duration of the recording in seconds (default: 15).
	 */
	durationSeconds?: number;

	/**
	 * Frames per second (default: 30).
	 */
	fps?: number;

	/**
	 * Video resolution width in pixels (default: 480).
	 */
	width?: number;

	/**
	 * Video resolution height in pixels (default: 480).
	 */
	height?: number;

	/**
	 * Target video bitrate in bits per second (default: 2_500_000 / 2.5 Mbps).
	 */
	bitrate?: number;

	/**
	 * Number of full 360-degree rotations during the duration (default: 1).
	 */
	rotations?: number;

	/**
	 * Background images / textures for the cube faces, if any.
	 */
	environment?: Environment;

	/**
	 * Optional DOM container to display the live rendering while recording.
	 */
	previewHost?: HTMLElement;

	/**
	 * Color behind the cube, as `#RRGGBB` (default: the dark background of the app).
	 */
	background?: string;
};

/**
 * The themes of the app a preview video is recorded for.
 */
export type PreviewTheme = 'dark' | 'light';

/**
 * The background each preview video is recorded over: the color behind the cube on the page in
 * that theme (the `--fog` of styles.css).
 */
export const PREVIEW_BACKGROUNDS: Record<PreviewTheme, string> = {
	dark: BACKGROUND,
	light: '#eef2f7',
};

/**
 * The preview of a creation: a video per theme and its thumbnail, a 64x64 PNG of the face of the
 * cube that had the most LEDs on, at the moment it had the most.
 */
export type PreviewVideos = Record<PreviewTheme, RecordResult> & {
	/**
	 * The thumbnail, as a PNG.
	 */
	thumbnail: Blob;
};

/**
 * How the preview video of a creation is recorded, wherever it is made (the editor, the profile):
 * 15 seconds at 30 frames per second, one turn of the camera around the cube. 30 frames are
 * enough: the LEDs change at most 30 times a second (the tick rate of the engine), and the camera
 * turns so slowly that the edges of the cube move about 2 pixels from one frame to the next. At
 * 60, every state of the LEDs was in two frames, and a video cost about 40% more to play and
 * weighed several times more. The bitrate keeps the data per frame it had at 60 frames and 5 Mbps.
 */
export const PREVIEW_VIDEO_OPTIONS = {
	durationSeconds: 15,
	fps: 30,
	width: 480,
	height: 480,
	bitrate: 2_500_000,
	rotations: 1,
} satisfies RecordCubeOptions;

/**
 * Progress status reported during recording.
 */
export type RecordProgress = {
	currentSecond: number;
	totalSeconds: number;
	percent: number;
};

/**
 * Result of the recording operation.
 */
export type RecordResult = {
	blob: Blob;
	url: string;
	mimeType: string;
	sizeBytes: number;
	durationSeconds: number;
	width: number;
	height: number;
};

/**
 * How the shadow under the cube looks over a light background: a dark slate, faint, like the
 * shadows of the page in the light theme.
 */
const LIGHT_SHADOW = { color: '#1e293b', opacity: 0.22 };

/**
 * How the shadow under the cube looks over a dark background: black and stronger, since over a
 * dark color a shadow barely shows.
 */
const DARK_SHADOW = { color: '#000000', opacity: 0.6 };

/**
 * The shadow under the cube for a background: the light one when the background is light.
 */
function shadowFor (background: string): { color: string; opacity: number } {
	const { l } = new THREE.Color(background).getHSL({ h: 0, s: 0, l: 0 });

	return 0.5 < l ? LIGHT_SHADOW : DARK_SHADOW;
}

/**
 * How the glow of the LEDs on the floor is drawn over a background: at most how opaque (0 to 1),
 * and whether it adds its light to what is under it or tints it.
 */
type GlowLook = {
	/**
	 * How opaque the glow is where it is strongest, when the LEDs light it fully.
	 */
	opacity: number;

	/**
	 * True to add its light to what is under it, false to tint it.
	 */
	added: boolean;
};

/**
 * How the glow looks over a light background: it tints the floor, since added light would not
 * show over a light color. As strong as the glow of option A of the home page.
 */
const LIGHT_GLOW: GlowLook = { opacity: 0.45, added: false };

/**
 * How the glow looks over a dark background: added light, a little stronger, since the page shows
 * only what is lighter than it (the video is blended with `lighten`).
 */
const DARK_GLOW: GlowLook = { opacity: 0.55, added: true };

/**
 * The glow on the floor for a background: the light one when the background is light.
 */
function glowFor (background: string): GlowLook {
	const { l } = new THREE.Color(background).getHSL({ h: 0, s: 0, l: 0 });

	return 0.5 < l ? LIGHT_GLOW : DARK_GLOW;
}

/**
 * The faces whose light falls on the floor: the four sides. The top one shines upward.
 */
const SIDE_FACES: readonly Face[] = [ Face.FRONT, Face.RIGHT, Face.LEFT, Face.BACK ];

/**
 * How strong the glow is when only a few LEDs are on (0 to 1), so a small drawing still lights
 * the floor a little.
 */
const GLOW_MIN_STRENGTH = 0.5;

/**
 * Share of the LEDs of the sides that have to be on for the glow to be at full strength.
 */
const GLOW_FULL_SHARE = 0.12;

/**
 * Seconds the glow takes to get about two thirds of the way to the light of the LEDs, so LEDs that
 * flash do not make it flicker.
 */
const GLOW_EASE_SECONDS = 0.15;

/**
 * Follows the light of the LEDs on the sides of the cube, frame after frame, for the glow on the
 * floor: the color of the LEDs that are on, mixed and as bright as it can be with that hue, and
 * how strong it is (more LEDs on, a stronger glow; none, no glow). It changes smoothly.
 */
class LedGlow {
	/**
	 * The color of the glow.
	 */
	readonly color = new THREE.Color(0, 0, 0);

	/**
	 * How strong the glow is, from 0 (none) to 1.
	 */
	strength = 0;

	/**
	 * The color the LEDs of the frame ask for, reused from frame to frame.
	 */
	private readonly target = new THREE.Color(0, 0, 0);

	/**
	 * False until the first frame, which the glow takes as it is, so the video starts with it.
	 */
	private started = false;

	/**
	 * Looks at the LEDs of a frame and moves the glow toward their light, as far as `seconds` (the
	 * time since the last frame) allows.
	 */
	follow (state: CubeState, seconds: number): void {
		let red = 0;
		let green = 0;
		let blue = 0;
		let lit = 0;

		for (const face of SIDE_FACES)
			for (const pixel of state.facePixels(face))
				if (0 !== pixel) {
					red += pixel >> 16 & 0xff;
					green += pixel >> 8 & 0xff;
					blue += pixel & 0xff;
					lit += 1;
				}

		const step = this.started ? 1 - Math.exp(-seconds / GLOW_EASE_SECONDS) : 1;
		let strength = 0;

		/**
		 * With no LED on the color stays as it was, so the glow fades out in it.
		 */
		if (0 < lit) {
			const brightest = Math.max(red, green, blue);
			const share = lit / (SIDE_FACES.length * FACE_RESOLUTION * FACE_RESOLUTION);

			this.target.setRGB(red / brightest, green / brightest, blue / brightest, THREE.SRGBColorSpace);
			this.color.lerp(this.target, step);
			strength = Math.min(1, GLOW_MIN_STRENGTH + (1 - GLOW_MIN_STRENGTH) * share / GLOW_FULL_SHARE);
		}

		this.strength += (strength - this.strength) * step;
		this.started = true;
	}
}

/**
 * The codecs a video is encoded with, the first one the browser can encode. VP9 and VP8 go in a
 * WebM file and AVC (H.264) in an MP4.
 */
const CODECS: VideoCodec[] = [ 'vp9', 'vp8', 'avc' ];

/**
 * Checks if the browser can record videos: it needs WebCodecs to encode the frames.
 */
export function isRecordingSupported (): boolean {
	return (
		'undefined' !== typeof window &&
		'undefined' !== typeof HTMLCanvasElement &&
		'undefined' !== typeof VideoEncoder
	);
}

/**
 * Waits for the browser to handle what it has pending (painting the page, events), so a long
 * recording does not freeze it. It uses a message, not a timer or an animation frame, because
 * those slow down or stop when the tab is in the background.
 */
function yieldToPage (): Promise<void> {
	return new Promise((resolve) => {
		const channel = new MessageChannel();

		channel.port1.onmessage = () => resolve();
		channel.port2.postMessage(null);
	});
}

/**
 * Runs a program on a 3D cube model and records it to a video Blob.
 */
export async function recordCubeVideo (
	program: Program,
	options: RecordCubeOptions = {},
	onProgress?: (progress: RecordProgress) => void,
): Promise<RecordResult> {
	const { results: [ result ] } = await recordOverBackgrounds(program, options, [ options.background ?? BACKGROUND ], onProgress);

	return result;
}

/**
 * Records the preview videos of a program with `PREVIEW_VIDEO_OPTIONS`: one over the background of
 * each theme, in a single pass, so both show the same frames, and its thumbnail. The preview host
 * shows the dark one.
 */
export async function recordPreviewVideos (
	program: Program,
	options: Pick<RecordCubeOptions, 'environment' | 'previewHost'> = {},
	onProgress?: (progress: RecordProgress) => void,
): Promise<PreviewVideos> {
	const { results: [ dark, light ], thumbnail } = await recordOverBackgrounds(
		program,
		{ ...PREVIEW_VIDEO_OPTIONS, ...options },
		[ PREVIEW_BACKGROUNDS.dark, PREVIEW_BACKGROUNDS.light ],
		onProgress,
	);

	return { dark, light, thumbnail: await toPng(thumbnail) };
}

/**
 * How many LEDs of a face are on (any color but black).
 */
function litCount (pixels: Uint32Array): number {
	let count = 0;

	for (const pixel of pixels) 
		if (0 !== pixel)
			count += 1;
	

	return count;
}

/**
 * The LEDs of a face as a PNG of their size, one pixel per LED, the ones that are off black.
 */
function toPng (pixels: Uint32Array): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = FACE_RESOLUTION;
	canvas.height = FACE_RESOLUTION;

	const context = canvas.getContext('2d');

	if (!context)
		return Promise.reject(new Error('This browser cannot draw the thumbnail.'));

	const image = context.createImageData(FACE_RESOLUTION, FACE_RESOLUTION);

	pixels.forEach((color, index) => {
		image.data[index * 4] = color >> 16 & 0xff;
		image.data[index * 4 + 1] = color >> 8 & 0xff;
		image.data[index * 4 + 2] = color & 0xff;
		image.data[index * 4 + 3] = 0xff;
	});

	context.putImageData(image, 0, 0);

	return new Promise((resolve, reject) => canvas.toBlob(
		(blob) => blob ? resolve(blob) : reject(new Error('This browser cannot encode the thumbnail.')),
		'image/png',
	));
}

/**
 * Keeps the LEDs of the face that had the most on so far, frame after frame, for the thumbnail.
 */
class ThumbnailPicker {
	/**
	 * The LEDs of the chosen face, row after row. Black until a frame lights one.
	 */
	pixels = new Uint32Array(FACE_RESOLUTION * FACE_RESOLUTION);

	/**
	 * How many LEDs the chosen face had on.
	 */
	private best = 0;

	/**
	 * Looks at the faces of a frame and keeps the one with more LEDs on than any face before it.
	 * On a tie the earlier one stays.
	 */
	look (state: CubeState): void {
		for (let face: Face = 0; face < FACE_COUNT; face += 1) {
			const pixels = state.facePixels(face);
			const count = litCount(pixels);

			if (count > this.best) {
				this.best = count;
				this.pixels = pixels.slice();
			}
		}
	}
}

/**
 * One video being recorded: the canvas it is drawn on, its renderer and the file it is written to.
 */
type Take = {
	/**
	 * Color behind the cube.
	 */
	background: string;

	/**
	 * The shadow under the cube, made for the background.
	 */
	shadow: { color: string; opacity: number };

	/**
	 * The glow of the LEDs on the floor, made for the background.
	 */
	glow: GlowLook;

	/**
	 * The canvas the frames are drawn on.
	 */
	canvas: HTMLCanvasElement;

	/**
	 * Draws the scene on the canvas.
	 */
	renderer: THREE.WebGLRenderer;

	/**
	 * Encodes what the canvas shows as the next frame of the video.
	 */
	source: CanvasSource;

	/**
	 * The video file being written, in memory.
	 */
	output: Output<WebMOutputFormat | Mp4OutputFormat, BufferTarget>;
};

/**
 * What one pass records: a video per background and the LEDs of the face for the thumbnail.
 */
type Recording = {
	/**
	 * The videos, in the order of the backgrounds.
	 */
	results: RecordResult[];

	/**
	 * The LEDs of the face with the most on, row after row.
	 */
	thumbnail: Uint32Array;
};

/**
 * Runs a program once and records it into one video per background. Every frame is drawn on the
 * canvas of each video, so they all show the same moment; only the color behind the cube (and the
 * fog, which fades into it, and the shadow and the glow under the cube, made for it) changes. Every frame is also looked at for the thumbnail.
 */
async function recordOverBackgrounds (
	program: Program,
	options: RecordCubeOptions,
	backgrounds: readonly string[],
	onProgress?: (progress: RecordProgress) => void,
): Promise<Recording> {
	if (!isRecordingSupported())
		throw new Error('This browser cannot record videos: it has no WebCodecs.');

	const durationSeconds = options.durationSeconds ?? 15;
	const fps = options.fps ?? 30;
	const width = options.width ?? 480;
	const height = options.height ?? 480;
	const bitrate = options.bitrate ?? 2_500_000;
	const rotations = options.rotations ?? 1;
	const frameCount = Math.round(durationSeconds * fps);

	/**
	 * Loaded only when a video is recorded: it is big, and most visits never record one.
	 */
	const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, WebMOutputFormat, getFirstEncodableVideoCodec } = await import('mediabunny');

	const codec = await getFirstEncodableVideoCodec(CODECS, { width, height, quality: new Quality({ bitrate, bitrateMode: 'variable' }), frameRate: fps });

	if (!codec)
		throw new Error('This browser cannot encode any of the video codecs (VP9, VP8, H.264).');

	const takes: Take[] = backgrounds.map((background) => {
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		canvas.style.width = '100%';
		canvas.style.height = '100%';
		canvas.style.objectFit = 'contain';

		const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
		renderer.setSize(width, height, false);
		renderer.setClearColor(background, 1);

		const output = new Output({
			format: 'avc' === codec ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
			target: new BufferTarget(),
		});
		const source = new CanvasSource(canvas, { codec, quality: new Quality({ bitrate, bitrateMode: 'variable' }) });

		output.addVideoTrack(source, { frameRate: fps });

		return { background, shadow: shadowFor(background), glow: glowFor(background), canvas, renderer, source, output };
	});

	if (options.previewHost)
		options.previewHost.replaceChildren(takes[0].canvas);

	const engine = new CubeEngine();
	engine.load(program);

	if (options.environment)
		engine.setEnvironment(options.environment);

	const stage = new Stage();
	const model = new CubeModel(engine.state);
	stage.add(model.group);

	const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
	const target = new THREE.Vector3(0, 0.6, 0);
	const radius = 7.5;
	const phi = SIDE_VIEW_POLAR;
	const thumbnail = new ThumbnailPicker();
	const glow = new LedGlow();

	try {
		await Promise.all(takes.map((take) => take.output.start()));

		engine.start(0);

		for (let frame = 0; frame < frameCount; frame += 1) {
			const seconds = frame / fps;
			const progress = frame / frameCount;

			engine.tick(seconds * 1000);
			model.syncIfChanged();
			thumbnail.look(engine.state);
			glow.follow(engine.state, 1 / fps);

			const theta = progress * Math.PI * 2 * rotations;
			camera.position.set(
				target.x + radius * Math.sin(phi) * Math.sin(theta),
				target.y + radius * Math.cos(phi),
				target.z + radius * Math.sin(phi) * Math.cos(theta),
			);
			camera.lookAt(target);
			model.hideFacesAway(camera);
			stage.turnGlow(theta);

			for (const take of takes) {
				stage.setFogColor(take.background);
				stage.showShadow(take.shadow.color, take.shadow.opacity);
				stage.showGlow(glow.color, take.glow.opacity * glow.strength, take.glow.added);
				take.renderer.render(stage.scene, camera);

				/**
				 * Waiting here keeps the encoder from falling behind with frames piling up in memory.
				 */
				await take.source.add(seconds, 1 / fps);
			}

			onProgress?.({
				currentSecond: Math.min(Math.floor(seconds) + 1, durationSeconds),
				totalSeconds: durationSeconds,
				percent: Math.round((frame + 1) / frameCount * 100),
			});

			await yieldToPage();
		}

		await Promise.all(takes.map((take) => take.output.finalize()));

		const results = takes.map((take) => {
			const blob = new Blob([ take.output.target.buffer as ArrayBuffer ], { type: take.output.format.mimeType });

			return { blob, url: URL.createObjectURL(blob), mimeType: blob.type, sizeBytes: blob.size, durationSeconds, width, height };
		});

		return { results, thumbnail: thumbnail.pixels };
	}

	catch (error) {
		await Promise.all(takes.map((take) => take.output.cancel().catch(() => undefined)));

		throw error;
	}

	finally {
		model.dispose();
		stage.dispose();

		for (const take of takes) {
			take.renderer.dispose();

			/**
			 * Frees the WebGL context now: a recording opens one per background, and browsers only
			 * keep a few.
			 */
			take.renderer.forceContextLoss();

			if (!options.previewHost)
				take.canvas.remove();
		}
	}
}
