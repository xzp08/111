(() => {
  // 4 Original Hand-Drawn Fantasy Banquet Fruits + Ornate Golden Bell SVG
  // Strictly aligned with CONTRACT.md FruitCard: fruit in 'fire' | 'ice' | 'star' | 'moon', count in 1..5

  const FRUITS = {
    fire: {
      id: 'fire',
      name: '火焰果',
      accent: '#dc2626',
      tint: '#ffefec',
      border: '#c81e1e',
      desc: '炽红尖焰泪滴果，火舌尖顶与鲜红色一眼辨认。',
      svg: `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M33 3 C36 12 45 16 47 26 C50 23 52 19 52 16 C59 26 57 42 49 51 C44 57 38 60 32 60 C21 60 11 52 10 39 C9 29 14 21 20 15 C19 20 21 24 24 26 C22 16 26 9 33 3 Z" fill="#ef233c" stroke="#2c0a08" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M32 22 C39 28 45 35 44 45 C43 52 38 56 32 56 C25 56 20 51 20 43 C20 35 25 28 32 22 Z" fill="#fb923c"/>
        <path d="M32 34 C36 38 38 43 37 48 C36 52 34 54 32 54 C29 54 27 51 27 47 C27 42 29 38 32 34 Z" fill="#fef08a"/>
        <ellipse cx="21" cy="39" rx="3.4" ry="6" transform="rotate(-14 21 39)" fill="#fff7ed" opacity="0.82"/>
      </svg>`
    },
    ice: {
      id: 'ice',
      name: '冰晶果',
      accent: '#0284c7',
      tint: '#e8f7ff',
      border: '#0369a1',
      desc: '湛蓝尖锐棱柱冰晶，六角几何切面寒光分明。',
      svg: `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <polygon points="32,3 50,18 59,32 50,46 32,61 14,46 5,32 14,18" fill="#0ea5e9" stroke="#08243d" stroke-width="3.6" stroke-linejoin="round"/>
        <polygon points="32,5 48,19 32,32 16,19" fill="#bae6fd"/>
        <polygon points="32,32 56,32 48,45 32,59" fill="#0284c7"/>
        <polygon points="32,32 16,45 8,32 16,19" fill="#38bdf8"/>
        <polygon points="32,14 43,32 32,50 21,32" fill="#e0f2fe" stroke="#0369a1" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="32,17 37,32 32,32 27,32" fill="#ffffff" opacity="0.92"/>
      </svg>`
    },
    star: {
      id: 'star',
      name: '星星果',
      accent: '#ca8a04',
      tint: '#fffbe0',
      border: '#b45309',
      desc: '耀眼明黄锐利五角星，轮廓醒目极易点数。',
      svg: `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <polygon points="32,3 41,21 61,24 46,38 50,59 32,49 14,59 18,38 3,24 23,21" fill="#facc15" stroke="#3a1d04" stroke-width="3.6" stroke-linejoin="round"/>
        <polygon points="32,12 38,25 52,27 42,37 44,50 32,43 20,50 22,37 12,27 26,25" fill="#fef08a"/>
        <polygon points="32,12 38,25 32,32 26,25" fill="#ffffff" opacity="0.88"/>
        <polygon points="32,32 42,37 44,50 32,43" fill="#f59e0b" opacity="0.55"/>
      </svg>`
    },
    moon: {
      id: 'moon',
      name: '月亮果',
      accent: '#6d28d9',
      tint: '#f3ebff',
      border: '#5b21b6',
      desc: '深紫弯弧新月奇果，饱满月牙轮廓绝不混淆。',
      svg: `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M46 6 C22 6 8 20 8 36 C8 51 22 60 44 58 C51 57 56 53 58 48 C47 52 34 49 27 40 C20 31 23 16 39 10 C42 8.5 44.5 7.5 46 6 Z" fill="#7c3aed" stroke="#1e0b3a" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M35 12 C21 17 16 29 19 41 C22 49 30 54 41 53 C32 51 25 45 23 36 C21 26 26 17 35 12 Z" fill="#ddd6fe" opacity="0.85"/>
        <path d="M47 21 L49 25 L53 27 L49 29 L47 33 L45 29 L41 27 L45 25 Z" fill="#e9d5ff" stroke="#1e0b3a" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="53" cy="38" r="2.6" fill="#c4b5fd" stroke="#1e0b3a" stroke-width="1.4"/>
      </svg>`
    }
  };

  // Classic crisp dice-pip coordinates (%) for 1..5 fruits — enlarged for instant recognition on phone & desktop
  const PIP_LAYOUTS = {
    1: [{ x: 50, y: 50, s: 1.52 }],
    2: [
      { x: 30, y: 29, s: 1.15 },
      { x: 70, y: 71, s: 1.15 }
    ],
    3: [
      { x: 27, y: 24, s: 1.04 },
      { x: 50, y: 50, s: 1.04 },
      { x: 73, y: 76, s: 1.04 }
    ],
    4: [
      { x: 27, y: 27, s: 1.03 },
      { x: 73, y: 27, s: 1.03 },
      { x: 27, y: 73, s: 1.03 },
      { x: 73, y: 73, s: 1.03 }
    ],
    5: [
      { x: 25, y: 23, s: 0.93 },
      { x: 75, y: 23, s: 0.93 },
      { x: 50, y: 50, s: 0.97 },
      { x: 25, y: 77, s: 0.93 },
      { x: 75, y: 77, s: 0.93 }
    ]
  };

  const GOLDEN_BELL_SVG = `<svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <radialGradient id="bbBellGold" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stop-color="#fff9db"/>
        <stop offset="35%" stop-color="#facc15"/>
        <stop offset="76%" stop-color="#ca8a04"/>
        <stop offset="100%" stop-color="#78350f"/>
      </radialGradient>
      <linearGradient id="bbBellBase" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#3b2312"/>
        <stop offset="50%" stop-color="#6b4226"/>
        <stop offset="100%" stop-color="#2b170b"/>
      </linearGradient>
    </defs>
    <!-- Wooden / Brass Pedestal Base -->
    <ellipse cx="60" cy="94" rx="46" ry="13" fill="url(#bbBellBase)" stroke="#1a0d06" stroke-width="3.5"/>
    <ellipse cx="60" cy="90" rx="42" ry="10" fill="#a16207" stroke="#1a0d06" stroke-width="2.5"/>
    <!-- Golden Dome -->
    <path d="M22 86 C22 48 36 28 60 28 C84 28 98 48 98 86 Z" fill="url(#bbBellGold)" stroke="#231206" stroke-width="3.8" stroke-linejoin="round"/>
    <!-- Specular shine -->
    <path d="M35 76 C35 52 44 39 55 36" stroke="#fffbeb" stroke-width="6" stroke-linecap="round" opacity="0.72" fill="none"/>
    <circle cx="42" cy="46" r="3.5" fill="#ffffff" opacity="0.9"/>
    <!-- Rim band -->
    <path d="M20 85 Q60 95 100 85" stroke="#fef08a" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <!-- Top Plunger Button -->
    <rect x="55" y="18" width="10" height="12" rx="3" fill="#ca8a04" stroke="#231206" stroke-width="2.6"/>
    <ellipse cx="60" cy="17" rx="14" ry="6" fill="#fde047" stroke="#231206" stroke-width="3"/>
    <ellipse cx="57" cy="15.5" rx="6" ry="2" fill="#fffbeb" opacity="0.85"/>
  </svg>`;

  function renderFruitCardHtml(card, opts = {}) {
    if (!card) return '';
    const f = FRUITS[card.fruit] || FRUITS.fire;
    const count = Math.max(1, Math.min(5, Number(card.count) || 1));
    const pips = PIP_LAYOUTS[count] || PIP_LAYOUTS[1];
    const highlightCls = opts.highlighted ? ' is-replay-highlight' : '';
    const flipCls = opts.justFlipped ? ' is-flip-landing' : '';
    const sizeCls = opts.mini ? ' is-mini' : '';

    const pipsHtml = pips
      .map(
        (p) =>
          `<span class="bb-fruit-pip" style="left:${p.x}%;top:${p.y}%;--pip-scale:${p.s};">${f.svg}</span>`
      )
      .join('');

    return `
      <div class="bb-face-card fruit-${f.id}${highlightCls}${flipCls}${sizeCls}" style="--fruit-accent:${f.accent};--fruit-tint:${f.tint};--fruit-border:${f.border};" data-card-id="${card.id || ''}" data-fruit="${f.id}" data-count="${count}">
        <div class="bb-card-inner-frame">
          ${pipsHtml}
        </div>
      </div>
    `;
  }

  window.BanquetBellArt = {
    FRUITS,
    GOLDEN_BELL_SVG,
    renderFruitCardHtml
  };
})();
