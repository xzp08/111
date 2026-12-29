// Original Guofeng (宣纸 / 水墨 / 朱砂 / 青玉) SVG Artwork for 《三国风云》
// 100% original vector illustrations for 12 generals, 25 cards, jade HP orbs, imperial role seals, suits & UI emblems.
// Zero external images, zero commercial card art, zero emoji icons.
(() => {
  'use strict';

  const INK = '#211c17';
  const INK_SOFT = '#4a4238';
  const PAPER = '#f4ebd9';
  const PAPER_DK = '#e3d3b3';
  const CINNABAR = '#b52828';
  const CINNABAR_DK = '#7d1818';
  const GOLD = '#be8c32';
  const GOLD_LT = '#e8c474';
  const JADE = '#2f8262';
  const JADE_LT = '#7bc6a4';
  const INDIGO = '#2f4c6e';
  const INDIGO_LT = '#7b9ec2';
  const PLUM = '#5e3454';
  const BRONZE = '#78512c';
  const STEEL = '#8c99a6';

  const svgWrap = (inner, cls = '', vb = '0 0 80 80') =>
    `<svg class="${cls}" viewBox="${vb}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  // Faction metadata (purely aesthetic calligraphy stamp for each general)
  const GENERAL_STYLE = {
    liubei: { faction: '蜀', tone: '#2f6e52', wash: '#dce8df', accent: '#c99335' },
    guanyu: { faction: '蜀', tone: '#225941', wash: '#d9e6dc', accent: '#b52828' },
    zhangfei: { faction: '蜀', tone: '#2c3038', wash: '#dfd9cc', accent: '#a83328' },
    zhugeliang: { faction: '蜀', tone: '#325a63', wash: '#dee8e6', accent: '#be8c32' },
    zhaoyun: { faction: '蜀', tone: '#3c5873', wash: '#e4eaf0', accent: '#9bb4c9' },
    caocao: { faction: '魏', tone: '#2e4163', wash: '#dce2ec', accent: '#be8c32' },
    simayi: { faction: '魏', tone: '#3b3352', wash: '#e2dfeb', accent: '#7c5e94' },
    xiahoudun: { faction: '魏', tone: '#2d3b4d', wash: '#dce0e6', accent: '#a62e2e' },
    sunquan: { faction: '吴', tone: '#8a2b2b', wash: '#eeded5', accent: '#c99335' },
    zhouyu: { faction: '吴', tone: '#9e3226', wash: '#f2e0d4', accent: '#d6782a' },
    lvbu: { faction: '群', tone: '#6b2229', wash: '#ebd8d4', accent: '#d49a35' },
    diaochan: { faction: '群', tone: '#7d3a58', wash: '#efe0e5', accent: '#c98842' }
  };

  // ==================== 12 ORIGINAL GUOFENG GENERAL PORTRAITS ====================
  const GENERAL_PORTRAITS = {
    liubei: () => `
      <path d="M8 74Q24 58 46 66T92 60V108H8Z" fill="#c7d8cc" opacity="0.6"/>
      <path d="M18 106C21 82 32 72 50 72C68 72 79 82 82 106Z" fill="#2e6b50" stroke="${INK}" stroke-width="2.4"/>
      <path d="M36 72L50 96L64 72" fill="#e6cfa0" stroke="${INK}" stroke-width="2"/>
      <path d="M44 74L56 96" stroke="${GOLD}" stroke-width="2.4"/>
      <ellipse cx="50" cy="48" rx="15" ry="18" fill="#f3dfc4" stroke="${INK}" stroke-width="2.2"/>
      <path d="M34 40C35 28 43 22 50 22C57 22 65 28 66 40C59 35 41 35 34 40Z" fill="#23201c" stroke="${INK}" stroke-width="2"/>
      <path d="M40 24L45 14H55L60 24Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
      <circle cx="50" cy="19" r="2.2" fill="${CINNABAR}"/>
      <path d="M41 46Q44 44 47 46M53 46Q56 44 59 46" stroke="${INK}" stroke-width="2"/>
      <path d="M43 57Q50 61 57 57" stroke="${INK_SOFT}" stroke-width="1.8"/>
      <path d="M42 62Q50 68 58 62" stroke="#3a332b" stroke-width="1.6"/>
      <path d="M74 26L86 68M78 24L89 65" stroke="${STEEL}" stroke-width="2.4"/>
      <path d="M72 32H83" stroke="${GOLD}" stroke-width="3"/>
    `,
    guanyu: () => `
      <path d="M8 76Q36 58 64 68T92 64V108H8Z" fill="#bed2c3" opacity="0.65"/>
      <path d="M16 106C18 80 30 70 50 70C70 70 82 80 84 106Z" fill="#1e5c3e" stroke="${INK}" stroke-width="2.5"/>
      <path d="M34 71L50 93L66 71" fill="${CINNABAR}" stroke="${INK}" stroke-width="2"/>
      <path d="M78 14C87 24 88 40 77 50L75 104" stroke="${STEEL}" stroke-width="3.2"/>
      <path d="M78 14C87 24 88 40 77 50" fill="#a8b8c4" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="48" cy="46" rx="15" ry="18" fill="#dba082" stroke="${INK}" stroke-width="2.2"/>
      <path d="M32 39C33 27 40 20 48 20C56 20 63 27 64 39Z" fill="#1e5c3e" stroke="${INK}" stroke-width="2.2"/>
      <path d="M32 38H64" stroke="${GOLD}" stroke-width="3.2"/>
      <path d="M38 45L45 47M58 45L51 47" stroke="${INK}" stroke-width="2.4"/>
      <path d="M37 56C38 74 43 88 48 92C53 88 58 74 59 56C53 60 43 60 37 56Z" fill="#1f1b18" stroke="${INK}" stroke-width="2"/>
      <path d="M44 62V84M52 62V84" stroke="#453e37" stroke-width="1.4"/>
    `,
    zhangfei: () => `
      <path d="M10 72Q32 54 58 68T92 58V108H10Z" fill="#cfc7b6" opacity="0.7"/>
      <path d="M14 106C16 78 28 68 50 68C72 68 84 78 86 106Z" fill="#2c2b2e" stroke="${INK}" stroke-width="2.6"/>
      <path d="M24 78H76M32 88H68" stroke="${GOLD}" stroke-width="2.6"/>
      <path d="M82 14Q76 26 84 36Q76 48 82 58V106" stroke="${INK}" stroke-width="3.2"/>
      <path d="M82 14L86 24L79 34" stroke="${CINNABAR}" stroke-width="2.6"/>
      <ellipse cx="48" cy="46" rx="16" ry="17" fill="#c99e7c" stroke="${INK}" stroke-width="2.4"/>
      <path d="M31 38C32 24 41 18 48 18C55 18 64 24 65 38Z" fill="#1e1c1a" stroke="${INK}" stroke-width="2.2"/>
      <path d="M40 20L48 12L56 20" fill="${CINNABAR}" stroke="${INK}" stroke-width="2"/>
      <circle cx="42" cy="46" r="2.8" fill="${INK}"/><circle cx="54" cy="46" r="2.8" fill="${INK}"/>
      <path d="M37 41L45 43M59 41L51 43" stroke="${INK}" stroke-width="2.6"/>
      <path d="M31 52L36 68L43 64L48 74L53 64L60 68L65 52C57 58 39 58 31 52Z" fill="#1b1816" stroke="${INK}" stroke-width="2"/>
    `,
    zhugeliang: () => `
      <circle cx="76" cy="24" r="11" fill="#f7eed7" stroke="${GOLD}" stroke-width="1.6"/>
      <path d="M10 78Q38 62 66 74T92 66V108H10Z" fill="#cad9d5" opacity="0.65"/>
      <path d="M18 106C21 80 32 70 50 70C68 70 79 80 82 106Z" fill="#e8e2d2" stroke="${INK}" stroke-width="2.3"/>
      <path d="M34 71L50 97L66 71" fill="#325a63" stroke="${INK}" stroke-width="2"/>
      <ellipse cx="48" cy="47" rx="14" ry="17" fill="#f5e3ca" stroke="${INK}" stroke-width="2.1"/>
      <path d="M34 38L36 20H60L62 38C55 34 41 34 34 38Z" fill="#2c3a42" stroke="${INK}" stroke-width="2.2"/>
      <path d="M36 28H60" stroke="${GOLD}" stroke-width="2.2"/>
      <path d="M40 46Q43 44 46 46M51 46Q54 44 57 46" stroke="${INK}" stroke-width="1.9"/>
      <path d="M44 58L48 68L52 58" stroke="#36302a" stroke-width="2"/>
      <path d="M62 72C68 54 84 52 88 64C84 78 68 82 62 72Z" fill="#fbf7ee" stroke="${INK}" stroke-width="2"/>
      <path d="M64 71L85 62M68 74L84 68M72 77L81 74" stroke="${INK_SOFT}" stroke-width="1.4"/>
      <line x1="62" y1="72" x2="54" y2="88" stroke="${BRONZE}" stroke-width="3"/>
    `,
    zhaoyun: () => `
      <path d="M8 74Q34 58 62 68T92 62V108H8Z" fill="#d0dae3" opacity="0.7"/>
      <path d="M18 106C20 80 31 70 50 70C69 70 80 80 82 106Z" fill="#dce4eb" stroke="${INK}" stroke-width="2.4"/>
      <path d="M26 78L50 92L74 78" fill="#46688a" stroke="${INK}" stroke-width="2"/>
      <line x1="80" y1="12" x2="72" y2="106" stroke="${BRONZE}" stroke-width="3.2"/>
      <path d="M80 10L86 26L74 26Z" fill="#e6eff7" stroke="${INK}" stroke-width="2"/>
      <path d="M78 27Q68 32 72 40Q80 34 86 42" stroke="${CINNABAR}" stroke-width="2.4"/>
      <ellipse cx="48" cy="46" rx="14" ry="17" fill="#f5e2c9" stroke="${INK}" stroke-width="2.2"/>
      <path d="M33 40C34 26 41 20 48 20C55 20 62 26 63 40C56 35 40 35 33 40Z" fill="#b4c3d1" stroke="${INK}" stroke-width="2.2"/>
      <path d="M48 20V11L55 17" stroke="${CINNABAR}" stroke-width="2.6"/>
      <path d="M40 45L46 46M56 45L50 46" stroke="${INK}" stroke-width="2.2"/>
      <path d="M44 56Q48 58 52 56" stroke="${INK_SOFT}" stroke-width="1.8"/>
    `,
    caocao: () => `
      <path d="M8 76Q32 62 56 72T92 64V108H8Z" fill="#c6d0df" opacity="0.65"/>
      <path d="M16 106C18 79 30 69 50 69C70 69 82 79 84 106Z" fill="#2a3c5c" stroke="${INK}" stroke-width="2.5"/>
      <path d="M33 70L50 96L67 70" fill="#8f2428" stroke="${INK}" stroke-width="2"/>
      <path d="M38 72L50 90L62 72" stroke="${GOLD}" stroke-width="2.2"/>
      <ellipse cx="50" cy="47" rx="15" ry="17" fill="#f0d7b8" stroke="${INK}" stroke-width="2.2"/>
      <path d="M33 37C35 26 42 21 50 21C58 21 65 26 67 37Z" fill="#212733" stroke="${INK}" stroke-width="2.2"/>
      <rect x="34" y="16" width="32" height="6" rx="1" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
      <path d="M40 22V28M50 22V29M60 22V28" stroke="${GOLD_LT}" stroke-width="1.8"/>
      <path d="M40 45L47 47M60 45L53 47" stroke="${INK}" stroke-width="2.3"/>
      <path d="M41 58C45 64 55 64 59 58" stroke="#29231d" stroke-width="2.4"/>
      <path d="M46 61L50 69L54 61" fill="#29231d"/>
    `,
    simayi: () => `
      <path d="M8 74Q36 58 64 72T92 60V108H8Z" fill="#cfc9db" opacity="0.65"/>
      <path d="M17 106C19 80 31 70 50 70C69 70 81 80 83 106Z" fill="#342d47" stroke="${INK}" stroke-width="2.4"/>
      <path d="M35 71L50 95L65 71" fill="#1e1a29" stroke="${INK}" stroke-width="2"/>
      <path d="M24 84L38 92M76 84L62 92" stroke="${GOLD}" stroke-width="1.8"/>
      <ellipse cx="50" cy="47" rx="14" ry="17" fill="#ecd7be" stroke="${INK}" stroke-width="2.2"/>
      <path d="M34 38L39 18L50 23L61 18L66 38C58 34 42 34 34 38Z" fill="#231e30" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="50" cy="29" r="3" fill="${GOLD}" stroke="${INK}" stroke-width="1.5"/>
      <path d="M40 46L47 47M60 46L53 47" stroke="${INK}" stroke-width="2.2"/>
      <path d="M44 56Q50 54 56 56" stroke="${INK_SOFT}" stroke-width="1.8"/>
      <path d="M45 61L50 68L55 61" stroke="#302b33" stroke-width="2"/>
      <circle cx="22" cy="24" r="2.2" fill="${GOLD}"/><circle cx="78" cy="20" r="2.2" fill="${GOLD}"/><circle cx="72" cy="34" r="1.8" fill="${PLUM}"/>
    `,
    xiahoudun: () => `
      <path d="M8 76Q34 56 64 70T92 60V108H8Z" fill="#c7cdd6" opacity="0.65"/>
      <path d="M15 106C17 79 29 69 50 69C71 69 83 79 85 106Z" fill="#2c3a4c" stroke="${INK}" stroke-width="2.5"/>
      <path d="M22 80L48 92L78 80" stroke="${STEEL}" stroke-width="3"/>
      <ellipse cx="50" cy="47" rx="15" ry="17" fill="#e8cba8" stroke="${INK}" stroke-width="2.3"/>
      <path d="M33 38C35 23 42 19 50 19C58 19 65 23 67 38Z" fill="#222830" stroke="${INK}" stroke-width="2.2"/>
      <path d="M35 34L65 50" stroke="#1c1917" stroke-width="3"/>
      <ellipse cx="43" cy="45" rx="4.8" ry="4" fill="#1c1917" stroke="${GOLD}" stroke-width="1.5"/>
      <path d="M53 45L60 46" stroke="${INK}" stroke-width="2.4"/>
      <path d="M41 58Q50 63 59 58" stroke="#2b241d" stroke-width="2.4"/>
      <path d="M77 18L84 30L74 34Z" fill="${CINNABAR}" stroke="${INK}" stroke-width="1.8"/>
      <line x1="79" y1="30" x2="77" y2="104" stroke="${INK}" stroke-width="3"/>
    `,
    sunquan: () => `
      <path d="M8 76Q36 60 66 72T92 64V108H8Z" fill="#e5cbc0" opacity="0.65"/>
      <path d="M17 106C19 79 31 69 50 69C69 69 81 79 83 106Z" fill="#8f2929" stroke="${INK}" stroke-width="2.5"/>
      <path d="M34 70L50 96L66 70" fill="#e8cf99" stroke="${INK}" stroke-width="2"/>
      <path d="M24 88Q50 96 76 88" stroke="${GOLD}" stroke-width="2.4"/>
      <ellipse cx="50" cy="47" rx="15" ry="17" fill="#f2d9bc" stroke="${INK}" stroke-width="2.2"/>
      <path d="M34 38C35 24 43 19 50 19C57 19 65 24 66 38Z" fill="#241e1b" stroke="${INK}" stroke-width="2"/>
      <path d="M41 21L46 12H54L59 21Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
      <circle cx="43" cy="46" r="2.3" fill="${JADE}"/><circle cx="57" cy="46" r="2.3" fill="${JADE}"/>
      <path d="M41 58C45 65 55 65 59 58" stroke="#59283b" stroke-width="2.6"/>
      <rect x="70" y="72" width="14" height="14" rx="2" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2"/>
      <path d="M74 79H80M77 76V82" stroke="${CINNABAR}" stroke-width="1.8"/>
    `,
    zhouyu: () => `
      <path d="M10 74Q34 56 64 70T92 62V108H10Z" fill="#ecd0c0" opacity="0.65"/>
      <path d="M18 106C20 80 31 70 50 70C69 70 80 80 82 106Z" fill="#f3ebd8" stroke="${INK}" stroke-width="2.4"/>
      <path d="M32 71L50 95L68 71" fill="#a83024" stroke="${INK}" stroke-width="2"/>
      <path d="M20 86L34 78M80 86L66 78" stroke="${GOLD}" stroke-width="2.6"/>
      <ellipse cx="48" cy="47" rx="14" ry="17" fill="#f6e3cb" stroke="${INK}" stroke-width="2.1"/>
      <path d="M34 39C35 26 42 20 48 20C54 20 61 26 62 39C55 34 41 34 34 39Z" fill="#241d19" stroke="${INK}" stroke-width="2"/>
      <path d="M43 21L48 11L53 21Z" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/>
      <path d="M40 46Q43 44 46 46M51 46Q54 44 57 46" stroke="${INK}" stroke-width="2"/>
      <path d="M44 56Q48 59 52 56" stroke="${CINNABAR}" stroke-width="1.8"/>
      <path d="M76 42C82 32 88 38 84 48C88 45 90 54 80 58C72 56 71 48 76 42Z" fill="#d96828" stroke="${INK}" stroke-width="1.8"/>
    `,
    lvbu: () => `
      <path d="M8 76Q36 58 64 70T92 60V108H8Z" fill="#e2c8c4" opacity="0.65"/>
      <path d="M15 106C17 78 29 68 50 68C71 68 83 78 85 106Z" fill="#6e2028" stroke="${INK}" stroke-width="2.5"/>
      <path d="M28 74L50 94L72 74" fill="#322c2a" stroke="${GOLD}" stroke-width="2.4"/>
      <path d="M40 20C28 6 14 8 10 22M60 20C72 6 86 8 90 22" stroke="${CINNABAR}" stroke-width="3.2"/>
      <path d="M40 20C28 6 14 8 10 22M60 20C72 6 86 8 90 22" stroke="${GOLD_LT}" stroke-width="1.2" stroke-dasharray="4 4"/>
      <ellipse cx="50" cy="47" rx="15" ry="17" fill="#efcfae" stroke="${INK}" stroke-width="2.3"/>
      <path d="M35 37L40 19H60L65 37Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/>
      <path d="M40 45L47 47M60 45L53 47" stroke="${INK}" stroke-width="2.5"/>
      <path d="M44 57H56" stroke="${INK}" stroke-width="2"/>
      <line x1="84" y1="16" x2="80" y2="106" stroke="${INK}" stroke-width="3"/>
      <path d="M76 24C84 20 92 26 88 38C82 32 78 30 76 24Z" fill="${STEEL}" stroke="${INK}" stroke-width="1.8"/>
    `,
    diaochan: () => `
      <circle cx="24" cy="24" r="10" fill="#fbf2db" stroke="${GOLD}" stroke-width="1.6"/>
      <path d="M8 78Q36 62 66 74T92 66V108H8Z" fill="#e6d2d8" opacity="0.65"/>
      <path d="M18 106C22 82 33 72 50 72C67 72 78 82 82 106Z" fill="#9c4266" stroke="${INK}" stroke-width="2.2"/>
      <path d="M36 73L50 96L64 73" fill="#f7e8e2" stroke="${INK}" stroke-width="1.8"/>
      <path d="M14 96Q28 74 36 86M86 96Q72 74 64 86" stroke="#e89cb0" stroke-width="3.6"/>
      <ellipse cx="50" cy="48" rx="13.5" ry="16.5" fill="#fae8d6" stroke="${INK}" stroke-width="2"/>
      <path d="M34 44C34 26 42 19 50 19C58 19 66 26 66 44C60 34 40 34 34 44Z" fill="#231c20" stroke="${INK}" stroke-width="2"/>
      <circle cx="50" cy="17" r="5" fill="#231c20" stroke="${INK}" stroke-width="1.8"/>
      <path d="M43 19L57 19M46 15L54 15" stroke="${GOLD}" stroke-width="2.2"/>
      <path d="M62 24L72 18" stroke="${GOLD}" stroke-width="2"/><circle cx="73" cy="18" r="2.2" fill="${CINNABAR}"/>
      <path d="M41 47Q44 45 47 47M53 47Q56 45 59 47" stroke="${INK}" stroke-width="1.8"/>
      <path d="M46 56Q50 59 54 56" stroke="${CINNABAR}" stroke-width="2"/>
    `
  };

  function renderGeneralPortrait(generalId, cls = 'tk-portrait-svg') {
    const style = GENERAL_STYLE[generalId] || { faction: '策', tone: '#4a4238', wash: '#e6dbc4', accent: GOLD };
    const draw = GENERAL_PORTRAITS[generalId];
    if (!draw) {
      return svgWrap(`
        <rect x="2" y="2" width="96" height="104" rx="6" fill="${PAPER_DK}" stroke="${INK_SOFT}" stroke-width="2"/>
        <circle cx="50" cy="44" r="16" fill="#d4c4a6" stroke="${INK_SOFT}" stroke-width="2"/>
        <path d="M24 96C28 74 38 66 50 66C62 66 72 74 76 96Z" fill="#cbb998" stroke="${INK_SOFT}" stroke-width="2"/>
        <text x="50" y="52" text-anchor="middle" font-family="Noto Serif SC,serif" font-size="22" font-weight="900" fill="${INK_SOFT}">?</text>
      `, cls, '0 0 100 108');
    }
    return svgWrap(`
      <rect x="1" y="1" width="98" height="106" rx="5" fill="${style.wash}"/>
      ${draw()}
      <rect x="4" y="4" width="20" height="22" rx="3" fill="${style.tone}" stroke="${GOLD_LT}" stroke-width="1.2"/>
      <text x="14" y="19" text-anchor="middle" font-family="Noto Serif SC,serif" font-size="13" font-weight="900" fill="#fbf3df">${style.faction}</text>
      <rect x="1.5" y="1.5" width="97" height="105" rx="5" stroke="${INK}" stroke-width="2"/>
    `, cls, '0 0 100 108');
  }

  // ==================== 25 ORIGINAL GUOFENG CARD ILLUSTRATIONS ====================
  const CARD_ART = {
    slash: () => `<path d="M16 62C28 46 46 28 66 14" stroke="${CINNABAR}" stroke-width="5.5"/><path d="M56 16L22 50L28 56L62 22Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.4"/><path d="M16 46L34 64" stroke="${GOLD}" stroke-width="4.5"/><path d="M20 56L12 64" stroke="${BRONZE}" stroke-width="4.5"/>`,
    dodge: () => `<path d="M14 28C28 18 52 18 64 28" stroke="${INDIGO}" stroke-width="4"/><path d="M18 42C34 32 54 34 68 42" stroke="${INDIGO_LT}" stroke-width="4"/><path d="M12 56C28 48 48 50 62 56" stroke="${INK_SOFT}" stroke-width="3.5"/><path d="M56 20L66 28L55 34" stroke="${INDIGO}" stroke-width="3"/>`,
    peach: () => `<path d="M40 16C24 22 18 38 24 52C29 63 40 66 40 66C40 66 51 63 56 52C62 38 56 22 40 16Z" fill="#e87a74" stroke="${INK}" stroke-width="2.5"/><path d="M40 18C32 28 30 46 40 64" stroke="#f7c4b8" stroke-width="2.5"/><path d="M42 18C48 10 60 12 62 22C54 24 46 23 42 18Z" fill="${JADE}" stroke="${INK}" stroke-width="2"/>`,
    wine: () => `<path d="M28 16H52L48 28C56 34 58 48 52 60H28C22 48 24 34 32 28Z" fill="#3a6b6e" stroke="${INK}" stroke-width="2.5"/><rect x="26" y="13" width="28" height="5" rx="2" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><path d="M30 44H50" stroke="${GOLD_LT}" stroke-width="2.2"/><path d="M36 38L44 48M44 38L36 48" stroke="${PAPER}" stroke-width="1.8"/>`,
    fire: () => `<path d="M40 12C52 26 58 38 52 54C47 64 33 64 28 54C22 38 28 26 40 12Z" fill="${CINNABAR}" stroke="${INK}" stroke-width="2.4"/><path d="M40 26C47 35 49 44 45 53C42 58 38 58 35 53C31 44 33 35 40 26Z" fill="#e89a38"/><path d="M18 62H62" stroke="${INK}" stroke-width="3"/>`,
    flood: () => `<path d="M12 36Q24 22 36 36T68 36" stroke="${INDIGO}" stroke-width="5"/><path d="M10 50Q24 36 38 50T70 50" stroke="${INDIGO_LT}" stroke-width="4.5"/><path d="M16 62Q30 52 44 62T68 62" stroke="${INDIGO}" stroke-width="3.5"/>`,
    borrow: () => `<path d="M18 58L58 18L64 24L24 64Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.4"/><path d="M20 24C28 16 44 16 52 24" stroke="${CINNABAR}" stroke-width="3.2"/><path d="M48 16L54 25L44 27" stroke="${CINNABAR}" stroke-width="2.6"/><path d="M28 56L16 44" stroke="${GOLD}" stroke-width="4"/>`,
    demolish: () => `<path d="M12 48L34 42L32 54L12 58Z" fill="${BRONZE}" stroke="${INK}" stroke-width="2.3"/><path d="M68 48L46 42L48 54L68 58Z" fill="${BRONZE}" stroke="${INK}" stroke-width="2.3"/><path d="M36 20L44 36L38 40L44 58" stroke="${CINNABAR}" stroke-width="3"/>`,
    steal: () => `<path d="M24 22H56L62 56C54 64 26 64 18 56Z" fill="#c9a567" stroke="${INK}" stroke-width="2.4"/><path d="M24 28H56" stroke="${CINNABAR}" stroke-width="3.5"/><path d="M34 14L40 22L46 14" stroke="${INK}" stroke-width="2.4"/><path d="M30 42L40 34L50 42" stroke="${INK}" stroke-width="2.4"/>`,
    nullify: () => `<rect x="18" y="18" width="44" height="44" rx="4" fill="${CINNABAR}" stroke="${INK}" stroke-width="2.6"/><rect x="23" y="23" width="34" height="34" rx="2" stroke="${GOLD_LT}" stroke-width="1.8"/><path d="M29 29L51 51M51 29L29 51" stroke="${PAPER}" stroke-width="4.5"/>`,
    duel: () => `<path d="M16 62L62 16M64 62L18 16" stroke="${STEEL}" stroke-width="5"/><path d="M16 62L62 16M64 62L18 16" stroke="${INK}" stroke-width="1.8"/><path d="M20 48L32 60M60 48L48 60" stroke="${GOLD}" stroke-width="4.5"/><circle cx="40" cy="40" r="6" fill="${CINNABAR}" stroke="${INK}" stroke-width="2"/>`,
    arrows: () => `<path d="M18 16L48 46M34 14L64 44M14 34L44 64" stroke="${INK}" stroke-width="2.8"/><path d="M48 46L41 44L46 39Z" fill="${CINNABAR}"/><path d="M64 44L57 42L62 37Z" fill="${CINNABAR}"/><path d="M44 64L37 62L42 57Z" fill="${CINNABAR}"/>`,
    garden: () => `<circle cx="40" cy="34" r="14" fill="#f0a8a8" stroke="${INK}" stroke-width="2.2"/><circle cx="28" cy="44" r="10" fill="#e68a8a" stroke="${INK}" stroke-width="2"/><circle cx="52" cy="44" r="10" fill="#e68a8a" stroke="${INK}" stroke-width="2"/><path d="M40 48V66M32 62Q40 54 48 62" stroke="${JADE}" stroke-width="3.2"/>`,
    harvest: () => `<path d="M22 62C22 40 30 22 40 14C50 22 58 40 58 62Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.3"/><path d="M40 16V62M28 36L40 44L52 36M26 48L40 56L54 48" stroke="${BRONZE}" stroke-width="2.2"/>`,
    detain: () => `<rect x="16" y="22" width="48" height="36" rx="4" fill="#5e3a28" stroke="${INK}" stroke-width="2.5"/><path d="M16 32H64M32 22V58M48 22V58" stroke="${GOLD}" stroke-width="2.4"/><circle cx="40" cy="40" r="9" fill="${CINNABAR}" stroke="${INK}" stroke-width="2"/>`,
    storm: () => `<path d="M20 34H58C64 34 66 24 58 21C56 13 44 10 37 16C30 12 20 17 20 26C14 28 14 34 20 34Z" fill="#464d59" stroke="${INK}" stroke-width="2.3"/><path d="M44 34L32 50H42L36 66L52 45H42Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2"/>`,
    twin: () => `<path d="M24 62L46 16L52 20L30 64Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.2"/><path d="M36 62L58 18L64 22L42 64Z" fill="#c7d4df" stroke="${INK}" stroke-width="2.2"/><path d="M22 54H48" stroke="${GOLD}" stroke-width="3.6"/>`,
    hook: () => `<path d="M24 64L46 22C52 14 64 18 60 30C57 38 48 36 44 32" stroke="${STEEL}" stroke-width="5"/><path d="M24 64L46 22C52 14 64 18 60 30" stroke="${INK}" stroke-width="1.8"/><path d="M20 56L32 62" stroke="${GOLD}" stroke-width="4"/>`,
    breaker: () => `<line x1="22" y1="64" x2="54" y2="14" stroke="${BRONZE}" stroke-width="4.5"/><path d="M42 20C56 14 66 22 64 38C56 32 48 30 40 30Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.3"/><path d="M54 14L62 12L58 22Z" fill="${CINNABAR}"/>`,
    pike: () => `<line x1="16" y1="64" x2="58" y2="22" stroke="${BRONZE}" stroke-width="4"/><path d="M66 14L58 30L50 22Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.3"/><path d="M48 28Q40 36 48 42" stroke="${CINNABAR}" stroke-width="3"/>`,
    bow: () => `<path d="M26 14C52 18 58 32 58 40C58 48 52 62 26 66" stroke="${BRONZE}" stroke-width="5"/><line x1="27" y1="16" x2="27" y2="64" stroke="${INK_SOFT}" stroke-width="1.8"/><line x1="16" y1="40" x2="64" y2="40" stroke="${INK}" stroke-width="2.6"/><path d="M66 40L56 35V45Z" fill="${CINNABAR}"/>`,
    scale: () => `<path d="M22 18H58L62 56L40 66L18 56Z" fill="#5e6d7a" stroke="${INK}" stroke-width="2.4"/><path d="M24 30Q32 36 40 30T56 30M22 42Q32 48 40 42T58 42M24 54Q32 60 40 54T56 54" stroke="${GOLD_LT}" stroke-width="2"/>`,
    mirror: () => `<path d="M24 18L40 14L56 18L62 62H18Z" fill="#edf4f7" stroke="${INK}" stroke-width="2.3"/><circle cx="40" cy="36" r="11" fill="#d3e6f0" stroke="${GOLD}" stroke-width="2.6"/><path d="M35 32L44 39" stroke="#ffffff" stroke-width="2.4"/>`,
    courser: () => `<path d="M18 56C20 40 30 34 42 32L52 20L62 24L56 36C62 42 62 52 56 58H18Z" fill="#9c3228" stroke="${INK}" stroke-width="2.3"/><path d="M12 62H68" stroke="${CINNABAR}" stroke-width="2.6"/><text x="20" y="26" font-family="Georgia,serif" font-weight="900" font-size="16" fill="${CINNABAR}">-1</text>`,
    guard: () => `<path d="M18 56C20 40 30 34 42 32L52 20L62 24L56 36C62 42 62 52 56 58H18Z" fill="#466582" stroke="${INK}" stroke-width="2.3"/><path d="M12 62H68" stroke="${INDIGO}" stroke-width="2.6"/><text x="16" y="26" font-family="Georgia,serif" font-weight="900" font-size="16" fill="${INDIGO}">+1</text>`
  };

  function renderCardArt(cardType, cls = 'tk-card-art-svg') {
    const fn = CARD_ART[cardType] || CARD_ART.slash;
    return svgWrap(fn(), cls, '0 0 80 80');
  }

  // ==================== SUITS, RANKS, JADE HP ORBS & IMPERIAL SEALS ====================
  const SUIT_GLYPHS = {
    spade: `<path d="M12 3C7 9 4 12 4 15A4 4 0 0 0 10.5 18L9 21H15L13.5 18A4 4 0 0 0 20 15C20 12 17 9 12 3Z" fill="${INK}"/>`,
    club: `<circle cx="12" cy="8" r="4.2" fill="${INK}"/><circle cx="7.5" cy="14" r="4.2" fill="${INK}"/><circle cx="16.5" cy="14" r="4.2" fill="${INK}"/><path d="M10 17L8.5 21H15.5L14 17Z" fill="${INK}"/>`,
    heart: `<path d="M12 20.5C12 20.5 4 15.2 4 9.6A4.4 4.4 0 0 1 12 7A4.4 4.4 0 0 1 20 9.6C20 15.2 12 20.5 12 20.5Z" fill="${CINNABAR}"/>`,
    diamond: `<path d="M12 3L19.5 12L12 21L4.5 12Z" fill="${CINNABAR}"/>`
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

  function renderJadeOrbs(hp, maxHp, compact = false) {
    const cap = Math.max(0, Number(maxHp) || 0);
    const cur = Number(hp) || 0;
    if (cap <= 0) return '<span class="tk-hp-empty">待选将</span>';
    const orbs = [];
    for (let i = 0; i < cap; i++) {
      const filled = i < cur;
      orbs.push(
        filled
          ? svgWrap(`
              <circle cx="12" cy="12" r="9.5" fill="${JADE}" stroke="${INK}" stroke-width="1.8"/>
              <circle cx="12" cy="12" r="6.5" fill="${JADE_LT}" opacity="0.55"/>
              <path d="M8.5 9A5 5 0 0 1 14 7.5" stroke="#eefcf5" stroke-width="1.8"/>
            `, `tk-jade-orb is-full ${compact ? 'is-compact' : ''}`, '0 0 24 24')
          : svgWrap(`
              <circle cx="12" cy="12" r="9.5" fill="#d9ceb9" stroke="#7d7264" stroke-width="1.6"/>
              <path d="M8 7L12 12L10 17M12 12L16 14" stroke="#8c7f6f" stroke-width="1.4"/>
            `, `tk-jade-orb is-lost ${compact ? 'is-compact' : ''}`, '0 0 24 24')
      );
    }
    const dangerTag = cur <= 0 ? `<span class="tk-hp-dying-num">${cur}/${cap}</span>` : '';
    return `<span class="tk-jade-row" title="体力 ${cur}/${cap}">${orbs.join('')}${dangerTag}</span>`;
  }

  const ROLE_STYLE = {
    lord: { char: '主', name: '主公', bg: '#9e2323', border: '#e5ba5c', fg: '#fff6de' },
    loyalist: { char: '忠', name: '忠臣', bg: '#285a4c', border: '#8ec9b0', fg: '#f0fbf5' },
    rebel: { char: '反', name: '反贼', bg: '#8a2626', border: '#e08982', fg: '#ffecec' },
    spy: { char: '内', name: '内奸', bg: '#4e3152', border: '#c49bc9', fg: '#f8ecfa' },
    hidden: { char: '秘', name: '未知身份', bg: '#5a5146', border: '#b3a38c', fg: '#f0e6d2' }
  };

  function renderRoleSeal(role, cls = 'tk-role-seal', large = false) {
    const meta = ROLE_STYLE[role] || ROLE_STYLE.hidden;
    return svgWrap(`
      <rect x="3" y="3" width="38" height="38" rx="5" fill="${meta.bg}" stroke="${meta.border}" stroke-width="2.4"/>
      <rect x="6.5" y="6.5" width="31" height="31" rx="2.5" stroke="${meta.border}" stroke-width="1" opacity="0.65"/>
      <text x="22" y="${large ? 29 : 28}" text-anchor="middle" font-family="Noto Serif SC,serif" font-size="21" font-weight="900" fill="${meta.fg}">${meta.char}</text>
    `, cls, '0 0 44 44');
  }

  function renderUiIcon(name, cls = 'tk-ui-svg') {
    const map = {
      weapon: `<path d="M52 12L20 44L24 48L56 16Z" fill="currentColor"/><path d="M16 38L30 52" stroke="currentColor" stroke-width="4.5"/>`,
      armor: `<path d="M32 10L50 18V34C50 46 42 54 32 58C22 54 14 46 14 34V18Z" stroke="currentColor" stroke-width="4"/>`,
      offHorse: `<path d="M14 46C18 32 28 28 38 26L46 16L54 20L48 30C54 36 52 46 46 48H14Z" stroke="currentColor" stroke-width="3.6"/><path d="M16 20H28" stroke="${CINNABAR}" stroke-width="4"/>`,
      defHorse: `<path d="M14 46C18 32 28 28 38 26L46 16L54 20L48 30C54 36 52 46 46 48H14Z" stroke="currentColor" stroke-width="3.6"/><path d="M16 20H28M22 14V26" stroke="${INDIGO}" stroke-width="4"/>`,
      detain: `<rect x="14" y="18" width="36" height="28" rx="4" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="32" r="6" fill="${CINNABAR}"/>`,
      storm: `<path d="M36 12L20 36H32L28 54L46 28H34Z" fill="${GOLD}" stroke="currentColor" stroke-width="2.5"/>`,
      clock: `<circle cx="32" cy="32" r="20" stroke="currentColor" stroke-width="4"/><path d="M32 20V33L42 38" stroke="currentColor" stroke-width="4"/>`,
      scroll: `<rect x="14" y="12" width="36" height="40" rx="4" stroke="currentColor" stroke-width="3.6"/><line x1="22" y1="24" x2="42" y2="24" stroke="currentColor" stroke-width="3"/><line x1="22" y1="34" x2="38" y2="34" stroke="currentColor" stroke-width="3"/>`,
      hand: `<rect x="18" y="14" width="22" height="32" rx="3" stroke="currentColor" stroke-width="3.5"/><path d="M26 20H46V52H26" stroke="currentColor" stroke-width="3.5"/>`,
      deck: `<rect x="16" y="12" width="32" height="40" rx="4" fill="${PAPER_DK}" stroke="currentColor" stroke-width="3.5"/><path d="M24 26H40M24 36H40" stroke="${CINNABAR}" stroke-width="3"/>`,
      eye: `<path d="M10 32C18 18 46 18 54 32C46 46 18 46 10 32Z" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="32" r="7" fill="currentColor"/>`,
      peach: `<path d="M32 14C20 19 16 32 20 44C24 52 32 54 32 54C32 54 40 52 44 44C48 32 44 19 32 14Z" fill="${CINNABAR}" stroke="currentColor" stroke-width="2.5"/>`
    };
    return svgWrap(map[name] || map.scroll, cls, '0 0 64 64');
  }

  window.ThreeKingdomsArt = {
    GENERAL_STYLE,
    ROLE_STYLE,
    renderGeneralPortrait,
    renderCardArt,
    renderSuitSvg,
    formatRank,
    isRedSuit,
    renderJadeOrbs,
    renderRoleSeal,
    renderUiIcon
  };
})();
