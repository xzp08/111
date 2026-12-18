import {
  ALLOWED_EMOTES,
  ALLOWED_PHRASES,
  AVATAR_POOL,
  BOT_NAMES
} from '../../platform/constants.js';

export { ALLOWED_EMOTES, ALLOWED_PHRASES, AVATAR_POOL, BOT_NAMES };

export const CARD_DEFS = {
  bomb: {
    type: 'bomb',
    name: '爆炸猫',
    emoji: '💣🐱',
    category: 'bomb',
    desc: '抽到即爆，无拆除出局',
    playableSingle: false,
    needsTarget: false,
    accent: '#ef4444'
  },
  defuse: {
    type: 'defuse',
    name: '拆除',
    emoji: '✂️🧯',
    category: 'defuse',
    desc: '化解爆炸猫并放回牌堆',
    playableSingle: false,
    needsTarget: false,
    accent: '#10b981'
  },
  skip: {
    type: 'skip',
    name: '跳过',
    emoji: '⏭️💨',
    category: 'action',
    desc: '不抽牌，待行动减 1',
    playableSingle: true,
    needsTarget: false,
    accent: '#0ea5e9'
  },
  attack: {
    type: 'attack',
    name: '攻击',
    emoji: '⚡🐾',
    category: 'action',
    desc: '不抽牌，下家回合 +1',
    playableSingle: true,
    needsTarget: false,
    accent: '#f97316'
  },
  future: {
    type: 'future',
    name: '预见未来',
    emoji: '🔮👁️',
    category: 'action',
    desc: '私看牌堆顶 3 张牌',
    playableSingle: true,
    needsTarget: false,
    accent: '#a855f7'
  },
  shuffle: {
    type: 'shuffle',
    name: '洗牌',
    emoji: '🔀🌀',
    category: 'action',
    desc: '彻底打乱牌堆顺序',
    playableSingle: true,
    needsTarget: false,
    accent: '#14b8a6'
  },
  favor: {
    type: 'favor',
    name: '索要',
    emoji: '🤝🎁',
    category: 'action',
    desc: '令目标自选 1 张给你',
    playableSingle: true,
    needsTarget: true,
    accent: '#ec4899'
  },
  nope: {
    type: 'nope',
    name: '否决',
    emoji: '🚫✋',
    category: 'action',
    desc: '5秒取消功能/猫咪牌',
    playableSingle: false,
    needsTarget: false,
    accent: '#e11d48'
  },
  cat_taco: {
    type: 'cat_taco',
    name: '玉米卷猫',
    emoji: '🌮🐱',
    category: 'cat',
    desc: '2张随机偷，3张指定要',
    playableSingle: false,
    needsTarget: false,
    accent: '#eab308'
  },
  cat_melon: {
    type: 'cat_melon',
    name: '西瓜猫',
    emoji: '🍉🐱',
    category: 'cat',
    desc: '2张随机偷，3张指定要',
    playableSingle: false,
    needsTarget: false,
    accent: '#84cc16'
  },
  cat_beard: {
    type: 'cat_beard',
    name: '胡须猫',
    emoji: '🧔🐱',
    category: 'cat',
    desc: '2张随机偷，3张指定要',
    playableSingle: false,
    needsTarget: false,
    accent: '#d97706'
  },
  cat_rainbow: {
    type: 'cat_rainbow',
    name: '彩虹猫',
    emoji: '🌈🐱',
    category: 'cat',
    desc: '2张随机偷，3张指定要',
    playableSingle: false,
    needsTarget: false,
    accent: '#6366f1'
  },
  cat_potato: {
    type: 'cat_potato',
    name: '土豆猫',
    emoji: '🥔🐱',
    category: 'cat',
    desc: '2张随机偷，3张指定要',
    playableSingle: false,
    needsTarget: false,
    accent: '#a8a29e'
  },

  // ==================== 8 EXPANSION CARDS ====================
  copycat: {
    type: 'copycat',
    name: '复制猫',
    emoji: '🪞🐱',
    category: 'expansion',
    expansion: true,
    desc: '复制上张功能牌效果(每回合1次)',
    playableSingle: true,
    needsTarget: false,
    accent: '#8b5cf6'
  },
  shield: {
    type: 'shield',
    name: '护盾',
    emoji: '🛡️🐱',
    category: 'expansion',
    expansion: true,
    desc: '被动：5秒抵消索要/偷牌/调包/封印',
    playableSingle: false,
    needsTarget: false,
    accent: '#3b82f6'
  },
  swap: {
    type: 'swap',
    name: '调包',
    emoji: '🔄🐱',
    category: 'expansion',
    expansion: true,
    desc: '与目标各随机换1张(不含拆除)',
    playableSingle: true,
    needsTarget: true,
    accent: '#f59e0b'
  },
  peek: {
    type: 'peek',
    name: '透视',
    emoji: '🔍🐱',
    category: 'expansion',
    expansion: true,
    desc: '私看目标1张随机手牌',
    playableSingle: true,
    needsTarget: true,
    accent: '#06b6d4'
  },
  clover: {
    type: 'clover',
    name: '幸运草',
    emoji: '🍀🐱',
    category: 'expansion',
    expansion: true,
    desc: '抽顶2张留1张，另1张放顶或底',
    playableSingle: true,
    needsTarget: false,
    accent: '#22c55e'
  },
  pass_bomb: {
    type: 'pass_bomb',
    name: '甩锅',
    emoji: '↪️🐱',
    category: 'expansion',
    expansion: true,
    desc: '待行动≥2时，转1次给任意人',
    playableSingle: true,
    needsTarget: true,
    accent: '#ea580c'
  },
  seal: {
    type: 'seal',
    name: '封印',
    emoji: '🔒🐱',
    category: 'expansion',
    expansion: true,
    desc: '禁目标下回合出牌(剩2人禁用)',
    playableSingle: true,
    needsTarget: true,
    accent: '#64748b'
  },
  coin: {
    type: 'coin',
    name: '命运硬币',
    emoji: '🪙🐱',
    category: 'expansion',
    expansion: true,
    desc: '正面免抽牌，反面连抽2张',
    playableSingle: true,
    needsTarget: false,
    accent: '#ca8a04'
  }
};

