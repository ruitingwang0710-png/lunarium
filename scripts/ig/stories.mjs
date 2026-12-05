/**
 * 快拍精选里的快拍文案（英文）。每个精选一组，每组几张 1080×1920 的图，由 render.mjs 生成。
 *
 * 规则和网站一致（见 src/data/reading-en.js 开头）：
 * - 老解梦书的吉凶只当“老书怎么说”来讲，不写成对读者的预测；
 * - 不说读者心理有什么问题；
 * - 原文和统计数字不手抄：omens / quote 只写条目 id，渲染时从 src/generated/dream-app.json 取原文和译文；
 *   quote.excerpt 必须是原文（或本站译文）里一字不差的一段，渲染时会核对，对不上就报错。
 *
 * 帧类型：
 *   title   大图标 + 标题 + 副标题
 *   omens   老解梦书几条：繁体原文 + 英译，最后一句语气（verdict 取 OMEN_FRAMES 的键，或直接写一句）
 *   quote   lead（引子）+ 原文摘句 + after（一句收尾）
 *   text    label + h1 + body（字符串或列表），body 里可用 {total}（Reddit 研究的梦境总数）
 *   stat    Reddit 研究里某个意象的报告数，取自数据库。note 里可用 {oneIn}（约几分之一）、{rank}（话题按报告数排第几）、{topics}（话题总数）
 *   ask     网站 MOTIF_QUESTIONS 里的追问
 *   phases  月相（from 到 to，含头不含尾）
 *   signs   按四元素归纳的月亮星座
 *   end     收尾，带 “Link in bio”。网站上线、简介里有链接之后才能发
 */

