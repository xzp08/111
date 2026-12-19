(() => {
  // 4 Original Hand-Drawn Fantasy Banquet Fruits + Ornate Golden Bell SVG
  // Strictly aligned with CONTRACT.md FruitCard: fruit in 'fire' | 'ice' | 'star' | 'moon', count in 1..5

  const FRUITS = {
    fire: {
      id: 'fire',
      name: '火焰果',
      accent: '#dc2626',
      tint: '#fff1ed',
      border: '#b91c1c',
      desc: '炽热红焰果，鲜红饱满，一眼辨认。',
      svg: `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M32 6 C35 13 42 15 40 22 C44 19 47 14 48 11 C53 20 51 28 45 31 C42 26 37 22 32 22 C27 22 22 26 19 31 C13 28 11 20 16 11 C17 14 20 19 24 22 C22 15 29 13 32 6 Z" fill="#f97316" stroke="#2c1008" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M32 20 C46 20 54 31 52 44 C50 54 41 60 32 60 C23 60 14 54 12 44 C10 31 18 20 32 20 Z" fill="#ef4444" stroke="#2c1008" stroke-width="3.2"/>
        <path d="M32 24 C40 24 45 31 44 40 C43 46 38 51 32 51 C26 51 21 46 20 40 C19 31 24 24 32 24 Z" fill="#fb923c" opacity="0.5"/>
        <ellipse cx="23" cy="34" rx="4.5" ry="7.5" transform="rotate(-18 23 34)" fill="#fef08a" opacity="0.88"/>
        <circle cx="39" cy="46" r="2.6" fill="#fef08a" opacity="0.72"/>
      </svg>`
    },
    ice: {
      id: 'ice',
      name: '冰晶果',
      accent: '#0284c7',
      tint: '#eef9ff',
      border: '#0369a1',
      desc: '剔透棱面冰晶果，湛蓝寒光清晰可见。',
      svg: `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M26 17 L32 7 L38 17 L48 13 L42 23 H22 L16 13 Z" fill="#bae6fd" stroke="#0b233b" stroke-width="2.8" stroke-linejoin="round"/>
        <polygon points="32,18 52,32 45,56 19,56 12,32" fill="#38bdf8" stroke="#0b233b" stroke-width="3.2" stroke-linejoin="round"/>
        <polygon points="32,18 43,32 32,54 21,32" fill="#7dd3fc" opacity="0.75"/>
        <polygon points="32,18 52,32 43,32" fill="#0284c7" opacity="0.55"/>
        <polygon points="12,32 21,32 19,56" fill="#0369a1" opacity="0.45"/>
        <path d="M24 29 L28 24 L29 31 Z" fill="#ffffff" opacity="0.92"/>
        <circle cx="38" cy="41" r="2.6" fill="#ffffff" opacity="0.85"/>
      </svg>`
    },
    star: {
      id: 'star',
      name: '星星果',
      accent: '#d97706',
      tint: '#fffbeb',
      border: '#b45309',
      desc: '饱满金黄五角星星果，光芒醒目好数。',
      svg: `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M32 7 C35 7 37 10 36 14 H28 C27 10 29 7 32 7 Z" fill="#16a34a" stroke="#2d1904" stroke-width="2.6"/>
        <polygon points="32,12 40,25 55,27 44,38 47,54 32,46 17,54 20,38 9,27 24,25" fill="#facc15" stroke="#2d1904" stroke-width="3.2" stroke-linejoin="round"/>
        <polygon points="32,19 37,28 47,30 40,37 42,46 32,41 22,46 24,37 17,30 27,28" fill="#fef08a" opacity="0.75"/>
        <circle cx="27" cy="30" r="3" fill="#ffffff" opacity="0.9"/>
      </svg>`
    },
    moon: {
      id: 'moon',
      name: '月亮果',
      accent: '#7c3aed',
      tint: '#f5f0ff',
      border: '#6d28d9',
      desc: '深紫新月奇果，银紫月晕轮廓分明。',
      svg: `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M40 12 C24 12 13 24 14 39 C15 52 27 59 41 56 C48 54 53 49 55 43 C48 47 38 46 32 39 C26 32 28 20 38 15 C39 14 40 13 40 12 Z" fill="#8b5cf6" stroke="#1e0f36" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M32 16 C22 20 18 31 21 41 C23 48 31 53 39 52 C32 50 26 44 25 36 C24 27 27 20 32 16 Z" fill="#ddd6fe" opacity="0.78"/>
        <circle cx="46" cy="24" r="3.6" fill="#fde047" stroke="#1e0f36" stroke-width="2"/>
        <circle cx="51" cy="34" r="2.2" fill="#fef08a"/>
      </svg>`
    }
  };

  // Classic crisp dice-pip coordinates (%) for 1..5 fruits so players can count at a glance on mobile & desktop
  const PIP_LAYOUTS = {
    1: [{ x: 50, y: 50, s: 1.38 }],
    2: [
      { x: 31, y: 31, s: 1.05 },
      { x: 69, y: 69, s: 1.05 }
    ],
    3: [
      { x: 28, y: 26, s: 0.96 },
      { x: 50, y: 50, s: 0.96 },
      { x: 72, y: 74, s: 0.96 }
    ],
    4: [
      { x: 30, y: 30, s: 0.92 },
      { x: 70, y: 30, s: 0.92 },
      { x: 30, y: 70, s: 0.92 },
      { x: 70, y: 70, s: 0.92 }
    ],
    5: [
      { x: 26, y: 26, s: 0.84 },
      { x: 74, y: 26, s: 0.84 },
      { x: 50, y: 50, s: 0.86 },
      { x: 26, y: 74, s: 0.84 },
      { x: 74, y: 74, s: 0.84 }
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
