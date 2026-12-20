(() => {
  /**
   * Pure penalty calculation matching CONTRACT.md §5.6 (display-only; server is authoritative).
   * 55 => 7, multiples of 11 => 5, multiples of 10 => 3, multiples of 5 => 2, else => 1.
   */
  function cardPenalty(card) {
    const n = Number(card);
    if (!Number.isFinite(n)) return 1;
    if (n === 55) return 7;
    if (n % 11 === 0) return 5;
    if (n % 10 === 0) return 3;
    if (n % 5 === 0) return 2;
    return 1;
  }

  function getPenaltyTier(pts) {
    if (pts >= 7) {
      return {
        tier: 5,
        label: '诅咒酒王',
        woodTop: '#7a1921',
        woodMid: '#581018',
        woodDark: '#36080d',
        staveLine: '#2b0509',
        hoop: '#e8b648',
        hoopEdge: '#7a5210',
        badgeBg: '#7f1d1d',
        badgeBorder: '#fbbf24',
        badgeText: '#fef08a',
        numColor: '#fef08a',
        numStroke: '#3a060b',
        dropColor: '#ff3b4e',
        dropHighlight: '#ffd0d6',
        crackColor: '#1f0306',
        crackGlow: '#fca5a5'
      };
    }
    if (pts >= 5) {
      return {
        tier: 4,
        label: '裂纹烈桶',
        woodTop: '#7c2d23',
        woodMid: '#5c1f19',
        woodDark: '#3b120e',
        staveLine: '#2d0c09',
        hoop: '#475569',
        hoopEdge: '#1e293b',
        badgeBg: '#991b1b',
        badgeBorder: '#fca5a5',
        badgeText: '#fff1f2',
        numColor: '#fff5e6',
        numStroke: '#2d0b08',
        dropColor: '#ef4444',
        dropHighlight: '#fecaca',
        crackColor: '#210705',
        crackGlow: '#f87171'
      };
    }
    if (pts >= 3) {
      return {
        tier: 3,
        label: '醇酿红桶',
        woodTop: '#9c4320',
        woodMid: '#772f16',
        woodDark: '#511d0c',
        staveLine: '#3d1508',
        hoop: '#946233',
        hoopEdge: '#4a2e14',
        badgeBg: '#9a3412',
        badgeBorder: '#fdba74',
        badgeText: '#ffedd5',
        numColor: '#fff8e7',
        numStroke: '#381307',
        dropColor: '#e11d48',
        dropHighlight: '#fda4af',
        crackColor: '#351006',
        crackGlow: '#fb923c'
      };
    }
    if (pts >= 2) {
      return {
        tier: 2,
        label: '琥珀木桶',
        woodTop: '#b06d2e',
        woodMid: '#8a501e',
        woodDark: '#623612',
        staveLine: '#49270c',
        hoop: '#64748b',
        hoopEdge: '#334155',
        badgeBg: '#92400e',
        badgeBorder: '#fcd34d',
        badgeText: '#fef3c7',
        numColor: '#fffbeb',
        numStroke: '#3b1e08',
        dropColor: '#f59e0b',
        dropHighlight: '#fef08a',
        crackColor: '#45230a',
        crackGlow: '#fcd34d'
      };
    }
    return {
      tier: 1,
      label: '橡木轻桶',
      woodTop: '#b8834a',
      woodMid: '#946331',
      woodDark: '#6b441f',
      staveLine: '#503114',
      hoop: '#6b7280',
      hoopEdge: '#374151',
      badgeBg: '#57371b',
      badgeBorder: '#d6b078',
      badgeText: '#f5e6c8',
      numColor: '#fffaf0',
      numStroke: '#36200d',
      dropColor: '#d97706',
      dropHighlight: '#fde68a',
      crackColor: '#4a2b12',
      crackGlow: null
    };
  }

  function renderWineDrops(pts, color, hi) {
    // Draw compact, distinct wine droplets along the bottom band of the barrel
    const count = Math.min(7, Math.max(1, pts));
    const spacing = count >= 7 ? 12.2 : count >= 5 ? 14.5 : 17;
    const startX = 60 - ((count - 1) * spacing) / 2;
    const y = 123;
    let out = '';
    for (let i = 0; i < count; i++) {
      const cx = startX + i * spacing;
      const r = count >= 7 ? 4.3 : count >= 5 ? 4.8 : 5.4;
      out += `
        <path d="M ${cx} ${y - r * 1.45} C ${cx + r * 0.95} ${y - r * 0.15} ${cx + r} ${y + r * 0.65} ${cx} ${y + r} C ${cx - r} ${y + r * 0.65} ${cx - r * 0.95} ${y - r * 0.15} ${cx} ${y - r * 1.45} Z"
              fill="${color}" stroke="#230709" stroke-width="1.35" />
        <ellipse cx="${cx - r * 0.25}" cy="${y + r * 0.1}" rx="${r * 0.24}" ry="${r * 0.36}" fill="${hi}" opacity="0.85" />
      `;
    }
    return out;
  }

  function renderCracks(tier, stroke, glow) {
    if (tier <= 1) return '';
    if (tier === 2) {
      // Subtle single wood hairline crack
      return `<path d="M 88 26 L 83 37 L 87 44" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" opacity="0.72" />`;
    }
    if (tier === 3) {
      return `
        <path d="M 27 28 L 35 41 L 31 51 M 92 102 L 84 91 L 89 82" fill="none" stroke="${stroke}" stroke-width="2.1" stroke-linecap="round" />
        <path d="M 28 29 L 36 41" fill="none" stroke="${glow}" stroke-width="0.9" opacity="0.45" />
      `;
    }
    if (tier === 4) {
      return `
        <path d="M 24 26 L 35 42 L 29 55 L 38 64 M 96 30 L 84 46 L 91 58 M 26 105 L 39 92 L 35 82" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" />
        <path d="M 25 27 L 36 42 L 30 55 M 95 31 L 85 46" fill="none" stroke="${glow}" stroke-width="1.05" opacity="0.55" />
      `;
    }
    // Tier 5 (card 55): dramatic radiating cask fractures + crown crest
    return `
      <path d="M 20 24 L 35 42 L 28 58 L 41 68 M 100 24 L 84 43 L 92 59 L 79 70 M 23 108 L 38 92 L 32 80 M 97 108 L 82 91 L 88 79"
            fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" />
      <path d="M 21 25 L 36 42 L 29 58 M 99 25 L 85 43 L 91 59"
            fill="none" stroke="${glow}" stroke-width="1.2" opacity="0.7" />
      <path d="M 46 21 L 51 11 L 60 17 L 69 11 L 74 21 Z" fill="#fbbf24" stroke="#451a03" stroke-width="1.8" stroke-linejoin="round" />
    `;
  }

  /**
   * Renders an original SVG oak barrel card with giant legible number and escalating penalty marks.
   * @param {number} cardNum - 1..104
   * @param {object} [opts] - { size?: 'sm'|'md'|'lg', compact?: boolean }
   */
  function renderBarrelSvg(cardNum, opts = {}) {
    const n = Number(cardNum) || 0;
    const pts = cardPenalty(n);
    const t = getPenaltyTier(pts);
    const uid = `sb_${n}_${opts.size || 'md'}_${Math.floor(Math.random() * 10000)}`;
    const fontSize = n >= 100 ? 44 : 50;

    return `
      <svg class="sb-barrel-svg" viewBox="0 0 120 152" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}_wood" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="${t.woodDark}" />
            <stop offset="22%" stop-color="${t.woodMid}" />
            <stop offset="50%" stop-color="${t.woodTop}" />
            <stop offset="78%" stop-color="${t.woodMid}" />
            <stop offset="100%" stop-color="${t.woodDark}" />
          </linearGradient>
          <linearGradient id="${uid}_hoop" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="${t.hoopEdge}" />
            <stop offset="30%" stop-color="${t.hoop}" />
            <stop offset="65%" stop-color="${t.hoop}" />
            <stop offset="100%" stop-color="${t.hoopEdge}" />
          </linearGradient>
        </defs>

        <!-- Drop shadow under barrel -->
        <ellipse cx="60" cy="144" rx="42" ry="6" fill="rgba(0,0,0,0.45)" />

        <!-- Barrel Body (curved oak cask silhouette) -->
        <path d="M 23 14 Q 60 5 97 14 Q 112 76 97 136 Q 60 146 23 136 Q 8 76 23 14 Z"
              fill="url(#${uid}_wood)" stroke="#24130a" stroke-width="3.2" />

        <!-- Vertical Wooden Stave Seams -->
        <path d="M 38 11 Q 30 76 38 139 M 60 9 L 60 141 M 82 11 Q 90 76 82 139"
              fill="none" stroke="${t.staveLine}" stroke-width="1.6" opacity="0.65" />

        <!-- Subtle highlight on left oak plank -->
        <path d="M 28 22 Q 20 76 28 128" fill="none" stroke="rgba(255,244,214,0.2)" stroke-width="4" stroke-linecap="round" />

        <!-- Top & Bottom Iron/Brass Hoops -->
        <path d="M 18 33 Q 60 40 102 33 L 104 44 Q 60 51 16 44 Z"
              fill="url(#${uid}_hoop)" stroke="#1b110b" stroke-width="2" />
        <path d="M 16 104 Q 60 111 104 104 L 102 115 Q 60 122 18 115 Z"
              fill="url(#${uid}_hoop)" stroke="#1b110b" stroke-width="2" />

        <!-- Metal Rivets on Hoops -->
        <circle cx="29" cy="39" r="2.2" fill="#e5d5b5" opacity="0.85" />
        <circle cx="60" cy="42" r="2.2" fill="#e5d5b5" opacity="0.85" />
        <circle cx="91" cy="39" r="2.2" fill="#e5d5b5" opacity="0.85" />
        <circle cx="29" cy="110" r="2.2" fill="#e5d5b5" opacity="0.85" />
        <circle cx="60" cy="113" r="2.2" fill="#e5d5b5" opacity="0.85" />
        <circle cx="91" cy="110" r="2.2" fill="#e5d5b5" opacity="0.85" />

        <!-- Wood Cracks scaled by penalty severity -->
        ${renderCracks(t.tier, t.crackColor, t.crackGlow)}

        <!-- Center Parchment/Oak Plaque for Maximum Number Legibility -->
        <rect x="20" y="48" width="80" height="53" rx="12"
              fill="rgba(22, 11, 6, 0.56)" stroke="${t.badgeBorder}" stroke-width="1.8" opacity="0.92" />

        <!-- Giant High-Contrast Barrel Number -->
        <text x="60" y="90" text-anchor="middle"
              font-family="'Cinzel','Noto Serif SC',Georgia,sans-serif"
              font-weight="900" font-size="${fontSize}"
              fill="${t.numColor}" stroke="${t.numStroke}" stroke-width="4" paint-order="stroke">
          ${n}
        </text>

        <!-- Top Penalty Pill Badge -->
        <rect x="37" y="13" width="46" height="19" rx="9"
              fill="${t.badgeBg}" stroke="${t.badgeBorder}" stroke-width="1.6" />
        <text x="60" y="26.5" text-anchor="middle"
              font-family="'Noto Sans SC',sans-serif"
              font-weight="900" font-size="11.5" fill="${t.badgeText}">
          💧 ${pts}分
        </text>

        <!-- Bottom Wine Drop Penalty Marks -->
        ${renderWineDrops(pts, t.dropColor, t.dropHighlight)}
      </svg>
    `;
  }

  function renderBarrelCardBackSvg() {
    return `
      <svg class="sb-barrel-svg" viewBox="0 0 120 152" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="60" cy="144" rx="42" ry="6" fill="rgba(0,0,0,0.4)" />
        <path d="M 23 14 Q 60 5 97 14 Q 112 76 97 136 Q 60 146 23 136 Q 8 76 23 14 Z"
              fill="#3e2719" stroke="#1c0f08" stroke-width="3.2" />
        <path d="M 38 11 Q 30 76 38 139 M 60 9 L 60 141 M 82 11 Q 90 76 82 139"
              fill="none" stroke="#28160d" stroke-width="1.8" />
        <path d="M 18 33 Q 60 40 102 33 L 104 44 Q 60 51 16 44 Z" fill="#64748b" stroke="#1c0f08" stroke-width="2" />
        <path d="M 16 104 Q 60 111 104 104 L 102 115 Q 60 122 18 115 Z" fill="#64748b" stroke="#1c0f08" stroke-width="2" />
        <circle cx="60" cy="75" r="21" fill="#23140b" stroke="#d4a353" stroke-width="2.4" />
        <text x="60" y="84" text-anchor="middle" font-family="'Cinzel',Georgia,serif" font-weight="900" font-size="27" fill="#f3c96b">?</text>
      </svg>
    `;
  }

  function renderBarrelCardHtml(cardNum, opts = {}) {
    const pts = cardPenalty(cardNum);
    const tier = getPenaltyTier(pts).tier;
    const classes = [
      'sb-barrel-card',
      `sb-tier-${tier}`,
      opts.size ? `sb-size-${opts.size}` : '',
      opts.selected ? 'is-selected' : '',
      opts.locked ? 'is-locked' : '',
      opts.disabled ? 'is-disabled' : '',
      opts.isTail ? 'is-tail' : '',
      opts.justPlaced ? 'is-just-placed' : '',
      opts.extraClass || ''
    ]
      .filter(Boolean)
      .join(' ');
    const styleAttr = opts.style ? ` style="${opts.style}"` : '';
    const dataCard = opts.interactive ? ` data-sb-card="${cardNum}"` : '';
    const titleAttr = ` title="第 ${cardNum} 号酒桶（${pts} 罚分）"`;
    return `<div class="${classes}"${dataCard}${styleAttr}${titleAttr}>${renderBarrelSvg(cardNum, opts)}</div>`;
  }

  window.SixthBarrelArt = {
    cardPenalty,
    getPenaltyTier,
    renderBarrelSvg,
    renderBarrelCardBackSvg,
    renderBarrelCardHtml
  };
})();
