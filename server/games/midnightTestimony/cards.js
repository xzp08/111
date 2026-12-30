import { getWeaponDetail, getClueDetail, SCENE_ROOMS } from './details.js';

export { SCENE_ROOMS };

export const boards = [
  ['cause', '死因', '锐物穿刺', '钝器重击', '异物中毒', '呼吸受阻', '烈焰灼伤', '机关意外'],
  ['place', '案发地点', '宴会长厅', '钟楼露台', '草药花房', '地下酒窖', '书房密室', '马厩庭院'],
  ['body', '尸体状态', '衣衫破损', '遍布瘀痕', '嘴唇发青', '神情安详', '残留焦痕', '手握异物'],
  ['weather', '天气', '暴雨倾盆', '薄雾弥漫', '寒霜初降', '大风呼啸', '晴空无云', '酷热难耐'],
  ['time', '案发时间', '破晓前夕', '晨钟响后', '正午时分', '午后茶歇', '黄昏点灯', '午夜宵禁'],
  ['trait', '凶手特征', '身手敏捷', '力大过人', '精通药理', '善于伪装', '熟悉火器', '巧手匠人'],
  ['sound', '最后的声响', '短促破风声', '一记闷响', '瓷器轻碰', '挣扎的窸窣声', '噼啪爆裂声', '齿轮卡顿声'],
  ['trace', '地面痕迹', '细长划痕', '重物凹坑', '斑驳液渍', '凌乱拖痕', '黑色焦屑', '散落的零件'],
  ['light', '现场光线', '窗边微光', '斜照的晨光', '刺眼白光', '暖色日影', '摇曳灯火', '几乎全黑'],
  ['nearby', '附近陈设', '成排餐椅', '石制栏杆', '栽花木架', '叠放酒桶', '及顶书柜', '干草料槽'],
  ['odor', '残留气味', '香料甜气', '潮湿铁锈味', '草叶清香', '发酵酸味', '纸墨气息', '皮革气味'],
  ['air', '室内环境', '积水未干', '雾气入室', '边角结霜', '帘幔翻飞', '干燥通透', '闷热无风']
].map(([id, name, ...options]) => ({ id, name, options, optionIndex: null }));

// Group weapons by cause, clues by location. Extra digits encode body/trait
// or weather/time associations. These are public card semantics, never choices.
function deck(prefix, groups, detailFn) {
  return groups.flatMap((group, i) => group.split(' ').map((entry, j) => {
    const id = prefix + (i * 10 + j + 1);
    return {
      id,
      name: entry.slice(0, -2),
      tags: [i, Number(entry.at(-2)), Number(entry.at(-1))],
      detail: detailFn(id)
    };
  }));
}

export const weapons = deck('w', [
  '骑士剑01 冰锥05 狩猎弓00 银餐叉53 裁纸刀03 玻璃碎片50 玫瑰刺针02 长柄镰刀01 鱼骨发簪53 壁挂长矛01',
  '黄铜烛台11 铸铁锅11 石雕棋子15 锻造锤11 橡木酒桶11 断裂钟舌15 铁头拐杖13 大理石镇纸15 铜制门环11 马蹄铁10',
  '毒蘑菇汤22 苦杏仁酒32 乌头草汁22 药剂瓶52 夹心糖果33 变色茶叶22 银粉墨水25 野果馅饼23 昏睡香囊32 霉斑奶酪23',
  '麻绳10 羽绒枕33 铁链11 丝绸围巾53 浸水毛巾23 厚绒帷幕21 束腰带13 演出面具25 渔网00 牛皮水袋21',
  '松脂火把44 滚烫蜡锅41 火漆烙铁45 破损油灯43 黑粉礼炮44 烟花筒44 红热炭盆41 喷火风箱45 灶膛铁钳44 聚光镜45',
  '配重滑轮15 松脱吊桥11 弹簧捕兽夹05 暗门扳手55 失控矿车15 陷落书架13 绞盘把手51 坠落吊灯10 发条弩机05 断齿升降梯15'
], getWeaponDetail);

