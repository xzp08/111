// Original Guofeng Thick-Impasto Artwork & Emblem Renderer for 《三国风云》
// Full 38-piece bespoke art pack (/art/tk/*.jpg: 1 war-table + 12 generals + 25 cards),
// faction-bordered portrait frames (蜀绿/魏蓝/吴红/群紫), crimson magatama HP, imperial role tokens & weapon rack icons.
(() => {
  'use strict';

  const PAINTED_GENERALS = new Set([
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
  ]);

  const CORE_CARDS = ['slash', 'dodge', 'peach', 'wine'];

  const PAINTED_CARDS = new Set([
    'slash',
    'dodge',
    'peach',
    'wine',
    'fire',
    'flood',
    'borrow',
    'demolish',
    'steal',
    'nullify',
    'duel',
    'arrows',
    'garden',
    'harvest',
    'detain',
    'storm',
    'twin',
    'hook',
    'breaker',
    'pike',
    'bow',
    'scale',
    'mirror',
    'courser',
    'guard'
  ]);

  // Eagerly preload & retain decoded bitmaps so rapid room_state re-renders paint synchronously with zero blank frames
  const PRELOADED_MEDIA = [];
  const preloadAsset = (url) => {
    if (typeof Image === 'undefined') return;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    if (typeof img.decode === 'function') img.decode().catch(() => {});
    PRELOADED_MEDIA.push(img);
  };

  // Immediate priority: tabletop, all 12 general portraits, and 4 basic cards
  preloadAsset('/art/tk/bg_tabletop.jpg');
  PAINTED_GENERALS.forEach((id) => preloadAsset(`/art/tk/gen_${id}.jpg`));
  CORE_CARDS.forEach((type) => preloadAsset(`/art/tk/card_${type}.jpg`));

  // Warm the remaining 21 trick/delay/equipment cards right after first paint
  if (typeof window !== 'undefined') {
    const warmRest = () => {
      PAINTED_CARDS.forEach((type) => {
        if (!CORE_CARDS.includes(type)) preloadAsset(`/art/tk/card_${type}.jpg`);
      });
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(warmRest, { timeout: 600 });
    } else {
      setTimeout(warmRest, 250);
    }
  }

  const svgWrap = (inner, cls = '', vb = '0 0 180 180') =>
    `<svg class="${cls}" viewBox="${vb}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  // Faction styling strictly per spec: 蜀绿 / 魏蓝 / 吴红 / 群紫
  const GENERAL_STYLE = {
    liubei: { faction: '蜀', factionKey: 'shu', tone: '#1e6f45', border: '#38a169', glow: '#6dd19c', dark: '#0f3823' },
    guanyu: { faction: '蜀', factionKey: 'shu', tone: '#1e6f45', border: '#38a169', glow: '#6dd19c', dark: '#0f3823' },
    zhangfei: { faction: '蜀', factionKey: 'shu', tone: '#1e6f45', border: '#38a169', glow: '#6dd19c', dark: '#0f3823' },
    zhugeliang: { faction: '蜀', factionKey: 'shu', tone: '#1e6f45', border: '#38a169', glow: '#6dd19c', dark: '#0f3823' },
    zhaoyun: { faction: '蜀', factionKey: 'shu', tone: '#1e6f45', border: '#38a169', glow: '#6dd19c', dark: '#0f3823' },
    caocao: { faction: '魏', factionKey: 'wei', tone: '#1d4c85', border: '#3b82c4', glow: '#78b3eb', dark: '#0e2645' },
    simayi: { faction: '魏', factionKey: 'wei', tone: '#1d4c85', border: '#3b82c4', glow: '#78b3eb', dark: '#0e2645' },
    xiahoudun: { faction: '魏', factionKey: 'wei', tone: '#1d4c85', border: '#3b82c4', glow: '#78b3eb', dark: '#0e2645' },
    sunquan: { faction: '吴', factionKey: 'wu', tone: '#9e2323', border: '#cf423c', glow: '#f07c75', dark: '#4d1010' },
    zhouyu: { faction: '吴', factionKey: 'wu', tone: '#9e2323', border: '#cf423c', glow: '#f07c75', dark: '#4d1010' },
    lvbu: { faction: '群', factionKey: 'qun', tone: '#682f85', border: '#9c59bf', glow: '#cc96e8', dark: '#331542' },
    diaochan: { faction: '群', factionKey: 'qun', tone: '#682f85', border: '#9c59bf', glow: '#cc96e8', dark: '#331542' }
  };

  function renderGeneralPortrait(generalId, cls = 'tk-portrait-media') {
    if (generalId && PAINTED_GENERALS.has(generalId)) {
      return `<img class="${cls} is-painted-img" src="/art/tk/gen_${generalId}.jpg" alt="" loading="eager" decoding="sync" draggable="false" />`;
    }
    return svgWrap(
      `
      <defs>
        <linearGradient id="tkg-unk-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2c241c"/><stop offset="100%" stop-color="#17120e"/>
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill="url(#tkg-unk-bg)"/>
      <circle cx="150" cy="150" r="50" fill="#42362a" stroke="#9e8259" stroke-width="2.5"/>
      <path d="M62 385 C72 278 106 238 150 238 C194 238 228 278 238 385 Z" fill="#362c22" stroke="#9e8259" stroke-width="2.5"/>
      <text x="150" y="170" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="68" fill="#d4b274">将</text>
    `,
      `${cls} is-painted-svg`,
      '0 0 300 400'
    );
  }

  function renderCardArt(cardType, cls = 'tk-card-art-media') {
    if (cardType && PAINTED_CARDS.has(cardType)) {
      return `<img class="${cls} is-painted-card-img" src="/art/tk/card_${cardType}.jpg" alt="" loading="eager" decoding="sync" draggable="false" />`;
    }
    return svgWrap(
      `
      <rect width="180" height="180" fill="#e8d6b3"/>
      <circle cx="90" cy="90" r="52" fill="#d1b586" stroke="#8a6530" stroke-width="3"/>
      <text x="90" y="110" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="60" fill="#5c3818">策</text>
    `,
      `${cls} is-painted-card-svg`,
      '0 0 180 180'
    );
  }

  // ==================== SUITS & RANKS ====================
  const SUIT_GLYPHS = {
    spade: `<path d="M12 3C7 9 4 12 4 15A4 4 0 0 0 10.5 18L9 21H15L13.5 18A4 4 0 0 0 20 15C20 12 17 9 12 3Z" fill="#1e1915"/>`,
    club: `<circle cx="12" cy="8" r="4.2" fill="#1e1915"/><circle cx="7.5" cy="14" r="4.2" fill="#1e1915"/><circle cx="16.5" cy="14" r="4.2" fill="#1e1915"/><path d="M10 17L8.5 21H15.5L14 17Z" fill="#1e1915"/>`,
    heart: `<path d="M12 20.5C12 20.5 4 15.2 4 9.6A4.4 4.4 0 0 1 12 7A4.4 4.4 0 0 1 20 9.6C20 15.2 12 20.5 12 20.5Z" fill="#b82222"/>`,
    diamond: `<path d="M12 3L19.5 12L12 21L4.5 12Z" fill="#b82222"/>`
  };

  function renderSuitSvg(suit, cls = 'tk-suit-svg') {
    return svgWrap(SUIT_GLYPHS[suit] || SUIT_GLYPHS.spade, cls, '0 0 24 24');
  }

  function formatRank(rank) {
    if (rank === 1) return 'A';
    if (rank === 11) return 'J';
    if (rank === 12) return 'Q';
    if (rank === 13) return 'K';
    return String(rank || '');
  }

  function isRedSuit(suit) {
    return suit === 'heart' || suit === 'diamond';
  }

  // ==================== CRIMSON JADE MAGATAMA HP (红色勾玉 + 掉血碎裂动画) ====================
  function renderGouyuHp(hp, maxHp, compact = false, prevHp = null) {
    const cap = Math.max(0, Number(maxHp) || 0);
    const cur = Number(hp) || 0;
    if (cap <= 0) return '<span class="tk-hp-empty">待选将</span>';

    const items = [];
    for (let i = 0; i < cap; i++) {
      const filled = i < cur;
      const justLost = !filled && typeof prevHp === 'number' && i < prevHp;
      if (filled) {
        items.push(`
          <span class="tk-gouyu-wrap is-full ${compact ? 'is-compact' : ''}">
            ${svgWrap(
              `
              <path d="M13 3 C19.5 3 23 8 22 14 C21 19.5 15.5 23 10 22 C6 21.2 4 18.2 5.2 15.2 C6.2 12.8 9.2 13 10.6 14.5 C12.4 16.4 15.2 15.2 15.2 12.6 C15.2 9.8 12.6 8.2 9.8 8.4 C7.4 8.6 6.2 6.4 7.8 4.6 C9.2 3.4 11 3 13 3 Z"
                fill="#c92424" stroke="#f5cb73" stroke-width="1.5"/>
              <path d="M13.5 5 C17.5 5.2 20 8.2 19.5 12" stroke="#ff9685" stroke-width="1.8" opacity="0.82"/>
              <circle cx="11.6" cy="6.2" r="1.4" fill="#fff1d6" opacity="0.88"/>
            `,
              'tk-gouyu-svg',
              '0 0 26 26'
            )}
          </span>
        `);
      } else {
        items.push(`
          <span class="tk-gouyu-wrap is-lost ${justLost ? 'is-shattering' : ''} ${compact ? 'is-compact' : ''}">
            ${svgWrap(
              `
              <path d="M13 3 C19.5 3 23 8 22 14 C21 19.5 15.5 23 10 22 C6 21.2 4 18.2 5.2 15.2 C6.2 12.8 9.2 13 10.6 14.5 C12.4 16.4 15.2 15.2 15.2 12.6 C15.2 9.8 12.6 8.2 9.8 8.4 C7.4 8.6 6.2 6.4 7.8 4.6 C9.2 3.4 11 3 13 3 Z"
                fill="#29211d" stroke="#6b5c4d" stroke-width="1.3"/>
              <path d="M10 6 L14 12 L11 19 M14 12 L19 14" stroke="#8a7460" stroke-width="1.2"/>
            `,
              'tk-gouyu-svg',
              '0 0 26 26'
            )}
            ${justLost ? '<i class="tk-shard s1"></i><i class="tk-shard s2"></i><i class="tk-shard s3"></i>' : ''}
          </span>
        `);
      }
    }
    const dangerTag = cur <= 0 ? `<span class="tk-hp-dying-num">濒死 ${cur}/${cap}</span>` : '';
    return `<span class="tk-gouyu-row" title="体力 ${cur}/${cap}">${items.join('')}${dangerTag}</span>`;
  }

  // ==================== IMPERIAL ROLE TOKENS (令牌样式：主公金令 / 秘身份暗纹) ====================
  const ROLE_STYLE = {
    lord: { char: '主', name: '主公', fill: '#a62020', frame: '#f2c86b', inner: '#6e1010', text: '#fff4d1' },
    loyalist: { char: '忠', name: '忠臣', fill: '#1f5c43', frame: '#e0b865', inner: '#123828', text: '#eefbf4' },
    rebel: { char: '反', name: '反贼', fill: '#7d1c1c', frame: '#d97a6c', inner: '#470d0d', text: '#ffecec' },
    spy: { char: '内', name: '内奸', fill: '#4e2763', frame: '#c996e3', inner: '#2a1338', text: '#f7ebff' },
    hidden: { char: '秘', name: '秘身份', fill: '#2a241f', frame: '#8a7352', inner: '#1c1814', text: '#b59d78' }
  };

  function renderRoleToken(role, cls = 'tk-role-token') {
    const meta = ROLE_STYLE[role] || ROLE_STYLE.hidden;
    const isLord = role === 'lord';
    const isHidden = role === 'hidden';
    return svgWrap(
      `
      <circle cx="22" cy="6" r="4" stroke="${meta.frame}" stroke-width="2.2" fill="#1a1410"/>
      <path d="M8 10 L14 7 H30 L36 10 V48 L30 55 H14 L8 48 Z"
        fill="${isLord ? '#c9912e' : meta.fill}" stroke="${meta.frame}" stroke-width="2.3"/>
      <path d="M11.5 13 L15.5 10.5 H28.5 L32.5 13 V46 L28.5 51.5 H15.5 L11.5 46 Z"
        fill="${isLord ? '#9e1e1e' : meta.inner}" stroke="${meta.frame}" stroke-width="1" opacity="0.9"/>
      ${
        isHidden
          ? `<path d="M14 19 Q22 15 30 19 M14 44 Q22 48 30 44" stroke="#8a7352" stroke-width="1" opacity="0.55"/>`
          : `<path d="M14 16 H30 M14 47 H30" stroke="${meta.frame}" stroke-width="1.2" opacity="0.7"/>`
      }
      <text x="22" y="38.5" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="23" fill="${meta.text}">${meta.char}</text>
    `,
      `${cls} is-token-${role || 'hidden'}`,
      '0 0 44 58'
    );
  }

  // ==================== 12 GENERAL ORIGINAL SVG SKILL ICONS ====================
  const SKILL_ICON_PATHS = {
    // 刘备 · 春台 (jade goblet / benevolent giving)
    liubei: `<path d="M12 22 C12 14 20 10 32 10 C44 10 52 14 52 22 L46 36 H18 Z" fill="#3da36d" stroke="#ffe194" stroke-width="3"/><path d="M24 36 L22 52 H42 L40 36" stroke="#ffe194" stroke-width="3"/><path d="M22 20 Q32 27 42 20" stroke="#fff4d1" stroke-width="2.6"/>`,
    // 关羽 · 赤旌 (crimson crescent blade + banner)
    guanyu: `<path d="M44 10 C54 18 54 34 42 42 L34 34 C42 29 42 20 38 14 Z" fill="#d9382e" stroke="#ffe194" stroke-width="2.8"/><path d="M14 54 L40 26" stroke="#f5d27a" stroke-width="4.2"/><path d="M24 34 L16 26 L26 22 Z" fill="#d9382e"/>`,
    // 张飞 · 破阵 (serpent spear + crackling thunder)
    zhangfei: `<path d="M14 50 L28 36 L22 30 L38 14 L50 14 L38 28 L44 34 L26 50 Z" fill="#e86a2c" stroke="#ffe399" stroke-width="2.6"/><path d="M18 18 L28 24 M46 46 L36 40" stroke="#ffd275" stroke-width="3"/>`,
    // 诸葛亮 · 借星 (feather fan + Big Dipper stars)
    zhugeliang: `<path d="M16 48 C18 24 32 12 52 14 C50 32 38 46 16 48 Z" fill="#3a8c66" stroke="#ffe399" stroke-width="2.8"/><path d="M14 52 L36 30" stroke="#f0c869" stroke-width="3.2"/><circle cx="24" cy="18" r="3" fill="#ffe694"/><circle cx="34" cy="14" r="2.6" fill="#ffe694"/><circle cx="48" cy="36" r="2.6" fill="#ffe694"/>`,
    // 赵云 · 回锋 (silver dragon lance + parry arc)
    zhaoyun: `<path d="M14 50 L48 16" stroke="#d8ecff" stroke-width="4"/><path d="M40 12 L52 12 L52 24 Z" fill="#e8f4ff" stroke="#78b8eb" stroke-width="2"/><path d="M18 22 A20 20 0 0 1 46 46" stroke="#ffe194" stroke-width="3.2"/>`,
    // 曹操 · 敛锋 (sovereign imperial sword + crown)
    caocao: `<path d="M14 26 L22 14 L32 22 L42 14 L50 26 V34 H14 Z" fill="#2d68ab" stroke="#ffd97d" stroke-width="2.8"/><path d="M32 34 V54 M24 44 H40" stroke="#ffe399" stroke-width="3.6"/>`,
    // 司马懿 · 执筹 (tally seal & shadowed eye)
    simayi: `<rect x="16" y="12" width="32" height="40" rx="5" fill="#284c7d" stroke="#d9b25f" stroke-width="3"/><path d="M22 26 Q32 18 42 26 Q32 34 22 26 Z" fill="#82bdf2" stroke="#ffe399" stroke-width="2"/><circle cx="32" cy="26" r="3.2" fill="#102038"/><path d="M24 42 H40" stroke="#ffe399" stroke-width="2.8"/>`,
    // 夏侯惇 · 烈目 (blazing iron eye + retaliation spike)
    xiahoudun: `<path d="M10 32 Q32 12 54 32 Q32 52 10 32 Z" fill="#1f3b66" stroke="#f09254" stroke-width="3"/><circle cx="32" cy="32" r="8" fill="#d9382e" stroke="#ffe194" stroke-width="2.2"/><path d="M18 14 L46 50" stroke="#ffe399" stroke-width="3"/>`,
    // 孙权 · 整备 (Wu armored shield + gear crest)
    sunquan: `<path d="M32 10 L50 18 V34 C50 45 42 52 32 56 C22 52 14 45 14 34 V18 Z" fill="#a82626" stroke="#ffe194" stroke-width="3"/><path d="M32 18 V46 M22 28 H42" stroke="#ffd97d" stroke-width="3.2"/>`,
    // 周瑜 · 乘潮 (flame crest + river wave)
    zhouyu: `<path d="M32 10 C42 20 46 28 38 38 C34 42 26 42 24 35 C20 26 26 18 32 10 Z" fill="#e6532a" stroke="#ffe399" stroke-width="2.6"/><path d="M10 46 Q21 38 32 46 T54 46" stroke="#7bc3f5" stroke-width="3.8"/><path d="M14 54 Q23 48 32 54 T50 54" stroke="#b5e0ff" stroke-width="2.8"/>`,
    // 吕布 · 临锋 (twin-crescent Sky Piercer halberd)
    lvbu: `<path d="M32 8 V56" stroke="#ffe399" stroke-width="4"/><path d="M32 12 C18 14 14 26 24 34 C19 26 22 19 32 19 Z" fill="#c94be0" stroke="#ffe399" stroke-width="2.2"/><path d="M32 12 C46 14 50 26 40 34 C45 26 42 19 32 19 Z" fill="#e03c3c" stroke="#ffe399" stroke-width="2.2"/>`,
    // 貂蝉 · 沉月 (crescent moon + silk ribbon fan)
    diaochan: `<path d="M38 12 A18 18 0 1 0 50 42 A14 14 0 1 1 38 12 Z" fill="#f5c96e" stroke="#fff3cf" stroke-width="2.2"/><path d="M14 48 Q28 38 44 48" stroke="#d98bf0" stroke-width="3.4"/>`
  };

  function renderSkillIcon(generalId, cls = 'tk-skill-svg') {
    const inner =
      SKILL_ICON_PATHS[generalId] ||
      `<circle cx="32" cy="32" r="20" fill="#5c3d22" stroke="#f0c869" stroke-width="3"/><path d="M32 18 L36 28 L46 32 L36 36 L32 46 L28 36 L18 32 L28 28 Z" fill="#ffe399"/>`;
    return svgWrap(inner, cls, '0 0 64 64');
  }

  function renderUiIcon(name, cls = 'tk-ui-svg') {
    const map = {
      weapon: `<path d="M52 12L20 44L24 48L56 16Z" fill="currentColor"/><path d="M16 38L30 52" stroke="currentColor" stroke-width="4.5"/>`,
      armor: `<path d="M32 10L50 18V34C50 46 42 54 32 58C22 54 14 46 14 34V18Z" stroke="currentColor" stroke-width="4"/>`,
      offHorse: `<path d="M14 46C18 32 28 28 38 26L46 16L54 20L48 30C54 36 52 46 46 48H14Z" stroke="currentColor" stroke-width="3.6"/><path d="M16 20H28" stroke="#e8645a" stroke-width="4"/>`,
      defHorse: `<path d="M14 46C18 32 28 28 38 26L46 16L54 20L48 30C54 36 52 46 46 48H14Z" stroke="currentColor" stroke-width="3.6"/><path d="M16 20H28M22 14V26" stroke="#7ab3e8" stroke-width="4"/>`,
      detain: `<rect x="14" y="18" width="36" height="28" rx="4" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="32" r="6" fill="#d94238"/>`,
      storm: `<path d="M36 12L20 36H32L28 54L46 28H34Z" fill="#f0c869" stroke="currentColor" stroke-width="2.5"/>`,
      clock: `<circle cx="32" cy="32" r="20" stroke="currentColor" stroke-width="4"/><path d="M32 20V33L42 38" stroke="currentColor" stroke-width="4"/>`,
      scroll: `<rect x="14" y="12" width="36" height="40" rx="4" stroke="currentColor" stroke-width="3.6"/><line x1="22" y1="24" x2="42" y2="24" stroke="currentColor" stroke-width="3"/><line x1="22" y1="34" x2="38" y2="34" stroke="currentColor" stroke-width="3"/>`,
      hand: `<rect x="18" y="14" width="22" height="32" rx="3" stroke="currentColor" stroke-width="3.5"/><path d="M26 20H46V52H26" stroke="currentColor" stroke-width="3.5"/>`,
      deck: `<rect x="16" y="12" width="32" height="40" rx="4" fill="#3b2d22" stroke="currentColor" stroke-width="3.5"/><path d="M24 26H40M24 36H40" stroke="#e8c474" stroke-width="3"/>`,
      eye: `<path d="M10 32C18 18 46 18 54 32C46 46 18 46 10 32Z" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="32" r="7" fill="currentColor"/>`,
      peach: `<path d="M32 14C20 19 16 32 20 44C24 52 32 54 32 54C32 54 40 52 44 44C48 32 44 19 32 14Z" fill="#d94238" stroke="currentColor" stroke-width="2.5"/>`,
      check: `<path d="M14 34 L27 46 L50 18" stroke="currentColor" stroke-width="6.5"/>`,
      chevron: `<path d="M18 24 L32 40 L46 24" stroke="currentColor" stroke-width="5.5"/>`
    };
    return svgWrap(map[name] || map.scroll, cls, '0 0 64 64');
  }

  window.ThreeKingdomsArt = {
    GENERAL_STYLE,
    ROLE_STYLE,
    renderGeneralPortrait,
    renderCardArt,
    renderSkillIcon,
    renderSuitSvg,
    formatRank,
    isRedSuit,
    renderGouyuHp,
    renderJadeOrbs: renderGouyuHp,
    renderRoleToken,
    renderRoleSeal: renderRoleToken,
    renderUiIcon
  };
})();
