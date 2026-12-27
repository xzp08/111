// 42 100% original racers for 《怪咖运动会》(Freak Games)
// Includes: classic core roster + nerfed Shadow + Cupid heart-link + 8 mechanism racers (Postman, upgraded Grandpa Turtle,
// Cheer Captain, Shadow Clone, High-Stakes Gambler, Gardener, Courier, upgraded Goalkeeper).

export const TRACK_LENGTH = 30; // 0 = Start, 1..29 = Track, >=30 = Finish
export const TOTAL_RACES = 4;
export const RACE_TRACK_TYPES = ['calm', 'wild', 'calm', 'wild'];
export const RACE_MEDAL_POINTS = [
  { gold: 3, silver: 2 },
  { gold: 4, silver: 3 },
  { gold: 4, silver: 3 },
  { gold: 5, silver: 4 }
];

// Wild track deterministic special tiles
export const WILD_TILES = {
  stars: [5, 13, 21, 27], // +1 score on land
  trips: [8, 17, 25], // skip next move on land
  arrows: [
    { from: 4, to: 10 },
    { from: 11, to: 18 },
    { from: 19, to: 14 }, // backward trap!
    { from: 22, to: 28 }
  ]
};

export function getTrackDefinition(trackType) {
  if (trackType === 'wild') {
    return {
      type: 'wild',
      name: '狂野赛道',
      length: TRACK_LENGTH,
      stars: [...WILD_TILES.stars],
      trips: [...WILD_TILES.trips],
      arrows: WILD_TILES.arrows.map((a) => ({ ...a }))
    };
  }
  return {
    type: 'calm',
    name: '平稳赛道',
    length: TRACK_LENGTH,
    stars: [],
    trips: [],
    arrows: []
  };
}

