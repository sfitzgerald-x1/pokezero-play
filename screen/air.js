// air.js: who does not touch the ground. Made BY HAND, with one rule (below): the 220 species this format deals were laid
// out feet down on one sheet and each was marked ON THE GROUND or IN THE AIR by eye, with how high (in the picture's
// own pixels) it is drawn above its base. A name that is not here stands on the ground.
//
// Two things decide. First a rule with no exceptions: a species whose ability in this format is Levitate is IN THE AIR,
// even when its picture is drawn standing (Gengar), at 5 or more; the model test holds the list to that against
// data.js. Then, for the rest, how the picture is drawn, not what the Pokémon can do. A bird drawn perched stands (Skarmory,
// Swellow, Noctowl); one drawn in flight flies (Pidgeot, Fearow, the three legendary birds). The ones that float by
// nature float (Claydol, Lunatone, Weezing, Magneton). A fish has no feet to stand
// on and hangs low over the ground. Dugtrio sits in the ground and is not here.
//   high (10 to 12): small things on wings, and what hangs in the air
//   mid (6 to 8):    large flyers, and what floats heavily
//   low (4):         fish
export const AIR = {
	// on wings
	beautifly: 10, beedrill: 9, butterfree: 10, dustox: 10, masquerain: 10, ninjask: 10, venomoth: 10, yanma: 10, crobat: 10,
	illumise: 8, ledian: 8, volbeat: 8, togetic: 8, jumpluff: 8,
	aerodactyl: 8, altaria: 8, articuno: 8, moltres: 8, zapdos: 8, flygon: 8, latias: 8, latios: 8,
	fearow: 6, gligar: 6, hooh: 6, pidgeot: 6, rayquaza: 6, mantine: 6,
	// floating
	castform: 12, 'castform-sunny': 12, 'castform-rainy': 12, 'castform-snowy': 12,
	celebi: 10, chimecho: 10, jirachi: 10, lunatone: 10, misdreavus: 10, shedinja: 10, solrock: 10, unown: 10, weezing: 10,
	claydol: 8, glalie: 8, magneton: 8, mew: 8, porygon2: 6, luvdisc: 6,
	gengar: 6, // drawn with feet, but it levitates: a low hover with its shadow beneath
	// a fish out of water
	gorebyss: 4, huntail: 4, kingdra: 4, kyogre: 4, lanturn: 4, qwilfish: 4, relicanth: 4, seaking: 4, sharpedo: 4, wailord: 4, whiscash: 4,
};
