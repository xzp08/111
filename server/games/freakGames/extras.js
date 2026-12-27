// Weather events, Item cards, and Mode helpers for 《怪咖运动会》(Freak Games)
// 100% original names, mechanics, and server-authoritative helpers.

export const WEATHERS = [
  {
    id: 'sunny',
    name: '晴空万里',
    short: '正常比赛，无天气修正',
    desc: '阳光明媚，赛道干爽，一切按正常规则进行。',
    color: '#f59e0b'
  },
  {
    id: 'tailwind',
    name: '顺风',
    short: '每回合移动 +1',
    desc: '劲风助推！每名选手每回合移动额外 +1 格（不叠加其他 +1 天气）。',
    color: '#38bdf8'
  },
  {
    id: 'headwind',
    name: '逆风',
    short: '每回合移动 -1（最低 0）',
    desc: '顶风前行！每名选手每回合移动 -1 格，最低为 0（免疫减速者不受影响）。',
    color: '#64748b'
  },
  {
    id: 'rain_mud',
    name: '暴雨泥泞',
    short: '星格失效，绊倒翻倍',
    desc: '大雨冲刷赛道！星格本场失效，踩中绊倒格将连续跳过 2 个回合。',
    color: '#2563eb'
  },
  {
    id: 'icy_track',
    name: '冰面滑溜',
    short: '移动后再滑行 +1 格',
    desc: '赛道结冰！每次移动结束后自动再滑行 1 格（滑行不触发格子效果，撞终点计完赛）。',
    color: '#06b6d4'
  },
  {
    id: 'magic_fog',
    name: '魔法迷雾',
    short: '概率能力必中 1 次后失效',
    desc: '奇雾笼罩！本场概率类选手能力（如赌徒 50% 翻倍）首次必触发成功，之后本场失效。',
    color: '#a855f7'
  }
];

export const WEATHER_MAP = Object.fromEntries(WEATHERS.map((w) => [w.id, w]));

// Abilities that have probabilistic triggers affected by Magic Fog
export const PROBABILITY_ABILITIES = new Set(['gambler']);

export const MAX_ITEMS_HAND = 2;

export const ITEMS = [
  {
    id: 'banana_item',
    name: '香蕉皮',
    needsTarget: true,
    targetMode: 'opponent',
    passive: false,
    desc: '指定一名对手，令其下回合移动距离减半（向下取整）。',
    short: '对手下回合移动减半'
  },
  {
    id: 'spring_item',
    name: '弹簧鞋',
    needsTarget: false,
    targetMode: 'self',
    passive: false,
    desc: '本回合自己移动距离额外 +3 格。',
    short: '自己本回合移动 +3'
  },
  {
    id: 'swap_ticket',
    name: '交换门票',
    needsTarget: true,
    targetMode: 'any_other',
    passive: false,
    desc: '与场上任意一名未完赛选手互换当前位置（完赛者不可选）。',
    short: '与未完赛选手互换位置'
  },
  {
    id: 'amulet',
    name: '护身符',
    needsTarget: false,
    targetMode: 'passive',
    passive: true,
    desc: '自动触发：免疫下一次负面效果（道具/能力/绊倒格）并消耗。',
    short: '自动免疫下次负面效果'
  },
  {
    id: 'lucky_dice',
    name: '幸运骰',
    needsTarget: false,
    targetMode: 'self',
    passive: false,
    desc: '本回合掷两颗骰子，取点数较高者前进。',
    short: '本回合重掷取高点'
  },
  {
    id: 'dizzy_soup',
    name: '迷魂汤',
    needsTarget: true,
    targetMode: 'opponent',
    passive: false,
    desc: '指定一名对手，使其本回合选手能力失效。',
    short: '对手本回合能力失效'
  }
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map((it) => [it.id, it]));

export const RELAY_HANDOFF_POS = 15;
export const RELAY_TOTAL_RACES = 2;
export const RELAY_TRACK_TYPES = ['calm', 'wild'];
export const RELAY_MEDAL_POINTS = [
  { gold: 5, silver: 3 },
  { gold: 6, silver: 4 }
];

export const ELIM_TOTAL_RACES = 5;
export const ELIM_TRACK_TYPES = ['calm', 'wild', 'calm', 'wild', 'wild'];
export const ELIM_MEDAL_POINTS = [
  { gold: 3, silver: 2 },
  { gold: 4, silver: 3 },
  { gold: 4, silver: 3 },
  { gold: 5, silver: 4 },
  { gold: 6, silver: 4 }
];

export const SPECTATOR_START_COINS = 100;
export const SPECTATOR_BET_AMOUNTS = [10, 20, 50];

export function drawRandomItem(rng, idGen) {
  const def = ITEMS[Math.floor(rng() * ITEMS.length)];
  return {
    uid: idGen('itm'),
    id: def.id,
    name: def.name,
    desc: def.desc,
    short: def.short,
    needsTarget: def.needsTarget,
    passive: def.passive
  };
}

// Smart Bot Item AI: uses buffs when trailing, disrupts when leading/chased.
export function pickBotItemDecision(hand, myRunner, allRunners, rng) {
  if (!myRunner || myRunner.finished || !Array.isArray(hand) || hand.length === 0) {
    return { use: false };
  }
  const usable = hand.filter((it) => !it.passive);
  if (usable.length === 0) return { use: false };

  const activeOthers = allRunners.filter((r) => r.id !== myRunner.id && !r.finished);
  if (activeOthers.length === 0) return { use: false };

  const leader = activeOthers.reduce((best, r) => (r.pos > best.pos ? r : best), activeOthers[0]);
  const behind = leader.pos - myRunner.pos;
  const closestThreat = activeOthers
    .filter((r) => r.pos >= myRunner.pos - 4)
    .sort((a, b) => b.pos - a.pos)[0];

  // Trailing significantly -> swap ticket, spring shoes, or lucky dice
  if (behind >= 7) {
    const swap = usable.find((it) => it.id === 'swap_ticket');
    if (swap) return { use: true, itemUid: swap.uid, targetRunnerId: leader.id };
  }
  if (behind >= 2) {
    const spring = usable.find((it) => it.id === 'spring_item');
    if (spring) return { use: true, itemUid: spring.uid };
    const lucky = usable.find((it) => it.id === 'lucky_dice');
    if (lucky) return { use: true, itemUid: lucky.uid };
  }

  // Leading or close race -> banana peel or dizzy soup on biggest rival
  if (closestThreat) {
    const banana = usable.find((it) => it.id === 'banana_item');
    if (banana && (behind <= 3 || rng() < 0.55)) {
      return { use: true, itemUid: banana.uid, targetRunnerId: closestThreat.id };
    }
    const soup = usable.find((it) => it.id === 'dizzy_soup');
    if (soup && (behind <= 3 || rng() < 0.45)) {
      return { use: true, itemUid: soup.uid, targetRunnerId: closestThreat.id };
    }
  }

  // Near finish line -> burn remaining self-boost
  if (myRunner.pos >= 20) {
    const boost = usable.find((it) => it.id === 'spring_item' || it.id === 'lucky_dice');
    if (boost) return { use: true, itemUid: boost.uid };
  }

  return { use: false };
}