export const EXPANSION_TYPES = [
  'copycat',
  'shield',
  'swap',
  'peek',
  'clover',
  'pass_bomb',
  'seal',
  'coin'
];

export const CAT_TYPES = [
  'cat_taco',
  'cat_melon',
  'cat_beard',
  'cat_rainbow',
  'cat_potato'
];

export const REQUESTABLE_CARD_TYPES = Object.keys(CARD_DEFS).filter(
  (t) => t !== 'bomb'
);

export function isCatType(type) {
  return CAT_TYPES.includes(type);
}

export function shuffleArray(arr, rng = Math.random) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createCard(type, seq) {
  const def = CARD_DEFS[type];
  if (!def) {
    throw new Error(`Unknown card type: ${type}`);
  }
  return {
    id: `card_${seq}_${type}`,
    type: def.type,
    name: def.name,
    emoji: def.emoji,
    category: def.category,
    desc: def.desc
  };
}

/**
 * Exact deck composition formula for n players (4 <= n <= 8):
 * - bomb: n - 1
 * - defuse: n + 2 total (1 dealt to each player, remaining 2 shuffled into deck)
 * - attack / skip / favor / shuffle: n each
 * - future / nope: n + 1 each
 * - 5 cat types: max(4, ceil(n * 0.75)) each
 */
export function getDeckRecipe(n, options = {}) {
  if (n < 4 || n > 8) {
    throw new Error('玩家人数必须在 4 到 8 人之间');
  }
  const expansionEnabled = Boolean(options.expansionEnabled);
  const fastMode = Boolean(options.fastMode);
  const catEach = Math.max(4, Math.ceil(n * 0.75));
  const expansionEach = expansionEnabled ? (n >= 6 ? 3 : 2) : 0;
  return {
    bomb: n - 1 + (fastMode ? 1 : 0),
    defuseTotal: n + 2,
    defuseExtra: 2,
    attack: n,
    skip: n,
    favor: n,
    shuffle: n,
    future: n + 1,
    nope: n + 1,
    catEach,
    expansionEach
  };
}

export function buildInitialDeal(playerCount, rng = Math.random, options = {}) {
  const recipe = getDeckRecipe(playerCount, options);
  let seq = 1;

  const baseCounts = {
    attack: recipe.attack,
    skip: recipe.skip,
    favor: recipe.favor,
    shuffle: recipe.shuffle,
    future: recipe.future,
    nope: recipe.nope,
    cat_taco: recipe.catEach,
    cat_melon: recipe.catEach,
    cat_beard: recipe.catEach,
    cat_rainbow: recipe.catEach,
    cat_potato: recipe.catEach
  };

  if (recipe.expansionEach > 0) {
    for (const extType of EXPANSION_TYPES) {
      baseCounts[extType] = recipe.expansionEach;
    }
  }

  const baseCards = [];
  for (const [type, count] of Object.entries(baseCounts)) {
    for (let i = 0; i < count; i++) {
      baseCards.push(createCard(type, seq++));
    }
  }

  const shuffledBase = shuffleArray(baseCards, rng);
  const hands = [];

  for (let p = 0; p < playerCount; p++) {
    const hand = [createCard('defuse', seq++)];
    for (let k = 0; k < 7; k++) {
      hand.push(shuffledBase.shift());
    }
    hands.push(hand);
  }

  const drawDeck = [...shuffledBase];
  for (let i = 0; i < recipe.defuseExtra; i++) {
    drawDeck.push(createCard('defuse', seq++));
  }
  for (let i = 0; i < recipe.bomb; i++) {
    drawDeck.push(createCard('bomb', seq++));
  }

  return {
    hands,
    deck: shuffleArray(drawDeck, rng),
    nextSeq: seq
  };
}
