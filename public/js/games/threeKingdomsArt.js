// Original Guofeng Thick-Impasto Artwork & Emblem Renderer for 《三国风云》
// Combines bespoke painted raster portraits/cards (/art/tk/*.jpg) with soft-shaded painterly Guofeng SVG illustrations,
// faction-bordered portrait frames (蜀绿/魏蓝/吴红/群紫), crimson magatama HP, imperial role tokens & weapon rack icons.
(() => {
  'use strict';

  const PAINTED_GENERALS = new Set([
    'guanyu',
    'zhangfei',
    'zhugeliang',
    'zhaoyun',
    'caocao',
    'simayi',
    'sunquan',
    'zhouyu'
  ]);

  const PAINTED_CARDS = new Set(['slash', 'fire', 'duel', 'scale']);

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
  preloadAsset('/art/tk/bg_tabletop.jpg');
  PAINTED_GENERALS.forEach((id) => preloadAsset(`/art/tk/gen_${id}.jpg`));
  PAINTED_CARDS.forEach((type) => preloadAsset(`/art/tk/card_${type}.jpg`));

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

  // ==================== SHARED OIL-CANVAS & SOFT CHIAROSCURO HELPERS ====================
  const PAINT_DEFS = (id) => `
    <filter id="${id}-blur" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="5.5"/>
    </filter>
    <filter id="${id}-soft" x="-18%" y="-18%" width="136%" height="136%">
      <feGaussianBlur stdDeviation="2.4"/>
    </filter>
    <filter id="${id}-grain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.68" numOctaves="3" seed="${id.length * 7}" result="n"/>
      <feColorMatrix type="saturate" values="0" in="n" result="g"/>
      <feComponentTransfer in="g" result="a"><feFuncA type="linear" slope="0.09"/></feComponentTransfer>
      <feBlend in="SourceGraphic" in2="a" mode="overlay"/>
    </filter>
  `;

  // ==================== SOFT-SHADED PAINTERLY GUOFENG PORTRAITS (NO CARTOON OUTLINES) ====================
  const PAINTERLY_GENERALS = {
    liubei: () => `
      <defs>
        ${PAINT_DEFS('lb')}
        <linearGradient id="lb-sky" x1="0.1" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stop-color="#192c24"/><stop offset="48%" stop-color="#2c4438"/><stop offset="100%" stop-color="#0e1612"/>
        </linearGradient>
        <radialGradient id="lb-sun" cx="64%" cy="28%" r="52%">
          <stop offset="0%" stop-color="#f2cd82" stop-opacity="0.45"/><stop offset="52%" stop-color="#7c6334" stop-opacity="0.16"/><stop offset="100%" stop-color="#0e1612" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="lb-face" cx="44%" cy="38%" r="62%">
          <stop offset="0%" stop-color="#ecc7a2"/><stop offset="56%" stop-color="#c9966f"/><stop offset="100%" stop-color="#6e442c"/>
        </radialGradient>
        <linearGradient id="lb-robe" x1="0" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stop-color="#2d6647"/><stop offset="52%" stop-color="#193b29"/><stop offset="100%" stop-color="#0b1a12"/>
        </linearGradient>
        <linearGradient id="lb-gold" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stop-color="#f5da90"/><stop offset="48%" stop-color="#b8842c"/><stop offset="100%" stop-color="#4d320d"/>
        </linearGradient>
        <linearGradient id="lb-steel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#d8e3eb"/><stop offset="50%" stop-color="#7c8b96"/><stop offset="100%" stop-color="#2b333b"/>
        </linearGradient>
      </defs>
      <g filter="url(#lb-grain)">
        <rect width="300" height="400" fill="url(#lb-sky)"/>
        <rect width="300" height="400" fill="url(#lb-sun)"/>
        <!-- Atmospheric misty Shu peaks -->
        <path d="M-10 218 Q68 158 140 198 T310 166 V400 H-10 Z" fill="#13241c" opacity="0.72" filter="url(#lb-soft)"/>
        <path d="M-10 282 Q92 228 190 264 T310 242 V400 H-10 Z" fill="#0b1410" opacity="0.86"/>
        <ellipse cx="195" cy="148" rx="110" ry="38" fill="#d9c28a" opacity="0.12" filter="url(#lb-blur)"/>
        <!-- Twin Sovereign Swords gleaming behind shoulder -->
        <path d="M222 44 L236 52 L202 238 L188 232 Z" fill="url(#lb-steel)"/>
        <path d="M244 62 L256 70 L220 248 L208 242 Z" fill="url(#lb-steel)" opacity="0.88"/>
        <line x1="229" y1="48" x2="195" y2="234" stroke="#ffffff" stroke-width="1.3" opacity="0.6"/>
        <!-- Broad heroic shoulders & draped imperial emerald brocade -->
        <path d="M12 400 C18 286 48 228 96 206 L204 206 C252 228 282 286 288 400 Z" fill="url(#lb-robe)"/>
        <!-- Soft rim light along right shoulder & shadow on left -->
        <path d="M180 208 C236 226 270 278 280 390 L246 390 C234 294 206 246 168 226 Z" fill="#4f8c66" opacity="0.26" filter="url(#lb-soft)"/>
        <!-- Gilded dragon pauldrons with lamellar depth -->
        <path d="M24 252 C48 202 92 194 118 224 L106 292 C70 302 36 288 18 270 Z" fill="url(#lb-gold)"/>
        <path d="M276 252 C252 202 208 194 182 224 L194 292 C230 302 264 288 282 270 Z" fill="url(#lb-gold)"/>
        <path d="M36 248 Q74 226 110 248 M30 268 Q72 248 106 268" stroke="#3d270a" stroke-width="2.6" opacity="0.72"/>
        <path d="M264 248 Q226 226 190 248 M270 268 Q228 248 194 268" stroke="#3d270a" stroke-width="2.6" opacity="0.72"/>
        <!-- Layered dark-iron & crimson imperial chestplate -->
        <path d="M98 210 L150 296 L202 210 L186 198 L150 260 L114 198 Z" fill="#6e1e1e"/>
        <path d="M104 212 L150 288 L196 212" stroke="url(#lb-gold)" stroke-width="6"/>
        <path d="M84 276 L150 314 L216 276 L230 400 H70 Z" fill="#1d2623"/>
        <path d="M92 308 H208 M88 332 H212 M84 356 H216" stroke="#b8842c" stroke-width="2" opacity="0.5"/>
        <circle cx="150" cy="336" r="26" fill="url(#lb-gold)"/>
        <circle cx="150" cy="336" r="18" fill="#183828"/>
        <circle cx="150" cy="336" r="10" fill="url(#lb-gold)" opacity="0.82"/>
        <!-- Sculpted neck & realistic adult head proportions -->
        <path d="M132 180 H168 L174 222 L150 244 L126 222 Z" fill="#9c6b49"/>
        <ellipse cx="150" cy="192" rx="18" ry="11" fill="#4f2d1b" opacity="0.55" filter="url(#lb-soft)"/>
        <!-- Natural sculpted face with soft cheekbone & temple shadows -->
        <path d="M114 126 C114 90 128 74 150 74 C172 74 186 90 186 126 C185 162 170 190 150 196 C130 190 115 162 114 126 Z" fill="url(#lb-face)"/>
        <path d="M114 134 C106 136 107 158 117 163" fill="#be8d66"/>
        <path d="M186 134 C194 136 193 158 183 163" fill="#8f6041"/>
        <!-- Chiaroscuro shadow across right cheek & eye sockets -->
        <path d="M162 104 C178 116 184 152 162 188 L150 195 C166 168 170 132 162 104 Z" fill="#4f2b19" opacity="0.38" filter="url(#lb-soft)"/>
        <ellipse cx="134" cy="132" rx="12" ry="7" fill="#633a24" opacity="0.34" filter="url(#lb-soft)"/>
        <ellipse cx="166" cy="132" rx="12" ry="7" fill="#522e1c" opacity="0.42" filter="url(#lb-soft)"/>
        <!-- Hair & Han imperial gold-jade crown -->
        <path d="M110 128 C108 78 124 62 150 62 C176 62 192 78 190 128 C184 96 172 90 150 90 C128 90 116 96 110 128 Z" fill="#181412"/>
        <path d="M126 70 L132 34 H168 L174 70 Z" fill="url(#lb-gold)"/>
        <path d="M114 68 H186" stroke="url(#lb-gold)" stroke-width="5"/>
        <rect x="143" y="44" width="14" height="17" rx="2.5" fill="#237d53"/>
        <line x1="104" y1="54" x2="196" y2="54" stroke="#f5da90" stroke-width="2.2"/>
        <!-- Realistic brows, calm intense eyes, sculpted nose & beard -->
        <path d="M122 124 Q133 119 144 124" stroke="#1e1714" stroke-width="3.2"/>
        <path d="M156 124 Q167 119 178 124" stroke="#1e1714" stroke-width="3.2"/>
        <path d="M124 132 Q134 128 142 133 Q134 136 124 132 Z" fill="#e8dccb"/>
        <path d="M158 133 Q166 128 176 132 Q166 136 158 133 Z" fill="#dfd0bd"/>
        <circle cx="134" cy="132" r="2.7" fill="#1c1410"/><circle cx="166" cy="132" r="2.7" fill="#1c1410"/>
        <circle cx="135" cy="131" r="0.9" fill="#fff5e0"/><circle cx="167" cy="131" r="0.9" fill="#fff5e0"/>
        <path d="M149 128 L146 152 L154 152" stroke="#75492e" stroke-width="2" opacity="0.8"/>
        <path d="M138 166 Q150 164 162 166" stroke="#592c21" stroke-width="2.4"/>
        <!-- Painterly mustache & refined dark beard -->
        <path d="M130 163 Q142 157 150 160 Q158 157 170 163 C166 184 159 208 150 218 C141 208 134 184 130 163 Z" fill="#1c1714" opacity="0.92"/>
        <path d="M144 176 V206 M154 176 V208" stroke="#473c33" stroke-width="1.2" opacity="0.6"/>
        <!-- Atmospheric warm golden embers & mist bottom -->
        <circle cx="48" cy="108" r="2.2" fill="#f7da8c" opacity="0.72"/>
        <circle cx="246" cy="154" r="2.6" fill="#f7da8c" opacity="0.65"/>
        <path d="M0 338 Q150 314 300 344 V400 H0 Z" fill="#070d0a" opacity="0.72" filter="url(#lb-soft)"/>
      </g>
    `,

    xiahoudun: () => `
      <defs>
        ${PAINT_DEFS('xh')}
        <linearGradient id="xh-sky" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stop-color="#121c2b"/><stop offset="50%" stop-color="#22354f"/><stop offset="100%" stop-color="#0b1018"/>
        </linearGradient>
        <radialGradient id="xh-ember" cx="76%" cy="30%" r="52%">
          <stop offset="0%" stop-color="#d96436" stop-opacity="0.38"/><stop offset="50%" stop-color="#456ea6" stop-opacity="0.16"/><stop offset="100%" stop-color="#0b1018" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="xh-face" cx="56%" cy="38%" r="62%">
          <stop offset="0%" stop-color="#dfb58e"/><stop offset="56%" stop-color="#b37f59"/><stop offset="100%" stop-color="#5c3621"/>
        </radialGradient>
        <linearGradient id="xh-iron" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stop-color="#697c8f"/><stop offset="48%" stop-color="#2a3542"/><stop offset="100%" stop-color="#11161f"/>
        </linearGradient>
        <linearGradient id="xh-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#e3bc71"/><stop offset="50%" stop-color="#8c6127"/><stop offset="100%" stop-color="#3b250b"/>
        </linearGradient>
      </defs>
      <g filter="url(#xh-grain)">
        <rect width="300" height="400" fill="url(#xh-sky)"/>
        <rect width="300" height="400" fill="url(#xh-ember)"/>
        <!-- Dark battle smoke & stormy sky -->
        <path d="M-10 176 Q85 112 178 156 T310 124 V280 H-10 Z" fill="#172436" opacity="0.68" filter="url(#xh-blur)"/>
        <path d="M-10 278 Q120 226 225 262 L310 238 V400 H-10 Z" fill="#0a1019" opacity="0.9"/>
        <!-- Heavy spiked battle spear crossing behind -->
        <line x1="256" y1="22" x2="174" y2="396" stroke="#241c17" stroke-width="10"/>
        <path d="M266 8 L238 80 L258 74 L276 32 Z" fill="#b8c8d9"/>
        <path d="M236 86 Q208 104 222 132 Q242 110 258 134" stroke="#9e2020" stroke-width="5.5" opacity="0.9"/>
        <!-- Billowing dark-indigo war cloak & heavy layered steel armor -->
        <path d="M8 400 C14 274 48 216 96 202 L204 202 C254 218 286 278 292 400 Z" fill="#172842"/>
        <path d="M22 244 C48 194 94 190 122 222 L108 294 C72 302 38 288 18 268 Z" fill="url(#xh-iron)"/>
        <path d="M278 244 C252 194 206 190 178 222 L192 294 C228 302 262 288 282 268 Z" fill="url(#xh-iron)"/>
        <path d="M32 238 Q74 214 114 238 M28 262 Q72 240 110 262" stroke="url(#xh-gold)" stroke-width="3"/>
        <path d="M268 238 Q226 214 186 238 M272 262 Q228 240 190 262" stroke="url(#xh-gold)" stroke-width="3"/>
        <path d="M80 222 L150 254 L220 222 L234 400 H66 Z" fill="url(#xh-iron)"/>
        <path d="M88 278 H212 M84 304 H216 M80 330 H220 M76 356 H224" stroke="#0d121a" stroke-width="2.6"/>
        <path d="M108 260 V386 M150 256 V386 M192 260 V386" stroke="#4f6378" stroke-width="1.6" opacity="0.5"/>
        <!-- Crimson scarf & gilded beast chestplate -->
        <path d="M106 206 Q150 238 194 206 L184 236 Q150 260 116 236 Z" fill="#7d1919"/>
        <path d="M124 266 L150 296 L176 266 L168 242 H132 Z" fill="url(#xh-gold)"/>
        <!-- Sculpted rugged neck & angular general face -->
        <path d="M130 180 H170 L174 220 L150 240 L126 220 Z" fill="#8c5c3e"/>
        <ellipse cx="150" cy="192" rx="19" ry="11" fill="#3d2113" opacity="0.58" filter="url(#xh-soft)"/>
        <path d="M112 122 C112 86 128 72 150 72 C172 72 188 86 188 122 L183 172 L164 194 H136 L117 172 Z" fill="url(#xh-face)"/>
        <!-- Dramatic chiaroscuro shadow across left side of face -->
        <path d="M112 104 C122 128 126 164 140 192 L117 172 Z" fill="#422214" opacity="0.46" filter="url(#xh-soft)"/>
        <!-- Wild dark hair & dark-steel Wei battle crest -->
        <path d="M98 142 C96 78 118 54 150 54 C182 54 204 78 202 142 C192 104 176 90 150 90 C124 90 108 104 98 142 Z" fill="#15151a"/>
        <path d="M128 62 L136 32 H164 L172 62 Z" fill="url(#xh-iron)"/>
        <path d="M126 62 H174" stroke="url(#xh-gold)" stroke-width="3"/>
        <path d="M150 32 C170 16 196 22 208 40" stroke="#a32222" stroke-width="5.5"/>
        <!-- Iconic black-leather bronze-studded eyepatch & battle scar -->
        <path d="M108 108 L188 146" stroke="#141110" stroke-width="6.5"/>
        <path d="M110 108 L186 146" stroke="#c99c4c" stroke-width="1.3" stroke-dasharray="5 8"/>
        <ellipse cx="134" cy="130" rx="14.5" ry="11.5" fill="#171414" stroke="#b38840" stroke-width="2.2"/>
        <path d="M128 145 L122 162" stroke="#7a2c24" stroke-width="2.2"/>
        <!-- Blazing fierce right eye & grim warrior beard -->
        <path d="M156 122 L182 116" stroke="#14100e" stroke-width="4.2"/>
        <path d="M158 132 Q168 126 179 131 Q169 136 158 132 Z" fill="#efe3d1"/>
        <circle cx="168" cy="131.5" r="3" fill="#1a110c"/><circle cx="169" cy="130.5" r="1" fill="#ffcf70"/>
        <path d="M150 126 L147 152 L155 151" stroke="#663d25" stroke-width="2.2"/>
        <path d="M135 166 Q150 162 165 166" stroke="#4a2219" stroke-width="2.6"/>
        <path d="M120 164 C126 186 136 198 150 202 C164 198 174 186 180 164 C170 175 160 179 150 179 C140 179 130 175 120 164 Z" fill="#171414" opacity="0.94"/>
        <!-- Flying battle embers & bottom vignette -->
        <circle cx="46" cy="148" r="2.6" fill="#ff8947" opacity="0.88"/>
        <circle cx="256" cy="184" r="2.2" fill="#ff8947" opacity="0.8"/>
        <circle cx="222" cy="108" r="1.8" fill="#ffd27a" opacity="0.75"/>
        <path d="M0 338 Q150 314 300 344 V400 H0 Z" fill="#06090f" opacity="0.74" filter="url(#xh-soft)"/>
      </g>
    `,

    lvbu: () => `
      <defs>
        ${PAINT_DEFS('lu')}
        <linearGradient id="lu-sky" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stop-color="#1e0e24"/><stop offset="50%" stop-color="#3d172e"/><stop offset="100%" stop-color="#120712"/>
        </linearGradient>
        <radialGradient id="lu-fire" cx="52%" cy="34%" r="54%">
          <stop offset="0%" stop-color="#eb8c34" stop-opacity="0.44"/><stop offset="54%" stop-color="#8c2344" stop-opacity="0.2"/><stop offset="100%" stop-color="#120712" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="lu-face" cx="46%" cy="38%" r="60%">
          <stop offset="0%" stop-color="#e8c19b"/><stop offset="56%" stop-color="#bf8962"/><stop offset="100%" stop-color="#693d26"/>
        </radialGradient>
        <linearGradient id="lu-gold" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stop-color="#fae094"/><stop offset="46%" stop-color="#b87b22"/><stop offset="100%" stop-color="#4f2d08"/>
        </linearGradient>
        <linearGradient id="lu-cloak" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#9e1e2b"/><stop offset="55%" stop-color="#520f18"/><stop offset="100%" stop-color="#1f050a"/>
        </linearGradient>
      </defs>
      <g filter="url(#lu-grain)">
        <rect width="300" height="400" fill="url(#lu-sky)"/>
        <rect width="300" height="400" fill="url(#lu-fire)"/>
        <!-- Storm smoke behind war god -->
        <path d="M-10 226 Q95 166 184 206 T310 174 V400 H-10 Z" fill="#1c0b19" opacity="0.78" filter="url(#lu-blur)"/>
        <!-- Iconic Twin Sweeping Pheasant-Tail Plumes (雉鸡尾) -->
        <path d="M134 56 C86 10 34 12 6 58" stroke="#c73226" stroke-width="7.5"/>
        <path d="M134 56 C86 10 34 12 6 58" stroke="#fce08b" stroke-width="2.4" stroke-dasharray="8 9"/>
        <path d="M166 56 C214 10 266 12 294 58" stroke="#c73226" stroke-width="7.5"/>
        <path d="M166 56 C214 10 266 12 294 58" stroke="#fce08b" stroke-width="2.4" stroke-dasharray="8 9"/>
        <!-- Sky Piercer Crescent Halberd (方天画戟) -->
        <line x1="248" y1="40" x2="220" y2="398" stroke="#211817" stroke-width="10"/>
        <path d="M252 12 L238 82 L262 82 Z" fill="#d9e4ed"/>
        <path d="M240 62 C210 48 202 82 222 108 C226 88 232 82 240 82 Z" fill="#bcc9d4"/>
        <path d="M260 62 C290 48 296 84 274 112 C270 90 266 82 260 82 Z" fill="#bcc9d4"/>
        <path d="M244 92 Q218 116 230 146 Q252 122 266 150" stroke="#b81f28" stroke-width="6.5"/>
        <!-- Billowing crimson cloak & obsidian-gold dragon plate armor -->
        <path d="M6 400 C14 272 46 212 96 200 L204 200 C254 216 286 276 294 400 Z" fill="url(#lu-cloak)"/>
        <!-- Sculpted golden beast pauldrons -->
        <path d="M18 244 C46 192 94 190 122 224 L108 296 C68 304 34 288 14 266 Z" fill="url(#lu-gold)"/>
        <path d="M282 244 C254 192 206 190 178 224 L192 296 C232 304 266 288 286 266 Z" fill="url(#lu-gold)"/>
        <path d="M30 240 Q70 218 112 244 M26 266 Q68 246 108 268" stroke="#3d2107" stroke-width="2.8" opacity="0.72"/>
        <path d="M270 240 Q230 218 188 244 M274 266 Q232 246 192 268" stroke="#3d2107" stroke-width="2.8" opacity="0.72"/>
        <path d="M78 218 L150 258 L222 218 L236 400 H64 Z" fill="#1e1721"/>
        <path d="M94 252 L150 294 L206 252" stroke="url(#lu-gold)" stroke-width="7"/>
        <path d="M84 310 H216 M80 338 H220 M76 366 H224" stroke="#7d5318" stroke-width="2" opacity="0.55"/>
        <path d="M118 318 L150 356 L182 318 L166 288 H134 Z" fill="url(#lu-gold)"/>
        <circle cx="150" cy="318" r="10" fill="#8f1a26"/>
        <!-- Sculpted neck & commanding warlord face -->
        <path d="M132 180 H168 L174 222 L150 244 L126 222 Z" fill="#996747"/>
        <ellipse cx="150" cy="192" rx="18" ry="11" fill="#422014" opacity="0.58" filter="url(#lu-soft)"/>
        <path d="M114 122 C114 86 128 72 150 72 C172 72 186 86 186 122 L180 172 L162 194 H138 L120 172 Z" fill="url(#lu-face)"/>
        <path d="M164 102 C178 118 182 154 162 190 L150 194 C166 168 170 132 164 102 Z" fill="#4a2216" opacity="0.42" filter="url(#lu-soft)"/>
        <ellipse cx="134" cy="130" rx="11" ry="6.5" fill="#592c1c" opacity="0.34" filter="url(#lu-soft)"/>
        <ellipse cx="166" cy="130" rx="11" ry="6.5" fill="#4a2316" opacity="0.44" filter="url(#lu-soft)"/>
        <!-- Swept hair & Ornate Purple-Gold Crown (紫金冠) -->
        <path d="M106 130 C104 76 122 56 150 56 C178 56 196 76 194 130 C186 96 172 90 150 90 C128 90 114 96 106 130 Z" fill="#171117"/>
        <path d="M124 76 L134 38 H166 L176 76 Z" fill="url(#lu-gold)"/>
        <path d="M118 76 H182" stroke="url(#lu-gold)" stroke-width="5"/>
        <polygon points="150,46 157,58 150,70 143,58" fill="#8f203b"/>
        <!-- Piercing angled brows, intense warrior eyes, chiseled jaw -->
        <path d="M120 120 L144 126 M180 120 L156 126" stroke="#170f12" stroke-width="4"/>
        <path d="M124 132 Q134 127 142 133 Q134 136 124 132 Z" fill="#f0e2d3"/>
        <path d="M158 133 Q166 127 176 132 Q166 136 158 133 Z" fill="#e6d6c5"/>
        <circle cx="134" cy="132" r="2.8" fill="#1a0f12"/><circle cx="166" cy="132" r="2.8" fill="#1a0f12"/>
        <circle cx="135" cy="131" r="0.9" fill="#ffd97a"/><circle cx="167" cy="131" r="0.9" fill="#ffd97a"/>
        <path d="M150 126 L147 152 L154 152" stroke="#704029" stroke-width="2"/>
        <path d="M137 168 Q150 165 163 168" stroke="#59201e" stroke-width="2.6"/>
        <!-- Sparks & atmospheric bottom fade -->
        <circle cx="42" cy="134" r="2.8" fill="#ffb84d" opacity="0.88"/>
        <circle cx="70" cy="186" r="2.2" fill="#ff6b4a" opacity="0.82"/>
        <circle cx="244" cy="192" r="2.6" fill="#ffb84d" opacity="0.82"/>
        <path d="M0 338 Q150 314 300 344 V400 H0 Z" fill="#0d040c" opacity="0.72" filter="url(#lu-soft)"/>
      </g>
    `,

    diaochan: () => `
      <defs>
        ${PAINT_DEFS('dc')}
        <linearGradient id="dc-sky" x1="0.1" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stop-color="#191026"/><stop offset="50%" stop-color="#361d45"/><stop offset="100%" stop-color="#140b1c"/>
        </linearGradient>
        <radialGradient id="dc-moon" cx="24%" cy="22%" r="44%">
          <stop offset="0%" stop-color="#fff3cc" stop-opacity="0.95"/><stop offset="32%" stop-color="#e3b686" stop-opacity="0.38"/><stop offset="100%" stop-color="#2b1738" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="dc-face" cx="44%" cy="40%" r="60%">
          <stop offset="0%" stop-color="#fae6d9"/><stop offset="58%" stop-color="#deb5a0"/><stop offset="100%" stop-color="#9e6d61"/>
        </radialGradient>
        <linearGradient id="dc-silk" x1="0" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stop-color="#a83862"/><stop offset="55%" stop-color="#631b3d"/><stop offset="100%" stop-color="#26091a"/>
        </linearGradient>
        <linearGradient id="dc-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff0b5"/><stop offset="50%" stop-color="#cc953c"/><stop offset="100%" stop-color="#6b4410"/>
        </linearGradient>
      </defs>
      <g filter="url(#dc-grain)">
        <rect width="300" height="400" fill="url(#dc-sky)"/>
        <rect width="300" height="400" fill="url(#dc-moon)"/>
        <circle cx="66" cy="76" r="34" fill="#faecc8" opacity="0.9" filter="url(#dc-soft)"/>
        <!-- Swirling moonlight mist & translucent silk ribbons -->
        <ellipse cx="180" cy="128" rx="125" ry="30" fill="#d6b4c8" opacity="0.14" filter="url(#dc-blur)"/>
        <path d="M-14 310 C40 242 86 262 114 294" stroke="#e68ead" stroke-width="18" opacity="0.42" filter="url(#dc-soft)"/>
        <path d="M314 270 C266 212 228 242 196 286" stroke="#e68ead" stroke-width="18" opacity="0.42" filter="url(#dc-soft)"/>
        <!-- Flowing plum-crimson & ivory silk Hanfu robes -->
        <path d="M28 400 C40 282 70 226 112 212 H188 C230 226 260 282 272 400 Z" fill="url(#dc-silk)"/>
        <path d="M112 212 L150 296 L188 212 L172 202 L150 260 L128 202 Z" fill="#efe0d8"/>
        <path d="M116 216 L150 290 L184 216" stroke="url(#dc-gold)" stroke-width="4.5"/>
        <path d="M74 286 Q150 318 226 286" stroke="url(#dc-gold)" stroke-width="3.5" opacity="0.72"/>
        <!-- Flowing dark hair & gilded phoenix hairpins -->
        <path d="M104 166 C98 92 118 64 150 64 C182 64 202 92 196 166 C190 192 182 212 176 224 H124 C118 212 110 192 104 166 Z" fill="#1a121c"/>
        <ellipse cx="150" cy="60" rx="25" ry="20" fill="#1a121c"/>
        <path d="M124 68 Q150 48 176 68" stroke="url(#dc-gold)" stroke-width="5"/>
        <path d="M172 64 L214 38" stroke="url(#dc-gold)" stroke-width="3"/>
        <circle cx="216" cy="37" r="5.5" fill="#c92e42"/>
        <path d="M128 64 L88 42" stroke="url(#dc-gold)" stroke-width="2.6"/>
        <circle cx="86" cy="41" r="4.5" fill="#fff0b5"/>
        <!-- Graceful neck & delicate painterly face -->
        <path d="M137 178 H163 L167 218 L150 238 L133 218 Z" fill="#d9ad98"/>
        <ellipse cx="150" cy="190" rx="14" ry="8" fill="#7d4a44" opacity="0.42" filter="url(#dc-soft)"/>
        <path d="M118 124 C118 92 130 78 150 78 C170 78 182 92 182 124 C182 156 168 186 150 190 C132 186 118 156 118 124 Z" fill="url(#dc-face)"/>
        <!-- Subtle warm cheek blush & soft right-cheek shadow -->
        <ellipse cx="128" cy="148" rx="10" ry="6" fill="#d97580" opacity="0.24" filter="url(#dc-soft)"/>
        <ellipse cx="170" cy="148" rx="10" ry="6" fill="#9c4857" opacity="0.28" filter="url(#dc-soft)"/>
        <path d="M164 106 C176 122 178 154 162 184 L150 189 C166 164 168 130 164 106 Z" fill="#6b383d" opacity="0.26" filter="url(#dc-soft)"/>
        <path d="M118 112 C128 96 142 96 150 88 C158 96 172 96 182 112 C182 88 170 74 150 74 C130 74 118 88 118 112 Z" fill="#1a121c"/>
        <!-- Refined willow brows, gentle almond eyes, vermilion lips -->
        <path d="M124 122 Q134 117 143 121" stroke="#2c1b22" stroke-width="2.1"/>
        <path d="M157 121 Q166 117 176 122" stroke="#2c1b22" stroke-width="2.1"/>
        <path d="M125 131 Q134 126 142 131 Q134 135 125 131 Z" fill="#f7efe8"/>
        <path d="M158 131 Q166 126 175 131 Q166 135 158 131 Z" fill="#efe4dc"/>
        <circle cx="134" cy="131" r="2.7" fill="#1f121a"/><circle cx="166" cy="131" r="2.7" fill="#1f121a"/>
        <circle cx="135" cy="130" r="0.9" fill="#ffffff"/><circle cx="167" cy="130" r="0.9" fill="#ffffff"/>
        <path d="M150 130 L149 148 L153 148" stroke="#9e6d5e" stroke-width="1.4" opacity="0.72"/>
        <path d="M142 163 Q150 160 158 163 Q150 170 142 163 Z" fill="#bf2a3f"/>
        <!-- Translucent silk painted fan (团扇) in foreground -->
        <circle cx="206" cy="316" r="54" fill="#f2e4cb" stroke="url(#dc-gold)" stroke-width="4.5" opacity="0.95"/>
        <path d="M174 322 Q198 292 224 302 T246 292" stroke="#5c4030" stroke-width="2.6"/>
        <circle cx="192" cy="300" r="5.5" fill="#d45572"/><circle cx="212" cy="294" r="4.5" fill="#e67e96"/><circle cx="228" cy="308" r="5.5" fill="#d45572"/>
        <line x1="168" y1="360" x2="146" y2="394" stroke="url(#dc-gold)" stroke-width="5.5"/>
        <!-- Drifting petals & dark bottom vignette -->
        <ellipse cx="46" cy="170" rx="5" ry="2.8" transform="rotate(-28 46 170)" fill="#f29cb5" opacity="0.82"/>
        <ellipse cx="252" cy="148" rx="6" ry="3" transform="rotate(32 252 148)" fill="#f29cb5" opacity="0.8"/>
        <path d="M0 340 Q150 318 300 346 V400 H0 Z" fill="#100616" opacity="0.7" filter="url(#dc-soft)"/>
      </g>
    `
  };

  function renderGeneralPortrait(generalId, cls = 'tk-portrait-media') {
    if (generalId && PAINTED_GENERALS.has(generalId)) {
      return `<img class="${cls} is-painted-img" src="/art/tk/gen_${generalId}.jpg" alt="" loading="eager" decoding="sync" draggable="false" />`;
    }
    const draw = generalId && PAINTERLY_GENERALS[generalId];
    if (draw) {
      return svgWrap(draw(), `${cls} is-painted-svg`, '0 0 300 400');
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

  // ==================== 25 FULL-BLEED GUOFENG CARD ARTWORKS ====================
  // Warm aged Xuan-paper ink-wash & mineral-pigment base matching card_slash.jpg / card_duel.jpg
  const PAPER_BASE = (id, tintA = '#f2e4c7', tintB = '#cfb588') => `
    <defs>
      <radialGradient id="tkc-${id}-bg" cx="48%" cy="46%" r="68%">
        <stop offset="0%" stop-color="${tintA}"/>
        <stop offset="100%" stop-color="${tintB}"/>
      </radialGradient>
      <filter id="tkc-${id}-tex" x="0%" y="0%" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" seed="${id.length * 11}" result="n"/>
        <feColorMatrix type="saturate" values="0" in="n" result="g"/>
        <feComponentTransfer in="g" result="a"><feFuncA type="linear" slope="0.085"/></feComponentTransfer>
        <feBlend in="SourceGraphic" in2="a" mode="multiply"/>
      </filter>
    </defs>
    <g filter="url(#tkc-${id}-tex)">
    <rect width="180" height="180" fill="url(#tkc-${id}-bg)"/>
    <path d="M0 134 Q52 104 108 130 T180 110 V180 H0 Z" fill="#4f3d28" opacity="0.16"/>
    <circle cx="28" cy="146" r="2.2" fill="#2b2218" opacity="0.32"/>
    <circle cx="156" cy="34" r="1.8" fill="#2b2218" opacity="0.28"/>
  `;

  const CARD_SVG_ART = {
    dodge: () => `
      ${PAPER_BASE('dodge', '#f0efe8', '#cbc6b8')}
      <path d="M12 146 C48 106 102 88 168 104" stroke="#1f3b57" stroke-width="20" opacity="0.14"/>
      <path d="M14 124 C50 64 114 44 170 70 C124 66 84 88 52 138 Z" fill="#21496b" opacity="0.86"/>
      <path d="M22 96 C58 46 118 34 170 56" stroke="#5b91b8" stroke-width="8" opacity="0.72"/>
      <path d="M12 142 C56 104 114 94 166 120" stroke="#182736" stroke-width="5" opacity="0.72"/>
      <path d="M118 38 C104 52 102 68 114 80 L84 132 L126 122 L146 84 Z" fill="#162330" opacity="0.92"/>
      <path d="M84 58 C74 70 74 84 82 94 L60 132 L88 124 Z" fill="#2f5b82" opacity="0.5"/>
      <path d="M54 74 C46 84 46 96 54 104 L38 134 L62 128 Z" fill="#5e8eb5" opacity="0.3"/>
      <path d="M26 52 Q44 38 56 48 Q40 56 26 52 Z" fill="#1e4a38"/>
      <path d="M138 138 Q156 124 170 138 Q152 144 138 138 Z" fill="#1e4a38"/>
      </g>
    `,

    peach: () => `
      ${PAPER_BASE('peach', '#f6ead5', '#d4bb94')}
      <circle cx="92" cy="88" r="58" fill="#f7cc72" opacity="0.36"/>
      <path d="M8 50 C48 34 94 40 172 24" stroke="#362216" stroke-width="8.5"/>
      <path d="M62 40 L86 60" stroke="#362216" stroke-width="5.5"/>
      <path d="M86 56 C108 32 148 34 158 60 C134 70 106 72 86 56 Z" fill="#236642"/>
      <path d="M88 56 L146 54" stroke="#85d6a8" stroke-width="2" opacity="0.72"/>
      <path d="M78 58 C54 38 24 48 20 74 C44 78 66 72 78 58 Z" fill="#1c5436"/>
      <path d="M90 50 C52 62 38 102 52 134 C64 158 90 164 90 164 C90 164 116 158 128 134 C142 102 128 62 90 50 Z" fill="#c93e3e"/>
      <path d="M90 52 C62 66 52 102 64 134 C72 150 90 158 90 158 C78 134 76 92 90 52 Z" fill="#f29b6b" opacity="0.86"/>
      <ellipse cx="74" cy="94" rx="12" ry="22" transform="rotate(-18 74 94)" fill="#fff2d6" opacity="0.58"/>
      <circle cx="140" cy="126" r="3" fill="#e8a838"/><circle cx="36" cy="118" r="2.5" fill="#e8a838"/>
      </g>
    `,

    wine: () => `
      ${PAPER_BASE('wine', '#f2e3c8', '#c7ab7e')}
      <path d="M32 146 C14 96 42 42 98 18 C142 40 166 94 146 148 Z" fill="#a82222" opacity="0.22"/>
      <path d="M18 142 Q88 94 164 128" stroke="#241a13" stroke-width="15" opacity="0.16"/>
      <path d="M104 46 C134 32 158 52 164 84 C144 74 128 76 112 90 Z" fill="#cc7722"/>
      <circle cx="158" cy="44" r="5" fill="#cc7722"/><circle cx="166" cy="64" r="3.5" fill="#b52424"/>
      <path d="M62 46 H112 L106 68 C128 82 132 126 114 156 H60 C42 126 46 82 68 68 Z" fill="#254042"/>
      <path d="M68 78 C56 96 58 126 70 148" stroke="#6aa3a6" stroke-width="5" opacity="0.45"/>
      <rect x="56" y="38" width="62" height="12" rx="4" fill="#c49032"/>
      <path d="M58 64 H116" stroke="#a82020" stroke-width="7"/>
      <rect x="70" y="92" width="34" height="36" rx="3" fill="#f5e6c8" stroke="#7d1c1c" stroke-width="1.8"/>
      <text x="87" y="118" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="26" fill="#8f1c1c">烈</text>
      </g>
    `,

    flood: () => `
      ${PAPER_BASE('flood', '#e6ecee', '#b3c4ce')}
      <path d="M0 78 Q38 26 84 64 T180 48 V180 H0 Z" fill="#1a3552"/>
      <path d="M0 108 Q46 58 96 96 T180 86 V180 H0 Z" fill="#254c73"/>
      <path d="M0 142 Q52 104 108 134 T180 124 V180 H0 Z" fill="#112236"/>
      <path d="M16 68 Q46 38 78 62 M94 64 Q130 34 166 56" stroke="#edf5fa" stroke-width="5.5" opacity="0.86"/>
      <path d="M10 106 Q54 70 98 98 M112 96 Q144 74 174 92" stroke="#d4e7f2" stroke-width="4" opacity="0.78"/>
      <path d="M46 132 L82 88 L92 96 L56 140 Z" fill="#633e1f"/>
      <path d="M104 114 L148 92 L154 102 L110 124 Z" fill="#754b26"/>
      </g>
    `,

    borrow: () => `
      ${PAPER_BASE('borrow', '#f2e5cd', '#c7ae84')}
      <path d="M16 148 C56 118 112 68 166 24" stroke="#211812" stroke-width="24" opacity="0.16"/>
      <path d="M36 138 L138 28 L154 42 L52 152 Z" fill="#cdd9e3"/>
      <path d="M46 142 L144 36" stroke="#ffffff" stroke-width="2.2" opacity="0.8"/>
      <path d="M30 118 L66 154" stroke="#c48d2d" stroke-width="10"/>
      <path d="M22 156 L42 136" stroke="#522e16" stroke-width="9"/>
      <path d="M26 54 C58 24 108 24 134 52" stroke="#a82222" stroke-width="7"/>
      <polygon points="140,60 118,52 134,36" fill="#a82222"/>
      <rect x="98" y="106" width="52" height="32" rx="4" fill="#8f1e1e" stroke="#e5bb62" stroke-width="2"/>
      <text x="124" y="130" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="22" fill="#fff2cc">令</text>
      </g>
    `,

    demolish: () => `
      ${PAPER_BASE('demolish', '#f0e2c8', '#c4aa80')}
      <path d="M8 118 L74 96 L78 120 L8 142 Z" fill="#633d1e"/>
      <path d="M172 118 L106 96 L102 120 L172 142 Z" fill="#633d1e"/>
      <path d="M34 128 V172 M146 128 V172" stroke="#422813" stroke-width="10"/>
      <path d="M92 18 L76 74 L98 86 L80 158" stroke="#ad2222" stroke-width="9"/>
      <path d="M92 18 L76 74 L98 86 L80 158" stroke="#ffd882" stroke-width="2.8"/>
      <path d="M58 64 L72 78 M124 62 L108 78 M64 136 L76 124 M118 136 L104 124" stroke="#422813" stroke-width="4.5"/>
      </g>
    `,

    steal: () => `
      ${PAPER_BASE('steal', '#f2e5ce', '#c7ae85')}
      <path d="M50 58 H130 L146 138 C126 162 54 162 34 138 Z" fill="#822222"/>
      <path d="M54 68 H126" stroke="#deb152" stroke-width="8"/>
      <circle cx="90" cy="112" r="22" fill="#5c1414" stroke="#deb152" stroke-width="2"/>
      <text x="90" y="121" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="26" fill="#f7dc94">财</text>
      <path d="M22 24 C46 32 68 42 86 58" stroke="#1c1714" stroke-width="10"/>
      <rect x="78" y="22" width="28" height="36" rx="5" fill="#277354" stroke="#deb152" stroke-width="2.2"/>
      <circle cx="92" cy="40" r="6" fill="#deb152"/>
      </g>
    `,

    nullify: () => `
      ${PAPER_BASE('nullify', '#f5e7cf', '#d1b488')}
      <path d="M12 36 L68 74 M168 36 L112 74 M12 146 L68 110 M168 146 L112 110" stroke="#241e1a" stroke-width="6.5" stroke-dasharray="12 7"/>
      <circle cx="90" cy="90" r="68" fill="#f2bd52" opacity="0.28"/>
      <rect x="36" y="36" width="108" height="108" rx="10" fill="#9e1c1c" stroke="#e5ba60" stroke-width="4"/>
      <rect x="46" y="46" width="88" height="88" rx="5" stroke="#fff0c4" stroke-width="1.8" opacity="0.78"/>
      <text x="90" y="114" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="70" fill="#fff5db">破</text>
      </g>
    `,

    arrows: () => `
      ${PAPER_BASE('arrows', '#eae1cf', '#bcab8d')}
      <path d="M0 0 H180 V66 Q126 42 74 62 T0 52 Z" fill="#26211e" opacity="0.65"/>
      ${[
        [24, 18, 108, 102],
        [56, 12, 148, 104],
        [94, 16, 168, 90],
        [14, 54, 104, 144],
        [44, 56, 138, 150],
        [82, 62, 164, 144],
        [26, 98, 92, 164]
      ]
        .map(
          ([x1, y1, x2, y2]) => `
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#1c1815" stroke-width="4.2"/>
        <polygon points="${x2 + 6},${y2 + 6} ${x2 - 12},${y2} ${x2},${y2 - 12}" fill="#7d8a96"/>
        <path d="M${x1 - 4} ${y1 + 6} L${x1 + 10} ${y1 + 10} M${x1 + 6} ${y1 - 4} L${x1 + 10} ${y1 + 10}" stroke="#ad2222" stroke-width="3"/>
      `
        )
        .join('')}
      </g>
    `,

    garden: () => `
      ${PAPER_BASE('garden', '#f6eae2', '#dcc0bc')}
      <circle cx="90" cy="78" r="58" fill="#f7c8c8" opacity="0.5"/>
      <path d="M12 152 Q68 124 128 144 T180 132 V180 H12 Z" fill="#2b7353" opacity="0.46"/>
      <path d="M10 112 C48 92 84 68 164 46" stroke="#422618" stroke-width="7.5"/>
      <path d="M68 80 L94 124" stroke="#422618" stroke-width="4.5"/>
      ${[
        [52, 74, 18],
        [88, 56, 22],
        [128, 50, 18],
        [70, 102, 16],
        [114, 84, 19],
        [148, 72, 14]
      ]
        .map(
          ([cx, cy, r]) => `
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="#de6f82"/>
        <circle cx="${cx - 3}" cy="${cy - 3}" r="${Math.round(r * 0.55)}" fill="#ffd4dc" opacity="0.82"/>
      `
        )
        .join('')}
      <ellipse cx="42" cy="144" rx="7" ry="4" transform="rotate(-24 42 144)" fill="#e88295"/>
      <ellipse cx="136" cy="136" rx="7" ry="4" transform="rotate(22 136 136)" fill="#e88295"/>
      </g>
    `,

    harvest: () => `
      ${PAPER_BASE('harvest', '#f6ebd0', '#d4b77b')}
      <circle cx="90" cy="64" r="56" fill="#ffdf85" opacity="0.48"/>
      <path d="M90 158 C88 106 86 64 90 22" stroke="#966618" stroke-width="6"/>
      <path d="M90 158 C64 114 48 76 42 36" stroke="#ad7820" stroke-width="5"/>
      <path d="M90 158 C116 114 132 76 138 36" stroke="#ad7820" stroke-width="5"/>
      ${[44, 62, 80, 98, 116]
        .map(
          (y) => `
        <ellipse cx="78" cy="${y}" rx="12" ry="6" transform="rotate(-32 78 ${y})" fill="#e0ae3d"/>
        <ellipse cx="102" cy="${y}" rx="12" ry="6" transform="rotate(32 102 ${y})" fill="#f0c556"/>
      `
        )
        .join('')}
      <rect x="64" y="132" width="52" height="16" rx="4" fill="#9c2020" stroke="#f0ce73" stroke-width="2"/>
      </g>
    `,

    detain: () => `
      ${PAPER_BASE('detain', '#efe0cc', '#c7ab8d')}
      <path d="M16 14 H164 V64 Q124 48 90 64 T16 64 Z" fill="#851c22"/>
      <path d="M52 14 V60 M128 14 V60" stroke="#e0b256" stroke-width="3"/>
      <path d="M62 82 V60 C62 36 118 36 118 60 V82" stroke="#362e27" stroke-width="11"/>
      <rect x="42" y="78" width="96" height="76" rx="10" fill="#52311e"/>
      <rect x="52" y="88" width="76" height="56" rx="5" stroke="#cf9938" stroke-width="2.2"/>
      <circle cx="90" cy="116" r="14" fill="#9e1c1c" stroke="#f0c86e" stroke-width="2.2"/>
      <text x="90" y="123" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="20" fill="#fff2d1">困</text>
      </g>
    `,

    storm: () => `
      ${PAPER_BASE('storm', '#d6dae3', '#949eb0')}
      <path d="M18 76 H162 C176 76 178 46 156 40 C150 18 118 10 98 26 C80 14 48 22 44 46 C22 48 10 66 18 76 Z" fill="#262c38"/>
      <polygon points="104,58 62,110 88,110 72,168 128,96 98,96" fill="#ffdc66"/>
      <polygon points="100,66 74,104 94,104 82,148 116,102 96,102" fill="#fff9db"/>
      <path d="M12 180 L44 134 L72 180 Z M124 180 L150 142 L176 180 Z" fill="#1b1f29"/>
      </g>
    `,

    twin: () => `
      ${PAPER_BASE('twin', '#f0e4ce', '#c7b18c')}
      <path d="M22 144 C64 114 114 70 156 26" stroke="#241e19" stroke-width="22" opacity="0.16"/>
      <path d="M38 148 L108 24 L124 34 L54 158 Z" fill="#d4dfe8"/>
      <path d="M72 154 L142 30 L158 40 L88 164 Z" fill="#aebdc9"/>
      <path d="M30 128 L104 148" stroke="#c48d2d" stroke-width="9"/>
      <path d="M44 146 Q26 164 40 172" stroke="#ad2222" stroke-width="5"/>
      </g>
    `,

    hook: () => `
      ${PAPER_BASE('hook', '#efe3cd', '#c7b089')}
      <path d="M26 154 L112 34 C128 14 162 24 154 58 C148 80 124 80 110 66" stroke="#241d17" stroke-width="20" opacity="0.14"/>
      <path d="M38 156 L112 38 C126 16 158 26 148 58 C140 78 116 74 106 58" stroke="#cbd8e0" stroke-width="11"/>
      <path d="M26 132 L62 154" stroke="#c48d2d" stroke-width="10"/>
      <path d="M44 150 Q26 166 20 174" stroke="#ad2222" stroke-width="6"/>
      </g>
    `,

    breaker: () => `
      ${PAPER_BASE('breaker', '#f2e3ca', '#c7ac85')}
      <line x1="36" y1="164" x2="128" y2="26" stroke="#543117" stroke-width="12"/>
      <path d="M98 38 C134 22 164 46 156 96 C134 78 112 72 88 70 Z" fill="#c2cfd9"/>
      <path d="M108 42 C136 32 152 50 148 84" stroke="#ffffff" stroke-width="2.6" opacity="0.72"/>
      <polygon points="128,26 148,18 136,42" fill="#9e2020"/>
      <path d="M84 62 L114 80" stroke="#c48d2d" stroke-width="7"/>
      </g>
    `,

    pike: () => `
      ${PAPER_BASE('pike', '#f2e4cd', '#c7b08b')}
      <line x1="22" y1="164" x2="132" y2="54" stroke="#523117" stroke-width="11"/>
      <polygon points="164,22 138,70 116,48" fill="#d4dfe8"/>
      <path d="M158 28 L128 58" stroke="#ffffff" stroke-width="2.4"/>
      <path d="M114 66 C92 84 98 112 118 116 C108 98 116 86 128 84 Z" fill="#ad2222"/>
      </g>
    `,

    bow: () => `
      ${PAPER_BASE('bow', '#f2e5cd', '#c7af85')}
      <path d="M22 146 Q92 94 162 42" stroke="#211812" stroke-width="22" opacity="0.12"/>
      <path d="M56 22 C126 30 144 68 144 90 C144 112 126 150 56 158" stroke="#6e3e1a" stroke-width="13"/>
      <path d="M56 22 C126 30 144 68 144 90 C144 112 126 150 56 158" stroke="#d9a142" stroke-width="4" stroke-dasharray="14 14"/>
      <line x1="58" y1="26" x2="58" y2="154" stroke="#3b3128" stroke-width="2.4"/>
      <line x1="24" y1="90" x2="156" y2="90" stroke="#1f1914" stroke-width="5.2"/>
      <polygon points="168,90 142,78 142,102" fill="#bd2424"/>
      <path d="M24 90 L38 80 M24 90 L38 100" stroke="#ad2222" stroke-width="4"/>
      </g>
    `,

    mirror: () => `
      ${PAPER_BASE('mirror', '#e8eff2', '#b9c9d1')}
      <path d="M46 34 L90 22 L134 34 L148 152 H32 Z" fill="#d1dfe6"/>
      <circle cx="90" cy="88" r="34" fill="#c28e30"/>
      <circle cx="90" cy="88" r="24" fill="#eaf7fa" stroke="#367282" stroke-width="2.2"/>
      <path d="M90 64 A24 24 0 0 1 90 112 A12 12 0 0 1 90 88 A12 12 0 0 0 90 64 Z" fill="#264557"/>
      <circle cx="90" cy="76" r="3.6" fill="#eaf7fa"/><circle cx="90" cy="100" r="3.6" fill="#264557"/>
      <path d="M18 46 L62 72" stroke="#1e1a18" stroke-width="4"/><circle cx="64" cy="74" r="9" fill="#82e0d4" opacity="0.72"/>
      </g>
    `,

    courser: () => `
      ${PAPER_BASE('courser', '#f4e3d4', '#d1ab8e')}
      <path d="M18 142 Q90 118 164 146" stroke="#851c1c" stroke-width="12" opacity="0.24"/>
      <path d="M32 134 C38 92 64 76 96 72 L120 38 L148 48 L134 80 C148 96 146 124 132 140 H32 Z" fill="#94221c"/>
      <path d="M116 40 C98 48 86 64 74 74" stroke="#24100d" stroke-width="9"/>
      <path d="M60 88 L112 86 L104 120 H54 Z" fill="#c48d2d"/>
      <circle cx="132" cy="54" r="3.5" fill="#fff5d6"/>
      <text x="42" y="54" font-family="'Cinzel',Georgia,serif" font-weight="800" font-size="34" fill="#941c1c">-1</text>
      </g>
    `,

    guard: () => `
      ${PAPER_BASE('guard', '#e5ecf2', '#b5c5d4')}
      <path d="M18 142 Q90 118 164 146" stroke="#1e4670" stroke-width="12" opacity="0.24"/>
      <path d="M32 134 C38 92 64 76 96 72 L120 38 L148 48 L134 80 C148 96 146 124 132 140 H32 Z" fill="#355270"/>
      <path d="M116 40 C98 48 86 64 74 74" stroke="#dce8f2" stroke-width="8"/>
      <path d="M60 88 L112 86 L104 120 H54 Z" fill="#c48d2d"/>
      <circle cx="132" cy="54" r="3.5" fill="#fff5d6"/>
      <text x="36" y="54" font-family="'Cinzel',Georgia,serif" font-weight="800" font-size="34" fill="#1c4773">+1</text>
      </g>
    `
  };

  function renderCardArt(cardType, cls = 'tk-card-art-media') {
    if (cardType && PAINTED_CARDS.has(cardType)) {
      return `<img class="${cls} is-painted-card-img" src="/art/tk/card_${cardType}.jpg" alt="" loading="eager" decoding="sync" draggable="false" />`;
    }
    const fn = CARD_SVG_ART[cardType] || CARD_SVG_ART.dodge;
    return svgWrap(fn(), `${cls} is-painted-card-svg`, '0 0 180 180');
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
      peach: `<path d="M32 14C20 19 16 32 20 44C24 52 32 54 32 54C32 54 40 52 44 44C48 32 44 19 32 14Z" fill="#d94238" stroke="currentColor" stroke-width="2.5"/>`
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
    renderGouyuHp,
    renderJadeOrbs: renderGouyuHp,
    renderRoleToken,
    renderRoleSeal: renderRoleToken,
    renderUiIcon
  };
})();