export const STORIES = [
  {
    icon: 'moon',
    title: 'Moon',
    frames: [
      { type: 'title', h1: 'Every dream has a moon.', sub: 'A phase and a sign, every single night. Here is what moon lore says about each.' },
      { type: 'phases', label: 'The phases', from: 0, to: 4 },
      { type: 'phases', label: 'The phases', from: 4, to: 8 },
      { type: 'signs', label: 'The signs', h1: 'The moon changes sign every 2–3 days.' },
      {
        type: 'text',
        label: 'Last night',
        h1: 'Which moon was in your dream?',
        body: 'Lunarium works out the phase and sign for the night you dreamed, from the real sky.',
      },
    ],
  },
  {
    icon: 'teeth',
    title: 'Teeth',
    frames: [
      { type: 'title', h1: 'Your teeth fell out. Again.', sub: 'Crumbling, loose, a whole handful. Three very different takes.' },
      { type: 'omens', ids: ['zg-03-029', 'zg-03-030'], verdict: 'mixed' },
      {
        type: 'text',
        label: 'Freud, 1913',
        h1: 'Before Freud, doctors blamed “dental irritation.”',
        body: 'Freud had his own theory. It is very Freud.',
      },
      { type: 'stat', motif: 'teeth', what: 'were about teeth.' },
      { type: 'ask', motif: 'teeth' },
    ],
  },
  {
    icon: 'exes',
    title: 'Exes',
    frames: [
      { type: 'title', h1: 'Why are they back?', sub: 'You haven’t thought about them in months. Then, last night.' },
      { type: 'stat', motif: 'ex', what: 'were about an ex.', note: 'About {oneIn}: the {rank} most common topic of {topics}.' },
      { type: 'text', label: 'The old Chinese dream book', h1: 'Nothing on exes.', body: 'It predates dating apps by a few centuries.' },
      { type: 'ask', motif: 'ex' },
    ],
  },
  {
    icon: 'water',
    title: 'Water',
    frames: [
      { type: 'title', h1: 'Clear or murky?', sub: 'In the old dream book, that one detail changes everything.' },
      { type: 'omens', ids: ['zg-08-028', 'zg-23-009'], verdict: 'Clear is lucky. Muddy, not so much.' },
      {
        type: 'quote',
        label: 'Freud, 1913',
        lead: 'His three-year-old cried when her first boat trip ended too soon. The next morning she told him:',
        id: 'fr-04278',
        excerpt: '“Last night I was sailing on the lake.”',
        after: 'Dreams, he thought, finish what the day cut short.',
      },
      { type: 'stat', motif: 'water', what: 'were about beaches, oceans, rivers and swimming.', note: 'About {oneIn}.' },
      { type: 'ask', motif: 'water' },
    ],
  },
  {
    icon: 'falling',
    title: 'Falling',
    frames: [
      { type: 'title', h1: 'You jolted awake mid-fall.', sub: 'An old dream book and Freud had very different ideas.' },
      {
        type: 'quote',
        label: 'Freud, 1913',
        lead: 'Remember being swung up high as a kid, then dropped and caught? Freud thought falling dreams replay those games. Except',
        id: 'fr-08574',
        excerpt: 'in the dream they omit the hands which have held them, so that they now freely float and fall.',
      },
      { type: 'omens', ids: ['zg-02-014', 'zg-24-004'], verdict: 'bad' },
      { type: 'stat', motif: 'falling', what: 'were about falling and hitting the ground.' },
      { type: 'ask', motif: 'falling' },
    ],
  },
  {
    icon: 'about',
    title: 'About',
    frames: [
      { type: 'title', h1: 'Your dream, read three ways.', sub: 'An old Chinese dream book. Freud. And the actual moon.' },
      {
        type: 'text',
        label: '1 · The old book',
        h1: 'The Duke of Zhou’s Book of Dreams',
        body: 'A Chinese folk dream book, centuries old. One-line omens for everything from teeth to dragons.',
      },
      {
        type: 'text',
        label: '2 · Freud',
        h1: 'The Interpretation of Dreams',
        body: 'Freud’s 1899 classic, in A. A. Brill’s 1913 English translation. Bold, dated, often very Freud.',
      },
      {
        type: 'text',
        label: '3 · The moon',
        h1: 'The real sky',
        body: 'The moon’s phase and sign on the night you dreamed, worked out with astronomy. Read as moon lore, not a forecast.',
      },
      {
        type: 'quote',
        label: 'And one butterfly',
        lead: 'Zhuangzi, around 300 BCE. Zhuang Zhou dreamed he was a butterfly. Then he woke.',
        id: 'zz-qiwulun-12',
        excerpt: 'He did not know whether he was Zhou who had dreamed of being a butterfly, or a butterfly dreaming of being Zhou.',
      },
      {
        type: 'text',
        label: 'Also',
        h1: 'Not just you.',
        body: 'Real counts from {total} dreams shared on Reddit (Das et al., 2025). For fun and reflection. Not a forecast, not therapy.',
      },
      { type: 'end', h1: 'Read yours.', body: 'Free, and private by default.' },
    ],
  },
  {
    icon: 'private',
    title: 'Private',
    frames: [
      { type: 'title', h1: 'Your dream stays on your phone.', sub: 'Unless you tick the AI box. We never save it.' },
      {
        type: 'text',
        label: 'How',
        h1: 'Private by default.',
        body: [
          'Without the AI box, the page has no way to send anything.',
          'Tick it, and your dream goes to Google’s Gemini to spot the images. Google may keep it.',
          'No account. Nothing saved. Your share card shows symbols and sky, never your words.',
        ],
      },
    ],
  },
];

/** 月相的短句：网站 PHASES 每句的缩写，顺序同 PHASES（从新月开始） */
export const PHASE_SHORT = [
  'Dreams as seeds: small, private, easy to miss.',
  'Notice what your dream wanted to begin.',
  'Tension and choices. Was there a decision?',
  'Rehearsing what is nearly ready.',
  'Vivid and loud. What was it lighting up?',
  'Passing on what you have learned.',
  'Letting go. Was something leaving?',
  'Endings, or very deep rest.',
];

/** 四元素各三个星座（星座序号同 SIGNS），以及从 MOON_SIGNS 里各取一个意象 */
export const ELEMENTS = [
  { name: 'Fire', signs: [0, 4, 8], words: 'racing, spotlights, open roads' },
  { name: 'Earth', signs: [1, 5, 9], words: 'comfort, tests, ladders' },
  { name: 'Air', signs: [2, 6, 10], words: 'messages, partners, strangers' },
  { name: 'Water', signs: [3, 7, 11], words: 'home, secrets, dissolving' },
];
