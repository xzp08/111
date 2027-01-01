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

  const tiers = {
    1: { tier: 1, label: '橡木轻桶' },
    2: { tier: 2, label: '青藤木桶' },
    3: { tier: 3, label: '紫醇木桶' },
    5: { tier: 4, label: '裂纹烈桶' },
    7: { tier: 5, label: '诅咒酒王' }
  };
  function getPenaltyTier(pts) { return tiers[pts] || tiers[1]; }

  // Five local textures, one number layer. Measure once per glyph string so
  // 100–104 fit the same staves even if the device substitutes a different font.
  const typeface = '900 64px "Cooper Black","Rockwell Extra Bold","Arial Black",sans-serif';
  const metrics = new Map();
  let pen;
  function fit(value, score) {
    const key = (score ? 'score' : 'number') + value;
    if (!metrics.has(key)) {
      pen ||= document.createElement('canvas').getContext('2d');
      pen.font = typeface;
      pen.textAlign = 'center';
      const m = pen.measureText(String(value));
      const width = score ? (value === 1 ? 14 : 17) : value > 99 ? 86 : value > 9 ? 70 : 40;
      const height = score ? 22 : value > 99 ? 42 : 48;
      const sx = width / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
      const sy = height / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
      const cx = (score ? 10 : 60) + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) * sx / 2;
      const cy = (score ? 0 : 76) + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) * sy / 2;
      metrics.set(key, `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
    }
    return metrics.get(key);
  }

  const drop = `<path d="M0 -10C-2 -5 -8 -.7 -8 4A8 7.5 0 0 0 8 4C8 -.7 2 -5 0 -10Z" fill="#b60b29" stroke="#ffce7f" stroke-linejoin="round" stroke-width="1.9"/>
    <path d="M0 -8Q-6 0 -6 3Q0 7 5 2Z" fill="#ff4642"/>
    <ellipse cx="-3" cy=".8" rx="1.5" ry="3.1" fill="#fff9d3" transform="rotate(33 -3 1)"/>
    <path d="M3 7 6 4Q5 9 -1 9Z" fill="#ff7266"/>`;
  const wine = `<svg class="sb-drop" aria-hidden="true" viewBox="-10 -12 20 25">${drop}</svg>`;
  const glass = `<svg class="sb-glass" aria-hidden="true" viewBox="0 0 40 54">
    <g stroke="#361508" stroke-width="2" stroke-linejoin="round">
      <path fill="#c38135" d="M3 5h34v44H3zM8 8v38h24V8Z" fill-rule="evenodd"/>
      <path fill="#48352c" d="M8 8H32Q32 18 21 27Q32 36 32 46H8Q8 36 19 27Q8 18 8 8Z"/>
      <path fill="#ffcf71" d="M2 2h36v6H2z M2 46h36v6H2z"/>
    </g>
    <g fill="#ffca60">
      <path id="sb-timer-fill" d="M10 10h20Q29 17 20 26Q11 17 10 10"/>
      <path id="sb-timer-base" d="M10 44q10 -18 20 0"/>
      <path d="M19.45 25h1.1v19h-1.1z"/>
    </g>
    <path fill="none" stroke="#fff4d0" stroke-width="2" stroke-linecap="round" d="M10 11q1 5 4 8m-3 21 3 -5M5 4h24"/>
  </svg>`;

  function renderBarrelSvg(n) {
    const pts = cardPenalty(n);
    return `<svg class="sb-barrel-svg" viewBox="0 0 120 152" aria-hidden="true" style="font:${typeface.replaceAll('"', "'")}" text-anchor="middle">
      <path fill="#6b3219" d="M20 14Q60 5 100 14Q120 76 100 138Q60 147 20 138Q0 76 20 14"/>
      <image href="/images/sixth-barrel/${pts}.webp" width="120" height="152" preserveAspectRatio="none"/>
      <g transform="${fit(n,false)}" fill="#fff6d6" stroke="#371209" stroke-width="8" stroke-linejoin="round" paint-order="stroke fill">
        <text y="4" fill="#754120">${n}</text>
        <text y="2.2" fill="#ffbf5b" stroke-width="6.4">${n}</text>
        <text stroke="none">${n}</text>
      </g>
      <g class="sb-seal" transform="translate(60 129) scale(1.07)">
        <path d="M-34 -9 -26 -17H26L34 -9V9L26 17H-26L-34 9Z" fill="#733210" transform="translate(0 2)" stroke="#331509" stroke-width="3" stroke-linejoin="round"/>
        <path d="M-34 -9 -26 -17H26L34 -9V9L26 17H-26L-34 9Z" fill="#e1963c" stroke="#441b0c" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M-33 -8 -25 -16H25L33 -8L28 -10H-26Z" fill="#ffe99c"/>
        <path d="M-30.5 -7 -24 -13.5H24L30.5 -7V7L24 13.5H-24L-30.5 7Z" fill="#32150f" stroke="#6f351a" stroke-width="1.6"/>
        <g transform="translate(-12 -1)">${drop}</g>
        <text transform="${fit(pts,true)}" fill="#fff3c9">${pts}</text>
      </g>
    </svg>`;
  }

  // No card argument, tier, number, tooltip or face on the back.
  function renderBarrelCardBackSvg() {
    return `<svg class="sb-barrel-svg" viewBox="0 0 120 152" aria-hidden="true">
      <image href="/images/sixth-barrel/1.webp" width="120" height="152" preserveAspectRatio="none"/>
      <path d="M60 33l35 24v38L60 117 25 95V57Z" fill="#402017" stroke="#30110a" stroke-width="9"/>
      <path d="M60 33l35 24v38L60 117 25 95V57Z" fill="#752529" stroke="#ffcb6d" stroke-width="4"/>
      <path d="M47 73V63a13 13 0 1 1 26 0v10" stroke="#ffdd8d" stroke-width="6" fill="none"/>
      <rect x="39" y="68" width="42" height="30" rx="6" fill="#ffcb69" stroke="#6b2b11" stroke-width="2"/>
      <path fill="#421b12" d="M57 84a5 5 0 1 1 6 0l1 8h-8Z"/>
    </svg>`;
  }

  function renderBarrelCardHtml(n, opts = {}) {
    const pts = cardPenalty(n);
    const cls = `sb-barrel-card sb-size-${opts.size || 'rack'}`;
    const label = `第 ${n} 号酒桶，罚 ${pts} 分`;
    if (!opts.interactive) return `<span class="${cls}" role="img" aria-label="${label}">${renderBarrelSvg(n)}</span>`;
    return `<button class="${cls}" data-sb-card="${n}" type="button" aria-pressed="false"
      aria-label="${label}" style="${opts.style}">${renderBarrelSvg(n)}</button>`;
  }

  window.SixthBarrelArt = {
    cardPenalty, getPenaltyTier, renderBarrelSvg, renderBarrelCardBackSvg, renderBarrelCardHtml, wine, glass
  };
})();