export const clues = deck('c', [
  '缺口酒杯45 红色丝线34 蜡油45 奶油指印53 碎瓷盘42 香水味54 金边请柬14 凋谢胸花54 餐巾折痕42 肉桂碎屑51',
  '半块怀表15 铜绿齿轮21 湿脚印05 鸽子羽毛31 钟绳纤维30 屋瓦碎片34 夜露水珠10 生锈风铃33 结霜钥匙20 褪色旗角32',
  '白蔷薇瓣41 泥土01 苔藓碎片10 花粉印记52 断裂藤蔓34 蝴蝶翅粉43 浇花壶水渍53 玻璃雾痕10 干枯薄荷52 蜂蜜斑点43',
  '橡木塞15 紫色酒渍54 发霉账签01 灯芯灰15 潮湿麻布00 冷凝水迹22 破碎瓶封35 老鼠爪印15 石墙盐霜20 酵母气味52',
  '烧焦的信35 空白信封41 撕碎地图34 火漆印章45 蓝墨掌印53 灰尘空痕32 开裂镜片22 藏书票43 书页折角13 单片眼镜15',
  '半枚蹄钉31 稻草屑32 湿皮手套00 马鞍擦痕42 雪泥车辙21 风干草籽53 沾灰斗篷14 破损缰绳30 犬牙印记15 冻硬靴带20'
], getClueDetail);

export const midnightCatalog = {
  scenes: SCENE_ROOMS,
  boards: boards.map(({ id, name, options }) => ({ id, name, options: [...options] })),
  weapons: weapons.map(({ id, name, detail }) => ({ id, name, detail })),
  clues: clues.map(({ id, name, detail }) => ({ id, name, detail }))
};

export function associations(weaponId, clueId) {
  const [cause, body, trait] = weapons.find(c => c.id === weaponId).tags;
  const [place, weather, time] = clues.find(c => c.id === clueId).tags;
  return { cause, place, body, weather, time, trait, sound: cause, trace: cause,
    light: time, nearby: place, odor: place, air: weather };
}

// Each entry describes a broad association of the corresponding physical clue.
// A category never encodes the answer's seat, card number or marker option.
const clueThemes = [
  'sound trait light body sound odor place nearby trace odor',
  'time trace weather air trait nearby weather sound air light',
  'time trace air odor body weather trace light odor odor',
  'sound trace time light air weather body trace air odor',
  'cause trait place time trace nearby light place body trait',
  'sound nearby body trace weather air trait cause place air'
].flatMap(row => row.split(' '));

function themes(card) {
  const i = Number(card.id.slice(1)) - 1;
  const scene = Math.floor(i / 10);
  return [clueThemes[i], ['odor', 'time', 'weather', 'air', 'light', 'trace'][scene],
    ['nearby', 'sound', 'odor', 'trace', 'trait', 'body'][scene], 'place', 'cause'];
}

export function clueCategory(table, active, clueId, viewerId, rng) {
  const rows = table.filter(row => row.playerId !== viewerId);
  const clue = rows.flatMap(row => row.clues).find(card => card.id === clueId);
  // Only use a topic if it is consistent with at least two other seats,
  // even after the witness eliminates their own public cards.
  const eligible = active.filter(b => themes(clue).includes(b.id) &&
    rows.filter(row => row.clues.some(card => themes(card).includes(b.id))).length >= 2);
  // Give specific themes greater weight, while keeping every plausible
  // association possible instead of revealing a deterministic lookup key.
  const pool = eligible.flatMap(b => ['cause', 'place'].includes(b.id) ? [b] : [b, b, b]);
  return pool[Math.floor(rng() * pool.length)].name;
}

export function drawBoards(rng) {
  const [cause, ...pool] = boards;
  const shuffled = shuffle(pool, rng);
  return {
    boards: [cause, ...shuffled.slice(0, 5)].map(board => ({ ...board })),
    reserve: shuffled.slice(5), history: []
  };
}

export function shuffle(cards, rng) {
  const pool = [...cards];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export function deal(ids, rng) {
  const pack = cards => shuffle(cards, rng).map(({ id, name }) => ({ id, name }));
  const w = pack(weapons), c = pack(clues);
  return ids.map(playerId => ({ playerId, weapons: w.splice(0, 4), clues: c.splice(0, 4) }));
}
