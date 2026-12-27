(() => {
  // 36 100% original flat-storybook SVG portraits for 《怪咖运动会》(Freak Games)
  // Bold dark ink outlines (#1e140e), distinct silhouettes, colors, and props.
  // Zero external images or copyrighted assets.

  const INK = '#1d140e';

  const RARITY_META = {
    common: { label: '普通', color: '#94a3b8' },
    rare: { label: '稀有', color: '#38bdf8' },
    epic: { label: '史诗', color: '#a855f7' },
    legendary: { label: '传说', color: '#f59e0b' }
  };

  const CATEGORY_META = {
    move: { label: '移动', icon: '💨' },
    disrupt: { label: '干扰', icon: '⚡' },
    dice: { label: '骰子', icon: '🎲' },
    special: { label: '特殊', icon: '✨' }
  };

  // Helper to wrap SVG body with styled backdrop
  function wrapSvg(bg1, bg2, body, size = '100%') {
    return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="120" height="120" rx="16" fill="${bg1}"/>
      <circle cx="60" cy="64" r="46" fill="${bg2}" opacity="0.52"/>
      ${body}
    </svg>`;
  }

  const ART_SPECS = {
    swift_rabbit: ['#0c4a6e', '#38bdf8', `
      <ellipse cx="42" cy="30" rx="9" ry="26" transform="rotate(-14 42 30)" fill="#f8fafc" stroke="${INK}" stroke-width="3.5"/>
      <ellipse cx="42" cy="32" rx="4" ry="17" transform="rotate(-14 42 32)" fill="#fda4af"/>
      <ellipse cx="78" cy="30" rx="9" ry="26" transform="rotate(14 78 30)" fill="#f8fafc" stroke="${INK}" stroke-width="3.5"/>
      <ellipse cx="78" cy="32" rx="4" ry="17" transform="rotate(14 78 32)" fill="#fda4af"/>
      <circle cx="60" cy="68" r="28" fill="#f8fafc" stroke="${INK}" stroke-width="3.5"/>
      <path d="M32 58 Q60 44 88 58" fill="#ef4444" stroke="${INK}" stroke-width="3"/>
      <path d="M88 56 L108 48 L104 60 Z" fill="#ef4444" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="49" cy="69" r="4" fill="${INK}"/><circle cx="71" cy="69" r="4" fill="${INK}"/>
      <ellipse cx="60" cy="76" rx="4" ry="3" fill="#fb7185"/>
      <path d="M54 83 Q60 88 66 83" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <path d="M12 72 H28 M8 82 H24" stroke="#bae6fd" stroke-width="3.5" stroke-linecap="round"/>`],

    grandpa_turtle: ['#14532d', '#4ade80', `
      <path d="M22 76 C22 42 98 42 98 76 Z" fill="#15803d" stroke="${INK}" stroke-width="3.5"/>
      <path d="M38 74 L48 52 L72 52 L82 74" fill="#22c55e" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="60" cy="78" r="21" fill="#86efac" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="51" cy="75" r="7" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="69" cy="75" r="7" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
      <line x1="58" y1="75" x2="62" y2="75" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="51" cy="75" r="2.5" fill="${INK}"/><circle cx="69" cy="75" r="2.5" fill="${INK}"/>
      <path d="M44 86 Q60 99 76 86 Q68 92 60 90 Q52 92 44 86 Z" fill="#f8fafc" stroke="${INK}" stroke-width="2"/>`],

    spring_shoes: ['#78350f', '#fbbf24', `
      <path d="M38 102 L52 92 L38 82 L52 72" stroke="#cbd5e1" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M68 102 L82 92 L68 82 L82 72" stroke="#cbd5e1" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M24 68 Q24 44 48 44 H76 Q96 44 96 68 L98 76 H22 Z" fill="#f59e0b" stroke="${INK}" stroke-width="3.5"/>
      <rect x="22" y="70" width="76" height="9" rx="3" fill="#fef3c7" stroke="${INK}" stroke-width="2.8"/>
      <path d="M46 44 L54 24 L68 38 L78 24 L82 44" fill="#ef4444" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="48" cy="58" r="4" fill="${INK}"/><circle cx="72" cy="58" r="4" fill="${INK}"/>
      <path d="M56 64 Q60 68 64 64" stroke="${INK}" stroke-width="2.5" fill="none"/>`],

    unlucky_egg: ['#831843', '#f472b6', `
      <ellipse cx="60" cy="68" rx="28" ry="34" fill="#fef3c7" stroke="${INK}" stroke-width="3.5"/>
      <path d="M36 52 L48 60 L58 49 L70 61 L84 52" stroke="${INK}" stroke-width="3" fill="none" stroke-linejoin="round"/>
      <path d="M42 28 Q50 18 60 24 Q70 18 78 28 Q84 36 74 39 H46 Q36 36 42 28 Z" fill="#64748b" stroke="${INK}" stroke-width="2.8"/>
      <path d="M60 39 L55 48 H62 L58 56" stroke="#facc15" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M46 72 L53 76 L46 80 M74 72 L67 76 L74 80" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M52 88 Q60 82 68 88" stroke="${INK}" stroke-width="2.8" fill="none" stroke-linecap="round"/>`],

    banana_peel: ['#713f12', '#facc15', `
      <path d="M60 24 C44 48 20 68 18 92 C36 86 48 80 60 72 C72 80 84 86 102 92 C100 68 76 48 60 24 Z" fill="#facc15" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M60 28 C52 54 44 76 38 96 C50 92 70 92 82 96 C76 76 68 54 60 28 Z" fill="#fef08a" stroke="${INK}" stroke-width="3"/>
      <rect x="55" y="16" width="10" height="12" rx="3" fill="#78350f" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="52" cy="64" r="3.5" fill="${INK}"/><circle cx="68" cy="64" r="3.5" fill="${INK}"/>
      <path d="M52 74 Q60 80 68 74" stroke="${INK}" stroke-width="2.8" fill="none" stroke-linecap="round"/>
      <path d="M47 58 L56 61 M73 58 L64 61" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`],

    magnet_monster: ['#7f1d1d', '#f87171', `
      <path d="M28 40 V68 C28 92 92 92 92 68 V40 H74 V66 C74 75 46 75 46 66 V40 Z" fill="#ef4444" stroke="${INK}" stroke-width="3.5"/>
      <rect x="28" y="28" width="18" height="14" rx="2" fill="#e2e8f0" stroke="${INK}" stroke-width="3"/>
      <rect x="74" y="28" width="18" height="14" rx="2" fill="#e2e8f0" stroke="${INK}" stroke-width="3"/>
      <circle cx="50" cy="76" r="5" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="50" cy="76" r="2.2" fill="${INK}"/>
      <circle cx="70" cy="76" r="5" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="70" cy="76" r="2.2" fill="${INK}"/>
      <path d="M52 18 L60 28 L68 18" stroke="#fde047" stroke-width="3.5" fill="none" stroke-linecap="round"/>`],

    bulldozer: ['#7c2d12', '#fb923c', `
      <rect x="26" y="42" width="54" height="38" rx="6" fill="#f59e0b" stroke="${INK}" stroke-width="3.5"/>
      <rect x="34" y="50" width="24" height="16" rx="3" fill="#bae6fd" stroke="${INK}" stroke-width="2.5"/>
      <path d="M80 46 H94 C102 46 102 82 94 82 H80 Z" fill="#94a3b8" stroke="${INK}" stroke-width="3.5"/>
      <rect x="20" y="78" width="66" height="18" rx="9" fill="#334155" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="34" cy="87" r="4" fill="#cbd5e1"/><circle cx="53" cy="87" r="4" fill="#cbd5e1"/><circle cx="72" cy="87" r="4" fill="#cbd5e1"/>
      <circle cx="67" cy="60" r="3.5" fill="${INK}"/>`],

    exchange_student: ['#4c1d95', '#a78bfa', `
      <circle cx="60" cy="64" r="26" fill="#fde68a" stroke="${INK}" stroke-width="3.5"/>
      <path d="M32 54 C36 32 84 32 88 54 H32 Z" fill="#6366f1" stroke="${INK}" stroke-width="3.5"/>
      <rect x="26" y="52" width="68" height="8" rx="4" fill="#4f46e5" stroke="${INK}" stroke-width="3"/>
      <rect x="40" y="88" width="40" height="20" rx="6" fill="#8b5cf6" stroke="${INK}" stroke-width="3"/>
      <circle cx="50" cy="66" r="3.8" fill="${INK}"/><circle cx="70" cy="66" r="3.8" fill="${INK}"/>
      <path d="M52 76 Q60 82 68 76" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <path d="M18 32 H34 M30 27 L35 32 L30 37 M102 32 H86 M90 27 L85 32 L90 37" stroke="#fde047" stroke-width="3" fill="none" stroke-linecap="round"/>`],

    lucky_star: ['#064e3b', '#34d399', `
      <polygon points="60,16 72,44 102,46 79,66 86,96 60,80 34,96 41,66 18,46 48,44" fill="#facc15" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="50" cy="56" r="4" fill="${INK}"/><circle cx="70" cy="56" r="4" fill="${INK}"/>
      <circle cx="44" cy="64" r="4" fill="#fb7185" opacity="0.65"/><circle cx="76" cy="64" r="4" fill="#fb7185" opacity="0.65"/>
      <path d="M53 67 Q60 73 67 67" stroke="${INK}" stroke-width="2.8" fill="none" stroke-linecap="round"/>`],

    oracle: ['#1e1b4b', '#818cf8', `
      <path d="M60 18 L24 94 H96 Z" fill="#4338ca" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="60" cy="62" r="20" fill="#1e293b" stroke="${INK}" stroke-width="3"/>
      <ellipse cx="60" cy="62" rx="14" ry="8" fill="#e0e7ff"/>
      <circle cx="60" cy="62" r="5" fill="#6366f1"/>
      <circle cx="60" cy="62" r="2" fill="${INK}"/>
      <circle cx="60" cy="92" r="14" fill="#a5b4fc" stroke="${INK}" stroke-width="3"/>`],

    gambler: ['#4c0519', '#fb7185', `
      <rect x="34" y="16" width="52" height="32" rx="4" fill="#1e293b" stroke="${INK}" stroke-width="3.5"/>
      <rect x="24" y="44" width="72" height="9" rx="4" fill="#be123c" stroke="${INK}" stroke-width="3"/>
      <rect x="36" y="54" width="48" height="44" rx="10" fill="#f8fafc" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="48" cy="68" r="4" fill="${INK}"/><circle cx="72" cy="68" r="4" fill="${INK}"/>
      <circle cx="60" cy="78" r="4.5" fill="#e11d48"/>
      <circle cx="48" cy="88" r="4" fill="${INK}"/><circle cx="72" cy="88" r="4" fill="${INK}"/>`],

    twins: ['#164e63', '#22d3ee', `
      <circle cx="42" cy="64" r="22" fill="#67e8f9" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="78" cy="64" r="22" fill="#fde047" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="36" cy="62" r="3" fill="${INK}"/><circle cx="48" cy="62" r="3" fill="${INK}"/>
      <path d="M37 72 Q42 76 47 72" stroke="${INK}" stroke-width="2.4" fill="none"/>
      <circle cx="72" cy="62" r="3" fill="${INK}"/><circle cx="84" cy="62" r="3" fill="${INK}"/>
      <path d="M73 72 Q78 76 83 72" stroke="${INK}" stroke-width="2.4" fill="none"/>
      <path d="M52 38 Q60 24 68 38" stroke="#f8fafc" stroke-width="3.5" fill="none" stroke-linecap="round"/>`],

    sisyphus: ['#292524', '#a8a29e', `
      <circle cx="68" cy="52" r="30" fill="#78716c" stroke="${INK}" stroke-width="3.5"/>
      <path d="M54 38 L66 44 L76 36 M52 60 L64 66" stroke="#44403c" stroke-width="2.5" fill="none"/>
      <circle cx="32" cy="76" r="14" fill="#fed7aa" stroke="${INK}" stroke-width="3"/>
      <path d="M24 92 L42 82 L46 98 H22 Z" fill="#dc2626" stroke="${INK}" stroke-width="2.8"/>
      <circle cx="36" cy="74" r="2.5" fill="${INK}"/>
      <text x="58" y="60" font-size="22" font-weight="900" fill="#fef3c7" stroke="${INK}" stroke-width="1">6</text>`],

    scavenger: ['#422006', '#eab308', `
      <rect x="30" y="34" width="60" height="58" rx="14" fill="#a16207" stroke="${INK}" stroke-width="3.5"/>
      <polygon points="44,24 50,36 62,36 52,44 56,56 44,48 32,56 36,44 26,36 38,36" fill="#facc15" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="60" cy="68" r="18" fill="#fef3c7" stroke="${INK}" stroke-width="3"/>
      <circle cx="53" cy="66" r="3.2" fill="${INK}"/><circle cx="67" cy="66" r="3.2" fill="${INK}"/>
      <path d="M54 75 Q60 80 66 75" stroke="${INK}" stroke-width="2.5" fill="none"/>`],

    mystery_egg: ['#500724', '#f472b6', `
      <ellipse cx="60" cy="64" rx="30" ry="38" fill="#fff7ed" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="46" cy="52" r="7" fill="#f472b6" opacity="0.75"/>
      <circle cx="74" cy="48" r="6" fill="#38bdf8" opacity="0.75"/>
      <circle cx="70" cy="80" r="8" fill="#facc15" opacity="0.75"/>
      <text x="48" y="76" font-size="34" font-weight="900" fill="${INK}">?</text>`],

    giant_baby: ['#881337', '#fda4af', `
      <circle cx="60" cy="64" r="32" fill="#fecdd3" stroke="${INK}" stroke-width="3.5"/>
      <path d="M52 32 Q60 18 68 32" stroke="#f59e0b" stroke-width="4" fill="none" stroke-linecap="round"/>
      <ellipse cx="46" cy="58" rx="6" ry="4" fill="${INK}"/><ellipse cx="74" cy="58" rx="6" ry="4" fill="${INK}"/>
      <path d="M40 62 Q32 82 38 92 M80 62 Q88 82 82 92" stroke="#38bdf8" stroke-width="6" fill="none" stroke-linecap="round"/>
      <ellipse cx="60" cy="78" rx="14" ry="11" fill="#e11d48" stroke="${INK}" stroke-width="3"/>`],

    shadow: ['#0f172a', '#475569', `
      <path d="M60 20 C34 20 26 48 26 98 L40 86 L52 98 L60 86 L68 98 L80 86 L94 98 C94 48 86 20 60 20 Z" fill="#1e293b" stroke="#94a3b8" stroke-width="3"/>
      <ellipse cx="48" cy="54" rx="6" ry="4" fill="#38bdf8"/><ellipse cx="72" cy="54" rx="6" ry="4" fill="#38bdf8"/>`],

    rubber_band: ['#4c0519', '#f43f5e', `
      <ellipse cx="60" cy="62" rx="40" ry="20" fill="none" stroke="#e11d48" stroke-width="14"/>
      <ellipse cx="60" cy="62" rx="40" ry="20" fill="none" stroke="${INK}" stroke-width="3"/>
      <circle cx="48" cy="62" r="4" fill="${INK}"/><circle cx="72" cy="62" r="4" fill="${INK}"/>
      <path d="M54 70 Q60 76 66 70" stroke="${INK}" stroke-width="2.5" fill="none"/>`],

    roadblock: ['#7c2d12', '#fb923c', `
      <polygon points="60,18 28,94 92,94" fill="#ea580c" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <polygon points="48,46 72,46 77,58 43,58" fill="#f8fafc" stroke="${INK}" stroke-width="2"/>
      <polygon points="38,70 82,70 87,82 33,82" fill="#f8fafc" stroke="${INK}" stroke-width="2"/>
      <rect x="20" y="92" width="80" height="10" rx="3" fill="#334155" stroke="${INK}" stroke-width="3"/>`],

    cheerleader: ['#7c2d12', '#fdba74', `
      <circle cx="24" cy="58" r="18" fill="#facc15" stroke="${INK}" stroke-width="3"/>
      <circle cx="96" cy="58" r="18" fill="#f43f5e" stroke="${INK}" stroke-width="3"/>
      <circle cx="60" cy="60" r="24" fill="#fed7aa" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="51" cy="58" r="3.5" fill="${INK}"/><circle cx="69" cy="58" r="3.5" fill="${INK}"/>
      <path d="M50 68 Q60 78 70 68" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`],

    jinx_crow: ['#0f172a', '#64748b', `
      <ellipse cx="60" cy="66" rx="28" ry="26" fill="#1e293b" stroke="${INK}" stroke-width="3.5"/>
      <polygon points="48,68 72,68 60,88" fill="#f59e0b" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="48" cy="56" r="5" fill="#facc15"/><circle cx="72" cy="56" r="5" fill="#facc15"/>
      <circle cx="48" cy="56" r="2.2" fill="${INK}"/><circle cx="72" cy="56" r="2.2" fill="${INK}"/>`],

    portal_cat: ['#2e1065', '#a855f7', `
      <circle cx="60" cy="62" r="38" fill="#581c87" stroke="#c084fc" stroke-width="5"/>
      <circle cx="60" cy="62" r="24" fill="#1e1b4b" stroke="#38bdf8" stroke-width="4" stroke-dasharray="10 6"/>
      <polygon points="44,44 50,28 58,42" fill="#e9d5ff" stroke="${INK}" stroke-width="2.5"/>
      <polygon points="76,44 70,28 62,42" fill="#e9d5ff" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="52" cy="60" r="3.5" fill="#fde047"/><circle cx="68" cy="60" r="3.5" fill="#fde047"/>`],

    goalkeeper: ['#082f49', '#38bdf8', `
      <rect x="20" y="34" width="24" height="32" rx="10" fill="#facc15" stroke="${INK}" stroke-width="3.5"/>
      <rect x="76" y="34" width="24" height="32" rx="10" fill="#facc15" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="60" cy="66" r="24" fill="#0284c7" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="51" cy="62" r="4" fill="#fff"/><circle cx="69" cy="62" r="4" fill="#fff"/>
      <circle cx="51" cy="62" r="2" fill="${INK}"/><circle cx="69" cy="62" r="2" fill="${INK}"/>
      <path d="M52 75 H68" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`],

    benchwarmer: ['#1a2e05', '#a3e635', `
      <rect x="20" y="78" width="80" height="12" rx="3" fill="#92400e" stroke="${INK}" stroke-width="3"/>
      <circle cx="60" cy="54" r="24" fill="#84cc16" stroke="${INK}" stroke-width="3.5"/>
      <text x="50" y="62" font-size="22" font-weight="900" fill="#fff" stroke="${INK}" stroke-width="1">99</text>
      <path d="M26 36 L38 26 M94 36 L82 26" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>`],

    snail_express: ['#042f2e', '#2dd4bf', `
      <circle cx="52" cy="56" r="26" fill="#0d9488" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="52" cy="56" r="14" fill="#5eead4" stroke="${INK}" stroke-width="2.5"/>
      <path d="M24 84 H86 C96 84 96 68 84 68 H70" fill="#fde68a" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="88" cy="74" r="3" fill="${INK}"/>`],

    rocket_duck: ['#713f12', '#fde047', `
      <circle cx="58" cy="60" r="26" fill="#facc15" stroke="${INK}" stroke-width="3.5"/>
      <ellipse cx="82" cy="64" rx="12" ry="7" fill="#f97316" stroke="${INK}" stroke-width="3"/>
      <path d="M22 66 L36 56 V76 Z" fill="#ef4444" stroke="${INK}" stroke-width="3"/>
      <circle cx="66" cy="52" r="4" fill="${INK}"/>`],

    sleepy_bear: ['#451a03', '#d97706', `
      <circle cx="38" cy="40" r="12" fill="#92400e" stroke="${INK}" stroke-width="3"/>
      <circle cx="82" cy="40" r="12" fill="#92400e" stroke="${INK}" stroke-width="3"/>
      <circle cx="60" cy="64" r="28" fill="#b45309" stroke="${INK}" stroke-width="3.5"/>
      <ellipse cx="60" cy="72" rx="12" ry="9" fill="#fde68a" stroke="${INK}" stroke-width="2.5"/>
      <path d="M44 58 H54 M66 58 H76" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
      <text x="80" y="34" font-size="18" font-weight="900" fill="#bae6fd">Z</text>`],

    mirror_fox: ['#4a044e', '#e879f9', `
      <polygon points="30,30 52,48 34,62" fill="#c026d3" stroke="${INK}" stroke-width="3"/>
      <polygon points="90,30 68,48 86,62" fill="#c026d3" stroke="${INK}" stroke-width="3"/>
      <polygon points="60,92 30,52 90,52" fill="#e2e8f0" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="48" cy="62" r="3.5" fill="${INK}"/><circle cx="72" cy="62" r="3.5" fill="${INK}"/>`],

    pogo_frog: ['#052e16', '#4ade80', `
      <circle cx="42" cy="44" r="12" fill="#22c55e" stroke="${INK}" stroke-width="3"/>
      <circle cx="78" cy="44" r="12" fill="#22c55e" stroke="${INK}" stroke-width="3"/>
      <circle cx="42" cy="44" r="5" fill="#fff"/><circle cx="78" cy="44" r="5" fill="#fff"/>
      <circle cx="42" cy="44" r="2.5" fill="${INK}"/><circle cx="78" cy="44" r="2.5" fill="${INK}"/>
      <ellipse cx="60" cy="70" rx="30" ry="22" fill="#22c55e" stroke="${INK}" stroke-width="3.5"/>
      <path d="M44 74 Q60 84 76 74" stroke="${INK}" stroke-width="3" fill="none"/>`],

    cactus_pal: ['#052e16', '#22c55e', `
      <rect x="46" y="26" width="28" height="72" rx="14" fill="#15803d" stroke="${INK}" stroke-width="3.5"/>
      <rect x="24" y="46" width="22" height="16" rx="8" fill="#15803d" stroke="${INK}" stroke-width="3"/>
      <rect x="74" y="54" width="22" height="16" rx="8" fill="#15803d" stroke="${INK}" stroke-width="3"/>
      <circle cx="54" cy="52" r="3" fill="${INK}"/><circle cx="66" cy="52" r="3" fill="${INK}"/>`],

    wind_kite: ['#0c4a6e', '#7dd3fc', `
      <polygon points="60,16 96,56 60,96 24,56" fill="#0ea5e9" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <line x1="60" y1="16" x2="60" y2="96" stroke="#f8fafc" stroke-width="2.5"/>
      <line x1="24" y1="56" x2="96" y2="56" stroke="#f8fafc" stroke-width="2.5"/>
      <circle cx="50" cy="50" r="3.5" fill="${INK}"/><circle cx="70" cy="50" r="3.5" fill="${INK}"/>`],

    bubble_crab: ['#7c2d12', '#fdba74', `
      <circle cx="28" cy="40" r="14" fill="#ef4444" stroke="${INK}" stroke-width="3"/>
      <circle cx="92" cy="40" r="14" fill="#ef4444" stroke="${INK}" stroke-width="3"/>
      <ellipse cx="60" cy="68" rx="30" ry="20" fill="#fb923c" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="48" cy="62" r="4" fill="${INK}"/><circle cx="72" cy="62" r="4" fill="${INK}"/>`],

    disco_owl: ['#3b0764', '#c084fc', `
      <ellipse cx="60" cy="64" rx="28" ry="30" fill="#9333ea" stroke="${INK}" stroke-width="3.5"/>
      <rect x="34" y="48" width="22" height="14" rx="4" fill="#facc15" stroke="${INK}" stroke-width="3"/>
      <rect x="64" y="48" width="22" height="14" rx="4" fill="#38bdf8" stroke="${INK}" stroke-width="3"/>
      <polygon points="54,68 66,68 60,78" fill="#f97316" stroke="${INK}" stroke-width="2.5"/>`],

    iron_dwarf: ['#1e293b', '#94a3b8', `
      <path d="M28 58 C28 28 92 28 92 58 Z" fill="#64748b" stroke="${INK}" stroke-width="3.5"/>
      <rect x="24" y="54" width="72" height="10" rx="3" fill="#cbd5e1" stroke="${INK}" stroke-width="3"/>
      <path d="M32 66 Q60 106 88 66 Z" fill="#f8fafc" stroke="${INK}" stroke-width="3"/>
      <circle cx="48" cy="68" r="3.5" fill="${INK}"/><circle cx="72" cy="68" r="3.5" fill="${INK}"/>`],

    gold_piggy: ['#881337', '#fda4af', `
      <circle cx="60" cy="64" r="30" fill="#fb7185" stroke="${INK}" stroke-width="3.5"/>
      <ellipse cx="60" cy="70" rx="13" ry="9" fill="#fecdd3" stroke="${INK}" stroke-width="3"/>
      <circle cx="55" cy="70" r="2.5" fill="${INK}"/><circle cx="65" cy="70" r="2.5" fill="${INK}"/>
      <circle cx="48" cy="54" r="3.5" fill="${INK}"/><circle cx="72" cy="54" r="3.5" fill="${INK}"/>
      <rect x="48" y="28" width="24" height="6" rx="2" fill="#facc15" stroke="${INK}" stroke-width="2"/>`],

    confetti_bee: ['#422006', '#fde047', `
      <ellipse cx="44" cy="40" rx="14" ry="10" fill="#e0f2fe" stroke="${INK}" stroke-width="2.5"/>
      <ellipse cx="76" cy="40" rx="14" ry="10" fill="#e0f2fe" stroke="${INK}" stroke-width="2.5"/>
      <ellipse cx="60" cy="66" rx="28" ry="22" fill="#facc15" stroke="${INK}" stroke-width="3.5"/>
      <rect x="44" y="45" width="9" height="42" fill="${INK}"/><rect x="64" y="45" width="9" height="42" fill="${INK}"/>
      <circle cx="38" cy="62" r="3.5" fill="${INK}"/>`],

    cupid: ['#831843', '#f472b6', `
      <path d="M26 56 C10 40 12 24 28 32 C22 42 26 48 36 52 Z" fill="#fff1f2" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M94 56 C110 40 108 24 92 32 C98 42 94 48 84 52 Z" fill="#fff1f2" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <ellipse cx="60" cy="21" rx="16" ry="5" fill="none" stroke="#fde047" stroke-width="3.5"/>
      <circle cx="60" cy="56" r="24" fill="#ffe4e6" stroke="${INK}" stroke-width="3.5"/>
      <path d="M38 48 C44 30 76 30 82 48 C72 40 48 40 38 48 Z" fill="#f59e0b" stroke="${INK}" stroke-width="2.8"/>
      <circle cx="51" cy="56" r="3.5" fill="${INK}"/><circle cx="69" cy="56" r="3.5" fill="${INK}"/>
      <circle cx="44" cy="63" r="4" fill="#fb7185" opacity="0.65"/><circle cx="76" cy="63" r="4" fill="#fb7185" opacity="0.65"/>
      <path d="M54 66 Q60 72 66 66" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M26 84 Q60 108 94 84" fill="none" stroke="#fbbf24" stroke-width="5" stroke-linecap="round"/>
      <line x1="26" y1="84" x2="94" y2="84" stroke="#fef3c7" stroke-width="2"/>
      <line x1="60" y1="74" x2="60" y2="104" stroke="#f43f5e" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M60 71 C55 64 46 68 50 75 L60 84 L70 75 C74 68 65 64 60 71 Z" fill="#f43f5e" stroke="${INK}" stroke-width="2.2"/>`],

    postman: ['#1e3a8a', '#60a5fa', `
      <path d="M28 48 C30 24 90 24 92 48 Z" fill="#2563eb" stroke="${INK}" stroke-width="3.5"/>
      <rect x="24" y="45" width="72" height="9" rx="4" fill="#1d4ed8" stroke="${INK}" stroke-width="3"/>
      <circle cx="60" cy="36" r="6" fill="#fde047" stroke="${INK}" stroke-width="2"/>
      <circle cx="60" cy="64" r="22" fill="#ffedd5" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="51" cy="63" r="3.5" fill="${INK}"/><circle cx="69" cy="63" r="3.5" fill="${INK}"/>
      <path d="M54 72 Q60 77 66 72" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <rect x="28" y="80" width="64" height="28" rx="6" fill="#f8fafc" stroke="${INK}" stroke-width="3.2"/>
      <path d="M30 82 L60 98 L90 82" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
      <circle cx="60" cy="95" r="5.5" fill="#ef4444" stroke="${INK}" stroke-width="2"/>
      <path d="M8 62 H22 M12 72 H24" stroke="#93c5fd" stroke-width="3.5" stroke-linecap="round"/>`],

    cheer_captain: ['#7c2d12', '#fb923c', `
      <circle cx="24" cy="78" r="14" fill="#facc15" stroke="${INK}" stroke-width="3"/>
      <path d="M18 72 L30 84 M30 72 L18 84" stroke="#b45309" stroke-width="2.2"/>
      <circle cx="54" cy="58" r="24" fill="#fed7aa" stroke="${INK}" stroke-width="3.5"/>
      <path d="M31 49 Q54 37 77 49 L77 56 Q54 46 31 56 Z" fill="#ef4444" stroke="${INK}" stroke-width="2.6"/>
      <circle cx="46" cy="59" r="3.5" fill="${INK}"/><circle cx="62" cy="59" r="3.5" fill="${INK}"/>
      <path d="M47 69 Q54 76 61 69" stroke="${INK}" stroke-width="2.8" fill="none" stroke-linecap="round"/>
      <polygon points="68,66 102,48 102,88 68,74" fill="#f97316" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
      <rect x="64" y="64" width="8" height="14" rx="2" fill="#fef3c7" stroke="${INK}" stroke-width="2.4"/>
      <path d="M107 56 Q113 68 107 80 M113 50 Q120 68 113 86" stroke="#fde047" stroke-width="3" fill="none" stroke-linecap="round"/>`],

    shadow_clone: ['#1e1b4b', '#818cf8', `
      <ellipse cx="44" cy="64" rx="22" ry="30" fill="#312e81" stroke="${INK}" stroke-width="3" opacity="0.72"/>
      <ellipse cx="74" cy="64" rx="24" ry="32" fill="#1e293b" stroke="${INK}" stroke-width="3.5"/>
      <path d="M52 50 C58 32 90 32 96 50 L94 64 H54 Z" fill="#4f46e5" stroke="${INK}" stroke-width="3"/>
      <ellipse cx="64" cy="58" rx="4.5" ry="3" fill="#fde047"/>
      <ellipse cx="82" cy="58" rx="4.5" ry="3" fill="#fde047"/>
      <path d="M24 94 Q44 82 54 96 M56 96 Q74 84 96 96" stroke="#a5b4fc" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="34" cy="40" r="4" fill="#c7d2fe"/><circle cx="24" cy="56" r="3" fill="#c7d2fe"/>`],

    gardener: ['#14532d', '#4ade80', `
      <path d="M22 50 Q60 22 98 50 Q60 40 22 50 Z" fill="#eab308" stroke="${INK}" stroke-width="3.2"/>
      <path d="M36 44 C40 24 80 24 84 44 Z" fill="#facc15" stroke="${INK}" stroke-width="3.2"/>
      <circle cx="60" cy="66" r="22" fill="#fde68a" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="51" cy="64" r="3.4" fill="${INK}"/><circle cx="69" cy="64" r="3.4" fill="${INK}"/>
      <path d="M53 74 Q60 80 67 74" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <rect x="34" y="84" width="52" height="24" rx="6" fill="#16a34a" stroke="${INK}" stroke-width="3"/>
      <circle cx="90" cy="84" r="10" fill="#f472b6" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="90" cy="84" r="4.5" fill="#fde047" stroke="${INK}" stroke-width="1.8"/>`],

    courier: ['#164e63', '#22d3ee', `
      <path d="M30 46 C34 24 86 24 90 46 Z" fill="#0891b2" stroke="${INK}" stroke-width="3.5"/>
      <path d="M26 46 H98 L90 54 H30 Z" fill="#0e7490" stroke="${INK}" stroke-width="2.8"/>
      <circle cx="60" cy="62" r="21" fill="#ffedd5" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="52" cy="61" r="3.4" fill="${INK}"/><circle cx="68" cy="61" r="3.4" fill="${INK}"/>
      <path d="M54 70 Q60 75 66 70" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <rect x="28" y="76" width="64" height="32" rx="5" fill="#d97706" stroke="${INK}" stroke-width="3.2"/>
      <path d="M28 88 H92 M60 76 V108" stroke="#fef3c7" stroke-width="4"/>
      <path d="M10 64 H24 M6 74 H22" stroke="#67e8f9" stroke-width="3.5" stroke-linecap="round"/>`]
  };

  const WEATHER_SVGS = {
    sunny: `<circle cx="32" cy="32" r="12" fill="#facc15" stroke="${INK}" stroke-width="2.6"/><path d="M32 8V15M32 49V56M8 32H15M49 32H56M15 15L20 20M44 44L49 49M49 15L44 20M20 44L15 49" stroke="#f59e0b" stroke-width="3.2" stroke-linecap="round"/>`,
    tailwind: `<path d="M10 24H42C48 24 50 16 44 14C40 13 38 17 39 19M10 34H50C55 34 56 42 50 44C46 45 44 41 45 39M14 44H34" stroke="#38bdf8" stroke-width="3.6" fill="none" stroke-linecap="round"/><path d="M48 28L56 34L48 40" stroke="#0284c7" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    headwind: `<path d="M54 24H22C16 24 14 16 20 14C24 13 26 17 25 19M54 34H14C9 34 8 42 14 44C18 45 20 41 19 39M50 44H30" stroke="#94a3b8" stroke-width="3.6" fill="none" stroke-linecap="round"/><path d="M16 28L8 34L16 40" stroke="#475569" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    rain_mud: `<path d="M16 32H47C52 32 54 24 48 21C47 14 39 11 33 15C28 11 19 14 18 21C12 22 12 32 16 32Z" fill="#475569" stroke="${INK}" stroke-width="2.4"/><path d="M22 39L19 48M32 39L29 50M42 39L39 48" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="round"/><ellipse cx="32" cy="54" rx="18" ry="4" fill="#78350f"/>`,
    icy_track: `<path d="M32 10V54M13 21L51 43M51 21L13 43" stroke="#38bdf8" stroke-width="3.4" stroke-linecap="round"/><path d="M26 15L32 20L38 15M26 49L32 44L38 49" stroke="#bae6fd" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    magic_fog: `<path d="M12 24Q22 16 32 24T52 24M10 36Q22 28 34 36T54 36M16 48Q26 42 36 48T50 48" stroke="#c084fc" stroke-width="3.8" fill="none" stroke-linecap="round"/><circle cx="22" cy="14" r="3" fill="#fde047"/><circle cx="46" cy="16" r="2.5" fill="#f0abfc"/>`
  };

  const ITEM_SVGS = {
    banana_item: `<path d="M32 12C22 26 11 36 10 50C20 46 27 42 32 38C37 42 44 46 54 50C53 36 42 26 32 12Z" fill="#facc15" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><rect x="29" y="8" width="6" height="7" rx="2" fill="#78350f" stroke="${INK}" stroke-width="2"/>`,
    spring_item: `<path d="M22 54L36 48L22 42L36 36" stroke="#cbd5e1" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M16 34Q16 18 32 18H44Q52 18 52 34H16Z" fill="#f59e0b" stroke="${INK}" stroke-width="2.5"/><path d="M32 18L38 8L44 18" fill="#ef4444" stroke="${INK}" stroke-width="2"/>`,
    swap_ticket: `<rect x="10" y="16" width="44" height="32" rx="6" fill="#c084fc" stroke="${INK}" stroke-width="2.5"/><path d="M20 27H42M37 22L43 27L37 32M44 37H22M27 32L21 37L27 42" stroke="#fff" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    amulet: `<path d="M32 10L50 18V33C50 44 42 52 32 56C22 52 14 44 14 33V18Z" fill="#22c55e" stroke="${INK}" stroke-width="2.6"/><path d="M32 18L36 28L45 32L36 36L32 46L28 36L19 32L28 28Z" fill="#fde047" stroke="${INK}" stroke-width="1.6"/>`,
    lucky_dice: `<rect x="10" y="20" width="24" height="24" rx="5" fill="#fef3c7" stroke="${INK}" stroke-width="2.4"/><rect x="30" y="14" width="24" height="24" rx="5" fill="#fde047" stroke="${INK}" stroke-width="2.4"/><circle cx="22" cy="32" r="2.8" fill="#dc2626"/><circle cx="37" cy="21" r="2.2" fill="${INK}"/><circle cx="47" cy="21" r="2.2" fill="${INK}"/><circle cx="42" cy="26" r="2.2" fill="${INK}"/><circle cx="37" cy="31" r="2.2" fill="${INK}"/><circle cx="47" cy="31" r="2.2" fill="${INK}"/>`,
    dizzy_soup: `<path d="M14 32H50C49 45 42 52 32 52C22 52 15 45 14 32Z" fill="#7c3aed" stroke="${INK}" stroke-width="2.5"/><ellipse cx="32" cy="32" rx="18" ry="5" fill="#c084fc" stroke="${INK}" stroke-width="2.2"/><path d="M24 22Q21 15 26 11M36 20Q39 14 34 9" stroke="#e9d5ff" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
  };

  function getWeatherSvg(weatherId, size = '32px') {
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${WEATHER_SVGS[weatherId] || WEATHER_SVGS.sunny}</svg>`;
  }

  function getItemSvg(itemId, size = '32px') {
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${ITEM_SVGS[itemId] || ITEM_SVGS.spring_item}</svg>`;
  }

  function getFlowerSvg(size = '26px') {
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <line x1="32" y1="34" x2="32" y2="56" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="22" cy="48" rx="8" ry="4" transform="rotate(-25 22 48)" fill="#4ade80" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="18" r="8" fill="#f472b6" stroke="${INK}" stroke-width="2"/>
      <circle cx="21" cy="27" r="8" fill="#f472b6" stroke="${INK}" stroke-width="2"/>
      <circle cx="43" cy="27" r="8" fill="#f472b6" stroke="${INK}" stroke-width="2"/>
      <circle cx="25" cy="37" r="8" fill="#f472b6" stroke="${INK}" stroke-width="2"/>
      <circle cx="39" cy="37" r="8" fill="#f472b6" stroke="${INK}" stroke-width="2"/>
      <circle cx="32" cy="28" r="7" fill="#fde047" stroke="${INK}" stroke-width="2.2"/>
    </svg>`;
  }

  function getPortraitSvg(racerId, size = '100%') {
    const spec = ART_SPECS[racerId];
    if (spec) return wrapSvg(spec[0], spec[1], spec[2], size);
    return wrapSvg('#334155', '#94a3b8', `<circle cx="60" cy="60" r="28" fill="#cbd5e1" stroke="${INK}" stroke-width="3.5"/>`, size);
  }

  function renderRacerCardHtml(racer, opts = {}) {
    const rarity = RARITY_META[racer.rarity] || RARITY_META.common;
    const cat = CATEGORY_META[racer.category] || CATEGORY_META.special;
    const selectedClass = opts.selected ? ' is-selected' : '';
    const usedClass = opts.used ? ' is-used' : '';
    const disabledClass = opts.disabled ? ' is-disabled' : '';
    const compactClass = opts.compact ? ' is-compact' : '';
    const satOutBadge = opts.satOutLastRace ? '<span class="fg-mini-pill bonus">⚡ 替补+2</span>' : '';
    const usedBadge = opts.eliminated
      ? '<span class="fg-used-stamp is-retired">💐 光荣谢幕</span>'
      : opts.used
        ? '<span class="fg-used-stamp">已出战</span>'
        : opts.relayLeg
          ? `<span class="fg-used-stamp is-relay">第 ${opts.relayLeg} 棒</span>`
          : '';

    return `
      <div class="fg-racer-card rarity-${racer.rarity}${selectedClass}${usedClass}${disabledClass}${compactClass}" data-racer-id="${racer.id}">
        <div class="fg-card-top">
          <span class="fg-cat-chip">${cat.icon} ${cat.label}</span>
          <span class="fg-rarity-dot" style="color:${rarity.color}">${rarity.label}</span>
        </div>
        <div class="fg-card-art">
          ${getPortraitSvg(racer.id)}
          ${usedBadge}
        </div>
        <div class="fg-card-body">
          <div class="fg-card-name">${racer.name}</div>
          <div class="fg-card-timing">${racer.timing || '被动'}</div>
          <div class="fg-card-desc">${racer.desc || ''}</div>
          ${satOutBadge}
        </div>
        ${opts.showInspect ? `<button type="button" class="fg-inspect-btn" data-inspect-racer="${racer.id}" title="查看详情">🔍</button>` : ''}
      </div>
    `;
  }

  window.FreakPortraits = {
    getPortraitSvg,
    getWeatherSvg,
    getItemSvg,
    getFlowerSvg,
    renderRacerCardHtml,
    RARITY_META,
    CATEGORY_META
  };
})();