// Categories: move | disrupt | dice | special
// Rarities: common | rare | epic | legendary
export const RACERS = [
  // ===== 移动类 =====
  {
    id: 'swift_rabbit',
    name: '疾风兔',
    category: 'move',
    rarity: 'common',
    timing: '移动前',
    color: '#38bdf8',
    desc: '每次正常移动时额外前进 +1 格。'
  },
  {
    id: 'grandpa_turtle',
    name: '乌龟爷爷',
    category: 'move',
    rarity: 'rare',
    timing: '移动前 / 被动',
    color: '#16a34a',
    desc: '步数恒为 2 格，但免疫一切后退、推拉与减速效果。'
  },
  {
    id: 'spring_shoes',
    name: '弹簧鞋',
    category: 'move',
    rarity: 'common',
    timing: '掷骰后',
    color: '#f59e0b',
    desc: '掷出偶数（2/4/6）时额外前进 +2 格。'
  },
  {
    id: 'unlucky_egg',
    name: '倒霉蛋',
    category: 'move',
    rarity: 'rare',
    timing: '掷骰后',
    color: '#ec4899',
    desc: '掷出 1 点时否极泰来，改为前进 6 格。'
  },

  // ===== 干扰类 =====
  {
    id: 'banana_peel',
    name: '香蕉皮',
    category: 'disrupt',
    rarity: 'rare',
    timing: '他人回合',
    color: '#eab308',
    desc: '任何其他选手经过你所在格时会被绊倒（跳过下次移动）。'
  },
  {
    id: 'magnet_monster',
    name: '磁铁怪',
    category: 'disrupt',
    rarity: 'rare',
    timing: '移动后',
    color: '#ef4444',
    desc: '移动后可将前方 3 格内的 1 名选手拉到自己身后 1 格。'
  },
  {
    id: 'bulldozer',
    name: '推土机',
    category: 'disrupt',
    rarity: 'rare',
    timing: '到达时',
    color: '#d97706',
    desc: '到达格子时，将同格的所有其他选手向后推退 2 格。'
  },
  {
    id: 'exchange_student',
    name: '交换生',
    category: 'disrupt',
    rarity: 'epic',
    timing: '移动后',
    color: '#8b5cf6',
    desc: '移动后可选择与场上随机 1 名其他选手交换位置。'
  },

  // ===== 骰子类 =====
  {
    id: 'lucky_star',
    name: '幸运儿',
    category: 'dice',
    rarity: 'rare',
    timing: '掷骰后',
    color: '#10b981',
    desc: '每场比赛可选择重掷一次骰子。'
  },
  {
    id: 'oracle',
    name: '预言家',
    category: 'dice',
    rarity: 'epic',
    timing: '赛前',
    color: '#6366f1',
    desc: '赛前秘密猜 1 名本场冠军，猜中在结算时额外获得本场银牌分。'
  },
  {
    id: 'gambler',
    name: '赌徒',
    category: 'dice',
    rarity: 'epic',
    timing: '回合开始',
    color: '#be123c',
    desc: '每回合可押注：50% 步数翻倍（单场额外上限 +6 格），50% 步数归零（归零 1 次后下次押注必翻倍）。'
  },
  {
    id: 'twins',
    name: '双胞胎',
    category: 'dice',
    rarity: 'legendary',
    timing: '赛前',
    color: '#06b6d4',
    desc: '赛前自动复制本届上一位获得金牌选手的能力（首场无目标）。'
  },

  // ===== 得分 / 特殊类 =====
  {
    id: 'sisyphus',
    name: '西西弗斯',
    category: 'special',
    rarity: 'legendary',
    timing: '赛前 / 掷骰后',
    color: '#78716c',
    desc: '赛前直接 +4 分；但掷出 6 时滚回起点（0 格）并扣 1 分。'
  },
  {
    id: 'scavenger',
    name: '拾荒者',
    category: 'special',
    rarity: 'common',
    timing: '到达时',
    color: '#a16207',
    desc: '到达星格时额外再获得 +1 分。'
  },
  {
    id: 'mystery_egg',
    name: '蛋',
    category: 'special',
    rarity: 'legendary',
    timing: '赛前',
    color: '#f472b6',
    desc: '赛前从 3 个随机能力中三选一作为本场能力。'
  },
  {
    id: 'giant_baby',
    name: '巨婴',
    category: 'special',
    rarity: 'rare',
    timing: '他人回合',
    color: '#fb7185',
    desc: '被其他选手超过时嚎啕大哭，令超过你的选手后退 1 格。'
  },
  {
    id: 'shadow',
    name: '影子',
    category: 'special',
    rarity: 'epic',
    timing: '他人回合',
    color: '#334155',
    desc: '削弱平衡版：他人移动后若落后第一名超 2 格，最多追赶 +3 格（每场限 2 次，总收益封顶 6 格）。'
  },
  {
    id: 'rubber_band',
    name: '橡皮筋',
    category: 'special',
    rarity: 'rare',
    timing: '移动前',
    color: '#e11d48',
    desc: '落后第一名越多冲刺越猛：每落后 4 格移动 +1（最多 +4）。'
  },
  {
    id: 'roadblock',
    name: '路障',
    category: 'special',
    rarity: 'rare',
    timing: '到达时',
    color: '#ea580c',
    desc: '他人不能停留在你所在格，落入同格时自动后退 1 格。'
  },
  {
    id: 'cheerleader',
    name: '啦啦队',
    category: 'special',
    rarity: 'common',
    timing: '他人回合',
    color: '#f97316',
    desc: '同场任意其他选手掷出 6 时，你欢呼喝彩 +1 分。'
  },
  {
    id: 'jinx_crow',
    name: '乌鸦嘴',
    category: 'special',
    rarity: 'rare',
    timing: '赛前',
    color: '#475569',
    desc: '每场赛前指定 1 名对手，令其下一次掷骰结果 -2（最低为 1）。'
  },
  {
    id: 'portal_cat',
    name: '传送门',
    category: 'special',
    rarity: 'epic',
    timing: '到达时',
    color: '#7c3aed',
    desc: '到达箭头格时，可自由选择任意一个箭头出口传送。'
  },
  {
    id: 'goalkeeper',
    name: '守门员',
    category: 'special',
    rarity: 'epic',
    timing: '他人回合',
    color: '#0284c7',
    desc: '当守门员位于终点前 3 格（27–29 格）内时，原本落后的对手无法超越他（最多停同格，每场限挡 3 次）。'
  },
  {
    id: 'benchwarmer',
    name: '替补',
    category: 'special',
    rarity: 'rare',
    timing: '移动前',
    color: '#65a30d',
    desc: '若上一场比赛未被派出，本场出场时每次移动 +2 格。'
  },

  // ===== 扩充原创选手 25–36 =====
  {
    id: 'snail_express',
    name: '快递蜗牛',
    category: 'special',
    rarity: 'common',
    timing: '掷骰后',
    color: '#0d9488',
    desc: '慢工出细活：掷出 1 或 2 时获得 +1 分。'
  },
  {
    id: 'rocket_duck',
    name: '火箭鸭',
    category: 'move',
    rarity: 'rare',
    timing: '赛前',
    color: '#facc15',
    desc: '抢跑点火：赛前直接从第 3 格起跑。'
  },
  {
    id: 'sleepy_bear',
    name: '瞌睡熊',
    category: 'move',
    rarity: 'common',
    timing: '移动前',
    color: '#92400e',
    desc: '睡醒猛冲：从绊倒状态恢复后的下一次移动 +3 格。'
  },
  {
    id: 'mirror_fox',
    name: '镜面狐',
    category: 'special',
    rarity: 'epic',
    timing: '结算时',
    color: '#c026d3',
    desc: '若本场拿到银牌，额外偷拿 +1 分。'
  },
  {
    id: 'pogo_frog',
    name: '蹦蹦蛙',
    category: 'move',
    rarity: 'common',
    timing: '掷骰后',
    color: '#22c55e',
    desc: '掷出 4 时弹跳加力，额外前进 +1 格。'
  },
  {
    id: 'cactus_pal',
    name: '仙人掌君',
    category: 'special',
    rarity: 'common',
    timing: '他人回合',
    color: '#15803d',
    desc: '每当被其他选手的能力推退或拉扯时，自己获得 +1 分。'
  },
  {
    id: 'wind_kite',
    name: '纸鸢小子',
    category: 'move',
    rarity: 'common',
    timing: '移动前',
    color: '#0ea5e9',
    desc: '处于并列或单独最后一名时，移动 +2 格。'
  },
  {
    id: 'bubble_crab',
    name: '泡泡蟹',
    category: 'move',
    rarity: 'common',
    timing: '掷骰后',
    color: '#fb923c',
    desc: '掷出 3 时横行顺风，额外前进 +1 格。'
  },
  {
    id: 'disco_owl',
    name: '迪斯科猫头鹰',
    category: 'move',
    rarity: 'rare',
    timing: '掷骰后',
    color: '#9333ea',
    desc: '踩准节拍：掷出奇数（1/3/5）时额外前进 +1 格。'
  },
  {
    id: 'iron_dwarf',
    name: '铁靴矮人',
    category: 'special',
    rarity: 'common',
    timing: '到达时',
    color: '#64748b',
    desc: '踩中绊倒格时不会绊倒，改为后退 1 格。'
  },
  {
    id: 'gold_piggy',
    name: '存钱猪',
    category: 'special',
    rarity: 'common',
    timing: '结算时',
    color: '#f43f5e',
    desc: '本场结束若未获得金/银牌，获得 +1 安慰分。'
  },
  {
    id: 'confetti_bee',
    name: '礼花蜂',
    category: 'special',
    rarity: 'common',
    timing: '到达时',
    color: '#ca8a04',
    desc: '每场首次越过第 15 格（半程）时庆祝 +1 分。'
  },

  // ===== 新增补齐 + 机制型运动员 37–42 =====
  {
    id: 'cupid',
    name: '丘比特',
    category: 'special',
    rarity: 'epic',
    timing: '赛前 / 连心',
    color: '#f43f5e',
    desc: '赛前将自己与 1 名对手连心：任一方移动时，两人同步前进平均步数（向下取整，单场连带收益上限 6 格）。'
  },
  {
    id: 'postman',
    name: '邮差',
    category: 'move',
    rarity: 'rare',
    timing: '移动后',
    color: '#2563eb',
    desc: '顺路送信！每经过 1 名未完赛选手，双方各额外 +1 格（每场最多触发 3 次）。'
  },
  {
    id: 'cheer_captain',
    name: '啦啦队长',
    category: 'special',
    rarity: 'epic',
    timing: '完赛后',
    color: '#ea580c',
    desc: '自己完赛后持续呐喊：同主人队友（或下场出战的队友）每回合移动 +1 格（单场最多 +6 格）。'
  },
  {
    id: 'shadow_clone',
    name: '影分身',
    category: 'special',
    rarity: 'epic',
    timing: '赛前',
    color: '#4f46e5',
    desc: '开赛复制 1 名随机对手的能力并本场生效（不直接复制完赛或无法复制的能力）。'
  },
  {
    id: 'gardener',
    name: '园丁',
    category: 'disrupt',
    rarity: 'rare',
    timing: '移动后',
    color: '#16a34a',
    desc: '移动后可在自己身后 1 格种 1 朵迷香花（每场限 2 朵），踩到花朵的对手停 1 回合。'
  },
  {
    id: 'courier',
    name: '快递员',
    category: 'special',
    rarity: 'rare',
    timing: '回合开始',
    color: '#0891b2',
    desc: '回合开始可将自己 1 张道具卡送给任意玩家，并立刻补抽 1 张新道具（每场限 2 次；无道具模式则首回合 +2）。'
  }
];

export const RACER_MAP = Object.fromEntries(RACERS.map((r) => [r.id, r]));

// Pool of clean copyable abilities for Egg (蛋), Twins (双胞胎) & Shadow Clone (影分身)
export const EGG_ABILITY_POOL = [
  'swift_rabbit',
  'grandpa_turtle',
  'spring_shoes',
  'unlucky_egg',
  'banana_peel',
  'bulldozer',
  'scavenger',
  'giant_baby',
  'rubber_band',
  'roadblock',
  'cheerleader',
  'goalkeeper',
  'rocket_duck',
  'wind_kite',
  'disco_owl',
  'confetti_bee',
  'postman',
  'gardener'
];

export function shuffleArray(arr, rng = Math.random) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
