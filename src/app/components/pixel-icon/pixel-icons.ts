/**
 * The icons of the game-like screens, drawn in pixels: each is the grid it is drawn on (its view
 * box) and the squares that are on, as an SVG path. This file has no UI; `PixelIconComponent`
 * draws them.
 */

/**
 * A pixel icon.
 */
export type PixelIcon = {
	/**
	 * The view box of the icon: the grid it is drawn on.
	 */
	box: string;

	/**
	 * The squares that are on, as an SVG path.
	 */
	path: string;
};

/**
 * Every pixel icon, by its name.
 */
export const PIXEL_ICONS = {
	heart: { box: '0 0 7 6', path: 'M1 0h2v1H1z M4 0h2v1H4z M0 1h7v1H0z M0 2h7v1H0z M1 3h5v1H1z M2 4h3v1H2z M3 5h1v1H3z' },
	save: { box: '0 0 5 7', path: 'M0 0h5v5H0z M0 5h2v1H0z M3 5h2v1H3z M0 6h1v1H0z M4 6h1v1H4z' },
	favorite: { box: '0 0 7 7', path: 'M3 0h1v2H3z M0 2h7v1H0z M1 3h5v1H1z M2 4h3v1H2z M1 5h2v1H1z M4 5h2v1H4z M0 6h2v1H0z M5 6h2v1H5z' },
	back: { box: '0 0 6 9', path: 'M4 0h2v1H4z M3 1h2v1H3z M2 2h2v1H2z M1 3h2v1H1z M0 4h2v1H0z M1 5h2v1H1z M2 6h2v1H2z M3 7h2v1H3z M4 8h2v1H4z' },
	next: { box: '0 0 6 9', path: 'M0 0h2v1H0z M1 1h2v1H1z M2 2h2v1H2z M3 3h2v1H3z M4 4h2v1H4z M3 5h2v1H3z M2 6h2v1H2z M1 7h2v1H1z M0 8h2v1H0z' },
	up: { box: '0 0 7 5', path: 'M3 0h1v1H3z M2 1h3v1H2z M1 2h2v1H1z M4 2h2v1H4z M0 3h2v1H0z M5 3h2v1H5z M0 4h1v1H0z M6 4h1v1H6z' },
	down: { box: '0 0 7 5', path: 'M0 0h1v1H0z M6 0h1v1H6z M0 1h2v1H0z M5 1h2v1H5z M1 2h2v1H1z M4 2h2v1H4z M2 3h3v1H2z M3 4h1v1H3z' },
	side: { box: '0 0 7 7', path: 'M0 0h7v1H0z M0 6h7v1H0z M0 1h1v5H0z M6 1h1v5H6z M2 2h3v3H2z' },
	top: { box: '0 0 7 7', path: 'M3 0h1v1H3z M2 1h3v1H2z M1 2h5v1H1z M0 3h7v1H0z M1 4h5v1H1z M2 5h3v1H2z M3 6h1v1H3z' },
	play: { box: '0 0 4 7', path: 'M0 0h1v7H0z M1 1h1v5H1z M2 2h1v3H2z M3 3h1v1H3z' },
	pause: { box: '0 0 5 7', path: 'M0 0h2v7H0z M3 0h2v7H3z' },
	stop: { box: '0 0 6 6', path: 'M0 0h6v6H0z' },
	restart: { box: '0 0 7 7', path: 'M1 0h3v1H1z M0 1h1v5H0z M1 6h5v1H1z M6 3h1v3H6z M4 0h1v3H4z M3 1h1v1H3z M5 1h1v1H5z' },
	edit: { box: '0 0 7 7', path: 'M5 0h1v1H5z M4 1h1v1H4z M6 1h1v1H6z M3 2h1v1H3z M5 2h1v1H5z M2 3h1v1H2z M4 3h1v1H4z M1 4h1v1H1z M3 4h1v1H3z M0 5h1v2H0z M2 5h1v1H2z M1 6h1v1H1z' },
	share: { box: '0 0 8 8', path: 'M6 0h2v2H6z M0 3h2v2H0z M6 6h2v2H6z M2 2h2v1H2z M4 1h2v1H4z M2 5h2v1H2z M4 6h2v1H4z' },
	flag: { box: '0 0 6 8', path: 'M0 0h1v8H0z M1 0h5v1H1z M1 1h4v1H1z M1 2h5v1H1z M1 3h5v1H1z' },
	trash: { box: '0 0 7 7', path: 'M2 0h3v1H2z M0 1h7v1H0z M1 2h1v5H1z M5 2h1v5H5z M3 2h1v4H3z M2 6h3v1H2z' },
	close: { box: '0 0 7 7', path: 'M0 0h2v1H0z M1 1h2v1H1z M2 2h3v1H2z M3 3h1v1H3z M2 4h3v1H2z M1 5h2v1H1z M0 6h2v1H0z M5 0h2v1H5z M4 1h2v1H4z M4 5h2v1H4z M5 6h2v1H5z' },
	plus: { box: '0 0 7 7', path: 'M3 0h1v7H3z M0 3h7v1H0z' },
	menu: { box: '0 0 7 7', path: 'M0 0h7v1H0z M0 3h7v1H0z M0 6h7v1H0z' },
	check: { box: '0 0 7 6', path: 'M6 0h1v1H6z M5 1h1v1H5z M4 2h1v1H4z M0 3h1v1H0z M3 3h1v1H3z M1 4h1v1H1z M2 4h1v1H2z M2 5h1v1H2z' },
	eye: { box: '0 0 9 5', path: 'M2 0h5v1H2z M1 1h1v1H1z M7 1h1v1H7z M0 2h1v1H0z M8 2h1v1H8z M3 1h3v3H3z M1 3h1v1H1z M7 3h1v1H7z M2 4h5v1H2z' },
	hidden: { box: '0 0 9 5', path: 'M0 2h1v1H0z M8 2h1v1H8z M1 3h1v1H1z M7 3h1v1H7z M2 4h5v1H2z' },
	undo: { box: '0 0 7 6', path: 'M2 0h1v1H2z M1 1h1v1H1z M0 2h6v1H0z M6 3h1v2H6z M1 3h1v1H1z M2 4h1v1H2z M3 5h3v1H3z' },
	redo: { box: '0 0 7 6', path: 'M4 0h1v1H4z M5 1h1v1H5z M1 2h6v1H1z M0 3h1v2H0z M5 3h1v1H5z M4 4h1v1H4z M1 5h3v1H1z' },
	grip: { box: '0 0 3 7', path: 'M0 0h1v1H0z M2 0h1v1H2z M0 3h1v1H0z M2 3h1v1H2z M0 6h1v1H0z M2 6h1v1H2z' },
	disk: { box: '0 0 7 7', path: 'M0 0h6v1H0z M6 1h1v6H6z M0 1h1v6H0z M1 6h5v1H1z M2 1h3v2H2z M2 4h3v2H2z' },
	user: { box: '0 0 7 7', path: 'M2 0h3v1H2z M1 1h1v2H1z M5 1h1v2H5z M2 3h3v1H2z M1 4h5v1H1z M0 5h7v2H0z' },
} satisfies Record<string, PixelIcon>;

/**
 * The name of a pixel icon.
 */
export type PixelIconName = keyof typeof PIXEL_ICONS;
