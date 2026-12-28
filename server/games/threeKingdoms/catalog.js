export const roles = { lord: '主公', loyalist: '忠臣', rebel: '反贼', spy: '内奸' };
export const distributions = {
  5: { lord: 1, loyalist: 1, rebel: 2, spy: 1 },
  6: { lord: 1, loyalist: 1, rebel: 3, spy: 1 },
  7: { lord: 1, loyalist: 2, rebel: 3, spy: 1 },
  8: { lord: 1, loyalist: 2, rebel: 4, spy: 1 }
};

function general(id, name, hp, skillName, timing, limit, description) {
  return { id, name, hp, skill: { name: skillName, timing, limit, description } };
}

export const generals = [
  general('liubei', '刘备', 4, '春台', '用桃救回他人后', '每个角色回合限一次',
    '使另一名角色脱离濒死后摸一张。救自己、单次回血仍未脱险、群体治疗与酒均不触发。'),
  general('guanyu', '关羽', 4, '赤旌', '主动打出红色杀时', '自己每回合一次',
    '摸一张，不要求命中。借刀或决斗中应答的杀不触发，武器增加次数不重置。'),
  general('zhangfei', '张飞', 4, '破阵鼓', '主动杀第一次被闪避后', '自己每回合一次',
    '退还此次出杀次数，酒仍消耗。手牌闪、判定闪避均有效，单纯减伤、借刀和万箭不触发。'),
  general('zhugeliang', '诸葛亮', 3, '借星', '延时锦囊首次判定不利时', '自己每回合一次',
    '再判一次并采用第二次结果。只影响困宴和雷驿，不影响护甲或火攻。'),
  general('zhaoyun', '赵云', 4, '回锋', '手牌闪抵消攻击后', '每个角色回合限一次',
    '摸一张。可响应主动杀、借刀的杀或万箭，护甲判定成功不触发。'),
  general('caocao', '曹操', 4, '屯粮', '受到他人造成的伤害且存活后', '每个角色回合限一次',
    '摸一张。一次多点伤害只触发一次，锦囊伤害有效，无来源的雷击、完全减免不触发。'),
  general('simayi', '司马懿', 3, '伏笔', '本人发出的锦囊被他人无懈时', '自己每回合一次',
    '摸两张。含延时锦囊放入时，自己无懈、判定失败、装备失效均不触发。'),
  general('xiahoudun', '夏侯惇', 4, '裂甲', '被主动杀命中、受伤且存活后', '每个角色回合限一次',
    '伤害来源随机弃一张手牌，没有则略过。装备不受影响，决斗、万箭和借刀不触发。'),
  general('sunquan', '孙权', 4, '整备', '主动安装装备后', '自己每回合首次安装',
    '空槽摸一张，替换已占用槽摸两张。拆桥、顺手、借刀引起的移动不触发。'),
  general('zhouyu', '周瑜', 3, '乘潮', '本人火攻或水淹通过无懈窗口后', '自己每回合一次',
    '结算前摸两张。对方之后弃装备或减伤也有效，锦囊被取消则不消耗次数。'),
  general('lvbu', '吕布', 4, '临锋', '主动杀命中当前体力高于自己的目标时', '自己每回合一次',
    '此次伤害加一，与酒相加后再计算减伤，闪避不消耗次数。借刀、决斗不触发。'),
  general('diaochan', '貂蝉', 3, '流袖', '自己回合结束时', '每个自己回合至多一次',
    '手牌少于当前体力时摸一张。装备和判定区不计入手牌，困宴跳过出牌仍生效。')
];

