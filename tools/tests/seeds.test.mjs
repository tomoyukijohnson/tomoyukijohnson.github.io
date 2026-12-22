// Every way to type a seed gives the right puzzle, in both copies of the word list
// (assets/heyawake2d.js and heyawake4d/js/seeds.js):  node tools/tests/seeds.test.mjs
import { readFileSync } from 'fs';
import vm from 'vm';
import * as four from '../../heyawake4d/js/seeds.js';
const ctx = { document: { querySelector: () => null, querySelectorAll: () => [] }, window: {}, console };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../../assets/heyawake2d.js', import.meta.url), 'utf8'), ctx);
const src = readFileSync(new URL('../../heyawake4d/js/seeds.js', import.meta.url), 'utf8');
const { LATIN, ADJ, NOUN } = new Function(src.replace(/^export .*$/m, '') + ';return { LATIN, ADJ, NOUN };')();
let n = 0, failed = 0;
const is = (name, a, b) => { n++; if (a !== b && failed++ < 20) console.log('FAIL', name, a, b); };
for (const [where, G] of [['2D', ctx.Heyawake2D], ['4D', four]]) {
  for (const [i, A] of ADJ.entries()) for (const [j, B] of NOUN.entries()) {
    const id = (i * NOUN.length + j) * 100 + 42;
    for (const a of [...LATIN[0][i], A[1]]) for (const b of [...LATIN[1][j], B[1]]) {
      is(`${where} ${a}${b}42`, G.parseSeed(a + b + '42'), id);
      // no step while typing looks like a mistake
      const s = a + b;
      for (let k = 1; k <= s.length; k++) if (G.readSeed(s.slice(0, k)).bad) is(`${where} typing ${s.slice(0, k)}`, true, false);
    }
  }
  for (const s of ['akai neko 42', 'Akai-Neko-42', 'ＡＫＡＩ　ｎｅｋｏ４２', 'red-cat-42', 'あかい ねこ 42', '赤い猫42', 'アカイネコ42', 'akai 猫 42', 'red neko 42'])
    is(`${where} ${s}`, G.parseSeed(s), 42);
  is(where + ' ōkii fukurō 7', G.parseSeed('ōkii fukurō 7'), G.parseSeed('big owl 7'));
  is(where + ' nonsense', G.parseSeed('xyz neko 42'), null);
}
console.log(failed ? `${failed} of ${n} failed` : `all ${n} passed`);
process.exit(failed ? 1 : 0);
