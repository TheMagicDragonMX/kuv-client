import { validateProgram } from '../../cube';
import { FRAME_SECONDS, loadingProgram } from './loading-program';

describe('the loading program', () => {
	it('is a valid program that shows the next frame of the loader again and again', () => {
		const { program } = loadingProgram();

		expect(() => validateProgram(program)).not.toThrow();
		expect(JSON.stringify(program.scripts[0].blocks)).toBe(JSON.stringify([ { op: 'forever', body: [ { op: 'wait', seconds: FRAME_SECONDS }, { op: 'nextBackground' } ] } ]));
	});

	it('has the frames as backgrounds, the same picture on every face, starting on the first one', () => {
		const { environment } = loadingProgram();
		const backgrounds = environment?.backgrounds ?? [];

		expect(backgrounds.length).toBeGreaterThan(1);
		expect(environment?.startBackground).toBe(backgrounds[0].name);

		for (const background of backgrounds) {
			const faces = Object.values(background.images);

			expect(faces).toHaveLength(5);
			expect(faces.every((face) => face === faces[0] && 64 * 64 === face?.length)).toBe(true);
		}
	});

	it('draws pixels that move: two bright ones and faint ones behind, on a dark face', () => {
		const pictures = (loadingProgram().environment?.backgrounds ?? []).map((background) => Array.from(background.images.FRONT ?? []));
		const lit = pictures[0].filter((color) => 0 !== color);

		expect(lit.length).toBeGreaterThan(0);
		expect(lit.length).toBeLessThan(64 * 64 / 2);
		expect(pictures[0]).toContain(0xffffff);
		expect(pictures.some((picture) => picture.join() !== pictures[0].join())).toBe(true);
	});

	it('is made once', () => {
		expect(loadingProgram()).toBe(loadingProgram());
	});
});