export const slots = ['weapon', 'armor', 'offHorse', 'defHorse'];
function card(type, name, kind, count, description, slot, range) {
  return { type, name, kind, count, description, ...(slot && { slot }), ...(range && { range }) };
}
export const cards = [
  card('slash', '杀', 'basic', 32, '出牌阶段对范围内一名其他角色造成一点伤害，可被闪抵消。默认每回合主动使用一次。'),
  card('dodge', '闪', 'basic', 18, '响应杀或万箭，抵消对自己的一次攻击。'),
  card('peach', '桃', 'basic', 12, '出牌时自己回复一点体力，或濒死求救时为濒死者回复一点，不能超过上限。'),
  card('wine', '酒', 'basic', 6, '每回合主动用一次，下一张主动杀伤害加一，打出即消耗，回合结束失效。濒死时可另用酒自救。'),
  card('fire', '烽书 · 火攻', 'trick', 4, '选择另一人并公开判定，红色造成两点伤害，黑色一点。'),
  card('flood', '决堤 · 水淹', 'trick', 4, '另一人选择弃置一件已装备的牌，或受一点伤害。'),
  card('borrow', '假令 · 借刀', 'trick', 3, '指定另一位有武器者及其范围内的第三方或自己。前者出杀攻击后者，否则将武器交你。该杀只用武器范围，不计次数、酒或主动杀特效。'),
  card('demolish', '断栈 · 拆桥', 'trick', 5, '弃置另一人的一张牌。可指定明置槽位，选择手牌时由系统随机弃一张。'),
  card('steal', '探囊 · 顺手', 'trick', 5, '获得距离一的另一人一张牌。可指定明置槽位，手牌由系统随机抽取。'),
  card('nullify', '破谕 · 无懈', 'trick', 6, '在锦囊生效前抵消整张，包括群体锦囊和刚打出的延时锦囊。不能抵消无懈或已经开始的判定。'),
  card('duel', '阵前 · 决斗', 'trick', 4, '从目标起双方轮流交杀，先放弃者受到另一方一点伤害。应答不消耗出杀次数与酒，无视范围。'),
  card('arrows', '覆羽 · 万箭', 'trick', 3, '从下家起，每名其他存活角色依次出闪，否则受一点伤害。防具有效。'),
  card('garden', '归春 · 桃园', 'trick', 2, '全体存活角色各回复一点，不能超过各自上限。'),
  card('harvest', '开仓 · 五谷', 'trick', 3, '公开与存活人数等量的牌，从自己起顺位各取一张。'),
  card('detain', '困宴', 'delay', 3, '对另一名角色放置。其判定为黑色时跳过本次出牌阶段。不可重复放置。'),
  card('storm', '雷驿', 'delay', 2, '置于自己判定区。判出黑桃一至六时受到三点无来源伤害，否则传给下一名没有雷驿的存活者，无人可传则弃置。'),
  card('twin', '连岫短锋', 'equipment', 2, '装备时主动杀上限变为二，换装不清除已用次数。', 'weapon', 1),
  card('hook', '回潮钩', 'equipment', 2, '每个自己回合首次主动杀被手牌或防具闪避后摸一张。', 'weapon', 2),
  card('breaker', '开山戟', 'equipment', 2, '主动杀无视本次目标的防具，包括判定闪避和减伤。不影响锦囊。', 'weapon', 3),
  card('pike', '逐沙矛', 'equipment', 2, '每个自己回合首次主动杀对距离至少三的角色造成伤害后，存活目标随机弃一张手牌。', 'weapon', 4),
  card('bow', '望烽长弓', 'equipment', 2, '每个自己回合首次对距离至少三的角色打出主动杀时摸一张，不要求命中。', 'weapon', 5),
  card('scale', '叠鳞甲', 'equipment', 3, '每个角色回合首次受到伤害时减一点，最低为零，含锦囊与雷击。重新装备不重置。', 'armor'),
  card('mirror', '照雪衣', 'equipment', 3, '每次需要闪时先公开判定，红色自动闪避，黑色仍可出闪。', 'armor'),
  card('courser', '踏川', 'equipment', 4, '进攻马，你到其他角色的距离减一，最小为一。', 'offHorse'),
  card('guard', '栖云', 'equipment', 4, '防御马，其他角色到你的距离加一。', 'defHorse')
];

export const cardByType = Object.fromEntries(cards.map(c => [c.type, c]));
export const generalById = Object.fromEntries(generals.map(g => [g.id, g]));
export const catalog = { roles, distributions, generals, cards };
