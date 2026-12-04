const WORD_MAP: Record<string, string> = {
  our: 'ଆମ',
  college: 'କଲେଜ',
  university: 'ବିଶ୍ୱବିଦ୍ୟାଳୟ',
  institute: 'ପ୍ରତିଷ୍ଠାନ',
  school: 'ସ୍କୁଲ',
  academy: 'ଏକାଡେମୀ',
  degree: 'ଡିଗ୍ରୀ',
  autonomous: 'ସ୍ୱୟଂଶାସିତ',
  government: 'ସରକାରୀ',
  govt: 'ସରକାରୀ',
  womens: 'ମହିଳା',
  "women's": 'ମହିଳା',
  science: 'ବିଜ୍ଞାନ',
  arts: 'କଳା',
  commerce: 'ବାଣିଜ୍ୟ',
  engineering: 'ଇଞ୍ଜିନିୟରିଂ',
  technology: 'ଟେକ୍ନୋଲୋଜି',
  management: 'ମ୍ୟାନେଜମେଣ୍ଟ',
  public: 'ପବ୍ଲିକ୍',
  model: 'ମଡେଲ୍',
  central: 'କେନ୍ଦ୍ରୀୟ',
  state: 'ରାଜ୍ୟ',
  national: 'ଜାତୀୟ',
  memorial: 'ମେମୋରିଆଲ୍',
  utkal: 'ଉତ୍କଳ',
  odisha: 'ଓଡ଼ିଶା',
  kalinga: 'କଳିଙ୍ଗ',
  ravenshaw: 'ରେଭେନ୍ସା',
  cuttack: 'କଟକ',
  bhubaneswar: 'ଭୁବନେଶ୍ୱର',
  puri: 'ପୁରୀ',
  berhampur: 'ବ୍ରହ୍ମପୁର',
  sambalpur: 'ସମ୍ବଲପୁର',
  balasore: 'ବାଲେଶ୍ୱର',
  abc: 'ଏବିସି',
};

const LETTER_NAMES: Record<string, string> = {
  a: 'ଏ', b: 'ବି', c: 'ସି', d: 'ଡି', e: 'ଇ', f: 'ଏଫ୍', g: 'ଜି',
  h: 'ଏଚ୍', i: 'ଆଇ', j: 'ଜେ', k: 'କେ', l: 'ଏଲ୍', m: 'ଏମ୍', n: 'ଏନ୍',
  o: 'ଓ', p: 'ପି', q: 'କ୍ୟୁ', r: 'ଆର୍', s: 'ଏସ୍', t: 'ଟି', u: 'ୟୁ',
  v: 'ଭି', w: 'ଡବ୍ଲୁ', x: 'ଏକ୍ସ', y: 'ୱାଇ', z: 'ଜେଡ୍',
};

const CONS: Record<string, string> = {
  kh: 'ଖ', gh: 'ଘ', ch: 'ଚ', chh: 'ଛ', jh: 'ଝ', th: 'ଥ', dh: 'ଧ',
  ph: 'ଫ', bh: 'ଭ', sh: 'ଶ', ng: 'ଙ୍ଗ',
  k: 'କ', g: 'ଗ', c: 'ଚ', j: 'ଜ', t: 'ତ', d: 'ଦ', n: 'ନ',
  p: 'ପ', f: 'ଫ', b: 'ବ', m: 'ମ', y: 'ୟ', r: 'ର', l: 'ଲ',
  v: 'ଭ', w: 'ୱ', s: 'ସ', h: 'ହ', z: 'ଜ', q: 'କ', x: 'କ୍ସ',
};

const VOWELS_IND: Record<string, string> = {
  aa: 'ଆ', ai: 'ଐ', au: 'ଔ', ee: 'ଈ', oo: 'ଊ',
  a: 'ଅ', e: 'ଏ', i: 'ଇ', o: 'ଓ', u: 'ଉ',
};

const VOWELS_MATRA: Record<string, string> = {
  aa: 'ା', ai: 'ୈ', au: 'ୌ', ee: 'ୀ', oo: 'ୂ',
  a: 'ା', e: 'େ', i: 'ି', o: 'ୋ', u: 'ୁ',
};

function transliterateWord(word: string): string {
  const lower = word.toLowerCase();
  if (WORD_MAP[lower]) return WORD_MAP[lower];
  // Short uppercase acronyms (2-4 letters without vowels like ABC, XYZ, DAV)
  if (/^[a-z]{2,4}$/.test(lower) && !/[aeiou]/.test(lower)) {
    return lower.split('').map((ch) => LETTER_NAMES[ch] || ch).join('');
  }
  let out = '';
  let i = 0;
  let prevWasCons = false;
  while (i < lower.length) {
    const two = lower.slice(i, i + 2);
    const one = lower[i];
    if (CONS[two] || CONS[one]) {
      const cKey = CONS[two] ? two : one;
      if (prevWasCons) out += '୍';
      out += CONS[cKey];
      prevWasCons = true;
      i += cKey.length;
    } else if (VOWELS_IND[two] || VOWELS_IND[one]) {
      const vKey = VOWELS_IND[two] ? two : one;
      if (prevWasCons) {
        if (vKey !== 'a' || i + vKey.length < lower.length) {
          out += VOWELS_MATRA[vKey];
        }
      } else {
        out += VOWELS_IND[vKey];
      }
      prevWasCons = false;
      i += vKey.length;
    } else {
      out += word[i];
      prevWasCons = false;
      i += 1;
    }
  }
  return out;
}

export function toOdiaScript(text: string): string {
  if (!text) return '';
  // If already contains Odia Unicode characters, return as-is
  if (/[\u0B00-\u0B7F]/.test(text)) return text;
  return text
    .split(/(\s+)/)
    .map((part) => (/^[a-zA-Z']+$/.test(part) ? transliterateWord(part) : part))
    .join('');
}
