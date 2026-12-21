// Word seeds, the same as Heyawake's (assets/heyawake2d.js): an adjective, a noun and a number,
// in Japanese or English (both name the same seed). Keep the two lists in step.
const ADJ = [['red', 'あかい'], ['blue', 'あおい'], ['white', 'しろい'], ['black', 'くろい'], ['big', 'おおきい'], ['small', 'ちいさい'],
  ['long', 'ながい'], ['short', 'みじかい'], ['new', 'あたらしい'], ['old', 'ふるい'], ['hot', 'あつい'], ['cold', 'つめたい'],
  ['sweet', 'あまい'], ['spicy', 'からい'], ['fast', 'はやい'], ['slow', 'おそい'], ['high', 'たかい'], ['low', 'ひくい'],
  ['bright', 'あかるい'], ['dark', 'くらい'], ['quiet', 'しずかな'], ['lively', 'にぎやかな'], ['round', 'まるい'], ['soft', 'やわらかい'],
  ['hard', 'かたい'], ['light', 'かるい'], ['heavy', 'おもい'], ['happy', 'たのしい'], ['cute', 'かわいい'], ['strong', 'つよい'],
  ['weak', 'よわい'], ['kind', 'やさしい']];
const NOUN = [['cat', 'ねこ'], ['dog', 'いぬ'], ['bird', 'とり'], ['fish', 'さかな'], ['bear', 'くま'], ['fox', 'きつね'],
  ['rabbit', 'うさぎ'], ['frog', 'かえる'], ['turtle', 'かめ'], ['monkey', 'さる'], ['deer', 'しか'], ['horse', 'うま'],
  ['cow', 'うし'], ['mouse', 'ねずみ'], ['owl', 'ふくろう'], ['squid', 'いか'], ['octopus', 'たこ'], ['crab', 'かに'],
  ['bee', 'はち'], ['ant', 'あり'], ['moon', 'つき'], ['star', 'ほし'], ['sky', 'そら'], ['sea', 'うみ'],
  ['mountain', 'やま'], ['river', 'かわ'], ['flower', 'はな'], ['rain', 'あめ'], ['snow', 'ゆき'], ['wind', 'かぜ'],
  ['cloud', 'くも'], ['stone', 'いし']];
const SEEDS = ADJ.length * NOUN.length * 100;
const seedText = (id, l) => {
  const n = id % 100, w = Math.floor(id / 100), a = ADJ[Math.floor(w / NOUN.length)], b = NOUN[w % NOUN.length];
  return l === 'en' ? `${a[0]}-${b[0]}-${n}` : `${a[1]} ${b[1]} ${n}`;
};
// the words in kanji too (赤い猫 42 = あかい ねこ 42): full forms, then the bare kanji
const KANJI = [['赤い', 'あかい'], ['青い', 'あおい'], ['白い', 'しろい'], ['黒い', 'くろい'], ['大きい', 'おおきい'], ['小さい', 'ちいさい'],
  ['長い', 'ながい'], ['短い', 'みじかい'], ['新しい', 'あたらしい'], ['古い', 'ふるい'], ['暑い', 'あつい'], ['熱い', 'あつい'], ['冷たい', 'つめたい'],
  ['甘い', 'あまい'], ['辛い', 'からい'], ['速い', 'はやい'], ['早い', 'はやい'], ['遅い', 'おそい'], ['高い', 'たかい'], ['低い', 'ひくい'],
  ['明るい', 'あかるい'], ['暗い', 'くらい'], ['静かな', 'しずかな'], ['賑やかな', 'にぎやかな'], ['丸い', 'まるい'], ['円い', 'まるい'],
  ['柔らかい', 'やわらかい'], ['軟らかい', 'やわらかい'], ['硬い', 'かたい'], ['固い', 'かたい'], ['堅い', 'かたい'], ['軽い', 'かるい'], ['重い', 'おもい'],
  ['楽しい', 'たのしい'], ['可愛い', 'かわいい'], ['強い', 'つよい'], ['弱い', 'よわい'], ['優しい', 'やさしい'], ['易しい', 'やさしい'],
  ['猫', 'ねこ'], ['犬', 'いぬ'], ['鳥', 'とり'], ['魚', 'さかな'], ['熊', 'くま'], ['狐', 'きつね'], ['兎', 'うさぎ'], ['蛙', 'かえる'], ['亀', 'かめ'],
  ['猿', 'さる'], ['鹿', 'しか'], ['馬', 'うま'], ['牛', 'うし'], ['鼠', 'ねずみ'], ['梟', 'ふくろう'], ['烏賊', 'いか'], ['蛸', 'たこ'], ['蟹', 'かに'],
  ['蜂', 'はち'], ['蟻', 'あり'], ['月', 'つき'], ['星', 'ほし'], ['空', 'そら'], ['海', 'うみ'], ['山', 'やま'], ['川', 'かわ'], ['河', 'かわ'],
  ['花', 'はな'], ['雨', 'あめ'], ['雪', 'ゆき'], ['風', 'かぜ'], ['雲', 'くも'], ['石', 'いし'],
  ['赤', 'あかい'], ['青', 'あおい'], ['白', 'しろい'], ['黒', 'くろい'], ['長', 'ながい'], ['短', 'みじかい'], ['新', 'あたらしい'], ['古', 'ふるい'],
  ['甘', 'あまい'], ['辛', 'からい'], ['遅', 'おそい'], ['高', 'たかい'], ['低', 'ひくい'], ['暗', 'くらい'], ['軽', 'かるい'], ['重', 'おもい'],
  ['強', 'つよい'], ['弱', 'よわい']];
// read a seed as far as it goes: two words (English, hiragana, katakana or kanji, each word on its own) and a number.
// Spaces, hyphens and full-width characters are fine. Used as you type, so it also says what is still missing.
const readSeed = (str) => {
  let s = String(str).normalize('NFKC').toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  for (const [k, v] of KANJI) s = s.split(k).join(v);
  s = s.replace(/[\s\-_・、，,.。／/]+/g, '');
  const words = [];
  let rest = s, bad = false;
  for (const list of [ADJ, NOUN]) {
    const l = /^[a-z]/.test(rest) ? 0 : 1;
    const k = rest ? list.findIndex((w) => rest.startsWith(w[l])) : -1;
    if (k >= 0) { words.push({ done: true, k, l, text: list[k][l] }); rest = rest.slice(list[k][l].length); continue; }
    const cands = rest ? list.filter((w) => w[l].startsWith(rest)).map((w) => w[l]) : [];
    if (rest && !cands.length) bad = true;
    words.push({ done: false, text: rest, cands, l }); rest = null; break;
  }
  while (words.length < 2) words.push({ done: false, text: '', cands: [] });
  let num = '';
  if (rest !== null) { num = (rest.match(/^\d{0,2}/) || [''])[0]; if (rest.length > num.length) bad = true; }
  const complete = words[0].done && words[1].done && num.length > 0 && !bad;
  return { words, num, bad, active: !words[0].done ? 0 : !words[1].done ? 1 : 2, complete,
    id: complete ? (words[0].k * NOUN.length + words[1].k) * 100 + Number(num) : null };
};
const parseSeed = (str) => readSeed(str).id;
const randomSeed = () => Math.floor(Math.random() * SEEDS);
export { SEEDS, seedText, readSeed, parseSeed, randomSeed };
