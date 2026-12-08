/**
 * Dream-reading page copy (English). Original text by this site, CC BY 4.0.
 * Astrology and folk omens are presented as traditions — for reflection and fun, never as forecasts.
 * Rules: no predictions about health, death, pregnancy or money; no claims about the reader's mind.
 */

export const SITE = {
  name: 'Lunarium',
  tagline: 'Your dream, read three ways: an old Chinese dream book, Freud, and last night’s actual moon.',
  privacy: 'Stays on your phone. We don’t save it, send it or read it.',
  disclaimer: 'For fun and reflection. Not a forecast, not therapy.',
};

/**
 * Optional AI step (Google Gemini, free tier). Shown only when src/data/ai.js has a worker URL
 * and the worker says this visitor's region can use it. The AI only spots images; it writes nothing.
 * Google's free-tier terms: data may be kept and read by human reviewers, so we say so plainly.
 */
export const AI = {
  consent: 'Also let AI spot the images. I’m 18 or older, and OK with my dream going to Google’s Gemini AI.',
  note: 'Google may keep what you send, and people at Google may read it, so leave out names and anything private. We don’t save it. The AI only picks out images; every word of your reading still comes from the sources.',
  privacyOn: 'Sent to Google Gemini to spot the images. We don’t save it; Google may.',
  legend: 'Dashed ones were spotted by the AI. It can be wrong; tap × to remove.',
  chipLabel: 'spotted by AI',
};

/**
 * Dream log: kept only in this browser on this phone (localStorage, see src/lib/dream-log.js).
 * Stores the wake-up date and the image ids of a reading. Never the dream text, the added detail, feelings or sign.
 * What it shows is plain counting, never a verdict about the reader.
 */
export const LOG = {
  open: (n) => `My dream log (${n})`,
  save: 'Save to my dream log',
  saved: 'Saved. See my log',
  note: 'Keeps only the images and the date, in this browser on this phone. Never your words, and nothing is sent anywhere.',
  savedNote: 'Saved on this phone. If you change the images above, your log changes too.',
  nothing: 'No images to save yet. Add one above first.',
  failed: 'This browser won’t let the page keep anything, so nothing was saved.',
  sub: 'On this phone only: the images and the moon of each night. Never your words.',
  emptyTitle: 'Nothing saved yet',
  empty: 'After a reading, tap “Save to my dream log” and the night will show up here.',
  repeatsTitle: 'What keeps coming back',
  counted: (n, since) => `Across ${n} saved ${n === 1 ? 'dream' : 'dreams'} since ${since}.`,
  repeat: (count) => `${count} dreams`,
  moon: (brighter, count) => `The moon was more than half lit on ${brighter === 0 ? 'none' : brighter} of those ${count} nights.`,
  notYet: 'Nothing has come back twice yet. Repeats will show up here as you save more dreams.',
  honest: 'Just counting, not a verdict. The moon is more than half lit for about half of every month, so a handful of dreams can’t show a moon pattern.',
  listTitle: 'Saved nights',
  remove: (date) => `Delete the dream from ${date}`,
  clear: 'Delete my whole log',
  confirmClear: 'Delete every saved dream from this phone? This can’t be undone.',
  keep: 'Clearing your browser data, or opening Lunarium in another app or browser, starts a new log.',
};

/** 8 moon phases, in order from new moon */
export const PHASES = [
  { name: 'New Moon', line: 'A dark, quiet sky. In moon lore, dreams under a new moon are seeds — small, private, easy to miss.' },
  { name: 'Waxing Crescent', line: 'The first sliver of light. Traditionally a time for intentions: notice what your dream wanted to begin.' },
  { name: 'First Quarter', line: 'Half-lit and pushing forward. Moon watchers link it with tension and choices — was there a decision in your dream?' },
  { name: 'Waxing Gibbous', line: 'Almost full. A night, in moon lore, for refining and waiting; dreams are said to rehearse what is nearly ready.' },
  { name: 'Full Moon', line: 'The brightest night of the month. Full-moon dreams are said to be vivid and loud — what was it lighting up?' },
  { name: 'Waning Gibbous', line: 'The light begins to soften. Traditionally a time for passing on what you have learned.' },
  { name: 'Last Quarter', line: 'Half-dark and turning inward. Moon lore calls it a night for letting go — was something leaving in your dream?' },
  { name: 'Waning Crescent', line: 'The last thin light before the dark. A resting time in moon lore; dreams may feel like endings, or like deep rest.' },
];

