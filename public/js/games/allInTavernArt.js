// Original Castle Cellar Tavern SVG Art for 《全押酒馆》
// 100% original vector cards, virtual chips, fate emblems, trick icons, tavern keeper & UI props.
// Zero emojis, zero casino trademarks, zero external images.
(() => {
  'use strict';

  const INK = '#241812';
  const GOLD = '#d9a441';
  const GOLD_LT = '#f6d885';
  const CRIMSON = '#a3262e';
  const CRIMSON_LT = '#d4484d';
  const EMERALD = '#1e5c3e';
  const PARCHMENT = '#f2e4c4';
  const WOOD = '#6e4324';
  const WOOD_LT = '#a66b3c';
  const SLATE = '#2e3744';

  const svgWrap = (inner, cls = '', vb = '0 0 64 64') =>
    `<svg class="${cls}" viewBox="${vb}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  // Original tavern playing card (value 1..10, color "red" | "black")
  // Red uses a wax-crimson lantern/flame crest; Black uses a wrought-iron goblet/crown crest.
  function renderPlayingCard(card, cls = 'tv-card-svg') {
    const val = card?.value ?? '?';
    const isRed = card?.color === 'red';
    const main = isRed ? CRIMSON : '#232830';
    const accent = isRed ? '#e0635a' : '#5e6b7c';
    const emblem = isRed
      ? `<path d="M32 22C41 31 44 40 40 49C37 54 27 54 24 49C20 40 23 31 32 22Z" fill="${main}" stroke="${INK}" stroke-width="2"/><path d="M32 32C36 37 36 43 32 46C28 43 28 37 32 32Z" fill="${GOLD_LT}"/>`
      : `<path d="M21 25H43L39 39C38 43 35 45 32 45C29 45 26 43 25 39Z" fill="${main}" stroke="${INK}" stroke-width="2"/><line x1="32" y1="45" x2="32" y2="54" stroke="${INK}" stroke-width="3"/><line x1="23" y1="54" x2="41" y2="54" stroke="${INK}" stroke-width="3"/><path d="M25 29H39" stroke="${GOLD}" stroke-width="2"/>`;

    return svgWrap(`
      <rect x="4" y="3" width="56" height="82" rx="7" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2.6"/>
      <rect x="8.5" y="7.5" width="47" height="73" rx="4" fill="#fbf3df" stroke="${accent}" stroke-width="1.3" opacity="0.8"/>
      <text x="14" y="22" font-family="Georgia,serif" font-weight="900" font-size="14" fill="${main}">${val}</text>
      <text x="50" y="77" text-anchor="end" font-family="Georgia,serif" font-weight="900" font-size="14" fill="${main}">${val}</text>
      ${emblem}
      <circle cx="32" cy="70" r="10" fill="none" stroke="${accent}" stroke-width="1" opacity="0.35"/>
      <text x="32" y="69" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="15" fill="${main}" opacity="0.16">${val}</text>
    `, cls, '0 0 64 88');
  }

  function renderCardBack(cls = 'tv-card-svg') {
    return svgWrap(`
      <rect x="4" y="3" width="56" height="82" rx="7" fill="#4f1c22" stroke="${INK}" stroke-width="2.6"/>
      <rect x="9" y="8" width="46" height="72" rx="4" fill="#6b232c" stroke="${GOLD}" stroke-width="1.8"/>
      <rect x="13" y="12" width="38" height="64" rx="2.5" fill="none" stroke="${GOLD_LT}" stroke-width="1" stroke-dasharray="3 2" opacity="0.7"/>
      <path d="M32 28L41 44L32 60L23 44Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="44" r="5" fill="#4f1c22" stroke="${GOLD_LT}" stroke-width="1.5"/>
    `, cls, '0 0 64 88');
  }

  // Stacked virtual clay/brass tavern chips
  function renderChipIcon(color = 'gold', cls = 'tv-chip-svg') {
    const palette = {
      gold: { rim: '#c78a22', core: '#f3cb68', dash: '#fff5d1' },
      crimson: { rim: '#871d26', core: '#cc3b47', dash: '#fde0df' },
      emerald: { rim: '#1c5e3f', core: '#2e8c5e', dash: '#d6f7e5' },
      slate: { rim: '#2e3845', core: '#546478', dash: '#e2ebf5' }
    }[color] || { rim: '#c78a22', core: '#f3cb68', dash: '#fff5d1' };

    return svgWrap(`
      <ellipse cx="32" cy="42" rx="22" ry="12" fill="${palette.rim}" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="32" cy="34" rx="22" ry="12" fill="${palette.core}" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="32" cy="26" rx="22" ry="12" fill="${palette.rim}" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="32" cy="22" rx="22" ry="12" fill="${palette.core}" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="32" cy="22" rx="14" ry="7" fill="none" stroke="${palette.dash}" stroke-width="2.2" stroke-dasharray="5 4"/>
      <circle cx="32" cy="22" r="4" fill="${palette.dash}"/>
    `, cls);
  }

  // 6 Original Fate Event Icons
  function renderFateIcon(eventId, cls = 'tv-fate-svg') {
    const map = {
      double: `<circle cx="24" cy="34" r="14" fill="${GOLD}" stroke="${INK}" stroke-width="2.4"/><circle cx="40" cy="30" r="14" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.4"/><text x="40" y="36" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="15" fill="${INK}">x2</text>`,
      insurance: `<path d="M32 9L50 17V33C50 45 42 52 32 56C22 52 14 45 14 33V17Z" fill="#2c5e4b" stroke="${GOLD}" stroke-width="2.6"/><path d="M32 14L45 20V32C45 41 39 47 32 51C25 47 19 41 19 32V20Z" fill="#3f8268"/><path d="M25 32L30 37L40 25" stroke="${GOLD_LT}" stroke-width="3.6"/>`,
      red: `<path d="M32 10C44 22 48 34 42 46C38 54 26 54 22 46C16 34 20 22 32 10Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.4"/><path d="M32 22C38 30 38 39 32 45C26 39 26 30 32 22Z" fill="${GOLD_LT}"/><text x="32" y="40" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="13" fill="${CRIMSON}">+5</text>`,
      credit: `<path d="M18 26H46L50 50C44 55 20 55 14 50Z" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.4"/><path d="M24 14H40L37 24H27Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/><circle cx="32" cy="39" r="9" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2"/><path d="M28 39H36M32 35V43" stroke="${EMERALD}" stroke-width="2.6"/>`,
      calm: `<path d="M14 48H50L46 28C40 20 24 20 18 28Z" fill="#473c38" stroke="${INK}" stroke-width="2.4"/><path d="M24 48C23 39 28 34 32 28C36 34 41 39 40 48Z" fill="#e07b32" stroke="${INK}" stroke-width="1.8"/><path d="M28 48C28 42 30 38 32 35C34 38 36 42 36 48Z" fill="${GOLD_LT}"/>`,
      comeback: `<path d="M14 46L26 32L34 38L48 16" stroke="${GOLD}" stroke-width="4.5"/><path d="M40 16H50V26" stroke="${GOLD}" stroke-width="4.2"/><circle cx="26" cy="32" r="4" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="2"/><circle cx="48" cy="16" r="4.5" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2"/>`
    };
    return svgWrap(map[eventId] || map.calm, cls);
  }

  // 5 Original Trick Card Icons + Copy
  const TRICK_META = {
    peek: { name: '偷看', short: '私看下张牌点数', color: '#3b5c78' },
    swap: { name: '换牌', short: '匿名重换下张牌', color: '#6b3e75' },
    insurance: { name: '保险', short: '爆掉只输一半注', color: '#28694e' },
    follow: { name: '跟风', short: '复制最高收益点数', color: '#9c6b1f' },
    pressure: { name: '逼宫', short: '令一名在场者+10注', color: '#962732' }
  };

  function renderTrickIcon(type, cls = 'tv-trick-svg') {
    const map = {
      peek: `<path d="M10 32C17 19 47 19 54 32C47 45 17 45 10 32Z" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2.4"/><circle cx="32" cy="32" r="8.5" fill="#326387" stroke="${INK}" stroke-width="2.2"/><circle cx="32" cy="32" r="3.5" fill="${INK}"/><circle cx="35" cy="29" r="1.8" fill="#fff"/>`,
      swap: `<rect x="11" y="18" width="22" height="30" rx="3" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2.2"/><rect x="31" y="14" width="22" height="30" rx="3" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.2"/><path d="M22 12C28 7 38 7 44 12M42 52C36 57 26 57 20 52" stroke="${GOLD}" stroke-width="3"/><path d="M40 8L45 12L40 15M24 49L19 52L24 56" stroke="${GOLD}" stroke-width="2.5"/>`,
      insurance: `<path d="M32 10L48 18V33C48 44 41 51 32 55C23 51 16 44 16 33V18Z" fill="#2d7557" stroke="${GOLD}" stroke-width="2.4"/><path d="M25 32L30 37L40 25" stroke="${GOLD_LT}" stroke-width="3.6"/>`,
      follow: `<circle cx="32" cy="32" r="19" fill="${PARCHMENT}" stroke="${GOLD}" stroke-width="3.2"/><path d="M32 17L38 32L32 47L26 32Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.8"/><path d="M32 32L38 32L32 47L26 32Z" fill="${SLATE}"/><circle cx="32" cy="32" r="3" fill="${GOLD_LT}"/>`,
      pressure: `<path d="M12 28H36L46 20L52 26L40 40H18Z" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="2.3"/><rect x="14" y="42" width="36" height="9" rx="3" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/><text x="32" y="33" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="12" fill="#fff">+10</text>`
    };
    return svgWrap(map[type] || map.peek, cls);
  }

  // Tavern Keeper handing over a coin pouch (used in Borrow overlay!)
  function renderTavernKeeperSvg(cls = 'tv-keeper-svg') {
    return svgWrap(`
      <!-- Tavern keeper silhouette + apron + mustache -->
      <path d="M16 112C18 82 32 72 52 72C72 72 86 82 88 112Z" fill="#4a291a" stroke="${INK}" stroke-width="3"/>
      <path d="M32 76H72L76 112H28Z" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="52" cy="46" r="21" fill="#f0cba4" stroke="${INK}" stroke-width="3"/>
      <!-- Flat tavern cap -->
      <path d="M27 36C34 22 70 22 77 36L82 40H24Z" fill="#2c3340" stroke="${INK}" stroke-width="2.8"/>
      <!-- Eyes & handlebar mustache -->
      <circle cx="44" cy="46" r="2.6" fill="${INK}"/>
      <circle cx="60" cy="46" r="2.6" fill="${INK}"/>
      <path d="M36 57C42 52 49 54 52 57C55 54 62 52 68 57C64 62 56 61 52 58C48 61 40 62 36 57Z" fill="#5e3a20" stroke="${INK}" stroke-width="1.8"/>
      <!-- Extended hand offering a heavy gold coin pouch -->
      <path d="M76 80L98 72" stroke="#4a291a" stroke-width="10"/>
      <path d="M90 66H110L116 96C110 104 90 104 84 96Z" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.8"/>
      <path d="M93 58H107L104 66H96Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="100" cy="83" r="10" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.2"/>
      <text x="100" y="87" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="11" fill="${INK}">+50</text>
    `, cls, '0 0 128 120');
  }

  // Foaming tavern ale mug prop
  function renderAleMugSvg(cls = 'tv-mug-svg') {
    return svgWrap(`
      <rect x="16" y="20" width="28" height="34" rx="4" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.4"/>
      <path d="M44 26H51C55 26 55 44 51 44H44" stroke="${WOOD}" stroke-width="4.5"/>
      <line x1="16" y1="30" x2="44" y2="30" stroke="${GOLD}" stroke-width="2.8"/>
      <line x1="16" y1="44" x2="44" y2="44" stroke="${GOLD}" stroke-width="2.8"/>
      <path d="M14 21C14 14 22 12 26 15C30 10 40 12 42 16C47 16 48 22 44 23H16Z" fill="#fff7e2" stroke="${INK}" stroke-width="2"/>
    `, cls);
  }

  // Red Debt IOU tag icon
  function renderIouSvg(cls = 'tv-iou-svg') {
    return svgWrap(`
      <path d="M14 10H44L52 18V54H14Z" fill="#f7d6d4" stroke="${CRIMSON}" stroke-width="2.6"/>
      <line x1="21" y1="24" x2="43" y2="24" stroke="${CRIMSON}" stroke-width="2.6"/>
      <line x1="21" y1="33" x2="43" y2="33" stroke="${CRIMSON}" stroke-width="2.2"/>
      <circle cx="38" cy="44" r="6" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.6"/>
    `, cls);
  }

  // Crisp UI icons (zero emojis)
  function renderUiIcon(name, cls = 'tv-ui-icon') {
    const map = {
      stop: `<rect x="14" y="14" width="36" height="36" rx="6" fill="currentColor"/>`,
      go: `<path d="M18 14L50 32L18 50Z" fill="currentColor"/>`,
      pouch: `<path d="M18 26H46L50 50C42 56 22 56 14 50Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.4"/><path d="M24 14H40L37 25H27Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.2"/>`,
      ghost: `<path d="M16 52V28A16 16 0 0 1 48 28V52L40 46L32 52L24 46Z" fill="#d8e3ed" stroke="${INK}" stroke-width="2.4"/><circle cx="26" cy="28" r="2.8" fill="${INK}"/><circle cx="38" cy="28" r="2.8" fill="${INK}"/>`,
      badge: `<circle cx="32" cy="26" r="14" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.4"/><path d="M24 38L20 56L32 49L44 56L40 38" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.2"/><path d="M32 18L35 24L41 25L36 29L37 35L32 32L27 35L28 29L23 25L29 24Z" fill="${GOLD}"/>`,
      crown: `<path d="M10 46L16 20L32 32L48 20L54 46Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.6"/><circle cx="16" cy="17" r="3.5" fill="${GOLD}"/><circle cx="32" cy="14" r="4" fill="${CRIMSON_LT}"/><circle cx="48" cy="17" r="3.5" fill="${GOLD}"/>`,
      flame: `<path d="M32 10C43 22 46 34 40 46C36 53 28 53 24 46C18 34 21 22 32 10Z" fill="#e87d2e" stroke="${INK}" stroke-width="2.2"/><path d="M32 25C36 31 36 39 32 44C28 39 28 31 32 25Z" fill="${GOLD_LT}"/>`,
      info: `<circle cx="32" cy="32" r="21" stroke="currentColor" stroke-width="3.6"/><line x1="32" y1="28" x2="32" y2="44" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="20" r="2.5" fill="currentColor"/>`
    };
    return svgWrap(map[name] || map.info, cls);
  }

  window.AllInTavernArt = {
    TRICK_META,
    renderPlayingCard,
    renderCardBack,
    renderChipIcon,
    renderFateIcon,
    renderTrickIcon,
    renderTavernKeeperSvg,
    renderAleMugSvg,
    renderIouSvg,
    renderUiIcon
  };
})();
