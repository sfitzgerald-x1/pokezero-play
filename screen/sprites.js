// sprites.js: the one place that says where a picture lives.
//
// Today: Pokémon Showdown's static Gen 3 sprites (front and back, 64 x 64) and, for what lies on the ground, its
// effect pictures (kind 'fx': "caltrop", 40 x 40, for Spikes), all from Showdown's own host.
// A page that keeps its own copies calls setSpriteSource with a function of its own, which is asked the same way:
// (name, back, kind), with kind 'fx' for an effect picture (a URL, or nothing where the page keeps none: the screen
// then draws its own caltrop and asks for no file), 'cry' for a Pokémon's cry (a sound file's URL, or nothing where
// there is none: that Pokémon is then silent) and nothing for a Pokémon's picture.
// Showdown's host is never asked for a cry: the default gives none.
let source = (sprite, back, kind) => (kind === 'cry' ? '' : kind === 'fx' ? `https://play.pokemonshowdown.com/fx/${sprite}.png` : `https://play.pokemonshowdown.com/sprites/${back ? 'gen3-back' : 'gen3'}/${sprite}.png`);

// sprite: the picture's name ("mrmime", "deoxys-defense", "caltrop"); back: the view from behind; kind: 'fx' for an effect.
export function spriteUrl(sprite, back = false, kind = '') { return source(sprite, back, kind); }
export function setSpriteSource(fn) { if (typeof fn === 'function') source = fn; }