/** Moon in each sign: the "dream mood" astrologers associate with it (index = sign index) */
export const MOON_SIGNS = [
  'fiery and quick — dreams of action, racing and starting over',
  'slow and sensual — dreams of food, comfort and things you can touch',
  'chatty and restless — dreams full of messages, crowds and changing scenes',
  'tender and nostalgic — dreams of family, childhood homes and water',
  'bright and dramatic — dreams with a stage, an audience or a spotlight',
  'careful and detailed — dreams of lists, tests and getting things right',
  'gentle and relational — dreams about partners, balance and beauty',
  'deep and intense — dreams of secrets, endings and transformation',
  'wide open — dreams of travel, flying and big questions',
  'serious and structured — dreams of work, ladders and responsibility',
  'strange and visionary — dreams of the future, strangers and odd machines',
  'soft and oceanic — dreams that blur, dissolve and feel like memories',
];

/** Sun signs: a playful line about how this sign is said to dream (index = sign index) */
export const SUN_SIGNS = [
  'Aries are said to dream the way they live: fast, bold and mid-action.',
  'Taureans are said to dream through the senses — notice the textures, tastes and places.',
  'Geminis are said to dream in conversations — the words people said may matter most.',
  'Cancers are said to carry home with them, even in dreams — notice who felt like family.',
  'Leos are said to dream in full colour — notice where you were the centre of attention, or weren’t.',
  'Virgos are said to sort out the day in their dreams — notice what you were trying to fix.',
  'Libras are said to dream about connection — notice who was beside you.',
  'Scorpios are said to dream deep — notice what was hidden, and what came to light.',
  'Sagittarians are said to dream of open roads — notice where you were trying to go.',
  'Capricorns are said to keep working even in their sleep — notice what you were climbing toward.',
  'Aquarians are said to dream ahead of their time — notice what felt strange or new.',
  'Pisceans are said to be the zodiac’s natural dreamers — trust the feeling more than the plot.',
];

/** Feeling chips for "Doesn't feel like you?" — maps to motifs where one fits */
export const FEELINGS = [
  { id: 'scared', label: 'Scared', motif: 'fear' },
  { id: 'calm', label: 'Calm', motif: 'peace' },
  { id: 'happy', label: 'Happy', motif: 'peace' },
  { id: 'sad', label: 'Sad', motif: 'crying' },
  { id: 'angry', label: 'Angry', motif: 'argument' },
  { id: 'lost', label: 'Lost', motif: 'lost' },
  { id: 'embarrassed', label: 'Embarrassed', motif: null },
  { id: 'confused', label: 'Confused', motif: null },
];

/** Reflection questions for specific motifs (2–3 each); written to open the dream up, not to answer it */
export const MOTIF_QUESTIONS = {
  teeth: ['How did the teeth come loose — slowly, all at once, crumbling?', 'When you woke, did your jaw or teeth feel tight or sore?'],
  falling: ['Did you slip, or were you already standing at the edge?', 'Did you land, or wake up mid-air?'],
  chased: ['Could you see who or what was behind you?', 'Did you have a choice — run, hide, turn around, call for help?'],
  flying: ['Was flying effortless, or did you have to work at it?', 'Were you flying toward something, or away from something?'],
  naked: ['Who was around — strangers, people you know, nobody?', 'Did anyone notice? What did you want to do?'],
  exam: ['Was it a test you have actually taken in real life?', 'What went wrong — late, unprepared, the questions made no sense?'],
  late: ['What were you about to miss?', 'Who was waiting for you, if anyone?'],
  death: ['Who was it — someone still in your life, or someone who has already gone?', 'How did you feel in the dream, and after waking?'],
  deceased: ['What did they say or do?', 'Is there something unfinished between you — something you would like to say?'],
  ex: ['What was the mood between you — warm, tense, unfinished?', 'Did the dream remind you of a time, more than of the person?'],
  partner: ['Did they feel like themselves, or like someone else?', 'What did you want from them in the dream?'],
  cheating: ['Who was doing the cheating, and who found out?', 'What did you feel first — anger, fear, or something else?'],
  pregnancy: ['Did the pregnancy feel like good news, a surprise, or a worry?', 'Was it you who was pregnant, or someone else?'],
  baby: ['Whose baby was it?', 'Were you looking after it, or was someone else?'],
  snake: ['Was the snake threatening, calm, or just there?', 'Where was it — in the grass, in your house, on you?'],
  water: ['Was the water clear or murky, calm or rough?', 'Could you breathe, swim, get out?'],
  house: ['Was it a house you know?', 'Which room mattered most?'],
  'childhood-home': ['How old were you in the dream?', 'What had changed in the house, if anything?'],
  'hidden-room': ['What was inside the room you discovered?', 'Did it feel like a gift or a secret?'],
  lost: ['What were you looking for?', 'Did anyone help?'],
  trapped: ['What kept you from moving — your body, a place, a person?', 'What happened just before you woke?'],
  school: ['How old were you there?', 'Was it your real school, or a strange version of it?'],
  wedding: ['Whose wedding was it — yours?', 'Was everything ready, or was something missing?'],
  spider: ['Was it one spider or many?', 'Was it close to you, or watching from a distance?'],
  fire: ['Were you watching the fire, escaping it, or warming yourself by it?', 'What was burning?'],
  car: ['Were you driving, or was someone else?', 'Could you steer and brake?'],
  phone: ['Who were you trying to reach?', 'What stopped the call from working?'],
  butterfly: ['Were you watching the butterfly, or were you the butterfly?', 'When you woke, was there a moment you weren’t sure where — or who — you were?'],
  'dream-in-dream': ['How did you realise you were dreaming, or think you had woken?', 'When you really woke, was it relief or disappointment?'],
  fear: ['What was the most frightening moment?', 'What would have made you feel safe?'],
  peace: ['Where did the calm come from?', 'Is there anywhere in waking life that feels like that?'],
};

