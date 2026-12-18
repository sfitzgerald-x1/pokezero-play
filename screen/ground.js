// ground.js: where a Pokémon's picture goes so that it stands on the ground.
// A picture is 96 x 96 with empty space around the drawing, different for each (a front is centred, so a short
// drawing would float). So nothing is placed by the picture's edge: feet.js (generated) says where each drawing's
// lowest row and its middle are, and air.js (made by hand) says who is drawn above the ground and how high.
import { FEET } from './feet.js';
import { AIR } from './air.js';
const PLAIN = [[16, 16, 79, 79, 48], [16, 31, 79, 79, 48]]; // a picture not in the table: as a full 64 x 64 drawing
// footing(name, back): { l, t, r, b, c, air }: the drawing's box in its picture, the column to put over the middle of
// the base, and how many of the picture's pixels its lowest row is above the ground (0: it stands).
export function footing(name, back) {
	const f = (FEET[name] || PLAIN)[back ? 1 : 0] || PLAIN[back ? 1 : 0];
	return { l: f[0], t: f[1], r: f[2], b: f[3], c: f[4], air: AIR[name] || 0 };
}
export { AIR };
