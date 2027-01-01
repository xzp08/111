// Original Castle Cellar Tavern Storybook SVG Art for 《全押酒馆》
// 100% original thick-outline warm storybook vector cards, denomination clay chips,
// illustrated Fate Event cards, illustrated Trick cards, expressive Tavern Keeper mascot
// (reusing the exact Home/Entrance PartyArt 'all_in_tavern' character!), and crisp UI props.
// Zero emojis, zero external casino trademarks.
(() => {
  'use strict';

  const INK = '#2c1732';
  const INK_WARM = '#341c18';
  const GOLD = '#d9a441';
  const GOLD_LT = '#ffe285';
  const CRIMSON = '#b32833';
  const CRIMSON_LT = '#e04f52';
  const EMERALD = '#1f6a46';
  const EMERALD_LT = '#3ba672';
  const SAPPHIRE = '#285696';
  const SAPPHIRE_LT = '#4c84cc';
  const PARCHMENT = '#f6e8c8';
  const CREAM = '#fff6df';
  const WOOD = '#6e4022';
  const WOOD_LT = '#b06f3b';

  const svgWrap = (inner, cls = '', vb = '0 0 64 64') =>
    `<svg class="${cls}" viewBox="${vb}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  // ==================== 1. PHYSICAL STORYBOOK PLAYING CARDS ====================
  // Value 1..10, color "red" | "black"
  // Red: Warm crimson wax-lantern flame crest; Black: Wrought-iron royal tavern goblet crest
  function renderPlayingCard(card, cls = 'tv-card-svg') {
    const val = card?.value ?? '?';
    const isRed = card?.color === 'red';
    const main = isRed ? CRIMSON : '#232836';
    const tint = isRed ? '#fce6df' : '#eceef4';
    const borderAccent = isRed ? '#d96c5b' : '#58697e';

    const emblem = isRed
      ? `
        <ellipse cx="42" cy="59" rx="18" ry="22" fill="#f7c9b6" opacity="0.34"/>
        <path d="M42 33C54 45 58 57 53 69C49 77 35 77 31 69C26 57 30 45 42 33Z" fill="${main}" stroke="${INK}" stroke-width="2.6"/>
        <path d="M42 46C48 53 48 61 42 66C36 61 36 53 42 46Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="42" cy="58" r="3" fill="#fff9e2"/>
      `
      : `
        <ellipse cx="42" cy="59" rx="18" ry="22" fill="#cfd8e6" opacity="0.36"/>
        <path d="M27 38H57L52 57C50 63 46 66 42 66C38 66 34 63 32 57Z" fill="${main}" stroke="${INK}" stroke-width="2.6"/>
        <path d="M31 44H53" stroke="${GOLD_LT}" stroke-width="2.6"/>
        <line x1="42" y1="66" x2="42" y2="77" stroke="${INK}" stroke-width="4"/>
        <path d="M30 77H54" stroke="${INK}" stroke-width="4"/>
        <circle cx="42" cy="52" r="3.4" fill="${GOLD}"/>
      `;

    return svgWrap(`
      <rect x="3" y="3" width="78" height="112" rx="10" fill="${PARCHMENT}" stroke="${INK}" stroke-width="3.2"/>
      <rect x="8" y="8" width="68" height="102" rx="6" fill="${CREAM}" stroke="${borderAccent}" stroke-width="1.6"/>
      <rect x="12" y="12" width="60" height="94" rx="4" fill="${tint}" opacity="0.38"/>
      <!-- Corner indices (crisp large legible numbers) -->
      <text x="15" y="31" font-family="Georgia,serif" font-weight="900" font-size="20" fill="${main}">${val}</text>
      <circle cx="20" cy="39" r="3" fill="${main}" opacity="0.72"/>
      <text x="69" y="101" text-anchor="end" font-family="Georgia,serif" font-weight="900" font-size="20" fill="${main}">${val}</text>
      <circle cx="64" cy="83" r="3" fill="${main}" opacity="0.72"/>
      <!-- Center hand-drawn tavern crest -->
      ${emblem}
      <!-- Corner brass filigree rivets -->
      <circle cx="68" cy="18" r="2.2" fill="${GOLD}" stroke="${INK}" stroke-width="1"/>
      <circle cx="16" cy="100" r="2.2" fill="${GOLD}" stroke="${INK}" stroke-width="1"/>
    `, cls, '0 0 84 118');
  }

  function renderCardBack(cls = 'tv-card-svg') {
    return svgWrap(`
      <rect x="3" y="3" width="78" height="112" rx="10" fill="#5e1b26" stroke="${INK}" stroke-width="3.2"/>
      <rect x="9" y="9" width="66" height="100" rx="6" fill="#7c2331" stroke="${GOLD}" stroke-width="2.2"/>
      <rect x="14" y="14" width="56" height="90" rx="4" fill="none" stroke="${GOLD_LT}" stroke-width="1.3" stroke-dasharray="4 3" opacity="0.8"/>
      <!-- Tavern crest diamond + golden chalice filigree -->
      <path d="M42 26L60 59L42 92L24 59Z" fill="#5e1b26" stroke="${GOLD}" stroke-width="2.4"/>
      <path d="M42 35L53 59L42 83L31 59Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
      <circle cx="42" cy="59" r="8" fill="#5e1b26" stroke="${GOLD_LT}" stroke-width="2"/>
      <circle cx="42" cy="59" r="3.2" fill="${GOLD_LT}"/>
      <circle cx="20" cy="20" r="2.4" fill="${GOLD_LT}"/>
      <circle cx="64" cy="20" r="2.4" fill="${GOLD_LT}"/>
      <circle cx="20" cy="98" r="2.4" fill="${GOLD_LT}"/>
      <circle cx="64" cy="98" r="2.4" fill="${GOLD_LT}"/>
    `, cls, '0 0 84 118');
  }

  // ==================== 2. DENOMINATION-COLORED PHYSICAL CHIPS ====================
  const CHIP_PALETTES = {
    1: { rim: '#bfa98a', face: '#f7eed8', edge: '#d97834', text: '#4a2618', label: '1' },
    5: { rim: '#871d26', face: '#d63f48', edge: '#fff3cf', text: '#fff8e2', label: '5' },
    10: { rim: '#165236', face: '#2d9360', edge: '#ffe899', text: '#fff9e0', label: '10' },
    20: { rim: '#1c3d70', face: '#3a72bd', edge: '#fff2c2', text: '#fff9e2', label: '20' },
    50: { rim: '#9e6215', face: '#f2b830', edge: '#fff8dc', text: '#471f14', label: '50' },
    gold: { rim: '#9e6215', face: '#f2b830', edge: '#fff8dc', text: '#471f14', label: '' },
    crimson: { rim: '#871d26', face: '#d63f48', edge: '#fff3cf', text: '#fff8e2', label: '' },
    emerald: { rim: '#165236', face: '#2d9360', edge: '#ffe899', text: '#fff9e0', label: '' },
    slate: { rim: '#2e3845', face: '#58697d', edge: '#e4eef8', text: '#ffffff', label: '' }
  };

  function getDenomPalette(amount) {
    if (typeof amount === 'string' && CHIP_PALETTES[amount]) return CHIP_PALETTES[amount];
    const n = Number(amount) || 0;
    if (n >= 50) return CHIP_PALETTES[50];
    if (n >= 20) return CHIP_PALETTES[20];
    if (n >= 10) return CHIP_PALETTES[10];
    if (n >= 5) return CHIP_PALETTES[5];
    return CHIP_PALETTES[1];
  }

  // Round top-down clay chip coin for bar betting buttons
  function renderDenomChip(denom = 10, cls = 'tv-denom-chip-svg') {
    const p = getDenomPalette(denom);
    const txt = typeof denom === 'number' ? `+${denom}` : p.label;
    return svgWrap(`
      <circle cx="32" cy="34" r="26" fill="${p.rim}" stroke="${INK}" stroke-width="3.2"/>
      <circle cx="32" cy="30" r="26" fill="${p.face}" stroke="${INK}" stroke-width="3.2"/>
      <!-- 6 radial clay stripes -->
      <path d="M32 5V12M32 48V55M7 30H14M50 30H57M14 13L19 18M45 42L50 47M50 13L45 18M19 42L14 47" stroke="${p.edge}" stroke-width="4.2"/>
      <circle cx="32" cy="30" r="16.5" fill="${p.rim}" stroke="${p.edge}" stroke-width="2" opacity="0.92"/>
      <circle cx="32" cy="30" r="14" fill="${p.face}"/>
      <text x="32" y="35" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="${String(txt).length >= 3 ? 12 : 14}" fill="${p.text}">${txt}</text>
    `, cls);
  }

  // Stacked clay chips for table pot, seats & flying chip animations
  function renderChipIcon(colorOrAmount = 'gold', cls = 'tv-chip-svg') {
    const p = getDenomPalette(colorOrAmount);
    return svgWrap(`
      <ellipse cx="32" cy="45" rx="22" ry="11" fill="${p.rim}" stroke="${INK}" stroke-width="2.6"/>
      <ellipse cx="32" cy="38" rx="22" ry="11" fill="${p.face}" stroke="${INK}" stroke-width="2.6"/>
      <ellipse cx="32" cy="30" rx="22" ry="11" fill="${p.rim}" stroke="${INK}" stroke-width="2.6"/>
      <ellipse cx="32" cy="23" rx="22" ry="11" fill="${p.face}" stroke="${INK}" stroke-width="2.6"/>
      <ellipse cx="32" cy="23" rx="14" ry="6.5" fill="none" stroke="${p.edge}" stroke-width="2.4" stroke-dasharray="5 4"/>
      <ellipse cx="32" cy="23" rx="5.5" ry="2.6" fill="${p.edge}"/>
    `, cls);
  }

  // Multi-chip realistic denomination stack scaled visibly by bet amount (matches bar tray colors!)
  // 50=Gold, 20=Sapphire Blue, 10=Emerald Green, 5=Crimson Red, 1=Ivory White
  // Guarantees a real multi-chip stack (2..11 chips across 1..3 piles) whose height grows with wager!
  function renderBetStack(amount, isAllIn = false, cls = 'tv-bet-stack-svg') {
    const n = Math.max(0, Math.round(Number(amount) || 0));
    let piles = [];
    if (isAllIn || n >= 80) {
      piles = [
        [CHIP_PALETTES[20], CHIP_PALETTES[20], CHIP_PALETTES[5]],
        [CHIP_PALETTES[50], CHIP_PALETTES[5], CHIP_PALETTES[50], CHIP_PALETTES[5]],
        [CHIP_PALETTES[50], CHIP_PALETTES[50], CHIP_PALETTES[5]]
      ];
    } else if (n >= 50) {
      piles = [
        [CHIP_PALETTES[50], CHIP_PALETTES[50], CHIP_PALETTES[50], CHIP_PALETTES[50]],
        n >= 60
          ? [CHIP_PALETTES[20], CHIP_PALETTES[10], CHIP_PALETTES[50]]
          : [CHIP_PALETTES[20], CHIP_PALETTES[10], CHIP_PALETTES[5]]
      ];
    } else if (n >= 30) {
      piles = [
        [CHIP_PALETTES[20], CHIP_PALETTES[20], CHIP_PALETTES[20]],
        [CHIP_PALETTES[10], CHIP_PALETTES[10], n >= 40 ? CHIP_PALETTES[20] : CHIP_PALETTES[10]]
      ];
    } else if (n >= 20) {
      piles = [
        [CHIP_PALETTES[20], CHIP_PALETTES[20], CHIP_PALETTES[20], CHIP_PALETTES[20]]
      ];
      if (n > 20) piles.push([CHIP_PALETTES[5], CHIP_PALETTES[10]]);
    } else if (n >= 10) {
      piles = [
        [CHIP_PALETTES[10], CHIP_PALETTES[10], CHIP_PALETTES[10]]
      ];
      if (n >= 15) piles[0].push(CHIP_PALETTES[5]);
    } else if (n >= 5) {
      piles = [[CHIP_PALETTES[5], CHIP_PALETTES[5], CHIP_PALETTES[1]]];
    } else {
      piles = [[CHIP_PALETTES[1], CHIP_PALETTES[1]]];
    }

    const pileCount = piles.length;
    const xOffsets = pileCount === 1 ? [44] : pileCount === 2 ? [28, 60] : [18, 44, 70];
    let parts = '';
    for (let s = 0; s < pileCount; s++) {
      const pile = piles[s];
      const cx = xOffsets[s];
      const baseY = pileCount === 3 && s === 1 ? 47 : 44;
      for (let i = 0; i < pile.length; i++) {
        const y = baseY - i * 6.8;
        const p = pile[i];
        parts += `
          <ellipse cx="${cx}" cy="${y + 3.2}" rx="15" ry="6.4" fill="${p.rim}" stroke="${INK}" stroke-width="2.2"/>
          <ellipse cx="${cx}" cy="${y}" rx="15" ry="6.4" fill="${p.face}" stroke="${INK}" stroke-width="2.2"/>
          <ellipse cx="${cx}" cy="${y}" rx="9" ry="3.5" fill="none" stroke="${p.edge}" stroke-width="1.7" stroke-dasharray="3.5 2.5"/>
        `;
      }
    }
    return svgWrap(parts, cls, '0 0 88 56');
  }

  // ==================== 3. ILLUSTRATED STORYBOOK FATE EVENT CARDS ====================
  const FATE_VISUAL_META = {
    double: {
      title: '双倍之夜',
      accent: '#d98a1e',
      bgTop: '#4c2614',
      bgBot: '#8f4b1d',
      badge: '盈利 ×2',
      detail: '本轮 17–21 点收手盈利翻倍（含本金 1.6× ~ 9.0×）；≤16 点仍返 0.6×，爆牌照常输光。'
    },
    insurance: {
      title: '保险之夜',
      accent: '#2c8a62',
      bgTop: '#163b2d',
      bgBot: '#296b50',
      badge: '爆牌返半',
      detail: '酒馆今夜免费投保：爆牌只输一半下注；若同时打出「保险」老千牌，可返还 75%！'
    },
    red: {
      title: '红运当头',
      accent: '#c9343c',
      bgTop: '#4d141c',
      bgBot: '#8e242e',
      badge: '红牌 +5',
      detail: '每当桌面翻出红色牌（含起手牌），所有翻牌前仍在场玩家立刻额外获得 +5 筹码。'
    },
    credit: {
      title: '借贷狂欢',
      accent: '#b8762c',
      bgTop: '#3e2414',
      bgBot: '#734522',
      badge: '借款免息',
      detail: '本轮向酒馆老板借款免收当轮 5 筹码利息（债务本金仍为 +60，后续轮次恢复计息）。'
    },
    calm: {
      title: '冷静之夜',
      accent: '#a66d3c',
      bgTop: '#2c221f',
      bgBot: '#573d2c',
      badge: '标准赔率',
      detail: '壁炉静静燃烧，本轮无特殊加成，严格按 0.6× ~ 5.0× 标准酒馆赔率表结算。'
    },
    comeback: {
      title: '绝地翻盘',
      accent: '#d99a26',
      bgTop: '#2a1d3d',
      bgBot: '#613352',
      badge: '垫底 +1×',
      detail: '本轮开局筹码最少的玩家（含并列）在 17–21 点收手时倍率额外 +1×（2.3× ~ 6.0×）！'
    }
  };

  function renderFateIcon(eventId, cls = 'tv-fate-svg') {
    const map = {
      double: `
        <circle cx="32" cy="32" r="26" fill="#5e2a14" stroke="${GOLD}" stroke-width="2.6"/>
        <path d="M32 6L35 16L45 14L39 22L50 28L38 32L44 43L33 38L29 50L25 38L14 42L21 32L11 26L23 23L19 13L29 17Z" fill="#ffd966" opacity="0.24"/>
        <circle cx="24" cy="36" r="13" fill="${GOLD}" stroke="${INK}" stroke-width="2.6"/>
        <circle cx="40" cy="28" r="14" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.6"/>
        <circle cx="40" cy="28" r="9.5" fill="none" stroke="#b56e18" stroke-width="1.6" stroke-dasharray="3 2"/>
        <text x="40" y="33" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="14" fill="${INK_WARM}">×2</text>
      `,
      insurance: `
        <circle cx="32" cy="32" r="26" fill="#184231" stroke="${GOLD}" stroke-width="2.6"/>
        <path d="M32 10L50 18V33C50 45 42 52 32 56C22 52 14 45 14 33V18Z" fill="${EMERALD_LT}" stroke="${INK}" stroke-width="2.8"/>
        <path d="M32 15L45 21V33C45 42 39 48 32 51C25 48 19 42 19 33V21Z" fill="${EMERALD}"/>
        <path d="M24 33L30 39L41 25" stroke="${GOLD_LT}" stroke-width="4.2"/>
      `,
      red: `
        <circle cx="32" cy="32" r="26" fill="#591720" stroke="${GOLD}" stroke-width="2.6"/>
        <path d="M32 9C45 21 49 34 43 47C39 55 25 55 21 47C15 34 19 21 32 9Z" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="2.6"/>
        <path d="M32 21C39 30 39 40 32 47C25 40 25 30 32 21Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="48" cy="46" r="10" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/>
        <text x="48" y="50" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="11" fill="${INK_WARM}">+5</text>
      `,
      credit: `
        <circle cx="32" cy="32" r="26" fill="#4f2d18" stroke="${GOLD}" stroke-width="2.6"/>
        <path d="M16 27H48L52 50C44 56 20 56 12 50Z" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.8"/>
        <path d="M23 13H41L38 25H26Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.4"/>
        <path d="M21 25H43" stroke="${CRIMSON}" stroke-width="3.6"/>
        <circle cx="32" cy="40" r="9.5" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.2"/>
        <text x="32" y="44" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="12" fill="${EMERALD}">免</text>
      `,
      calm: `
        <circle cx="32" cy="32" r="26" fill="#3a2a24" stroke="${GOLD}" stroke-width="2.6"/>
        <path d="M13 49H51V31C51 19 42 13 32 13C22 13 13 19 13 31Z" fill="#5c473e" stroke="${INK}" stroke-width="2.6"/>
        <path d="M20 49V34C20 26 25 22 32 22C39 22 44 26 44 34V49Z" fill="#291a16"/>
        <path d="M24 49C23 40 28 35 32 28C36 35 41 40 40 49Z" fill="#e8792c" stroke="${INK}" stroke-width="1.8"/>
        <path d="M28 49C28 43 30 39 32 35C34 39 36 43 36 49Z" fill="${GOLD_LT}"/>
      `,
      comeback: `
        <circle cx="32" cy="32" r="26" fill="#3c214a" stroke="${GOLD}" stroke-width="2.6"/>
        <path d="M14 48C22 45 27 36 32 26L46 16" stroke="${GOLD_LT}" stroke-width="4.6"/>
        <path d="M36 14H48V26" stroke="${GOLD_LT}" stroke-width="4.2"/>
        <path d="M14 46L26 30L33 36L46 16" stroke="${CRIMSON_LT}" stroke-width="2.2"/>
        <circle cx="46" cy="44" r="10" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/>
        <text x="46" y="48" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="11" fill="${INK_WARM}">+1</text>
      `
    };
    return svgWrap(map[eventId] || map.calm, cls);
  }

  const FATE_IDS = ['double', 'insurance', 'red', 'credit', 'calm', 'comeback'];
  function getFateArtUrl(eventId) {
    const id = FATE_IDS.includes(eventId) ? eventId : 'calm';
    return `/images/tavern/fates/${id}.webp`;
  }

  // Mini illustrated Fate thumbnail (top pill & guide tab) with automatic SVG fallback
  function renderFateThumb(eventId, cls = 'tv-fate-thumb') {
    const id = FATE_IDS.includes(eventId) ? eventId : 'calm';
    return `
      <span class="${cls}">
        <img class="tv-fate-thumb-img" src="${getFateArtUrl(id)}" alt="" draggable="false"
          onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.classList.remove('hidden');" />
        <span class="tv-fate-thumb-fb hidden">${renderFateIcon(id, 'tv-mini-svg')}</span>
      </span>
    `;
  }

  // Full illustrated entity card for Fate Event (WebP <= 150KB + zero-text art + safe SVG fallback!)
  function renderFateCardHtml(event, { large = false } = {}) {
    const id = FATE_IDS.includes(event?.id) ? event.id : 'calm';
    const meta = FATE_VISUAL_META[id] || FATE_VISUAL_META.calm;
    const name = event?.name || meta.title;
    const desc = event?.description || meta.detail;
    return `
      <div class="tv-entity-fate-card ${large ? 'is-large' : ''}" style="--fate-top:${meta.bgTop};--fate-bot:${meta.bgBot};--fate-accent:${meta.accent}">
        <div class="tv-efc-art">
          <img class="tv-efc-photo" src="${getFateArtUrl(id)}" alt="" draggable="false"
            onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.classList.remove('hidden');" />
          <div class="tv-efc-fallback hidden">${renderFateIcon(id, 'tv-efc-svg')}</div>
          <span class="tv-efc-badge">${meta.badge}</span>
        </div>
        <div class="tv-efc-body">
          <strong class="tv-efc-title">${name}</strong>
          <p class="tv-efc-desc">${desc}</p>
        </div>
      </div>
    `;
  }

  // ==================== 4. ILLUSTRATED TRICK CARDS ====================
  const TRICK_META = {
    peek: { name: '偷看', short: '私看下张牌点数', detail: '只有你自己能悄悄看到牌堆下一张牌的点数（换牌后会失效）。', color: '#2e5d84' },
    swap: { name: '换牌', short: '匿名重换下张牌', detail: '把下一张待翻牌匿名换成牌堆中另一张随机牌，全桌不知是谁换的。', color: '#6b3a78' },
    insurance: { name: '保险', short: '爆掉只输一半注', detail: '本轮爆牌返还一半下注；与「保险之夜」叠加可返还 75%！', color: '#236e4f' },
    follow: { name: '跟风', short: '复制最高收益点数', detail: '本轮结算复制自然收手收益最高者的点数，即使自己爆牌也生效！', color: '#a86e1c' },
    pressure: { name: '逼宫', short: '令一名在场者+10注', detail: '指定一名仍在场对手，强制追加 10 筹码下注（不足则梭哈剩余）。', color: '#a12633' }
  };

  function renderTrickIcon(type, cls = 'tv-trick-svg') {
    const map = {
      peek: `<circle cx="32" cy="32" r="25" fill="#214666" stroke="${GOLD}" stroke-width="2.4"/><path d="M11 32C18 19 46 19 53 32C46 45 18 45 11 32Z" fill="${CREAM}" stroke="${INK}" stroke-width="2.6"/><circle cx="32" cy="32" r="8.5" fill="${SAPPHIRE_LT}" stroke="${INK}" stroke-width="2.2"/><circle cx="32" cy="32" r="3.6" fill="${INK}"/><circle cx="35" cy="29" r="1.8" fill="#fff"/>`,
      swap: `<circle cx="32" cy="32" r="25" fill="#4f295c" stroke="${GOLD}" stroke-width="2.4"/><rect x="13" y="20" width="20" height="27" rx="3.5" fill="${CREAM}" stroke="${INK}" stroke-width="2.4"/><rect x="31" y="15" width="20" height="27" rx="3.5" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.4"/><path d="M22 13C28 8 37 8 43 13M42 51C36 56 27 56 21 51" stroke="${GOLD_LT}" stroke-width="3.2"/><path d="M39 9L44 13L39 16M25 48L20 51L25 55" stroke="${GOLD_LT}" stroke-width="2.6"/>`,
      insurance: `<circle cx="32" cy="32" r="25" fill="#184d37" stroke="${GOLD}" stroke-width="2.4"/><path d="M32 12L47 19V33C47 43 40 50 32 54C24 50 17 43 17 33V19Z" fill="${EMERALD_LT}" stroke="${INK}" stroke-width="2.4"/><path d="M25 32L30 37L40 25" stroke="${GOLD_LT}" stroke-width="3.8"/>`,
      follow: `<circle cx="32" cy="32" r="25" fill="#6b4415" stroke="${GOLD}" stroke-width="2.4"/><circle cx="32" cy="32" r="17" fill="${CREAM}" stroke="${GOLD}" stroke-width="3"/><path d="M32 18L37 32L32 46L27 32Z" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="1.8"/><path d="M32 32L37 32L32 46L27 32Z" fill="#2e3744"/><circle cx="32" cy="32" r="3" fill="${GOLD_LT}"/>`,
      pressure: `<circle cx="32" cy="32" r="25" fill="#661922" stroke="${GOLD}" stroke-width="2.4"/><path d="M13 28H35L45 19L51 25L39 40H18Z" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="2.4"/><rect x="15" y="42" width="34" height="9" rx="3" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.2"/><text x="32" y="34" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="11.5" fill="#fff">+10</text>`
    };
    return svgWrap(map[type] || map.peek, cls);
  }

  // ==================== 5. TAVERN KEEPER MASCOT (5 ILLUSTRATED POSES + ENTRANCE MASCOT FALLBACK) ====================
  const KEEPER_POSE_URL = {
    idle: '/images/tavern/keeper/focus.webp',
    focus: '/images/tavern/keeper/focus.webp',
    deal: '/images/tavern/keeper/deal.webp',
    smug: '/images/tavern/keeper/smug.webp',
    shock: '/images/tavern/keeper/shock.webp',
    cheer: '/images/tavern/keeper/cheer.webp'
  };
  let keeperSeq = 0;
  function renderKeeperMascot(mood = 'focus', cls = 'tv-keeper-mascot-svg') {
    keeperSeq = (keeperSeq + 1) % 10000;
    const poseKey = mood === 'idle' ? 'focus' : (KEEPER_POSE_URL[mood] ? mood : 'focus');
    const poseUrl = KEEPER_POSE_URL[poseKey];
    const fallbackSvg = window.PartyArt?.mascot
      ? window.PartyArt.mascot('all_in_tavern', `tvkp_${keeperSeq}`)
      : renderTavernKeeperFallback(cls);
    const badgeMap = {
      focus: `<span class="tv-kp-mood is-focus">专注</span>`,
      deal: `<span class="tv-kp-mood is-deal">发牌</span>`,
      smug: `<span class="tv-kp-mood is-smug">得意</span>`,
      shock: `<span class="tv-kp-mood is-shock">吃惊!</span>`,
      cheer: `<span class="tv-kp-mood is-cheer">喝彩!</span>`
    };
    return `
      <div class="tv-keeper-figure is-mood-${poseKey}" data-keeper-pose="${poseKey}">
        <img class="tv-keeper-sprite-img" src="${poseUrl}" alt="" draggable="false"
          onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.classList.remove('hidden');" />
        <span class="tv-keeper-sprite-fb hidden">${fallbackSvg}</span>
        ${badgeMap[poseKey] || ''}
      </div>
    `;
  }

  function renderTavernKeeperFallback(cls = 'tv-keeper-svg') {
    return svgWrap(`
      <path d="M16 112C18 82 32 72 52 72C72 72 86 82 88 112Z" fill="#78222a" stroke="${INK}" stroke-width="3"/>
      <path d="M32 76H72L76 112H28Z" fill="${CREAM}" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="52" cy="46" r="21" fill="#e38736" stroke="${INK}" stroke-width="3"/>
      <path d="M27 36C34 22 70 22 77 36L82 40H24Z" fill="#2d3a4b" stroke="${INK}" stroke-width="2.8"/>
      <circle cx="44" cy="46" r="2.6" fill="${INK}"/><circle cx="60" cy="46" r="2.6" fill="${INK}"/>
      <path d="M36 57C42 52 49 54 52 57C55 54 62 52 68 57C64 62 56 61 52 58C48 61 40 62 36 57Z" fill="#5c341a" stroke="${INK}" stroke-width="1.8"/>
    `, cls, '0 0 128 120');
  }

  // Keeper offering coin pouch (reuses entrance mascot + pouch!)
  function renderTavernKeeperSvg(cls = 'tv-keeper-svg') {
    return renderKeeperMascot('smug', cls);
  }

  // ==================== 6. PROPS, STAMPS & CRISP UI ICONS ====================
  function renderAleMugSvg(cls = 'tv-mug-svg') {
    return svgWrap(`
      <rect x="16" y="20" width="28" height="34" rx="4" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.6"/>
      <path d="M44 26H51C55 26 55 44 51 44H44" stroke="${WOOD}" stroke-width="4.5"/>
      <line x1="16" y1="30" x2="44" y2="30" stroke="${GOLD}" stroke-width="2.8"/>
      <line x1="16" y1="44" x2="44" y2="44" stroke="${GOLD}" stroke-width="2.8"/>
      <path d="M14 21C14 14 22 12 26 15C30 10 40 12 42 16C47 16 48 22 44 23H16Z" fill="#fff7e2" stroke="${INK}" stroke-width="2.2"/>
    `, cls);
  }

  function renderIouSvg(cls = 'tv-iou-svg') {
    return svgWrap(`
      <path d="M14 10H44L52 18V54H14Z" fill="#fce0dc" stroke="${CRIMSON}" stroke-width="2.8"/>
      <line x1="21" y1="24" x2="43" y2="24" stroke="${CRIMSON}" stroke-width="2.8"/>
      <line x1="21" y1="33" x2="43" y2="33" stroke="${CRIMSON}" stroke-width="2.4"/>
      <circle cx="38" cy="44" r="6" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.8"/>
    `, cls);
  }

  function renderBustCrossSvg(cls = 'tv-bust-cross-svg') {
    return svgWrap(`
      <circle cx="32" cy="32" r="26" fill="rgba(163,30,40,0.22)" stroke="${CRIMSON_LT}" stroke-width="4"/>
      <path d="M18 18L46 46M46 18L18 46" stroke="${CRIMSON_LT}" stroke-width="7"/>
      <path d="M18 18L46 46M46 18L18 46" stroke="#fff2d6" stroke-width="2" opacity="0.55"/>
    `, cls);
  }

  function renderUiIcon(name, cls = 'tv-ui-icon') {
    const map = {
      stop: `<rect x="14" y="14" width="36" height="36" rx="7" fill="currentColor"/>`,
      go: `<path d="M18 14L50 32L18 50Z" fill="currentColor"/>`,
      pouch: `<path d="M18 26H46L50 50C42 56 22 56 14 50Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.6"/><path d="M24 14H40L37 25H27Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.2"/>`,
      ghost: `<path d="M16 52V28A16 16 0 0 1 48 28V52L40 46L32 52L24 46Z" fill="#d8e3ed" stroke="${INK}" stroke-width="2.6"/><circle cx="26" cy="28" r="2.8" fill="${INK}"/><circle cx="38" cy="28" r="2.8" fill="${INK}"/>`,
      badge: `<circle cx="32" cy="26" r="14" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.6"/><path d="M24 38L20 56L32 49L44 56L40 38" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.4"/><path d="M32 18L35 24L41 25L36 29L37 35L32 32L27 35L28 29L23 25L29 24Z" fill="${GOLD}"/>`,
      crown: `<path d="M10 46L16 20L32 32L48 20L54 46Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.8"/><circle cx="16" cy="17" r="3.6" fill="${GOLD}"/><circle cx="32" cy="14" r="4.2" fill="${CRIMSON_LT}"/><circle cx="48" cy="17" r="3.6" fill="${GOLD}"/>`,
      flame: `<path d="M32 10C43 22 46 34 40 46C36 53 28 53 24 46C18 34 21 22 32 10Z" fill="#e87d2e" stroke="${INK}" stroke-width="2.4"/><path d="M32 25C36 31 36 39 32 44C28 39 28 31 32 25Z" fill="${GOLD_LT}"/>`,
      keypad: `<rect x="10" y="10" width="44" height="44" rx="8" fill="${CREAM}" stroke="${INK}" stroke-width="2.8"/><rect x="17" y="18" width="7" height="7" rx="1.5" fill="${WOOD}"/><rect x="28.5" y="18" width="7" height="7" rx="1.5" fill="${WOOD}"/><rect x="40" y="18" width="7" height="7" rx="1.5" fill="${WOOD}"/><rect x="17" y="29" width="7" height="7" rx="1.5" fill="${WOOD}"/><rect x="28.5" y="29" width="7" height="7" rx="1.5" fill="${WOOD}"/><rect x="40" y="29" width="7" height="7" rx="1.5" fill="${WOOD}"/><rect x="22" y="40" width="20" height="7" rx="2" fill="${GOLD}" stroke="${INK}" stroke-width="1.6"/>`,
      ladder: `<path d="M18 10V54M46 10V54M18 20H46M18 32H46M18 44H46" stroke="currentColor" stroke-width="4.4"/>`,
      rank: `<rect x="10" y="32" width="13" height="20" rx="2.5" fill="#d9c6a3" stroke="${INK}" stroke-width="2.4"/><rect x="25.5" y="18" width="13" height="34" rx="2.5" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.4"/><rect x="41" y="38" width="13" height="14" rx="2.5" fill="#cf9363" stroke="${INK}" stroke-width="2.4"/>`,
      check: `<circle cx="32" cy="32" r="24" fill="${EMERALD_LT}" stroke="${INK}" stroke-width="3"/><path d="M20 33L28 41L45 23" stroke="#fff8de" stroke-width="5.5"/>`,
      lock: `<rect x="16" y="28" width="32" height="24" rx="5" fill="${GOLD_LT}" stroke="${INK}" stroke-width="3"/><path d="M23 28V21A9 9 0 0 1 41 21V28" stroke="${INK}" stroke-width="4.2"/><circle cx="32" cy="40" r="3.4" fill="${INK}"/>`,
      info: `<circle cx="32" cy="32" r="21" stroke="currentColor" stroke-width="3.6"/><line x1="32" y1="28" x2="32" y2="44" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="20" r="2.6" fill="currentColor"/>`
    };
    return svgWrap(map[name] || map.info, cls);
  }

  window.AllInTavernArt = {
    TRICK_META,
    FATE_VISUAL_META,
    renderPlayingCard,
    renderCardBack,
    renderDenomChip,
    renderChipIcon,
    renderBetStack,
    renderFateIcon,
    renderFateThumb,
    renderFateCardHtml,
    renderTrickIcon,
    renderKeeperMascot,
    renderTavernKeeperSvg,
    renderAleMugSvg,
    renderIouSvg,
    renderBustCrossSvg,
    renderUiIcon
  };
})();