/** Fallback questions by motif category */
export const CATEGORY_QUESTIONS = {
  nature: ['What was the weather or the light like?', 'Did the place feel familiar?'],
  body: ['Where in your body did you feel the dream?', 'Did anything feel different when you woke up?'],
  people: ['Who was there, and who was missing?', 'What did they want from you — or you from them?'],
  action: ['What were you trying to do?', 'Did it work?'],
  place: ['Do you know this place from waking life?', 'Did it feel safe?'],
  object: ['What did that object mean to you in the dream?', 'Who did it belong to?'],
  animal: ['Was the animal wild or tame?', 'Did it seem to know you?'],
  spirit: ['Did the presence feel kind, frightening, or neither?', 'Did it say anything?'],
  death: ['Who or what was ending?', 'How did you feel when you woke?'],
  event: ['What happened just before?', 'Were you in it, or watching?'],
  feeling: ['When did the feeling start?', 'Does it remind you of a moment from this week?'],
};

export const GENERAL_QUESTIONS = [
  'What is the first thing you remember when you think of the dream?',
  'If the dream had a title, what would it be?',
  'Does it remind you of anything from the last few days?',
];

/** How to frame an omen from the old dream book, by its tone */
export const OMEN_FRAMES = {
  good: 'Good omen, says the old book.',
  mixed: 'The old book can’t decide.',
  neutral: 'The old book just notes it.',
  bad: 'The old book is dramatic about this one. Different century.',
};

/** Local check only: if the dream mentions wanting to die, self-harm or abuse, show support first */
// 过场动画里一句句换着出现的字（写完梦 → 解读、再读一次、生成分享卡）
export const INTERLUDE = {
  reading: ['Finding the moon that night…', 'Opening the old dream book…', 'Asking Freud…'],
  // AI 打开时多一句，等 Gemini 回答（通常几秒）
  readingAI: ['Finding the moon that night…', 'Spotting the images…', 'Opening the old dream book…', 'Asking Freud…'],
  again: ['Reading it again…'],
  share: ['Drawing your card…'],
};

export const CRISIS = {
  pattern:
    /\b(kill(ing)? myself|suicid\w*|end(ing)? my life|wan(t|ted|na) to die|self[- ]?harm\w*|hurt(ing)? myself|cut(ting)? myself|rap(e|ed)\b|sexual(ly)? assault\w*|abus(e|ed|ing) me)|自杀|想死|轻生|自残|割腕|强奸|性侵/i,
  title: 'Before anything else',
  body: 'Some dreams bring up things that are hard to carry alone. If you are thinking about hurting yourself, or someone is hurting you, please reach out now.',
  lines: [
    { label: 'US: call or text 988', href: 'tel:988' },
    { label: 'UK & Ireland: Samaritans 116 123', href: 'tel:116123' },
    { label: 'Elsewhere: find a helpline', href: 'https://findahelpline.com/' },
  ],
};
