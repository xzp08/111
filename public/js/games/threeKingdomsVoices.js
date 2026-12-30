// Single Source of Truth for 《三国风云》 General Voice Profiles & Original Character Scripts
// 12 generals × 7 actions = 84 original lines (100% original, zero copyrighted scripts, zero runtime speechSynthesis)
(() => {
  'use strict';

  const BASE_URL = '/audio/voices';

  const ACTION_KEYS = ['slash', 'dodge', 'peach', 'skill_1', 'skill_2', 'death', 'victory'];

  const ACTION_LABELS = {
    slash: '出杀',
    dodge: '出闪',
    peach: '回桃',
    skill_1: '将技·一',
    skill_2: '将技·二',
    death: '阵亡',
    victory: '凯旋'
  };

  const GENERALS = {
    liubei: {
      id: 'liubei',
      name: '刘备',
      faction: '蜀',
      skillName: '春台',
      profile: {
        gender: '男',
        ageFeel: '中年（40–45岁）',
        timbre: '温厚宽润男中音，带君主儒雅感',
        pace: '偏缓稳重（0.94×）',
        mood: '仁德宽厚、礼贤下士、沉着持重',
        badge: '中年 · 温厚君主音'
      },
      lines: {
        slash: '双股剑出，非为好杀，只为靖难！',
        dodge: '君子避其锋芒，暂退一步。',
        peach: '春风化雨，且护袍泽周全。',
        skill_1: '春台暖意，留得青山在，岂惧寒霜！',
        skill_2: '但有一丝生机，备断不负同袍！',
        death: '汉室未兴，竟折于白帝风雪……',
        victory: '四海归心，终见汉家日月重明！'
      }
    },
    guanyu: {
      id: 'guanyu',
      name: '关羽',
      faction: '蜀',
      skillName: '赤旌',
      profile: {
        gender: '男',
        ageFeel: '壮年（42–48岁）',
        timbre: '浑厚低沉男中低音，胸腔共鸣铿锵',
        pace: '沉稳有力（0.90×）',
        mood: '忠义凛然、傲骨威严、不怒自威',
        badge: '壮年 · 浑厚威严音'
      },
      lines: {
        slash: '青龙偃月所向，鼠辈安敢挡道！',
        dodge: '雕虫小技，焉能近关某身！',
        peach: '刮骨尚且谈笑，些许伤痕何足道哉！',
        skill_1: '赤旌猎猎，刀过之处，片甲不留！',
        skill_2: '单刀赴会，纵千军在前亦无所惧！',
        death: '麦城风寒……关某丹心，天地可鉴！',
        victory: '偃月归鞘，今日威名再震华夏！'
      }
    },
    zhangfei: {
      id: 'zhangfei',
      name: '张飞',
      faction: '蜀',
      skillName: '破阵鼓',
      profile: {
        gender: '男',
        ageFeel: '壮年（36–40岁）',
        timbre: '粗犷洪亮沙哑粗嗓，大嗓门爆发力强',
        pace: '偏快豪放（1.08×）',
        mood: '雷霆暴喝、莽撞豪爽、嗜酒好战',
        badge: '壮年 · 粗犷大嗓门'
      },
      lines: {
        slash: '燕人张翼德在此——吃俺一矛！',
        dodge: '哈哈！这软绵绵一击，也想伤俺？',
        peach: '痛快！养足力气再杀他个三百回合！',
        skill_1: '擂响破阵鼓，躲得了第一矛，躲不过第二矛！',
        skill_2: '长坂一声喝，管叫尔等肝胆俱裂！',
        death: '可惜……这坛烈酒，俺还没喝痛快……',
        victory: '哈哈哈哈！杀得痛快，快给俺满上大碗酒！'
      }
    },
    zhugeliang: {
      id: 'zhugeliang',
      name: '诸葛亮',
      faction: '蜀',
      skillName: '借星',
      profile: {
        gender: '男',
        ageFeel: '中青年（35–42岁）',
        timbre: '清朗儒雅书生男音，咬字清越如玉',
        pace: '舒缓从容（0.88×）',
        mood: '羽扇纶巾、运筹帷幄、淡泊深远',
        badge: '中青 · 儒雅从容音'
      },
      lines: {
        slash: '阵势既成，请君试此一击。',
        dodge: '轻摇羽扇，此锋已落空处。',
        peach: '星火未熄，尚需留身报国。',
        skill_1: '七星灯明……顺天借势，此卦，当转。',
        skill_2: '东风可借，星象亦可移，危局自解。',
        death: '秋风五丈原……鞠躬尽瘁，终难逆天……',
        victory: '卧龙出山，一切早在隆中算定。'
      }
    },
    zhaoyun: {
      id: 'zhaoyun',
      name: '赵云',
      faction: '蜀',
      skillName: '回锋',
      profile: {
        gender: '男',
        ageFeel: '青年（25–28岁）',
        timbre: '清亮昂扬少年将军音，干净利落有穿透力',
        pace: '明快矫健（1.04×）',
        mood: '英气勃发、忠勇无双、凌厉果敢',
        badge: '青年 · 清亮英气音'
      },
      lines: {
        slash: '常山赵子龙，银枪破敌！',
        dodge: '枪花一转，来招尽数卸去！',
        peach: '龙胆未衰，再入重围何妨！',
        skill_1: '回锋借势，攻守一瞬逆转！',
        skill_2: '七进七出，岂容尔等伤我分毫！',
        death: '银甲虽染尘血，此生未负托孤之恩……',
        victory: '长枪指处，敌阵尽破，幸不辱命！'
      }
    },
    caocao: {
      id: 'caocao',
      name: '曹操',
      faction: '魏',
      skillName: '屯粮',
      profile: {
        gender: '男',
        ageFeel: '中老年（48–55岁）',
        timbre: '低沉沙厚枭雄男低音，极具压迫感',
        pace: '沉着顿挫（0.91×）',
        mood: '阴沉霸气、深不可测、雄才大略',
        badge: '中老 · 阴沉霸气音'
      },
      lines: {
        slash: '哼……挡孤前路者，格杀勿论！',
        dodge: '哼，这点算计，休想近孤之身。',
        peach: '孤命由天，岂会折于此处！',
        skill_1: '伤孤一分，便为魏武多积十分军资！',
        skill_2: '乱世争锋，忍此微痛，方吞天下！',
        death: '铜雀台冷……山河未一，孤实不甘……',
        victory: '沧海横流，终究是孤笑到最后！'
      }
    },
    simayi: {
      id: 'simayi',
      name: '司马懿',
      faction: '魏',
      skillName: '伏笔',
      profile: {
        gender: '男',
        ageFeel: '中老年（50–58岁）',
        timbre: '阴柔低哑老成音，尾音微沉藏城府',
        pace: '偏慢克制（0.85×）',
        mood: '深沉老辣、隐忍蛰伏、冷眼观局',
        badge: '中老 · 阴鸷低哑音'
      },
      lines: {
        slash: '蛰伏已久，该落这一子了。',
        dodge: '鹰视狼顾，岂会毫无防备？',
        peach: '熬得过寒冬，方能等来春晓。',
        skill_1: '破我明计？恰恰踩中我暗藏的伏笔。',
        skill_2: '你以为化险为夷，实则已入我局中。',
        death: '算尽天下人心，终难算透大限……',
        victory: '能忍人之不能忍，这盘棋，自然归我。'
      }
    },
    xiahoudun: {
      id: 'xiahoudun',
      name: '夏侯惇',
      faction: '魏',
      skillName: '裂甲',
      profile: {
        gender: '男',
        ageFeel: '壮年（38–44岁）',
        timbre: '冷硬粗砾铁血男音，短促狠厉',
        pace: '果决刚硬（1.00×）',
        mood: '铁血悍勇、暴烈刚直、睚眦必报',
        badge: '壮年 · 铁血冷硬音'
      },
      lines: {
        slash: '铁矛穿胸，看你往哪逃！',
        dodge: '哼，刀锋太慢！',
        peach: '区区箭创，拔了便是！',
        skill_1: '敢伤我者，必裂其甲、断其刃！',
        skill_2: '这笔血债，今日当场便要讨回！',
        death: '独目犹视沙场……曹公大业，托付诸君……',
        victory: '敌首已破，曹魏铁骑无人可挡！'
      }
    },
    sunquan: {
      id: 'sunquan',
      name: '孙权',
      faction: '吴',
      skillName: '整备',
      profile: {
        gender: '男',
        ageFeel: '青壮年（30–35岁）',
        timbre: '端方醇厚王者男音，沉稳有力',
        pace: '不疾不徐（0.95×）',
        mood: '少年老成、坐断东南、从容御下',
        badge: '青壮 · 端方霸主音'
      },
      lines: {
        slash: '江东兵锋所指，敢不臣服！',
        dodge: '有长江天险在，何惧北风！',
        peach: '休养生息，江东基业万世可期。',
        skill_1: '甲胄既齐，江东水师威势自盛！',
        skill_2: '整军备武，稳守东南半壁江山！',
        death: '江东父老……切勿轻弃祖业……',
        victory: '坐断东南战未休，今日江东定鼎！'
      }
    },
    zhouyu: {
      id: 'zhouyu',
      name: '周瑜',
      faction: '吴',
      skillName: '乘潮',
      profile: {
        gender: '男',
        ageFeel: '青年（28–32岁）',
        timbre: '清雅华丽公子男音，带风流意气与锋芒',
        pace: '轻快舒展（0.98×）',
        mood: '风雅自信、雄姿英发、谈笑破敌',
        badge: '青年 · 风雅都督音'
      },
      lines: {
        slash: '剑随弦动，锋芒已至！',
        dodge: '曲有误尚可知，此招岂能瞒我？',
        peach: '清风拂襟，精神已复。',
        skill_1: '借风乘潮，令赤壁敌舟尽化灰烬！',
        skill_2: '琴音未落，火势与怒涛已卷大江！',
        death: '大江东去……惜瑜壮志未酬……',
        victory: '羽扇谈笑间，樯橹皆已灰飞烟灭！'
      }
    },
    lvbu: {
      id: 'lvbu',
      name: '吕布',
      faction: '群',
      skillName: '临锋',
      profile: {
        gender: '男',
        ageFeel: '壮年（32–36岁）',
        timbre: '洪亮霸烈战神男音，狂放高亢极具睥睨感',
        pace: '强劲顿挫（1.02×）',
        mood: '天下无双、狂傲睥睨、战意滔天',
        badge: '壮年 · 狂傲战神音'
      },
      lines: {
        slash: '方天画戟在此，谁敢接我一击！',
        dodge: '赤兔一跃，蝼蚁怎及我半步！',
        peach: '区区皮外伤，还不够给本将热身！',
        skill_1: '越是强敌当前，越合我意，一戟碎之！',
        skill_2: '天下群雄并起，无非戟下尘埃！',
        death: '白门楼寒……世间从此再无飞将……',
        victory: '哈哈！普天之下，果然无人是本将对手！'
      }
    },
    diaochan: {
      id: 'diaochan',
      name: '貂蝉',
      faction: '群',
      skillName: '流袖',
      profile: {
        gender: '女',
        ageFeel: '青年（20–24岁）',
        timbre: '温婉空灵古典女声，柔中藏锋带幽婉韵味',
        pace: '轻柔婉转（0.93×）',
        mood: '楚楚动人、从容机敏、暗藏连环',
        badge: '青年 · 婉约古典女声'
      },
      lines: {
        slash: '月下轻挥，莫小觑女子锋芒。',
        dodge: '呵呵，罗袖轻拂……君可看清，奴家身姿？',
        peach: '花露润心，且惜良辰美景。',
        skill_1: '袖舞流光，暗藏几重连环谋算。',
        skill_2: '拜月轻步，满盘局势已在掌中。',
        death: '红颜如梦，终随落花归尘……',
        victory: '一笑倾城，天下豪杰终归袖底。'
      }
    }
  };

  const GENERAL_ORDER = [
    'liubei',
    'guanyu',
    'zhangfei',
    'zhugeliang',
    'zhaoyun',
    'caocao',
    'simayi',
    'xiahoudun',
    'sunquan',
    'zhouyu',
    'lvbu',
    'diaochan'
  ];

  // Action priority when multiple events land in the same server tick for the same seat
  const ACTION_PRIORITY = {
    slash: 1,
    dodge: 1,
    peach: 2,
    skill: 3,
    skill_1: 3,
    skill_2: 3,
    victory: 4,
    death: 5
  };

  function resolveActionKey(actionKind, seed = 0) {
    if (actionKind === 'skill') {
      const idx = Math.abs(Number(seed) || 0) % 2;
      return idx === 0 ? 'skill_1' : 'skill_2';
    }
    if (ACTION_KEYS.includes(actionKind)) return actionKind;
    return null;
  }

  function getVoiceUrl(generalId, actionKey) {
    return `${BASE_URL}/${generalId}/${actionKey}.mp3`;
  }

  function resolveVoiceCue(generalId, actionKind, seed = 0) {
    const gen = GENERALS[generalId];
    if (!gen) return null;
    const actionKey = resolveActionKey(actionKind, seed);
    if (!actionKey) return null;
    const text = gen.lines[actionKey];
    if (!text) return null;
    return {
      generalId: gen.id,
      generalName: gen.name,
      faction: gen.faction,
      skillName: gen.skillName,
      actionKey,
      actionKind: actionKey.startsWith('skill') ? 'skill' : actionKey,
      actionLabel: ACTION_LABELS[actionKey] || actionKey,
      priority: ACTION_PRIORITY[actionKey] || 1,
      text,
      url: getVoiceUrl(gen.id, actionKey),
      profile: gen.profile
    };
  }

  window.ThreeKingdomsVoices = {
    BASE_URL,
    ACTION_KEYS,
    ACTION_LABELS,
    ACTION_PRIORITY,
    GENERAL_ORDER,
    GENERALS,
    resolveActionKey,
    getVoiceUrl,
    resolveVoiceCue
  };
})();
