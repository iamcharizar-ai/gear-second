// Copies the rule for what counts as a record to the Pokedex, which pays for them. Run after any change to src/lib/records.ts:  npm run core
import fs from 'node:fs'
import path from 'node:path'
const root = path.resolve(import.meta.dirname, '..'), to = path.resolve(root, '../pokedex/core/lifts.ts')
if (!fs.existsSync(path.dirname(to))) { console.log('The Pokedex is not next to this repo; nothing copied.'); process.exit(0) }
fs.writeFileSync(to, '// COPIED from strong/src/lib/records.ts by `npm run core` there. Edit it there, not here.\n' + fs.readFileSync(path.join(root, 'src/lib/records.ts'), 'utf8'))
console.log('copied to pokedex/core/lifts.ts. Now run `npm run core` in the Pokedex, for Life OS.')
