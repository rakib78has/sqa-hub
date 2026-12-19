import type { FormFillMode } from '../types/module';

const FIRST_NAMES_GLOBAL = ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey'];
const LAST_NAMES_GLOBAL = ['Rivera', 'Bennett', 'Patel', 'Kim', 'Hayes'];
const BD_NAMES = ['Tanvir Ahmed', 'Nusrat Jahan', 'Rafiqul Islam', 'Meher Afroz', 'Sabbir Hossain'];
const BD_ADDRESSES = [
  'House 14, Road 6, Dhanmondi, Dhaka 1205',
  'Sector 7, Uttara, Dhaka 1230',
  'Plot 22, Mirpur 10, Dhaka 1216',
  'Agrabad Commercial Area, Chattogram 4100'
];

export const EDGE_CASE_PAYLOADS = {
  whitespace: '   ',
  boundary260: 'A'.repeat(260),
  unicodeBanglaEmoji: 'পরীক্ষা 🚀 QA Boundary Test — বাংলা টেক্সট',
  sqliProbe: `' OR '1'='1`,
  xssProbe: `<script>alert("sqa-hub-test")</script>`,
  negativeNumber: '-999999',
  invalidEmail: 'invalid-email@@test..com'
};

function pick<T>(items: T[], indexSeed: number): T {
  return items[Math.abs(indexSeed) % items.length];
}

/** Words of the field hints: `userAge`, `user_age` and "Your age" all give the word `age`. */
function hintWords(...hints: Array<string | undefined>): Set<string> {
  const words = new Set<string>();
  for (const hint of hints) {
    if (!hint) continue;
    const spaced = hint.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
    for (const word of spaced.split(/[^a-z0-9]+/)) {
      if (word) words.add(word);
    }
  }
  return words;
}

/**
 * A field that wants a number. `age` must be a whole word: as a substring it is in
 * message, page, image, language and stage. A textarea never takes a number.
 */
function wantsNumber(type: string, hint: string, words: Set<string>, isTextarea: boolean, extra: string[]): boolean {
  if (type === 'number') return true;
  if (isTextarea) return false;
  return words.has('age') || extra.some((key) => hint.includes(key));
}

export function generateFakeValueForField(
  hints: {
    type?: string;
    name?: string;
    id?: string;
    placeholder?: string;
    tagName?: string;
  },
  mode: FormFillMode,
  seed = 0
): string {
  const type = (hints.type || 'text').toLowerCase();
  const hint = `${hints.name || ''} ${hints.id || ''} ${hints.placeholder || ''}`.toLowerCase();
  const words = hintWords(hints.name, hints.id, hints.placeholder);
  const isTextarea = hints.tagName?.toLowerCase() === 'textarea';

  if (mode === 'edge') {
    if (type === 'email' || hint.includes('email')) return EDGE_CASE_PAYLOADS.invalidEmail;
    if (wantsNumber(type, hint, words, isTextarea, ['amount', 'qty'])) {
      return EDGE_CASE_PAYLOADS.negativeNumber;
    }
    if (type === 'password') return '123';
    if (isTextarea || hint.includes('note') || hint.includes('comment')) {
      return `${EDGE_CASE_PAYLOADS.unicodeBanglaEmoji} ${EDGE_CASE_PAYLOADS.boundary260}`;
    }
    if (hint.includes('search') || hint.includes('query')) return EDGE_CASE_PAYLOADS.sqliProbe;
    if (hint.includes('name') || hint.includes('title')) return EDGE_CASE_PAYLOADS.xssProbe;
    return EDGE_CASE_PAYLOADS.whitespace;
  }

  const isBd = mode === 'bd';
  const suffix = 100 + (seed % 899);

  if (type === 'email' || hint.includes('email')) {
    return isBd ? `tanvir.qa${suffix}@shopdemo.com.bd` : `qa.tester${suffix}@example.com`;
  }
  if (type === 'tel' || hint.includes('phone') || hint.includes('mobile')) {
    const mid = String(11000000 + (seed * 7919) % 88000000).slice(0, 8);
    return isBd ? `017${mid}` : `+1555${mid.slice(0, 7)}`;
  }
  if (type === 'password' || hint.includes('pass')) {
    return 'SqaHub#2026!';
  }
  if (type === 'url' || hint.includes('website') || hint.includes('link')) {
    return 'https://sqahub.example.com';
  }
  if (type === 'date') {
    return '2026-12-01';
  }
  if (wantsNumber(type, hint, words, isTextarea, ['qty', 'price'])) {
    return String(10 + (seed % 90));
  }
  if (hint.includes('address') || hint.includes('street') || hint.includes('city')) {
    return isBd ? pick(BD_ADDRESSES, seed) : `${100 + seed} Market St, Austin, TX 78701`;
  }
  if (hint.includes('first')) {
    return isBd ? 'Tanvir' : pick(FIRST_NAMES_GLOBAL, seed);
  }
  if (hint.includes('last')) {
    return isBd ? 'Ahmed' : pick(LAST_NAMES_GLOBAL, seed);
  }
  if (hint.includes('name') || hint.includes('user')) {
    return isBd ? pick(BD_NAMES, seed) : `${pick(FIRST_NAMES_GLOBAL, seed)} ${pick(LAST_NAMES_GLOBAL, seed)}`;
  }
  if (isTextarea || hint.includes('note') || hint.includes('desc')) {
    return isBd
      ? 'ডেলিভারির আগে কল করবেন। SQA test note.'
      : 'Automated SQA test submission note for form verification.';
  }

  return isBd ? `SQA BD Test ${suffix}` : `SQA Test ${suffix}`;
}
