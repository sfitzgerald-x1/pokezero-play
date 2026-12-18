// gen-format.cjs SIMULATOR_FOLDER OUT.json : the species this format deals, as the names of their pictures.
// Read from the simulator's own Gen 3 random-battle sets (data/random-battles/gen3/sets.json in a checkout at the
// pinned commit). The proof stands every one of them on the ground and measures it.
const fs = require('fs'), path = require('path');
const [root, out] = process.argv.slice(2); if (!root || !out) { console.error('gen-format.cjs SIMULATOR_FOLDER OUT.json'); process.exit(1); }
const sets = JSON.parse(fs.readFileSync(path.join(root, 'data/random-battles/gen3/sets.json'), 'utf8'));
// a picture's name is the species' id, with a hyphen before a form ("deoxysattack" is "deoxys-attack")
const sprite = (id) => id.replace(/^(deoxys|castform)(attack|defense|speed|sunny|rainy|snowy)$/, '$1-$2');
const names = Object.keys(sets).sort().map(sprite);
fs.writeFileSync(out, JSON.stringify({ from: 'data/random-battles/gen3/sets.json' + (process.env.SHOWDOWN_COMMIT ? ' at ' + process.env.SHOWDOWN_COMMIT : ''), count: names.length, sprites: names }, null, '\t') + '\n');
console.log(names.length, 'species');
