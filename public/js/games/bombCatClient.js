(() => {
  const CAT_TYPES = new Set([
    'cat_taco',
    'cat_melon',
    'cat_beard',
    'cat_rainbow',
    'cat_potato'
  ]);

  const CARD_SORT_ORDER = {
    defuse: 1,
    nope: 2,
    attack: 3,
    skip: 4,
    future: 5,
    shuffle: 6,
    favor: 7,
    shield: 8,
    copycat: 9,
    swap: 10,
    peek: 11,
    clover: 12,
    pass_bomb: 13,
    seal: 14,
    coin: 15,
    cat_taco: 20,
    cat_melon: 21,
    cat_beard: 22,
    cat_rainbow: 23,
    cat_potato: 24
  };

  const CARD_SVGS = {
    bomb: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M52 21 C57 11, 66 10, 70 15" stroke="#1f1712" stroke-width="3.2" stroke-linecap="round"/>
      <polygon points="71,15 76,9 73,17 79,19 72,21 73,27 68,21 63,23 67,17" fill="#facc15" stroke="#dc2626" stroke-width="1.5"/>
      <path d="M22 33 L18 16 L33 25 Z" fill="#2b211e" stroke="#1f1712" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M56 33 L60 16 L45 25 Z" fill="#2b211e" stroke="#1f1712" stroke-width="2.6" stroke-linejoin="round"/>
      <circle cx="39" cy="47" r="24" fill="#2b211e" stroke="#1f1712" stroke-width="3"/>
      <path d="M25 38 C28 33, 35 33, 38 37" stroke="#f8fafc" stroke-width="2" stroke-linecap="round" opacity="0.28"/>
      <ellipse cx="30" cy="46" rx="5.2" ry="6" fill="#fde047" stroke="#1f1712" stroke-width="2"/>
      <ellipse cx="48" cy="46" rx="5.2" ry="6" fill="#fde047" stroke="#1f1712" stroke-width="2"/>
      <path d="M30 43 V49 M48 43 V49" stroke="#1f1712" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M24 38 L35 42 M54 38 L43 42" stroke="#ef4444" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M33 57 Q39 52 45 57" stroke="#fca5a5" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M12 46 H20 M13 52 H20 M58 46 H66 M58 52 H65" stroke="#1f1712" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    defuse: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10 54 C24 54, 28 42, 37 44" stroke="#dc2626" stroke-width="5" stroke-linecap="round"/>
      <path d="M46 44 C56 42, 60 54, 72 54" stroke="#dc2626" stroke-width="5" stroke-linecap="round"/>
      <path d="M40 33 L44 39 L38 41 L43 48" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M28 18 L54 46 M54 18 L28 46" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M28 18 L54 46 M54 18 L28 46" stroke="#1f1712" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="41" cy="32" r="3" fill="#1f1712"/>
      <circle cx="24" cy="18" r="8" fill="#10b981" stroke="#1f1712" stroke-width="2.6"/>
      <circle cx="24" cy="18" r="3.5" fill="#dff5e8"/>
      <circle cx="58" cy="18" r="8" fill="#10b981" stroke="#1f1712" stroke-width="2.6"/>
      <circle cx="58" cy="18" r="3.5" fill="#dff5e8"/>
      <path d="M25 65 L35 72 L56 56" stroke="#15803d" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
    attack: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <polygon points="46,8 22,44 38,44 30,72 60,34 43,34" fill="#fb923c" stroke="#1f1712" stroke-width="3" stroke-linejoin="round"/>
      <path d="M14 22 C20 26, 23 32, 24 38" stroke="#c2410c" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M10 30 C16 34, 19 39, 20 45" stroke="#c2410c" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M62 46 C67 51, 70 57, 71 63" stroke="#c2410c" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M55 52 C60 57, 63 62, 64 68" stroke="#c2410c" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="62" cy="19" r="5" fill="#fde047" stroke="#1f1712" stroke-width="2"/>
    </svg>`,
    skip: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 54 C20 22, 52 20, 62 42" stroke="#2563eb" stroke-width="7" stroke-linecap="round"/>
      <path d="M14 54 C20 22, 52 20, 62 42" stroke="#1f1712" stroke-width="2.5" stroke-linecap="round"/>
      <polygon points="68,48 66,30 51,42" fill="#38bdf8" stroke="#1f1712" stroke-width="2.6" stroke-linejoin="round"/>
      <ellipse cx="40" cy="59" rx="12" ry="9" fill="#93c5fd" stroke="#1f1712" stroke-width="2.4"/>
      <circle cx="30" cy="49" r="3.6" fill="#93c5fd" stroke="#1f1712" stroke-width="2"/>
      <circle cx="40" cy="46" r="3.6" fill="#93c5fd" stroke="#1f1712" stroke-width="2"/>
      <circle cx="50" cy="49" r="3.6" fill="#93c5fd" stroke="#1f1712" stroke-width="2"/>
      <path d="M10 38 H20 M8 45 H17" stroke="#60a5fa" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`,
    favor: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="18" y="34" width="44" height="34" rx="6" fill="#f472b6" stroke="#1f1712" stroke-width="2.8"/>
      <rect x="14" y="25" width="52" height="12" rx="4" fill="#ec4899" stroke="#1f1712" stroke-width="2.8"/>
      <rect x="35" y="25" width="10" height="43" fill="#fde047" stroke="#1f1712" stroke-width="2.4"/>
      <path d="M40 25 C31 11, 20 15, 25 24 C29 27, 36 26, 40 25 Z" fill="#fde047" stroke="#1f1712" stroke-width="2.4"/>
      <path d="M40 25 C49 11, 60 15, 55 24 C51 27, 44 26, 40 25 Z" fill="#fde047" stroke="#1f1712" stroke-width="2.4"/>
      <path d="M16 14 C16 10, 22 10, 22 14 C22 17, 16 20, 16 20 C16 20, 10 17, 10 14 C10 10, 16 10, 16 14 Z" fill="#f43f5e" stroke="#1f1712" stroke-width="1.6"/>
      <path d="M66 16 C66 13, 71 13, 71 16 C71 19, 66 21, 66 21 C66 21, 61 19, 61 16 C61 13, 66 13, 66 16 Z" fill="#f43f5e" stroke="#1f1712" stroke-width="1.6"/>
    </svg>`,
    future: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="23" y="60" width="34" height="10" rx="4" fill="#6b21a8" stroke="#1f1712" stroke-width="2.6"/>
      <circle cx="40" cy="38" r="24" fill="#a855f7" stroke="#1f1712" stroke-width="2.8"/>
      <path d="M24 38 C30 28, 50 28, 56 38 C50 48, 30 48, 24 38 Z" fill="#faf5ff" stroke="#1f1712" stroke-width="2.4"/>
      <circle cx="40" cy="38" r="7.5" fill="#fde047" stroke="#1f1712" stroke-width="2.2"/>
      <ellipse cx="40" cy="38" rx="2.3" ry="5.5" fill="#1f1712"/>
      <path d="M14 18 L16 12 L18 18 L24 20 L18 22 L16 28 L14 22 L8 20 Z" fill="#fde047" stroke="#1f1712" stroke-width="1.3"/>
      <circle cx="66" cy="18" r="3.5" fill="#fde047" stroke="#1f1712" stroke-width="1.5"/>
    </svg>`,
    shuffle: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="14" y="16" width="24" height="32" rx="5" transform="rotate(-12 14 16)" fill="#99f6e4" stroke="#1f1712" stroke-width="2.5"/>
      <rect x="44" y="14" width="24" height="32" rx="5" transform="rotate(12 44 14)" fill="#5eead4" stroke="#1f1712" stroke-width="2.5"/>
      <path d="M14 58 C28 58, 34 32, 56 32" stroke="#0d9488" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M14 34 C28 34, 34 58, 56 58" stroke="#0f766e" stroke-width="5.5" stroke-linecap="round"/>
      <polygon points="65,32 53,24 53,40" fill="#14b8a6" stroke="#1f1712" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="65,58 53,50 53,66" fill="#0d9488" stroke="#1f1712" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`,
    nope: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="28" fill="#1c1816" stroke="#f7c948" stroke-width="5"/>
      <circle cx="40" cy="40" r="20" fill="none" stroke="#f7c948" stroke-width="2" stroke-dasharray="4 3"/>
      <path d="M22 22 L58 58" stroke="#f7c948" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M31 48 V31 C31 28 36 28 36 31 V40 V27 C36 24 41 24 41 27 V40 V29 C41 26 46 26 46 29 V41 V34 C46 31 51 31 51 34 V49 C51 56 45 59 39 59 C33 59 31 54 31 48 Z" fill="#fde047" stroke="#1c1816" stroke-width="2.2" opacity="0.92"/>
      <path d="M20 60 L60 20" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/>
    </svg>`,
    cat_taco: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M26 30 L24 14 L36 22 Z" fill="#fffbeb" stroke="#1f1712" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M54 30 L56 14 L44 22 Z" fill="#fffbeb" stroke="#1f1712" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="40" cy="34" r="16" fill="#fffbeb" stroke="#1f1712" stroke-width="2.6"/>
      <circle cx="34" cy="33" r="2.5" fill="#1f1712"/>
      <circle cx="46" cy="33" r="2.5" fill="#1f1712"/>
      <path d="M37 38 Q40 41 43 38" stroke="#1f1712" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="29" cy="37" r="2.6" fill="#fca5a5"/>
      <circle cx="51" cy="37" r="2.6" fill="#fca5a5"/>
      <path d="M12 52 C14 34, 66 34, 68 52 C68 62, 58 68, 40 68 C22 68, 12 62, 12 52 Z" fill="#facc15" stroke="#1f1712" stroke-width="2.8"/>
      <path d="M17 48 Q26 42 35 48 Q44 42 53 48 Q60 44 64 49" stroke="#22c55e" stroke-width="4" stroke-linecap="round"/>
      <circle cx="28" cy="57" r="2.2" fill="#b45309"/>
      <circle cx="42" cy="59" r="2.2" fill="#b45309"/>
      <circle cx="54" cy="56" r="2.2" fill="#b45309"/>
    </svg>`,
    cat_melon: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="46" r="21" fill="#fff7ed" stroke="#1f1712" stroke-width="2.6"/>
      <path d="M16 42 C18 16, 62 16, 64 42 Z" fill="#16a34a" stroke="#1f1712" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M21 41 C23 22, 57 22, 59 41 Z" fill="#fb7185" stroke="#1f1712" stroke-width="2.2"/>
      <circle cx="32" cy="32" r="2" fill="#1f1712"/>
      <circle cx="40" cy="29" r="2" fill="#1f1712"/>
      <circle cx="48" cy="32" r="2" fill="#1f1712"/>
      <circle cx="32" cy="50" r="2.6" fill="#1f1712"/>
      <circle cx="48" cy="50" r="2.6" fill="#1f1712"/>
      <path d="M36 56 Q40 59 44 56" stroke="#1f1712" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M20 53 H27 M53 53 H60" stroke="#1f1712" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    cat_beard: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M22 30 L19 14 L34 22 Z" fill="#fed7aa" stroke="#1f1712" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M58 30 L61 14 L46 22 Z" fill="#fed7aa" stroke="#1f1712" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="40" cy="38" r="20" fill="#fed7aa" stroke="#1f1712" stroke-width="2.6"/>
      <circle cx="32" cy="35" r="2.8" fill="#1f1712"/>
      <circle cx="48" cy="35" r="6" fill="#fef3c7" stroke="#d97706" stroke-width="2.4"/>
      <circle cx="48" cy="35" r="2.5" fill="#1f1712"/>
      <path d="M18 46 C22 40, 34 40, 40 46 C46 40, 58 40, 62 46 C64 60, 52 70, 40 70 C28 70, 16 60, 18 46 Z" fill="#92400e" stroke="#1f1712" stroke-width="2.6"/>
      <path d="M28 53 C34 50, 46 50, 52 53" stroke="#d97706" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,
    cat_rainbow: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10 56 A30 30 0 0 1 70 56" stroke="#ef4444" stroke-width="6" stroke-linecap="round"/>
      <path d="M16 56 A24 24 0 0 1 64 56" stroke="#facc15" stroke-width="6" stroke-linecap="round"/>
      <path d="M22 56 A18 18 0 0 1 58 56" stroke="#22c55e" stroke-width="6" stroke-linecap="round"/>
      <path d="M28 56 A12 12 0 0 1 52 56" stroke="#3b82f6" stroke-width="5" stroke-linecap="round"/>
      <path d="M27 42 L25 28 L36 35 Z" fill="#ffffff" stroke="#1f1712" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M53 42 L55 28 L44 35 Z" fill="#ffffff" stroke="#1f1712" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="40" cy="48" r="16" fill="#ffffff" stroke="#1f1712" stroke-width="2.6"/>
      <circle cx="34" cy="46" r="2.5" fill="#1f1712"/>
      <circle cx="46" cy="46" r="2.5" fill="#1f1712"/>
      <path d="M36 52 Q40 56 44 52" stroke="#ec4899" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,
    cat_potato: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M25 25 L23 13 L34 20 Z" fill="#d6c2a8" stroke="#1f1712" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M55 25 L57 13 L46 20 Z" fill="#d6c2a8" stroke="#1f1712" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M20 44 C18 24, 30 18, 42 20 C56 22, 64 34, 62 50 C60 66, 46 70, 34 68 C22 66, 22 56, 20 44 Z" fill="#d6c2a8" stroke="#1f1712" stroke-width="2.8"/>
      <circle cx="33" cy="41" r="2.8" fill="#1f1712"/>
      <circle cx="48" cy="41" r="2.8" fill="#1f1712"/>
      <path d="M37 47 Q40.5 50 44 47" stroke="#1f1712" stroke-width="2.3" stroke-linecap="round"/>
      <circle cx="27" cy="46" r="3" fill="#fda4af"/>
      <circle cx="54" cy="46" r="3" fill="#fda4af"/>
      <circle cx="29" cy="58" r="2" fill="#8c735b"/>
      <circle cx="51" cy="56" r="2.4" fill="#8c735b"/>
      <circle cx="42" cy="62" r="1.8" fill="#8c735b"/>
    </svg>`,
    copycat: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="14" y="12" width="52" height="56" rx="10" fill="#ddd6fe" stroke="#1f1712" stroke-width="3"/>
      <line x1="40" y1="12" x2="40" y2="68" stroke="#6d28d9" stroke-width="2.5" stroke-dasharray="4 3"/>
      <circle cx="27" cy="42" r="11" fill="#8b5cf6" stroke="#1f1712" stroke-width="2.4"/>
      <circle cx="53" cy="42" r="11" fill="#a78bfa" stroke="#1f1712" stroke-width="2.4"/>
      <path d="M20 33 L18 24 L26 29 Z M60 33 L62 24 L54 29 Z" fill="#8b5cf6" stroke="#1f1712" stroke-width="2"/>
      <circle cx="27" cy="42" r="2.2" fill="#fff"/>
      <circle cx="53" cy="42" r="2.2" fill="#fff"/>
    </svg>`,
    shield: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M40 10 L66 20 V42 C66 57 54 67 40 72 C26 67 14 57 14 42 V20 Z" fill="#60a5fa" stroke="#1f1712" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M40 18 L58 25 V41 C58 52 50 59 40 63 C30 59 22 52 22 41 V25 Z" fill="#dbeafe" stroke="#1e3a8a" stroke-width="2.4"/>
      <path d="M30 41 L37 48 L51 33" stroke="#1d4ed8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
    swap: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="20" width="24" height="34" rx="5" fill="#fef3c7" stroke="#1f1712" stroke-width="2.6"/>
      <rect x="46" y="26" width="24" height="34" rx="5" fill="#fde68a" stroke="#1f1712" stroke-width="2.6"/>
      <path d="M24 14 H58" stroke="#b45309" stroke-width="5" stroke-linecap="round"/>
      <polygon points="66,14 55,8 55,20" fill="#b45309"/>
      <path d="M56 66 H22" stroke="#1f1712" stroke-width="5" stroke-linecap="round"/>
      <polygon points="14,66 25,60 25,72" fill="#1f1712"/>
    </svg>`,
    peek: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="35" cy="35" r="20" fill="#cffafe" stroke="#1f1712" stroke-width="3.2"/>
      <path d="M22 35 C27 26, 43 26, 48 35 C43 44, 27 44, 22 35 Z" fill="#ffffff" stroke="#0e7490" stroke-width="2.5"/>
      <circle cx="35" cy="35" r="5.5" fill="#0891b2" stroke="#1f1712" stroke-width="2"/>
      <circle cx="35" cy="35" r="2" fill="#1f1712"/>
      <path d="M50 50 L68 68" stroke="#1f1712" stroke-width="8" stroke-linecap="round"/>
      <path d="M50 50 L68 68" stroke="#06b6d4" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
    clover: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="30" cy="28" r="14" fill="#4ade80" stroke="#1f1712" stroke-width="2.8"/>
      <circle cx="50" cy="28" r="14" fill="#22c55e" stroke="#1f1712" stroke-width="2.8"/>
      <circle cx="30" cy="48" r="14" fill="#22c55e" stroke="#1f1712" stroke-width="2.8"/>
      <circle cx="50" cy="48" r="14" fill="#4ade80" stroke="#1f1712" stroke-width="2.8"/>
      <circle cx="40" cy="38" r="7" fill="#15803d"/>
      <path d="M40 44 C40 56, 36 66, 28 72" stroke="#14532d" stroke-width="5" stroke-linecap="round"/>
    </svg>`,
    pass_bomb: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="40" cy="48" rx="22" ry="16" fill="#27272a" stroke="#1f1712" stroke-width="3"/>
      <path d="M58 50 L74 58" stroke="#1f1712" stroke-width="7" stroke-linecap="round"/>
      <path d="M22 26 C30 10, 52 10, 62 24" stroke="#fde047" stroke-width="5.5" stroke-linecap="round"/>
      <polygon points="69,30 65,16 54,26" fill="#fde047" stroke="#1f1712" stroke-width="2"/>
      <text x="40" y="54" text-anchor="middle" font-size="18" font-weight="900" fill="#fb923c">+1</text>
    </svg>`,
    seal: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M26 38 V26 C26 16, 54 16, 54 26 V38" stroke="#cbd5e1" stroke-width="6.5" stroke-linecap="round"/>
      <rect x="18" y="36" width="44" height="32" rx="7" fill="#334155" stroke="#0f172a" stroke-width="3.2"/>
      <circle cx="40" cy="50" r="5" fill="#fde047" stroke="#0f172a" stroke-width="2"/>
      <path d="M40 54 V61" stroke="#fde047" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
    coin: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="28" fill="#facc15" stroke="#1f1712" stroke-width="3.4"/>
      <circle cx="40" cy="40" r="21" fill="#fde047" stroke="#a16207" stroke-width="2.4" stroke-dasharray="5 3"/>
      <text x="40" y="48" text-anchor="middle" font-size="26" font-weight="900" fill="#713f12">★</text>
    </svg>`
  };

  const CARD_DETAILED_RULES = {
    clover: [
      '立即私下查看牌堆顶至多 2 张牌，且<strong>不消耗本回合正常抽牌</strong>。',
      '若其中有【爆炸猫】，必须先逐张按正常规则处理（有拆除则先拆除放回，无拆除直接出局）。',
      '若为 2 张安全牌：必选 1 张留入手牌，另 1 张自选放回牌堆<strong>顶部或底部</strong>。',
      '若仅有 1 张安全牌：可选择留下，或直接放回牌堆顶/底。',
      '抉择限时 <strong>30 秒</strong>，超时自动保留首张安全牌、其余放回牌堆顶部。'
    ],
    copycat: [
      '复制上一张被打出的功能牌效果（不能复制拆除、爆炸猫或复制猫本身）。',
      '若上一张为【索要】【调包】【透视】【封印】【甩锅】等指向牌，复制者需重新指定目标。',
      '平衡限制：同一回合内复制效果最多触发 <strong>1 次</strong>，防止无限连锁。'
    ],
    shield: [
      '<strong>被动牌</strong>，不可主动打出，不占用行动回合。',
      '当你成为【索要】【猫咪偷牌/指定要牌】【调包】【封印】的目标时，弹出 <strong>5 秒响应窗口</strong>。',
      '点击打出即可完全抵消该效果并消耗护盾；超时默认不使用。'
    ],
    swap: [
      '指定 1 名有手牌的存活玩家，双方各随机抽取 1 张手牌互相交换。',
      '不能换走【拆除】牌：若随机抽到拆除则自动重抽；若一方只剩拆除则交换落空并播报。',
      '交换结果仅对当事双方私密播报，不公开进公共日志。'
    ],
    peek: [
      '指定 1 名有手牌的存活玩家，私下查看对方随机 1 张手牌。',
      '仅有你本人能看到具体牌面；目标玩家会收到“被透视”提醒，但不知道你看到的是哪张。'
    ],
    pass_bomb: [
      '仅当你当前<strong>待行动次数 ≥ 2</strong> 时可打出（如被【攻击】叠加时）。',
      '将你的 1 次待行动回合转移给任意其他存活玩家，自己剩余待行动次数 -1。',
      '目标座位将挂起「↪️ 甩锅 +N回合」标记，轮到其行动时自动转入额外回合。'
    ],
    seal: [
      '指定 1 名存活玩家，使其下一个回合<strong>禁止打出任何功能牌</strong>（仅能抽牌结束回合）。',
      '持续时效：<strong>1 回合</strong>（座位显示「🔒 封印 · 剩1回合」，对方回合结束自动解除）。',
      '场上仅剩 2 人时禁止对唯一对手使用封印。'
    ],
    coin: [
      '立即抛掷一枚命运硬币，正反面结果全员可见：',
      '<strong>正面（☀️）</strong>：等同于跳过，本回合免抽牌直接结束 1 次待行动。',
      '<strong>反面（💣）</strong>：立即连续从牌堆抽 2 张牌，逐张判定爆炸猫！'
    ],
    defuse: ['抽到【爆炸猫】时自动消耗并化解危机，秘密选择放回牌堆顶/第二张/底/随机（限时 20 秒）。'],
    nope: ['任意功能牌或猫咪组合打出后的 <strong>5 秒否决窗口</strong>内可打出；奇数张取消原牌、偶数张恢复生效。不可否决拆除与爆炸猫。'],
    attack: ['免抽牌结束当前行动，将下家待行动次数设为「你当前待行动 + 1」（可连续叠加）。'],
    skip: ['不抽牌，立即减少 1 次待行动回合（被攻击剩 2 次时仅消除 1 次）。'],
    future: ['私下查看牌堆顶最多 3 张牌的顺序（仅本人可见）。'],
    shuffle: ['彻底随机打乱当前牌堆剩余牌的顺序。'],
    favor: ['指定 1 名有手牌的存活玩家，由对方自选 1 张手牌交给你。'],
    bomb: ['抽到且无【拆除】立即爆炸出局并弃掉全部手牌！']
  };

  function getCardDetailedRules(card) {
    if (CARD_DETAILED_RULES[card.type]) return CARD_DETAILED_RULES[card.type];
    if (CAT_TYPES.has(card.type)) {
      return [
        '单张打出无效果。',
        '<strong>2 张相同猫咪</strong>：可从任意有手牌的存活玩家手中随机偷取 1 张牌。',
        '<strong>3 张相同猫咪</strong>：指定目标与牌名索要，对方拥有则必须交出（没有则扑空但组合牌照常消耗）。'
      ];
    }
    return [card.desc || '功能卡牌'];
  }

  const REDUCED_MOTION_KEY = 'bc_reduced_motion_v1';

  const PAW_TRAIL_SVG = `<svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="20" cy="25" rx="9" ry="7" fill="#f07b2e" stroke="#2c1416" stroke-width="2.4"/>
    <ellipse cx="10.5" cy="14.5" rx="3.4" ry="4.6" transform="rotate(-18 10.5 14.5)" fill="#ffcf6b" stroke="#2c1416" stroke-width="2.2"/>
    <ellipse cx="16.8" cy="10.2" rx="3.2" ry="4.7" transform="rotate(-6 16.8 10.2)" fill="#ffcf6b" stroke="#2c1416" stroke-width="2.2"/>
    <ellipse cx="23.4" cy="10.2" rx="3.2" ry="4.7" transform="rotate(6 23.4 10.2)" fill="#ffcf6b" stroke="#2c1416" stroke-width="2.2"/>
    <ellipse cx="29.6" cy="14.5" rx="3.4" ry="4.6" transform="rotate(18 29.6 14.5)" fill="#ffcf6b" stroke="#2c1416" stroke-width="2.2"/>
  </svg>`;

  function createNopeCrossSvg(isCounter = false) {
    const strokeMain = isCounter ? '#2e8b57' : '#c42b23';
    const strokeHi = isCounter ? '#86efac' : '#ff8a75';
    return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M18 18 L78 78 M78 18 L18 78" stroke="#2c1416" stroke-width="20" stroke-linecap="round"/>
      <path d="M18 18 L78 78 M78 18 L18 78" stroke="${strokeMain}" stroke-width="13" stroke-linecap="round"/>
      <path d="M22 22 L74 74 M74 22 L22 74" stroke="${strokeHi}" stroke-width="3" stroke-linecap="round" opacity="0.55"/>
    </svg>`;
  }

  function wrapPrivateFlipCard(cardEl, delaySec = 0) {
    const stage = document.createElement('div');
    stage.className = 'bc-flip-stage';
    const inner = document.createElement('div');
    inner.className = 'bc-flip-card';
    inner.style.setProperty('--flip-delay', `${delaySec.toFixed(2)}s`);
    const back = document.createElement('div');
    back.className = 'bc-flip-face-back';
    const front = document.createElement('div');
    front.className = 'bc-flip-face-front';
    front.appendChild(cardEl);
    inner.appendChild(back);
    inner.appendChild(front);
    stage.appendChild(inner);
    return stage;
  }

  function loadReducedMotionPref() {
    try {
      const saved = localStorage.getItem(REDUCED_MOTION_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
      const partyPrefs = JSON.parse(localStorage.getItem('party_prefs') || 'null');
      if (partyPrefs && partyPrefs.motion === false) return true;
    } catch (_) {}
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function saveReducedMotionPref(val) {
    try {
      localStorage.setItem(REDUCED_MOTION_KEY, val ? '1' : '0');
    } catch (_) {}
  }

  function getCardSvg(type) {
    return CARD_SVGS[type] || CARD_SVGS.cat_potato;
  }

  // Do not retry missing assets on every hand refresh. Allow recovery after 30 s.
  const retryArtAfter = new Map();

  // Keep the original SVG visible until the browser can display the illustration.
  function mountCardArt(slot, type, frame = slot) {
    if (slot.dataset.artType === type && slot.querySelector('.bc-card-art')) return;
    slot.dataset.artType = type;
    slot.innerHTML = getCardSvg(type);
    if (!Object.prototype.hasOwnProperty.call(CARD_SVGS, type)) return;

    const standard = '/images/bomb-cat/' + type + '.webp';
    const retina = '/images/bomb-cat/' + type + '@2x.webp';
    const now = Date.now();
    if (retryArtAfter.get(standard) > now) return;
    const art = new Image();
    art.alt = '';
    art.className = 'bc-card-art';
    art.draggable = false;
    art.decoding = 'async';
    if (slot.classList.contains('guide-swatch')) art.loading = 'lazy';
    art.onload = () => {
      frame.classList.remove('pc-card-art-loading');
      if (art.parentNode === slot) frame.classList.add('has-bc-art');
    };
    art.onerror = () => {
      if (art.srcset && art.currentSrc.endsWith(retina)) {
        retryArtAfter.set(retina, Date.now() + 30000);
        art.removeAttribute('srcset');
        return;
      }
      frame.classList.remove('pc-card-art-loading');
      retryArtAfter.set(standard, Date.now() + 30000);
      if (art.parentNode === slot) frame.classList.remove('has-bc-art');
      art.remove();
    };
    if ((retryArtAfter.get(retina) || 0) <= now) art.srcset = standard + ' 1x, ' + retina + ' 2x';
    art.src = standard;
    slot.appendChild(art);
    if (art.complete && art.naturalWidth) {
      frame.classList.remove('pc-card-art-loading');
      frame.classList.add('has-bc-art');
    } else {
      frame.classList.add('pc-card-art-loading');
    }
  }

  function categoryBadgeText(cat) {
    switch (cat) {
      case 'bomb': return '爆炸';
      case 'defuse': return '拆除';
      case 'action': return '功能';
      case 'expansion': return '扩展';
      case 'cat': return '猫咪';
      default: return '牌';
    }
  }

  // Short captions stay on one line. Use these word boundaries when there is no comma.
  const CAPTION_BREAK_BEFORE = {
    defuse: '并放回', favor: '1 张', nope: '功能/', peek: '1张', shield: '索要/'
  };

  function setCardCaption(slot, { type, desc = '' }) {
    const comma = desc.indexOf('，');
    const split = comma >= 0 ? comma + 1 : desc.indexOf(CAPTION_BREAK_BEFORE[type] || '(');
    if (split <= 0 || split === desc.length) {
      slot.textContent = desc;
      return;
    }
    for (const part of [desc.slice(0, split), desc.slice(split)]) {
      const phrase = document.createElement('span');
      phrase.textContent = part;
      slot.appendChild(phrase);
    }
  }

  function createCardElement(
    card,
    {
      clickable = true,
      selected = false,
      mini = false,
      justDrawn = false,
      disabled = false,
      nopeActive = false,
      comboCount = 0
    } = {}
  ) {
    const el = document.createElement('div');
    el.className = `game-card card-type-${card.type}${selected ? ' selected' : ''}${
      mini ? ' discard-mini' : ''
    }${justDrawn ? ' just-drawn' : ''}${disabled ? ' card-disabled' : ''}${
      nopeActive ? ' nope-window-active' : ''
    }`;
    el.dataset.cardId = card.id;
    el.dataset.cardType = card.type;
    if (!clickable) el.style.cursor = 'default';

    const comboHtml =
      comboCount >= 3
        ? '<span class="card-combo-badge triple">×3 可要</span>'
        : comboCount === 2
          ? '<span class="card-combo-badge">×2 可偷</span>'
          : '';

    el.innerHTML = `
      ${comboHtml}
      <div class="card-header">
        <span class="card-name">${card.name}</span>
        <span class="card-cat-dot">${categoryBadgeText(card.category)}</span>
      </div>
      <div class="card-art-stage"></div>
      <div class="card-footer">
        <div class="card-desc"></div>
      </div>
    `;
    setCardCaption(el.querySelector('.card-desc'), card);
    mountCardArt(el.querySelector('.card-art-stage'), card.type, el);
    return el;
  }

  window.GameClients = window.GameClients || {};
  window.GameClients.bomb_cat = {
    id: 'bomb_cat',
    phrases: [
      { label: '😱 别炸我！', text: '别炸我！' },
      { label: '🚫 我有否决', text: '我有否决' },
      { label: '⏳ 快抽牌！', text: '快抽牌！' },
      { label: '🙏 放过我吧', text: '放过我吧' }
    ],
    guideTabLabel: '🃏 卡牌图鉴',
    CAT_TYPES,
    CARD_SORT_ORDER,
    getCardSvg,
    createCardElement,

    init(host) {
      this.host = host;
      this.cardMeta = {};
      this.requestableTypes = [];
      this.selectedCardIds = [];
      this.pendingPlayMode = null;
      this.autoSortHand = true;
      this.lastRoundAnimated = 0;
      this.lastDiscardCardId = null;
      this.recentlyDrawnCardId = null;
      this.nopeRafId = null;
      this.shieldRafId = null;
      this.clockIntervalId = null;
      this.lastTickSecondSounded = null;
      this.fxTimers = window.PlatformUI.createEffectTimers();
      this.stageQueue = [];
      this.stageRunning = false;
      this.lastTargetedId = null;
      this.lastTargetedTimer = null;
      this.alertTimer = null;
      this.cloverSelectedKeepId = null;
      this.seenEffectKeys = new Set();
      this.longPressTimer = null;
      this.suppressNextCardClickUntil = 0;
      this.roomStats = { code: null, parsedLogIds: new Set(), exploded: {}, wins: {} };
      this.reducedMotion = loadReducedMotionPref();
      this.isVisible = false;
      this.lastTurnPlayerId = null;
      this.lastPendingAction = null;
      this.lastSkipResolvedAt = 0;
      this.prevHandIds = new Set();
      this.prevAliveIds = new Set();
      this.newlyExplodedIds = new Set();
      this.stageActiveTimer = null;
      this.bombDramaTimer = null;
      this.nopeStampTimer = null;
      this.defuseFxUntil = 0;
      this.deckCalloutTimer = null;
      this.lastSwapTransferAt = 0;
      this.swapArcSign = 1;

      const $ = (id) => document.getElementById(id);
      this.els = {
        app: $('app'),
        bombFxOverlay: $('bomb-fx-overlay'),
        bcBombDrama: $('bc-bomb-drama'),
        bcBombParticles: $('bc-bomb-particles'),
        bcBombBanner: $('bc-bomb-banner'),
        bcBombCardSlot: $('bc-bomb-card-slot'),
        btnSkipBombFx: $('btn-skip-bomb-fx'),
        nopeStampOverlay: $('nope-stamp-overlay'),
        nopeStampBox: $('nope-stamp-box'),
        nopeTargetCard: $('nope-target-card'),
        nopeCrossStack: $('nope-cross-stack'),
        nopeStampText: $('nope-stamp-text'),
        nopeStackSub: $('nope-stack-sub'),
        bcStageOverlay: $('bc-stage-overlay'),
        bcStageBanner: $('bc-stage-banner'),
        bcStageCardSlot: $('bc-stage-card-slot'),
        bcStageDesc: $('bc-stage-desc'),
        btnSkipStageFx: $('btn-skip-stage-fx'),
        bcAlertBanner: $('bc-target-alert-banner'),
        bcAlertTitle: $('bc-alert-title'),
        bcAlertDesc: $('bc-alert-desc'),
        shieldStampOverlay: $('shield-stamp-overlay'),
        coinFxOverlay: $('coin-fx-overlay'),
        coinDisc: $('coin-disc'),
        coinCaption: $('coin-caption'),
        shieldBanner: $('shield-banner'),
        shieldCountdownText: $('shield-countdown-text'),
        shieldActionDesc: $('shield-action-desc'),
        shieldProgressBar: $('shield-progress-bar'),
        btnShieldUse: $('btn-shield-use'),
        btnShieldSkip: $('btn-shield-skip'),
        modalClover: $('modal-clover'),
        cloverCountdownBadge: $('clover-countdown-badge'),
        cloverModalDesc: $('clover-modal-desc'),
        cloverCardsRow: $('clover-cards-row'),
        btnCloverTop: $('btn-clover-top'),
        btnCloverBottom: $('btn-clover-bottom'),
        modalBcCardDetail: $('modal-bc-card-detail'),
        bcDetailCardSlot: $('bc-detail-card-slot'),
        bcDetailTitle: $('bc-detail-title'),
        bcDetailShort: $('bc-detail-short'),
        bcDetailRules: $('bc-detail-rules'),
        btnBcDetailClose: $('btn-bc-detail-close'),
        modalPeekCard: $('modal-peek-card'),
        peekCardDesc: $('peek-card-desc'),
        peekCardSlot: $('peek-card-slot'),
        btnPeekClose: $('btn-peek-close'),
        favorCountdownBadge: $('favor-countdown-badge'),
        defuseFxOverlay: $('defuse-fx-overlay'),
        defuseFxLabel: $('defuse-fx-label'),
        defuseFxSub: $('defuse-fx-sub'),
        fxFlightLayer: $('fx-flight-layer'),
        fxBoltLayer: $('fx-bolt-layer'),
        watermarks: $('bombcat-watermarks'),
        tableCenter: $('table-center'),
        opponentsLayer: $('opponents-layer'),
        selfSeatBadge: $('self-seat-badge'),
        topCountdownPill: $('top-countdown-pill'),
        gameAliveBadge: $('game-alive-badge'),
        turnBanner: $('turn-banner'),
        directionPill: $('direction-pill'),
        btnDrawPile: $('btn-draw-pile'),
        deckStackBox: $('deck-stack-box'),
        bcDeckCallout: $('bc-deck-callout'),
        deckCount: $('deck-count'),
        bombRiskBadge: $('bomb-risk-badge'),
        discardPreview: $('discard-preview'),
        discardCount: $('discard-count'),
        debugToolbar: $('debug-toolbar'),
        btnSortHand: $('btn-sort-hand'),
        btnMotionToggle: $('btn-bc-motion-toggle'),
        handCountTag: $('hand-count-tag'),
        handHint: $('hand-hint'),
        actionButtons: $('bombcat-action-buttons'),
        btnClearSelect: $('btn-clear-select'),
        btnPlaySelected: $('btn-play-selected'),
        btnDrawAction: $('btn-draw-action'),
        myHand: $('my-hand'),
        cardGuideList: $('card-guide-list'),
        nopeBanner: $('nope-banner'),
        nopeStatusTag: $('nope-status-tag'),
        nopeCountdownText: $('nope-countdown-text'),
        nopeActionDesc: $('nope-action-desc'),
        nopeChainInfo: $('nope-chain-info'),
        nopeProgressBar: $('nope-progress-bar'),
        btnPlayNope: $('btn-play-nope'),
        nopeNoCardTip: $('nope-no-card-tip'),
        modalDefuse: $('modal-defuse'),
        defuseBombArt: $('defuse-bomb-art'),
        defuseCountdownBadge: $('defuse-countdown-badge'),
        defuseDeckCount: $('defuse-deck-count'),
        modalFavorGive: $('modal-favor-give'),
        favorGiveDesc: $('favor-give-desc'),
        favorCardPicker: $('favor-card-picker'),
        modalTarget: $('modal-target'),
        targetModalTitle: $('target-modal-title'),
        targetModalSubtitle: $('target-modal-subtitle'),
        targetPlayerList: $('target-player-list'),
        tripleTypeSection: $('triple-type-section'),
        tripleTypeGrid: $('triple-type-grid'),
        btnTargetCancel: $('btn-target-cancel'),
        btnTargetConfirm: $('btn-target-confirm'),
        modalFuture: $('modal-future'),
        futureCardsRow: $('future-cards-row'),
        btnFutureClose: $('btn-future-close')
      };

      this.bindEvents();
      this.loadCardMeta();
    },

    async loadCardMeta() {
      try {
        const res = await fetch('/api/cards');
        const data = await res.json();
        this.cardMeta = data.cards || {};
        this.requestableTypes = data.requestableTypes || [];
        if (this.host.getState()?.gameType === 'bomb_cat') {
          this.renderGuide();
        }
      } catch (_) {}
    },

    bindEvents() {
      this.els.btnClearSelect.addEventListener('click', () => {
        this.selectedCardIds = [];
        this.renderHand(this.host.getState());
      });
      this.els.btnPlaySelected.addEventListener('click', () => this.handlePlaySelected());
      this.els.btnDrawAction.addEventListener('click', () => this.handleDrawCard());
      this.els.btnDrawPile.addEventListener('click', () => this.handleDrawCard());
      this.els.btnPlayNope.addEventListener('click', () => this.handlePlayNope());

      document.querySelectorAll('.defuse-choice').forEach((btn) => {
        btn.addEventListener('click', () => this.submitDefusePosition(btn.dataset.pos));
      });
      this.els.btnTargetCancel.addEventListener('click', () => {
        this.els.modalTarget.classList.add('hidden');
        this.pendingPlayMode = null;
      });
      this.els.btnTargetConfirm.addEventListener('click', () => this.handleTargetConfirm());
      this.els.btnFutureClose.addEventListener('click', () => {
        this.els.modalFuture.classList.add('hidden');
      });
      this.els.btnShieldUse?.addEventListener('click', () => this.respondShield(true));
      this.els.btnShieldSkip?.addEventListener('click', () => this.respondShield(false));
      this.els.btnCloverTop?.addEventListener('click', () => this.submitClover('top'));
      this.els.btnCloverBottom?.addEventListener('click', () => this.submitClover('bottom'));
      this.els.btnPeekClose?.addEventListener('click', () => {
        this.els.modalPeekCard.classList.add('hidden');
      });
      this.els.btnBcDetailClose?.addEventListener('click', () => {
        this.els.modalBcCardDetail?.classList.add('hidden');
      });
      this.els.modalBcCardDetail?.addEventListener('click', (e) => {
        if (e.target === this.els.modalBcCardDetail) {
          this.els.modalBcCardDetail.classList.add('hidden');
        }
      });
      this.els.debugToolbar.querySelectorAll('[data-debug]').forEach((btn) => {
        btn.addEventListener('click', () => this.triggerDebugAction(btn.dataset.debug));
      });
      this.els.btnSortHand.addEventListener('click', () => {
        this.autoSortHand = !this.autoSortHand;
        const ico = window.PlatformIcons?.inline ? window.PlatformIcons.inline('sort') : '';
        this.els.btnSortHand.innerHTML = `${ico}理牌: ${this.autoSortHand ? '开' : '关'}`;
        const st = this.host.getState();
        if (st && st.gameType === 'bomb_cat' && st.status !== 'lobby') {
          this.renderHand(st);
        }
      });
      this.els.btnMotionToggle?.addEventListener('click', () => {
        this.setReducedMotion(!this.reducedMotion, true);
      });
      this.els.btnSkipStageFx?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.skipCurrentStage();
      });
      this.els.btnSkipBombFx?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.skipBombDrama();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !this.isVisible) return;
        if (!this.els.bcBombDrama?.classList.contains('hidden')) {
          this.skipBombDrama();
        } else if (!this.els.bcStageOverlay?.classList.contains('hidden')) {
          this.skipCurrentStage();
        }
      });
      this.syncMotionButton();
    },

    syncMotionButton() {
      const btn = this.els.btnMotionToggle;
      if (!btn) return;
      const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
      btn.innerHTML = this.reducedMotion ? `${ico('feather')}减少动效: 开` : `${ico('spark')}动效: 开`;
      btn.setAttribute('aria-pressed', this.reducedMotion ? 'true' : 'false');
      btn.classList.toggle('is-reduced', this.reducedMotion);
      if (this.isVisible) {
        this.els.app.classList.toggle('bc-reduced-motion', this.reducedMotion);
      } else {
        this.els.app.classList.remove('bc-reduced-motion');
      }
    },

    setReducedMotion(enabled, notify = false) {
      this.reducedMotion = Boolean(enabled);
      saveReducedMotionPref(this.reducedMotion);
      this.syncMotionButton();
      if (this.reducedMotion) {
        window.PlatformUI.stopConfetti(document.getElementById('confetti-layer'));
        this.els.fxFlightLayer?.replaceChildren();
        this.els.bcBombParticles?.replaceChildren();
        this.els.app.classList.remove('bomb-shake');
      }
      if (notify) {
        window.PlatformUI.showToast(
          this.reducedMotion ? '🪶 已开启「减少动效」，仅保留必要状态提示' : '✨ 已恢复完整卡牌特效',
          'info',
          2200
        );
      }
    },

    setVisible(visible) {
      this.isVisible = Boolean(visible);
      this.els.watermarks.classList.toggle('hidden', !visible);
      this.els.tableCenter.classList.toggle('hidden', !visible);
      this.els.myHand.classList.toggle('hidden', !visible);
      this.els.actionButtons.classList.toggle('hidden', !visible);
      this.els.btnSortHand.classList.toggle('hidden', !visible);
      this.els.btnMotionToggle?.classList.toggle('hidden', !visible);
      this.els.handCountTag.classList.toggle('hidden', !visible);
      this.syncMotionButton();
      if (!visible) {
        this.els.debugToolbar.classList.add('hidden');
        this.hideOverlays();
      } else {
        this.renderGuide();
      }
    },

    resetRoomTracking() {
      this.lastRoundAnimated = 0;
      this.lastDiscardCardId = null;
      this.lastTurnPlayerId = null;
      this.lastPendingAction = null;
      this.prevHandIds.clear();
      this.prevAliveIds.clear();
      this.newlyExplodedIds.clear();
      this.selectedCardIds = [];
      this.pendingPlayMode = null;
      this.hideOverlays();
    },

    hideOverlays() {
      this.els.nopeBanner.classList.add('hidden');
      this.els.modalDefuse.classList.add('hidden');
      this.els.modalFavorGive.classList.add('hidden');
      this.els.modalTarget.classList.add('hidden');
      this.els.modalFuture.classList.add('hidden');
      this.els.shieldBanner?.classList.add('hidden');
      this.els.modalClover?.classList.add('hidden');
      this.els.modalBcCardDetail?.classList.add('hidden');
      this.els.modalPeekCard?.classList.add('hidden');
      this.els.bcAlertBanner?.classList.add('hidden');
      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
      this.seenEffectKeys.clear();
      this.fxTimers.clear();
      cancelAnimationFrame(this.dealFrame);
      this.stageQueue.length = 0;
      this.stageRunning = false;
      this.stageActiveTimer = null;
      this.bombDramaTimer = null;
      this.nopeStampTimer = null;
      this.defuseFxUntil = 0;
      this.deckCalloutTimer = null;
      this.lastTargetedId = this.recentlyDrawnCardId = null;
      this.lastTargetedTimer = this.alertTimer = null;
      const el = this.els;
      for (const overlay of [
        el.bcStageOverlay,
        el.bcBombDrama,
        el.nopeStampOverlay,
        el.shieldStampOverlay,
        el.coinFxOverlay,
        el.defuseFxOverlay,
        el.bcDeckCallout
      ]) {
        overlay?.classList.add('hidden');
      }
      el.bcStageCardSlot?.replaceChildren();
      el.bcBombCardSlot?.replaceChildren();
      el.bcBombParticles?.replaceChildren();
      el.nopeCrossStack?.replaceChildren();
      el.nopeTargetCard?.replaceChildren();
      if (el.bcStageBanner) el.bcStageBanner.textContent = '';
      if (el.bcStageDesc) el.bcStageDesc.textContent = '';
      if (el.bcBombBanner) el.bcBombBanner.textContent = '';
      el.fxFlightLayer?.replaceChildren();
      el.fxBoltLayer?.replaceChildren();
      el.bombFxOverlay?.classList.remove('active');
      el.app?.classList.remove('bomb-shake');
      el.discardPreview?.classList.remove('shattered', 'bc-noped-gray', 'bc-noped-shake');
      el.deckStackBox?.classList.remove('deck-insert-bounce', 'deck-shuffling', 'deck-peeking');
      el.app?.querySelectorAll('.seat-targeted-shake, .seat-attack-flash, .just-exploded').forEach((seat) => {
        seat.classList.remove('seat-targeted-shake', 'seat-attack-flash', 'just-exploded');
      });
      this.stopLoops();
    },

    stopLoops() {
      if (this.nopeRafId) {
        cancelAnimationFrame(this.nopeRafId);
        this.nopeRafId = null;
      }
      if (this.shieldRafId) {
        cancelAnimationFrame(this.shieldRafId);
        this.shieldRafId = null;
      }
      if (this.clockIntervalId) {
        clearInterval(this.clockIntervalId);
        this.clockIntervalId = null;
      }
    },

    renderGuide() {
      this.els.cardGuideList.innerHTML = '';
      Object.values(this.cardMeta).forEach((c) => {
        const row = document.createElement('div');
        row.className = 'guide-row';
        row.innerHTML = `
          <div class="guide-swatch"></div>
          <div>
            <div class="guide-title">${c.name}</div>
            <div class="guide-desc">${c.desc}</div>
          </div>
        `;
        mountCardArt(row.querySelector('.guide-swatch'), c.type);
        this.els.cardGuideList.appendChild(row);
      });
    },

    canAct(state) {
      return Boolean(
        state &&
          state.status === 'playing' &&
          state.phase === 'PLAYER_TURN' &&
          state.me &&
          !state.me.spectator &&
          state.me.alive &&
          state.currentPlayerId === state.me.id
      );
    },

    syncStats(state) {
      if (!state) return;
      if (this.roomStats.code !== state.code) {
        this.roomStats = { code: state.code, parsedLogIds: new Set(), exploded: {}, wins: {} };
      }
      const players = state.players || [];
      for (const log of state.logs || []) {
        if (this.roomStats.parsedLogIds.has(log.id)) continue;
        this.roomStats.parsedLogIds.add(log.id);
        if (log.text.includes('轰然出局')) {
          for (const p of players) {
            if (log.text.includes(p.nickname)) {
              this.roomStats.exploded[p.nickname] = (this.roomStats.exploded[p.nickname] || 0) + 1;
              break;
            }
          }
        } else if (log.text.includes('活到了最后，获得胜利')) {
          for (const p of players) {
            if (log.text.includes(p.nickname)) {
              this.roomStats.wins[p.nickname] = (this.roomStats.wins[p.nickname] || 0) + 1;
              break;
            }
          }
        }
      }
    },

    render(state) {
      this.syncStats(state);
      const isNewRound = state.status === 'playing' && state.roundNumber > this.lastRoundAnimated;
      if (isNewRound) {
        this.prevHandIds.clear();
        this.lastTurnPlayerId = null;
        this.lastPendingAction = null;
        this.newlyExplodedIds.clear();
      }
      this.trackServerActionTransitions(state);

      if (!this.canAct(state)) {
        this.selectedCardIds = [];
      } else {
        const ids = new Set((state.myHand || []).map((c) => c.id));
        this.selectedCardIds = this.selectedCardIds.filter((id) => ids.has(id));
      }

      this.renderTable(state);
      this.renderHand(state, isNewRound);
      this.renderDebug(state);
      this.renderOverlays(state);

      if (isNewRound) {
        this.lastRoundAnimated = state.roundNumber;
        this.dealFrame = requestAnimationFrame(() => this.playDealAnimation());
      }
    },

    trackServerActionTransitions(state) {
      if (!state || state.status !== 'playing') {
        this.lastPendingAction = null;
        this.prevAliveIds.clear();
        return;
      }

      // Detect alive -> dead transitions (ensures seat gray-out & stamp drop stays synced even on reconnect)
      const currentAlive = new Set(
        (state.players || []).filter((p) => !p.spectator && p.alive).map((p) => p.id)
      );
      if (this.prevAliveIds.size > 0) {
        for (const prevId of this.prevAliveIds) {
          if (!currentAlive.has(prevId)) {
            this.markSeatJustExploded(prevId);
          }
        }
      }
      this.prevAliveIds = currentAlive;

      // Track pendingAction resolution strictly from server state (so noped cards never animate as resolved!)
      if (state.phase === 'NOPE_WINDOW' && state.pendingAction) {
        this.lastPendingAction = {
          id: state.pendingAction.id,
          actionType: state.pendingAction.actionType,
          actorId: state.pendingAction.actorId,
          actorName: state.pendingAction.actorName,
          targetId: state.pendingAction.targetId,
          targetName: state.pendingAction.targetName,
          isCancelled: Boolean(state.pendingAction.isCancelled)
        };
      } else if (state.phase === 'SHIELD_WINDOW' && state.pendingShield) {
        this.lastPendingAction = {
          id: state.pendingShield.id,
          actionType: state.pendingShield.actionType,
          actorId: state.pendingShield.actorId,
          actorName: state.pendingShield.actorName,
          targetId: state.pendingShield.targetId,
          targetName: state.pendingShield.targetName,
          isCancelled: false
        };
      } else if (this.lastPendingAction) {
        const resolved = this.lastPendingAction;
        this.lastPendingAction = null;
        if (!resolved.isCancelled) {
          if (resolved.actionType === 'shuffle') {
            this.playShuffleAnimation(resolved.actorName);
          } else if (resolved.actionType === 'future') {
            this.playPublicDeckPeekFx(resolved.actorName);
          } else if (resolved.actionType === 'peek' && resolved.targetId) {
            // Non-actors see a face-down peek cue beside the target seat (zero card face revealed!)
            if (resolved.actorId !== state.me?.id) {
              this.playPublicHandPeekFx(resolved.actorName, resolved.targetId);
            }
          } else if (resolved.actionType === 'skip') {
            this.lastSkipResolvedAt = Date.now();
          }
        }
      }
    },

    markSeatJustExploded(playerId) {
      if (!playerId) return;
      this.newlyExplodedIds.add(playerId);
      this.fxTimers.after(() => {
        this.newlyExplodedIds.delete(playerId);
      }, 1350);
    },

    renderTable(state) {
      const UI = window.PlatformUI;
      const seatedPlayers = state.players.filter((p) => !p.spectator);
      const aliveCount = seatedPlayers.filter((p) => p.alive).length;
      this.els.gameAliveBadge.textContent = `存活 ${aliveCount}/${seatedPlayers.length}`;

      const isMyTurn =
        state.status === 'playing' &&
        state.me &&
        !state.me.spectator &&
        state.me.alive &&
        state.currentPlayerId === state.me.id;
      const isAttackedTurn = state.status === 'playing' && state.turnsRemaining > 1;

      const nextPlayer = state.players.find((p) => p.id === state.nextPlayerId);
      if (state.status === 'playing' && nextPlayer) {
        const nextIsMe = state.me && nextPlayer.id === state.me.id;
        this.els.directionPill.textContent = `↻ 顺时针行动 · 下家：${nextPlayer.nickname}${
          nextIsMe ? ' (你)' : ''
        }`;
      } else {
        this.els.directionPill.textContent = '↻ 顺时针行动';
      }

      this.els.deckCount.textContent = state.deckCount;
      this.els.discardCount.textContent = state.discardCount;

      const bombsLeft = state.bombsRemaining ?? 0;
      const bombIco = window.PlatformIcons?.inline ? window.PlatformIcons.inline('bomb') : '';
      this.els.bombRiskBadge.innerHTML = `${bombIco}${bombsLeft}/${state.deckCount}`;
      const riskRatio = state.deckCount > 0 ? bombsLeft / state.deckCount : 0;
      this.els.bombRiskBadge.classList.toggle('risk-high', riskRatio >= 0.3);

      const isDeckTense =
        state.status === 'playing' &&
        state.deckCount > 0 &&
        (state.deckCount <= 6 || riskRatio >= 0.35);
      this.els.btnDrawPile.classList.toggle('deck-tense', isDeckTense);

      const canDraw = this.canAct(state) && state.deckCount > 0;
      this.els.btnDrawPile.classList.toggle('can-draw', canDraw);
      this.els.btnDrawPile.disabled = !canDraw;

      if (state.topDiscard) {
        const isNewDiscard = state.topDiscard.id !== this.lastDiscardCardId;
        this.lastDiscardCardId = state.topDiscard.id;
        this.els.discardPreview.className = 'discard-slot has-card';
        this.els.discardPreview.innerHTML = '';
        this.els.discardPreview.appendChild(
          createCardElement(state.topDiscard, { clickable: false, mini: true })
        );
        if (isNewDiscard && !this.reducedMotion) {
          this.els.discardPreview.classList.remove('fly-in');
          void this.els.discardPreview.offsetWidth;
          this.els.discardPreview.classList.add('fly-in');
        }
      } else {
        this.lastDiscardCardId = null;
        this.els.discardPreview.className = 'discard-slot empty';
        this.els.discardPreview.innerHTML = '<span>弃牌堆</span>';
      }

      const prevTurnId = this.lastTurnPlayerId;
      this.renderOpponentSeats(state, seatedPlayers);

      if (state.me) {
        const isMeDefusing =
          state.phase === 'DEFUSE_PENDING' && state.pendingDefuse?.playerId === state.me.id;
        const isMeNext =
          state.status === 'playing' && state.nextPlayerId === state.me.id && state.me.alive;
        const showMeTimer = (isMyTurn && state.phase === 'PLAYER_TURN') || isMeDefusing;
        const myBgIdx = Math.max(0, state.me.seatIndex || 0) % 8;
        const meJustExploded = !state.me.alive && this.newlyExplodedIds.has(state.me.id);

        this.els.selfSeatBadge.className = `self-seat-badge${
          isMyTurn ? ' active-turn' : ''
        }${isMyTurn && isAttackedTurn ? ' under-attack' : ''}${
          !state.me.alive ? ' dead' : ''
        }${meJustExploded ? ' just-exploded' : ''}`;

        const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
        let chips = '';
        if (state.me.spectator) {
          chips += `<span class="offline-chip">${ico('eye')}观战（下局入座）</span>`;
        } else if (!state.me.alive) {
          chips += `<span class="self-dead-stamp">${ico('danger')}已出局</span>`;
        } else {
          if (isMyTurn) {
            chips += `<span class="turn-chip${isAttackedTurn ? ' attacked' : ''}">${
              isAttackedTurn ? `${ico('spark')}待行动 ×${state.turnsRemaining}` : `${ico('flag')}行动中`
            }</span>`;
          } else if (isMeNext) {
            chips += '<span class="next-chip">下家</span>';
          }
          if (showMeTimer) {
            chips += `<span class="seat-timer-badge" data-seat-timer="${state.me.id}">${ico('clock')}--s</span>`;
          }
          const mySt = state.playerStatuses?.[state.me.id];
          if (mySt?.sealed) {
            const stTurns = mySt.sealTurns || 1;
            chips += `<span class="bc-status-chip sealed" data-tip="封印生效中：禁止出功能牌，剩 ${stTurns} 回合（回合结束自动解除）">${ico('lock')}封印·剩${stTurns}回合</span>`;
          }
          if (mySt?.extraPendingTurns > 0) {
            chips += `<span class="bc-status-chip extra-turn" data-tip="被甩锅：下次轮到行动时额外转入 +${mySt.extraPendingTurns} 回合">${ico('transfer')}甩锅+${mySt.extraPendingTurns}回合</span>`;
          }
          if (mySt?.clover) {
            const stageLbl = mySt.clover.stage === 'defuse' ? '拆弹' : '选牌';
            chips += `<span class="bc-status-chip clover-active" data-clover-timer="${state.me.id}" data-clover-stage="${mySt.clover.stage}" data-tip="幸运草生效中：正在${stageLbl}（超时自动留首张）">${ico('clover')}${stageLbl} --s</span>`;
          }
          if (state.myShieldCount > 0) {
            chips += `<span class="bc-status-chip shield" data-tip="被动护盾：被索要/偷牌/调包/封印时 5 秒窗口可打出抵消">${ico('shield')}×${state.myShieldCount}</span>`;
          }
        }

        this.els.selfSeatBadge.innerHTML = `
          <span class="self-avatar-mini">${UI.renderAvatar(state.me, { isMe: true, size: 'sm', prefix: 'bcme' })}</span>
          <span>${UI.escapeHtml(state.me.nickname)} (我)</span>
          ${state.me.isHost ? `<span class="mini-tag host">${window.PlatformIcons?.svg ? window.PlatformIcons.svg('crown') : '房主'}</span>` : ''}
          ${chips}
        `;
        this.els.selfSeatBadge.querySelectorAll('[data-tip]').forEach((el) => {
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            UI.showToast(el.dataset.tip, 'info', 2800);
          });
        });
      }

      this.updateLiveCountdowns(state);

      // Smooth turn-switch gliding indicator between seats (including Skip swoosh!)
      if (state.status === 'playing' && state.currentPlayerId) {
        if (prevTurnId && prevTurnId !== state.currentPlayerId) {
          const isSkip = Date.now() - this.lastSkipResolvedAt < 1800;
          this.playTurnGlide(prevTurnId, state.currentPlayerId, isSkip);
        }
        this.lastTurnPlayerId = state.currentPlayerId;
      } else {
        this.lastTurnPlayerId = null;
      }
    },

    renderOpponentSeats(state, seatedPlayers) {
      const UI = window.PlatformUI;
      this.els.opponentsLayer.innerHTML = '';
      if (seatedPlayers.length === 0) return;

      let orderedOpponents = [];
      const myIdx = state.me ? seatedPlayers.findIndex((p) => p.id === state.me.id) : -1;
      if (myIdx !== -1) {
        for (let offset = 1; offset < seatedPlayers.length; offset++) {
          orderedOpponents.push(seatedPlayers[(myIdx + offset) % seatedPlayers.length]);
        }
      } else {
        orderedOpponents = [...seatedPlayers];
      }

      const isMobile = window.innerWidth < 960;
      const coords = UI.getOpponentPositions(orderedOpponents.length, isMobile);

      orderedOpponents.forEach((p, idx) => {
        const [x, y] = coords[idx] || [50, 15];
        const isTurn = state.status === 'playing' && state.currentPlayerId === p.id && p.alive;
        const isAttacked = isTurn && state.turnsRemaining > 1;
        const isNext = state.status === 'playing' && state.nextPlayerId === p.id && p.alive && !isTurn;
        const isDefusing =
          state.phase === 'DEFUSE_PENDING' && state.pendingDefuse?.playerId === p.id;
        const showSeatTimer = (isTurn && state.phase === 'PLAYER_TURN') || isDefusing;
        const canKick = state.me?.isHost && state.status === 'playing' && !p.isBot && p.id !== state.me.id;
        const isTakeover = UI.isBotTakeover(p);
        const bgIdx = Math.max(0, p.seatIndex ?? idx) % 8;

        const seat = document.createElement('div');
        seat.dataset.playerId = p.id;
        const pStatus = state.playerStatuses?.[p.id] || {};
        seat.className = `opponent-seat${isTurn ? ' active-turn' : ''}${
          isAttacked ? ' under-attack' : ''
        }${isNext ? ' next-player' : ''}${!p.alive ? ' dead' : ''}${
          !p.alive && this.newlyExplodedIds.has(p.id) ? ' just-exploded' : ''
        }${!p.connected ? ' offline' : ''}${pStatus.sealed ? ' is-sealed' : ''}${
          this.lastTargetedId === p.id ? ' seat-last-targeted' : ''
        }`;
        seat.style.left = `${x}%`;
        seat.style.top = `${y}%`;

        const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
        const bottomBadges = [];
        if (isAttacked) {
          bottomBadges.push(`<span class="turn-chip attacked">${ico('spark')}待行动 ×${state.turnsRemaining}</span>`);
        }
        if (pStatus.sealed) {
          const stTurns = pStatus.sealTurns || 1;
          bottomBadges.push(`<span class="bc-status-chip sealed" data-tip="封印生效中：禁止出功能牌，剩 ${stTurns} 回合（回合结束自动解除）">${ico('lock')}封印·剩${stTurns}回合</span>`);
        }
        if (pStatus.extraPendingTurns > 0) {
          bottomBadges.push(`<span class="bc-status-chip extra-turn" data-tip="被甩锅：下次轮到行动时额外转入 +${pStatus.extraPendingTurns} 回合">${ico('transfer')}甩锅+${pStatus.extraPendingTurns}回合</span>`);
        }
        if (pStatus.clover) {
          const stageLbl = pStatus.clover.stage === 'defuse' ? '拆弹' : '选牌';
          bottomBadges.push(`<span class="bc-status-chip clover-active" data-clover-timer="${p.id}" data-clover-stage="${pStatus.clover.stage}" data-tip="幸运草生效中：${UI.escapeHtml(p.nickname)} 正在${stageLbl}">${ico('clover')}${stageLbl} --s</span>`);
        }
        if (showSeatTimer) {
          bottomBadges.push(`<span class="seat-timer-badge" data-seat-timer="${p.id}">${ico('clock')}--s</span>`);
        }
        if (isTakeover) bottomBadges.push('<span class="mini-tag takeover">电脑接管</span>');
        if (!p.connected && !p.isBot) bottomBadges.push('<span class="offline-chip">离线</span>');
        if (canKick) {
          bottomBadges.push(`<button class="seat-kick-btn" data-kick="${p.id}">移出</button>`);
        }

        seat.innerHTML = `
          ${isTurn ? `<div class="active-flag">${ico('flag')}行动中</div>` : isNext ? '<div class="next-flag">下家</div>' : ''}
          ${!p.alive ? `<div class="dead-stamp"><span>${ico('danger')}已出局</span></div>` : ''}
          <div class="seat-top-row">
            <div class="seat-avatar-ring">${UI.renderAvatar(p, { isMe: false, prefix: 'bcop' + idx })}</div>
            <div class="seat-info-col">
              <span class="seat-name" title="${UI.escapeHtml(p.nickname)}">${UI.escapeHtml(p.nickname)}</span>
              ${p.alive ? `<span class="hand-count-pill">${ico('cards')}${p.handCount}</span>` : ''}
            </div>
          </div>
          ${bottomBadges.length > 0 ? `<div class="seat-bottom-badges">${bottomBadges.join('')}</div>` : ''}
        `;

        this.els.opponentsLayer.appendChild(seat);
      });

      this.els.opponentsLayer.querySelectorAll('[data-kick]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.host.kickOfflinePlayer(btn.dataset.kick);
        });
      });
      this.els.opponentsLayer.querySelectorAll('[data-tip]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          UI.showToast(el.dataset.tip, 'info', 2600);
        });
      });
    },

    renderHand(state, isNewRound = false) {
      // Snapshot current hand rects before re-render for smooth slide-out on card removal
      const prevCardsById = new Map();
      if (!isNewRound && !this.reducedMotion && this.els.myHand) {
        this.els.myHand.querySelectorAll('.game-card[data-card-id]').forEach((node) => {
          const r = node.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            prevCardsById.set(node.dataset.cardId, {
              rect: r,
              clone: node.cloneNode(true)
            });
          }
        });
      }

      this.els.myHand.innerHTML = '';
      const isSpectator = !state.me || state.me.spectator;
      const isDead = state.me && !state.me.alive;
      const canAct = this.canAct(state);
      const currentPlayer = state.players.find((p) => p.id === state.currentPlayerId);
      const hand = state.myHand || [];

      this.els.handCountTag.textContent =
        hand.length > 10 ? `手牌 ${hand.length} 张 · 横向滑动` : `手牌 ${hand.length} 张`;
      this.els.myHand.classList.toggle('hand-locked', !canAct);

      if (canAct) {
        this.els.btnDrawAction.disabled = state.deckCount === 0;
        this.els.btnDrawAction.classList.toggle('bc-draw-breathe', state.deckCount > 0);
        this.els.btnDrawAction.textContent =
          state.turnsRemaining > 1
            ? `🃏 抽 1 张（待行动 ×${state.turnsRemaining}）`
            : '🃏 抽 1 张牌结束回合';
      } else {
        this.els.btnDrawAction.disabled = true;
        this.els.btnDrawAction.classList.remove('bc-draw-breathe');
        if (state.status === 'finished') {
          this.els.btnDrawAction.textContent = '本局已结束';
        } else if (state.phase === 'NOPE_WINDOW') {
          this.els.btnDrawAction.textContent = '⏳ 否决窗口中...';
        } else if (state.phase === 'DEFUSE_PENDING' && state.pendingDefuse) {
          this.els.btnDrawAction.textContent = `⏳ 等待 ${state.pendingDefuse.playerName} 拆除`;
        } else if (state.phase === 'WAITING_FAVOR' && state.pendingFavor) {
          this.els.btnDrawAction.textContent = `⏳ 等待 ${state.pendingFavor.targetName} 交牌`;
        } else if (currentPlayer) {
          this.els.btnDrawAction.textContent = `⏳ 等待 ${currentPlayer.nickname} 行动`;
        } else {
          this.els.btnDrawAction.textContent = '🃏 抽 1 张牌';
        }
      }

      if (isSpectator) {
        this.els.handHint.textContent = '👀 观战中，下一局将自动入座';
        this.els.myHand.innerHTML = '<div class="hand-empty-msg">👀 观战模式中，下一局自动入座</div>';
        this.els.btnPlaySelected.classList.add('hidden');
        this.els.btnClearSelect.classList.add('hidden');
        return;
      }

      if (isDead) {
        this.els.handHint.textContent = '💥 已出局 · 观战中（无法出牌）';
        this.els.myHand.innerHTML = '<div class="hand-empty-msg">💥 已出局 · 观战中（等待本局结束即可一键再来一局）</div>';
        this.els.btnPlaySelected.classList.add('hidden');
        this.els.btnClearSelect.classList.add('hidden');
        return;
      }

      if (hand.length === 0) {
        this.els.myHand.innerHTML = '<div class="hand-empty-msg">当前没有手牌</div>';
      } else {
        const isNopeWindowOpen =
          state.status === 'playing' &&
          state.phase === 'NOPE_WINDOW' &&
          Boolean(state.me?.alive) &&
          !state.me?.spectator;

        const catCounts = {};
        for (const c of hand) {
          if (CAT_TYPES.has(c.type)) catCounts[c.type] = (catCounts[c.type] || 0) + 1;
        }

        const displayHand = this.autoSortHand
          ? [...hand].sort((a, b) => {
              const oa = CARD_SORT_ORDER[a.type] ?? 99;
              const ob = CARD_SORT_ORDER[b.type] ?? 99;
              if (oa !== ob) return oa - ob;
              return a.id.localeCompare(b.id);
            })
          : hand;

        const isShieldWindowForMe =
          state.status === 'playing' &&
          state.phase === 'SHIELD_WINDOW' &&
          state.pendingShield?.targetId === state.me?.id;
        const amISealed = Boolean(state.playerStatuses?.[state.me?.id]?.sealed);

        const nextHandIds = new Set(hand.map((c) => c.id));
        const shouldSlideEnter = !isNewRound && !this.reducedMotion && this.prevHandIds.size > 0;

        // Spawn lightweight slide-out ghosts for cards that just left hand (capped to 3)
        if (!isNewRound && !this.reducedMotion && prevCardsById.size > 0 && this.els.fxFlightLayer) {
          let exitCount = 0;
          prevCardsById.forEach(({ rect, clone }, cid) => {
            if (!nextHandIds.has(cid) && exitCount < 3) {
              exitCount += 1;
              clone.className = `${clone.className.replace(/\b(selected|just-drawn|bc-card-enter|nope-window-active)\b/g, '')} bc-card-exit-ghost`;
              clone.style.left = `${rect.left}px`;
              clone.style.top = `${rect.top}px`;
              clone.style.width = `${rect.width}px`;
              clone.style.height = `${rect.height}px`;
              this.els.fxFlightLayer.appendChild(clone);
              this.fxTimers.after(() => clone.remove(), 310);
            }
          });
        }

        displayHand.forEach((card) => {
          const isNopeCard = card.type === 'nope';
          const isShieldCard = card.type === 'shield';
          const nopeActive = isNopeCard && isNopeWindowOpen;
          const shieldActive = isShieldCard && isShieldWindowForMe;
          const cardDisabled = isNopeCard
            ? !isNopeWindowOpen
            : isShieldCard
              ? !isShieldWindowForMe
              : !canAct || amISealed;
          const isSelected = canAct && !amISealed && !isNopeCard && !isShieldCard && this.selectedCardIds.includes(card.id);
          const isJustDrawn = card.id === this.recentlyDrawnCardId;
          const isNewlyAdded = shouldSlideEnter && !this.prevHandIds.has(card.id) && !isJustDrawn;
          const comboCount = CAT_TYPES.has(card.type) ? catCounts[card.type] || 0 : 0;

          const cardEl = createCardElement(card, {
            clickable: nopeActive || shieldActive || (canAct && !amISealed && !isNopeCard && !isShieldCard),
            selected: isSelected,
            justDrawn: !this.reducedMotion && isJustDrawn,
            disabled: cardDisabled,
            nopeActive,
            comboCount
          });
          if (isNewlyAdded) cardEl.classList.add('bc-card-enter');
          if (shieldActive) cardEl.classList.add('shield-highlight');
          this.attachCardLongPress(cardEl, card);
          cardEl.addEventListener('click', () => {
            if (Date.now() < this.suppressNextCardClickUntil) return;
            this.onHandCardClick(card);
          });
          cardEl.addEventListener('dblclick', () => {
            if (Date.now() < this.suppressNextCardClickUntil) return;
            this.onHandCardDblClick(card);
          });
          this.els.myHand.appendChild(cardEl);
        });
        this.prevHandIds = nextHandIds;
        if (this.recentlyDrawnCardId) {
          this.fxTimers.after(() => {
            this.recentlyDrawnCardId = null;
          }, 600);
        }
      }

      if (hand.length === 0) this.prevHandIds.clear();
      this.updateHandSelectionUI(state, canAct, currentPlayer);
    },

    attachCardLongPress(cardEl, card) {
      let startX = 0;
      let startY = 0;
      const cancel = () => {
        if (this.longPressTimer) {
          clearTimeout(this.longPressTimer);
          this.longPressTimer = null;
        }
      };
      cardEl.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        cancel();
        startX = e.clientX;
        startY = e.clientY;
        this.longPressTimer = setTimeout(() => {
          this.longPressTimer = null;
          this.suppressNextCardClickUntil = Date.now() + 450;
          this.openCardDetailModal(card);
        }, 420);
      });
      cardEl.addEventListener('pointermove', (e) => {
        if (!this.longPressTimer) return;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) cancel();
      });
      cardEl.addEventListener('pointerup', cancel);
      cardEl.addEventListener('pointercancel', cancel);
      cardEl.addEventListener('pointerleave', cancel);
      cardEl.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        cancel();
        this.openCardDetailModal(card);
      });
    },

    openCardDetailModal(card) {
      if (!card || !this.els.modalBcCardDetail) return;
      const UI = window.PlatformUI;
      this.els.bcDetailCardSlot.innerHTML = '';
      this.els.bcDetailCardSlot.appendChild(createCardElement(card, { clickable: false }));
      this.els.bcDetailTitle.textContent = `${card.emoji || '🃏'} ${card.name}（${categoryBadgeText(card.category)}牌）`;
      this.els.bcDetailShort.textContent = `一句话效果：${card.desc || ''}`;
      const rules = getCardDetailedRules(card);
      this.els.bcDetailRules.innerHTML = `<ul>${rules.map((line) => `<li>${line}</li>`).join('')}</ul>`;
      this.els.modalBcCardDetail.classList.remove('hidden');
      window.PlatformSFX.cardFlip?.();
      try {
        if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
          navigator.vibrate(25);
        }
      } catch (_) {}
    },

    onHandCardClick(card) {
      const state = this.host.getState();
      if (card.type === 'nope') {
        if (
          state &&
          state.status === 'playing' &&
          state.phase === 'NOPE_WINDOW' &&
          state.me?.alive &&
          !state.me?.spectator
        ) {
          this.handlePlayNope(card.id);
        }
        return;
      }
      if (card.type === 'shield') {
        if (state?.phase === 'SHIELD_WINDOW' && state.pendingShield?.targetId === state.me?.id) {
          this.respondShield(true);
        }
        return;
      }
      if (state?.playerStatuses?.[state.me?.id]?.sealed) {
        window.PlatformUI.showToast('🔒 你正处于【封印】状态，本回合只能抽牌结束', 'warn', 2400);
        return;
      }
      if (!this.canAct(state)) return;

      const idx = this.selectedCardIds.indexOf(card.id);
      if (idx !== -1) {
        this.selectedCardIds.splice(idx, 1);
        this.renderHand(state);
        return;
      }

      const selectedCards = this.selectedCardIds
        .map((id) => state.myHand.find((c) => c.id === id))
        .filter(Boolean);

      if (CAT_TYPES.has(card.type)) {
        if (selectedCards.length > 0 && selectedCards[0].type === card.type) {
          if (selectedCards.length < 3) {
            this.selectedCardIds.push(card.id);
          } else {
            window.PlatformUI.showToast('猫咪组合最多选择 3 张相同图案', 'warn', 2000);
          }
        } else {
          this.selectedCardIds = [card.id];
        }
      } else {
        this.selectedCardIds = [card.id];
      }
      this.renderHand(state);
    },

    onHandCardDblClick(card) {
      const state = this.host.getState();
      if (card.type === 'shield') {
        if (state?.phase === 'SHIELD_WINDOW' && state.pendingShield?.targetId === state.me?.id) {
          this.respondShield(true);
        }
        return;
      }
      if (state?.playerStatuses?.[state.me?.id]?.sealed) {
        window.PlatformUI.showToast('🔒 你正处于【封印】状态，本回合只能抽牌结束', 'warn', 2400);
        return;
      }
      if (!this.canAct(state)) return;
      if (card.type === 'nope' || card.type === 'defuse') return;

      if (CAT_TYPES.has(card.type)) {
        const sameCats = (state.myHand || []).filter((c) => c.type === card.type);
        if (sameCats.length >= 3) {
          this.selectedCardIds = sameCats.slice(0, 3).map((c) => c.id);
          this.renderHand(state);
          this.openTargetModal('cat_triple', this.selectedCardIds);
        } else if (sameCats.length === 2) {
          this.selectedCardIds = sameCats.map((c) => c.id);
          this.renderHand(state);
          this.openTargetModal('cat_pair', this.selectedCardIds);
        }
        return;
      }
      this.selectedCardIds = [card.id];
      this.renderHand(state);
      this.handlePlaySelected();
    },

    evaluateSelection(state) {
      const cards = this.selectedCardIds
        .map((id) => (state?.myHand || []).find((c) => c.id === id))
        .filter(Boolean);
      if (cards.length === 0) {
        return { valid: false, label: '', hint: '点选或双击出牌；长按/右键手牌查看详细规则' };
      }
      if (cards.length === 1) {
        const c = cards[0];
        if (CAT_TYPES.has(c.type)) {
          return {
            valid: false,
            label: '',
            hint: `已选 1 张【${c.name}】：再选 1 张相同猫咪随机偷牌，选 3 张指定索要`
          };
        }
        if (c.type === 'defuse') {
          return { valid: false, label: '', hint: '【拆除】会在抽到爆炸猫时自动触发使用' };
        }
        if (c.type === 'nope') {
          return { valid: false, label: '', hint: '【否决】仅在否决窗口开启时可点' };
        }
        if (c.type === 'shield') {
          return { valid: false, label: '', hint: '【护盾】为被动牌，在被索要/偷牌/调包/封印时点亮打出' };
        }
        if (c.type === 'copycat') {
          if (state.copycatUsedThisTurn) {
            return { valid: false, label: '', hint: '本回合已触发过【复制猫】（每回合最多 1 次）' };
          }
          const last = state.lastPlayedFunctional;
          if (!last) {
            return { valid: false, label: '', hint: '本局尚无上一张可复制的功能牌' };
          }
          if (last.needsTarget) {
            return {
              valid: true,
              mode: last.actionType,
              label: `🪞 复制【${last.name}】（重选目标）`,
              hint: `将复制上一张【${last.name}】并重新选择目标`
            };
          }
          return {
            valid: true,
            mode: 'direct',
            label: `🪞 复制【${last.name}】`,
            hint: `将复制上一张被打出的【${last.name}】效果`
          };
        }
        if (c.type === 'favor') {
          return {
            valid: true,
            mode: 'favor',
            label: '🤝 打出【索要】（选目标）',
            hint: '选择一名有手牌的存活玩家向其索要 1 张牌'
          };
        }
        if (c.type === 'swap') {
          return {
            valid: true,
            mode: 'swap',
            label: '🔄 打出【调包】（选目标）',
            hint: '选择一名有手牌的玩家，双方各随机交换 1 张非拆除牌'
          };
        }
        if (c.type === 'peek') {
          return {
            valid: true,
            mode: 'peek',
            label: '🔍 打出【透视】（选目标）',
            hint: '私下查看任意一名玩家的 1 张随机手牌'
          };
        }
        if (c.type === 'pass_bomb') {
          if ((state.turnsRemaining || 1) < 2) {
            return { valid: false, label: '', hint: '仅当待行动次数 ≥ 2 时才能打出【甩锅】' };
          }
          return {
            valid: true,
            mode: 'pass_bomb',
            label: '↪️ 打出【甩锅】（选目标）',
            hint: '将 1 次待行动转移给任意其他存活玩家'
          };
        }
        if (c.type === 'seal') {
          const aliveCnt = (state.players || []).filter((p) => p.alive && !p.spectator).length;
          if (aliveCnt <= 2) {
            return { valid: false, label: '', hint: '仅剩 2 名玩家时不能使用【封印】' };
          }
          return {
            valid: true,
            mode: 'seal',
            label: '🔒 打出【封印】（选目标）',
            hint: '禁止目标下回合出功能牌（只能抽牌结束）'
          };
        }
        return {
          valid: true,
          mode: 'direct',
          label: `▶ 打出【${c.name}】`,
          hint: `${c.name}：${c.desc}`
        };
      }
      if (cards.length === 2 && cards.every((c) => CAT_TYPES.has(c.type) && c.type === cards[0].type)) {
        return {
          valid: true,
          mode: 'cat_pair',
          label: `🐱 打出双【${cards[0].name}】（随机偷 1 张）`,
          hint: '2 张相同猫咪：选择一名有牌玩家随机抽走 1 张牌'
        };
      }
      if (cards.length === 3 && cards.every((c) => CAT_TYPES.has(c.type) && c.type === cards[0].type)) {
        return {
          valid: true,
          mode: 'cat_triple',
          label: `🎯 打出三【${cards[0].name}】（指定索要）`,
          hint: '3 张相同猫咪：指定玩家与牌名索要'
        };
      }
      return { valid: false, label: '', hint: '当前选择无法组合打出' };
    },

    updateHandSelectionUI(state, canAct, currentPlayer) {
      if (!canAct) {
        this.els.btnClearSelect.classList.add('hidden');
        this.els.btnPlaySelected.classList.add('hidden');
        if (state.phase === 'NOPE_WINDOW') {
          this.els.handHint.textContent = '🔒 手牌已锁定 · 仅【否决】可用';
        } else if (state.phase === 'DEFUSE_PENDING' && state.pendingDefuse) {
          this.els.handHint.textContent = `🔒 等待 ${state.pendingDefuse.playerName} 拆除爆炸猫...`;
        } else if (state.phase === 'WAITING_FAVOR' && state.pendingFavor) {
          this.els.handHint.textContent = `🔒 等待 ${state.pendingFavor.targetName} 选择交牌...`;
        } else if (currentPlayer) {
          this.els.handHint.textContent = `🔒 非你的回合，等待 ${currentPlayer.nickname} 行动中...`;
        }
        return;
      }

      const evalRes = this.evaluateSelection(state);
      this.els.handHint.textContent = evalRes.hint;
      this.els.btnClearSelect.classList.toggle('hidden', this.selectedCardIds.length === 0);
      if (evalRes.valid) {
        this.els.btnPlaySelected.classList.remove('hidden');
        this.els.btnPlaySelected.textContent = evalRes.label;
        this.els.btnPlaySelected.disabled = false;
      } else {
        this.els.btnPlaySelected.classList.add('hidden');
      }
    },

    renderDebug(state) {
      const show =
        this.host.isDebugQuery() &&
        state &&
        state.status === 'playing' &&
        Boolean(state.me?.isHost);
      this.els.debugToolbar.classList.toggle('hidden', !show);
    },

    updateLiveCountdowns(state) {
      if (!state || state.status !== 'playing') {
        this.els.topCountdownPill.classList.add('hidden');
        if (state?.status === 'finished') {
          const winner = state.players.find((p) => p.id === state.winnerId);
          this.els.turnBanner.className = 'turn-banner';
          this.els.turnBanner.textContent = `🏆 胜者：${winner ? winner.nickname : '—'}`;
        }
        return;
      }

      const nowServer = Date.now() + this.host.getClockOffset();
      const currentPlayer = state.players.find((p) => p.id === state.currentPlayerId);
      const isMyTurn =
        state.me && !state.me.spectator && state.me.alive && state.currentPlayerId === state.me.id;

      // Update live seat clover countdown chips regardless of sub-stage (defuse or choose)
      document.querySelectorAll('[data-clover-timer]').forEach((chip) => {
        const pid = chip.dataset.cloverTimer;
        const cState = state.playerStatuses?.[pid]?.clover;
        if (!cState?.expiresAt) return;
        const sec = Math.max(0, Math.ceil((cState.expiresAt - nowServer) / 1000));
        const stageLbl = cState.stage === 'defuse' ? '拆弹' : '选牌';
        chip.textContent = `🍀 ${stageLbl} ${sec}s`;
        chip.classList.toggle('countdown-urgent', sec <= 10);
      });

      const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
      const esc = (s) => (window.PlatformUI?.escapeHtml ? window.PlatformUI.escapeHtml(s) : String(s || ''));

      if (state.phase === 'DEFUSE_PENDING' && state.pendingDefuse) {
        const remainSec = Math.max(0, Math.ceil((state.pendingDefuse.expiresAt - nowServer) / 1000));
        const urgent = remainSec <= 10;

        this.els.topCountdownPill.classList.remove('hidden');
        this.els.topCountdownPill.innerHTML = `${ico('clock')}${remainSec}s`;
        this.els.topCountdownPill.classList.toggle('countdown-urgent', urgent);

        this.els.defuseCountdownBadge.innerHTML = `${ico('clock')}剩余 ${remainSec}s（超时默认放回牌堆顶部）`;
        this.els.defuseCountdownBadge.classList.toggle('countdown-urgent', urgent);

        this.els.turnBanner.className = 'turn-banner is-danger';
        this.els.turnBanner.innerHTML = `${ico('bomb')}等待 ${esc(state.pendingDefuse.playerName)} 拆除放回 (${remainSec}s)`;

        const seatTimer = document.querySelector(`[data-seat-timer="${state.pendingDefuse.playerId}"]`);
        if (seatTimer) {
          seatTimer.innerHTML = `${ico('clock')}${remainSec}s`;
          seatTimer.classList.toggle('countdown-urgent', urgent);
        }

        if (remainSec > 0 && remainSec <= 10 && this.lastTickSecondSounded !== `def_${remainSec}`) {
          this.lastTickSecondSounded = `def_${remainSec}`;
          window.PlatformSFX.tick(remainSec <= 3);
        }
        return;
      }

      if (state.phase === 'WAITING_FAVOR' && state.pendingFavor) {
        const remainSec = state.pendingFavor.expiresAt
          ? Math.max(0, Math.ceil((state.pendingFavor.expiresAt - nowServer) / 1000))
          : 0;
        this.els.topCountdownPill.classList.remove('hidden');
        this.els.topCountdownPill.innerHTML = `${ico('clock')}${remainSec}s`;
        this.els.topCountdownPill.classList.toggle('countdown-urgent', remainSec <= 10);
        if (this.els.favorCountdownBadge) {
          this.els.favorCountdownBadge.innerHTML = `${ico('clock')}剩余 ${remainSec}s（超时自动随机交出）`;
          this.els.favorCountdownBadge.classList.toggle('countdown-urgent', remainSec <= 10);
        }
        this.els.turnBanner.className = 'turn-banner';
        this.els.turnBanner.innerHTML = `${ico('transfer')}等待 ${esc(state.pendingFavor.targetName)} 选牌交出 (${remainSec}s)...`;
        return;
      }

      if (state.phase === 'SHIELD_WINDOW' && state.pendingShield) {
        const remainSec = Math.max(0, Math.ceil((state.pendingShield.expiresAt - nowServer) / 1000));
        this.els.topCountdownPill.classList.remove('hidden');
        this.els.topCountdownPill.innerHTML = `${ico('shield')}${remainSec}s`;
        this.els.topCountdownPill.classList.toggle('countdown-urgent', remainSec <= 3);
        this.els.turnBanner.className = 'turn-banner is-attacked';
        this.els.turnBanner.innerHTML = `${ico('shield')}等待 ${esc(state.pendingShield.targetName)} 决定是否使用护盾 (${remainSec}s)`;
        return;
      }

      if (state.phase === 'CLOVER_PENDING') {
        const cloverOwner = (state.players || []).find((p) => state.playerStatuses?.[p.id]?.clover);
        const cloverInfo = state.pendingClover || (cloverOwner ? state.playerStatuses[cloverOwner.id].clover : null);
        const remainSec = cloverInfo?.expiresAt
          ? Math.max(0, Math.ceil((cloverInfo.expiresAt - nowServer) / 1000))
          : 0;
        const urgent = remainSec <= 10;
        if (cloverInfo?.expiresAt) {
          this.els.topCountdownPill.classList.remove('hidden');
          this.els.topCountdownPill.innerHTML = `${ico('clover')}${remainSec}s`;
          this.els.topCountdownPill.classList.toggle('countdown-urgent', urgent);
          if (this.els.cloverCountdownBadge) {
            this.els.cloverCountdownBadge.innerHTML = `${ico('clock')}剩余 ${remainSec}s（超时留首张、其余放牌堆顶）`;
            this.els.cloverCountdownBadge.classList.toggle('countdown-urgent', urgent);
          }
        }
        this.els.turnBanner.className = 'turn-banner is-mine';
        this.els.turnBanner.innerHTML = cloverOwner
          ? `${ico('clover')}${esc(cloverOwner.nickname)} 正在进行【幸运草】抉择 (${remainSec}s)...`
          : `${ico('clover')}等待玩家完成【幸运草】抉择 (${remainSec}s)...`;
        return;
      }

      if (state.phase === 'NOPE_WINDOW' && state.pendingAction) {
        const remainMs = Math.max(0, state.pendingAction.expiresAt - nowServer);
        const remainSec = Math.ceil(remainMs / 1000);
        this.els.topCountdownPill.classList.remove('hidden');
        this.els.topCountdownPill.innerHTML = `${ico('kick')}${remainSec}s`;
        this.els.topCountdownPill.classList.add('countdown-urgent');
        this.els.turnBanner.className = 'turn-banner is-danger';
        this.els.turnBanner.innerHTML = `${ico('hourglass')}否决窗口进行中 (${(remainMs / 1000).toFixed(1)}s)`;
        return;
      }

      if (state.phase === 'PLAYER_TURN' && state.turnTimer) {
        const remainSec = Math.max(0, Math.ceil((state.turnTimer.expiresAt - nowServer) / 1000));
        const urgent = remainSec <= 10;

        this.els.topCountdownPill.classList.remove('hidden');
        this.els.topCountdownPill.innerHTML = `${ico('clock')}${remainSec}s`;
        this.els.topCountdownPill.classList.toggle('countdown-urgent', urgent);

        const seatTimer = document.querySelector(`[data-seat-timer="${state.turnTimer.playerId}"]`);
        if (seatTimer) {
          seatTimer.innerHTML = `${ico('clock')}${remainSec}s`;
          seatTimer.classList.toggle('countdown-urgent', urgent);
        }

        const isAttacked = state.turnsRemaining > 1;
        this.els.turnBanner.className = 'turn-banner';
        if (isMyTurn) {
          this.els.turnBanner.classList.add(isAttacked ? 'is-attacked' : 'is-mine');
          this.els.turnBanner.innerHTML = isAttacked
            ? `${ico('spark')}你被攻击了！待行动 ×${state.turnsRemaining} · 剩 ${remainSec}s`
            : `${ico('flame')}轮到你了！出牌或抽牌 · 剩 ${remainSec}s`;
        } else if (currentPlayer) {
          if (isAttacked) this.els.turnBanner.classList.add('is-attacked');
          this.els.turnBanner.innerHTML = isAttacked
            ? `${ico('spark')}${esc(currentPlayer.nickname)} 被攻击（待行动 ×${state.turnsRemaining}）· ${remainSec}s`
            : `${ico('hourglass')}等待 ${esc(currentPlayer.nickname)} 行动 · ${remainSec}s`;
        }

        if (
          remainSec > 0 &&
          remainSec <= 10 &&
          this.lastTickSecondSounded !== `turn_${state.turnTimer.playerId}_${remainSec}`
        ) {
          this.lastTickSecondSounded = `turn_${state.turnTimer.playerId}_${remainSec}`;
          window.PlatformSFX.tick(remainSec <= 3);
        }
        return;
      }

      this.els.topCountdownPill.classList.add('hidden');
    },

    renderOverlays(state) {
      this.stopLoops();
      if (state.status === 'playing') {
        this.updateLiveCountdowns(state);
        this.clockIntervalId = setInterval(() => this.updateLiveCountdowns(this.host.getState()), 200);
      }

      if (state.status === 'playing' && state.phase === 'NOPE_WINDOW' && state.pendingAction) {
        const pa = state.pendingAction;
        this.els.nopeBanner.classList.remove('hidden');
        this.els.nopeActionDesc.textContent = `${pa.actorName} ${pa.actionLabel}`;

        if (pa.nopeCount === 0) {
          const sec = Math.round((pa.durationMs || 5000) / 1000);
          this.els.nopeStatusTag.className = 'nope-tag active';
          this.els.nopeStatusTag.textContent = `⏳ ${sec} 秒否决窗口`;
          this.els.nopeChainInfo.textContent = '无人否决，倒计时结束后生效';
        } else if (pa.isCancelled) {
          this.els.nopeStatusTag.className = 'nope-tag cancelled';
          this.els.nopeStatusTag.textContent = `🚫 已被否决（${pa.nopeCount} 张）`;
          this.els.nopeChainInfo.textContent = '当前为奇数张否决：原操作将被取消！（再打否决可抵消恢复）';
        } else {
          this.els.nopeStatusTag.className = 'nope-tag active';
          this.els.nopeStatusTag.textContent = `💥 否决已抵消（${pa.nopeCount} 张）`;
          this.els.nopeChainInfo.textContent = '当前为偶数张否决：原操作已恢复生效！（仍可继续否决）';
        }

        const nopeCards = (state.myHand || []).filter((c) => c.type === 'nope');
        const canNope = Boolean(state.me?.alive) && !state.me?.spectator && nopeCards.length > 0;
        if (canNope) {
          this.els.btnPlayNope.classList.remove('hidden');
          this.els.nopeNoCardTip.classList.add('hidden');
          this.els.btnPlayNope.disabled = false;
          this.els.btnPlayNope.textContent = pa.isCancelled
            ? `💥 反手【否决】恢复原牌！（剩 ${nopeCards.length} 张）`
            : `🚫 打出【否决】！（剩 ${nopeCards.length} 张）`;
        } else {
          this.els.btnPlayNope.classList.add('hidden');
          this.els.nopeNoCardTip.classList.remove('hidden');
          this.els.nopeNoCardTip.textContent =
            state.me?.spectator || !state.me?.alive
              ? '观战/出局玩家不能打出否决，等待倒计时结束...'
              : '你手头没有【否决】牌，等待倒计时结束...';
        }

        const totalNopeMs = pa.durationMs || 5000;
        const tickNope = () => {
          const cur = this.host.getState();
          if (!cur || cur.phase !== 'NOPE_WINDOW' || !cur.pendingAction) return;
          const nowServer = Date.now() + this.host.getClockOffset();
          const remainMs = Math.max(0, cur.pendingAction.expiresAt - nowServer);
          this.els.nopeCountdownText.textContent = `${(remainMs / 1000).toFixed(1)}s`;
          this.els.nopeProgressBar.style.width = `${Math.min(100, (remainMs / totalNopeMs) * 100)}%`;
          if (remainMs > 0) this.nopeRafId = requestAnimationFrame(tickNope);
        };
        tickNope();
      } else {
        this.els.nopeBanner.classList.add('hidden');
      }

      if (state.status === 'playing' && state.phase === 'DEFUSE_PENDING' && state.pendingDefuse) {
        const isMeDefusing = state.me && state.pendingDefuse.playerId === state.me.id;
        this.els.modalDefuse.classList.toggle('hidden', !isMeDefusing);
        if (isMeDefusing) {
          mountCardArt(this.els.defuseBombArt, 'bomb');
          this.els.defuseDeckCount.textContent = state.pendingDefuse.deckCount;
        }
      } else {
        this.els.modalDefuse.classList.add('hidden');
      }

      if (
        state.status === 'playing' &&
        state.phase === 'WAITING_FAVOR' &&
        state.pendingFavor &&
        state.me &&
        state.pendingFavor.targetId === state.me.id
      ) {
        this.els.modalFavorGive.classList.remove('hidden');
        this.els.favorGiveDesc.textContent = `${state.pendingFavor.requesterName} 向你发动了【索要】，请点选 1 张手牌交给对方：`;
        this.els.favorCardPicker.innerHTML = '';
        (state.myHand || []).forEach((card) => {
          const el = createCardElement(card, { clickable: true });
          el.addEventListener('click', () => this.submitFavorCard(card.id));
          this.els.favorCardPicker.appendChild(el);
        });
      } else {
        this.els.modalFavorGive.classList.add('hidden');
      }

      // Shield 5s Response Banner (target only)
      if (
        state.status === 'playing' &&
        state.phase === 'SHIELD_WINDOW' &&
        state.pendingShield &&
        state.me &&
        state.pendingShield.targetId === state.me.id
      ) {
        const ps = state.pendingShield;
        this.els.shieldBanner.classList.remove('hidden');
        this.els.shieldActionDesc.textContent = `${ps.actorName} ${ps.actionLabel} — 是否打出【护盾】抵消？`;
        const totalMs = ps.durationMs || 5000;
        const tickShield = () => {
          const cur = this.host.getState();
          if (!cur || cur.phase !== 'SHIELD_WINDOW' || !cur.pendingShield) return;
          const nowServer = Date.now() + this.host.getClockOffset();
          const remainMs = Math.max(0, cur.pendingShield.expiresAt - nowServer);
          this.els.shieldCountdownText.textContent = `${(remainMs / 1000).toFixed(1)}s`;
          this.els.shieldProgressBar.style.width = `${Math.min(100, (remainMs / totalMs) * 100)}%`;
          if (remainMs > 0) this.shieldRafId = requestAnimationFrame(tickShield);
        };
        tickShield();
      } else {
        this.els.shieldBanner?.classList.add('hidden');
      }

      // Clover (幸运草) Modal
      if (state.status === 'playing' && state.phase === 'CLOVER_PENDING' && state.pendingClover) {
        const safe = state.pendingClover.safeCards || [];
        this.els.modalClover.classList.remove('hidden');
        this.els.cloverCardsRow.innerHTML = '';
        if (!safe.some((c) => c.id === this.cloverSelectedKeepId)) {
          this.cloverSelectedKeepId = safe[0]?.id || null;
        }
        this.els.cloverModalDesc.textContent =
          safe.length === 2
            ? '请点选 1 张要留下的牌，再决定另一张放回牌堆顶或底：'
            : '爆炸猫已拆除！请点选这张牌留下（或放回牌堆顶/底）：';
        safe.forEach((card) => {
          const el = createCardElement(card, {
            clickable: true,
            selected: card.id === this.cloverSelectedKeepId
          });
          el.addEventListener('click', () => {
            this.cloverSelectedKeepId = this.cloverSelectedKeepId === card.id && safe.length === 1 ? null : card.id;
            this.renderOverlays(this.host.getState());
          });
          this.els.cloverCardsRow.appendChild(el);
        });
        const ready = safe.length === 2 ? Boolean(this.cloverSelectedKeepId) : true;
        this.els.btnCloverTop.disabled = !ready;
        this.els.btnCloverBottom.disabled = !ready;
        this.els.btnCloverTop.textContent =
          safe.length === 1 && this.cloverSelectedKeepId ? '✅ 留下这张牌' : '⬆️ 放回牌堆顶';
        this.els.btnCloverBottom.textContent =
          safe.length === 1 && this.cloverSelectedKeepId ? '⬇️ 不留，放回牌堆底' : '⬇️ 放回牌堆底';
      } else {
        this.els.modalClover?.classList.add('hidden');
      }
    },

    renderGameOverStandings(state) {
      const UI = window.PlatformUI;
      const winner = state.players.find((p) => p.id === state.winnerId);
      return {
        avatar: winner ? winner.avatar : '🏆',
        title: winner ? `🏆 ${winner.nickname} 获胜！` : '游戏结束！',
        subtitle: `第 ${state.roundNumber} 局结束，下一局将保留当前房间和全部玩家`,
        rowsHtml: state.players
          .map((p) => {
            const isW = p.id === state.winnerId;
            const wins = this.roomStats.wins[p.nickname] || 0;
            const exploded = this.roomStats.exploded[p.nickname] || 0;
            const statusText = isW ? '🏆 冠军' : p.spectator ? '👀 观战' : '💥 出局';
            return `
              <div class="standing-row${isW ? ' winner' : ''}">
                <span>${p.avatar} ${UI.escapeHtml(p.nickname)} · ${statusText}</span>
                <span class="standing-stats">
                  <span class="stat-chip">🏆 胜 ${wins} 场</span>
                  <span class="stat-chip">💣 被炸 ${exploded} 次</span>
                </span>
              </div>
            `;
          })
          .join('')
      };
    },

    openTargetModal(mode, cardIds) {
      const state = this.host.getState();
      const UI = window.PlatformUI;
      this.pendingPlayMode = {
        mode,
        cardIds: [...cardIds],
        targetPlayerId: null,
        requestedCardType: null
      };

      const noCardsRequired = mode === 'pass_bomb' || mode === 'seal';
      if (mode === 'favor') {
        this.els.targetModalTitle.textContent = '🤝 选择【索要】目标';
        this.els.targetModalSubtitle.textContent = '目标必须为存活且有手牌的玩家（由对方自选 1 张给你）';
        this.els.tripleTypeSection.classList.add('hidden');
      } else if (mode === 'swap') {
        this.els.targetModalTitle.textContent = '🔄 选择【调包】目标';
        this.els.targetModalSubtitle.textContent = '双方各随机交换 1 张非拆除牌（不能调包拆除）';
        this.els.tripleTypeSection.classList.add('hidden');
      } else if (mode === 'peek') {
        this.els.targetModalTitle.textContent = '🔍 选择【透视】目标';
        this.els.targetModalSubtitle.textContent = '私下查看对方 1 张随机手牌（仅你可见）';
        this.els.tripleTypeSection.classList.add('hidden');
      } else if (mode === 'pass_bomb') {
        this.els.targetModalTitle.textContent = '↪️ 选择【甩锅】目标';
        this.els.targetModalSubtitle.textContent = '将你的 1 次待行动转移给对方（对方下次行动额外 +1 回合）';
        this.els.tripleTypeSection.classList.add('hidden');
      } else if (mode === 'seal') {
        this.els.targetModalTitle.textContent = '🔒 选择【封印】目标';
        this.els.targetModalSubtitle.textContent = '对方下回合不能出功能牌，只能抽牌结束';
        this.els.tripleTypeSection.classList.add('hidden');
      } else if (mode === 'cat_pair') {
        this.els.targetModalTitle.textContent = '🐱 双猫组合 · 随机抽牌';
        this.els.targetModalSubtitle.textContent = '选择一名有手牌的存活玩家，随机抽走其 1 张牌';
        this.els.tripleTypeSection.classList.add('hidden');
      } else {
        this.els.targetModalTitle.textContent = '🎯 三猫组合 · 指定索要';
        this.els.targetModalSubtitle.textContent = '选择一名有手牌的存活玩家和目标牌名（对方无该牌则扑空且组合牌照常消耗）';
        this.els.tripleTypeSection.classList.remove('hidden');
      }

      const candidates = (state.players || []).filter(
        (p) => !p.spectator && p.alive && p.id !== state.me.id
      );
      this.els.targetPlayerList.innerHTML = '';
      candidates.forEach((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'target-player-btn';
        btn.disabled = !noCardsRequired && p.handCount <= 0;
        btn.innerHTML = `
          <span style="font-size:24px">${p.avatar}</span>
          <div>
            <div style="font-size:13.5px;font-weight:800">${UI.escapeHtml(p.nickname)}</div>
            <div style="font-size:11.5px;color:#5c4b3b">${p.handCount > 0 ? `手牌 ${p.handCount} 张` : '无手牌（不可选）'}</div>
          </div>
        `;
        btn.addEventListener('click', () => {
          this.pendingPlayMode.targetPlayerId = p.id;
          this.els.targetPlayerList.querySelectorAll('.target-player-btn').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
          this.updateTargetConfirmButton();
        });
        this.els.targetPlayerList.appendChild(btn);
      });

      if (mode === 'cat_triple') {
        this.els.tripleTypeGrid.innerHTML = '';
        this.requestableTypes.forEach((type) => {
          const meta = this.cardMeta[type];
          if (!meta) return;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'type-chip-btn';
          btn.innerHTML = `<span style="font-size:18px">${meta.emoji}</span><span>${meta.name}</span>`;
          btn.addEventListener('click', () => {
            this.pendingPlayMode.requestedCardType = type;
            this.els.tripleTypeGrid.querySelectorAll('.type-chip-btn').forEach((b) => b.classList.remove('selected'));
            btn.classList.add('selected');
            this.updateTargetConfirmButton();
          });
          this.els.tripleTypeGrid.appendChild(btn);
        });
      }

      this.updateTargetConfirmButton();
      this.els.modalTarget.classList.remove('hidden');
    },

    updateTargetConfirmButton() {
      if (!this.pendingPlayMode) {
        this.els.btnTargetConfirm.disabled = true;
        return;
      }
      const ready =
        Boolean(this.pendingPlayMode.targetPlayerId) &&
        (this.pendingPlayMode.mode !== 'cat_triple' || Boolean(this.pendingPlayMode.requestedCardType));
      this.els.btnTargetConfirm.disabled = !ready;
    },

    async handlePlaySelected() {
      const state = this.host.getState();
      if (state?.playerStatuses?.[state.me?.id]?.sealed) {
        window.PlatformUI.showToast('🔒 你正处于【封印】状态，本回合只能抽牌结束', 'warn', 2400);
        return;
      }
      if (!this.canAct(state)) return;
      const evalRes = this.evaluateSelection(state);
      if (!evalRes.valid) return;
      if (evalRes.mode === 'direct') {
        const res = await this.host.emitAsync('play_cards', { cardIds: [...this.selectedCardIds] });
        if (!res.ok) window.PlatformUI.showToast(res.error, 'danger');
        else this.selectedCardIds = [];
      } else {
        this.openTargetModal(evalRes.mode, this.selectedCardIds);
      }
    },

    async handleTargetConfirm() {
      if (!this.pendingPlayMode) return;
      const res = await this.host.emitAsync('play_cards', {
        cardIds: this.pendingPlayMode.cardIds,
        targetPlayerId: this.pendingPlayMode.targetPlayerId,
        requestedCardType: this.pendingPlayMode.requestedCardType
      });
      if (!res.ok) {
        window.PlatformUI.showToast(res.error, 'danger');
        return;
      }
      this.els.modalTarget.classList.add('hidden');
      this.pendingPlayMode = null;
      this.selectedCardIds = [];
    },

    async handleDrawCard() {
      if (!this.canAct(this.host.getState())) return;
      const res = await this.host.emitAsync('draw_card');
      if (!res.ok) window.PlatformUI.showToast(res.error, 'danger');
      else this.selectedCardIds = [];
    },

    async handlePlayNope(cardId = null) {
      this.els.btnPlayNope.disabled = true;
      const payload = typeof cardId === 'string' ? { cardId } : {};
      const res = await this.host.emitAsync('play_nope', payload);
      if (!res.ok) {
        window.PlatformUI.showToast(res.error, 'danger');
        this.els.btnPlayNope.disabled = false;
      }
    },

    async submitDefusePosition(position) {
      const res = await this.host.emitAsync('defuse_bomb', { position });
      if (!res.ok) window.PlatformUI.showToast(res.error, 'danger');
    },

    async submitFavorCard(cardId) {
      const res = await this.host.emitAsync('give_favor_card', { cardId });
      if (!res.ok) window.PlatformUI.showToast(res.error, 'danger');
    },

    async triggerDebugAction(action) {
      const res = await this.host.emitAsync('debug_action', { action });
      if (!res.ok) window.PlatformUI.showToast(res.error, 'danger');
    },

    async respondShield(use) {
      const res = await this.host.emitAsync('respond_shield', { use });
      if (!res.ok) window.PlatformUI.showToast(res.error, 'danger');
      else this.els.shieldBanner?.classList.add('hidden');
    },

    async submitClover(pos) {
      const st = this.host.getState();
      const safe = st?.pendingClover?.safeCards || [];
      let keepId = this.cloverSelectedKeepId;
      if (safe.length === 1 && pos === 'bottom' && keepId) {
        // Explicit "don't keep, put back bottom"
        keepId = null;
      }
      const res = await this.host.emitAsync('resolve_clover', {
        keepCardId: keepId,
        putBackPosition: pos
      });
      if (!res.ok) window.PlatformUI.showToast(res.error, 'danger');
      else {
        this.cloverSelectedKeepId = null;
        this.els.modalClover?.classList.add('hidden');
      }
    },

    enqueueStageEffect(payload) {
      if (!payload || !this.els.bcStageOverlay) return;
      const key = `${payload.effect}_${payload.stage}_${payload.ts}_${payload.playerId || ''}`;
      if (this.seenEffectKeys.has(key)) return;
      this.seenEffectKeys.add(key);
      if (this.seenEffectKeys.size > 40) {
        const first = this.seenEffectKeys.values().next().value;
        this.seenEffectKeys.delete(first);
      }

      const st = this.host?.getState?.();
      const players = st?.players || [];
      const nameOf = (id) => players.find((p) => p.id === id)?.nickname || '玩家';
      const ownerName = nameOf(payload.playerId);
      const actorName = payload.actorId ? nameOf(payload.actorId) : ownerName;
      const meta = this.cardMeta || {};
      const makeCard = (type, fallbackName, fallbackEmoji, fallbackDesc) => {
        const m = meta[type];
        return {
          id: `fx_${type}_${payload.ts || Date.now()}`,
          type,
          name: m?.name || fallbackName,
          emoji: m?.emoji || fallbackEmoji,
          category: 'expansion',
          desc: m?.desc || fallbackDesc
        };
      };

      let card = null;
      let banner = '';
      let desc = '';
      let warnTone = false;

      if (payload.effect === 'clover') {
        card = makeCard('clover', '幸运草', '🍀', '抽顶2张留1张，另1张放顶或底');
        if (payload.stage === 'applied') {
          banner = `🍀 ${actorName}【幸运草】生效！`;
          desc = `立即查看牌堆顶 ${payload.drawnCount ?? 2} 张牌（炸弹先判，安全牌留 1 放回，不消耗正常抽牌）`;
        } else {
          banner = `🍀 ${ownerName}【幸运草】结算完成！`;
          if (payload.outcome === 'chosen') {
            const posLabel = payload.position === 'bottom' ? '牌堆底部' : '牌堆顶部';
            desc =
              payload.returnedCount > 0
                ? `结果：保留 ${payload.keptCount} 张安全牌，${payload.returnedCount} 张放回${posLabel}（不消耗正常抽牌）`
                : `结果：保留 ${payload.keptCount} 张安全牌（不消耗正常抽牌）`;
          } else if (payload.outcome === 'timeout') {
            desc = `结果：30 秒超时，自动保留 ${payload.keptCount} 张，${payload.returnedCount} 张放回牌堆顶部`;
          } else if (payload.outcome === 'empty') {
            desc = '结果：牌堆已空，无牌可查看';
          } else if (payload.outcome === 'no_safe') {
            desc = '结果：查看的牌均为爆炸猫，已全部处理';
            warnTone = true;
          } else if (payload.outcome === 'exploded') {
            desc = `结果：触发爆炸猫，${ownerName} 遗憾出局！`;
            warnTone = true;
          }
        }
      } else if (payload.effect === 'seal') {
        card = makeCard('seal', '封印', '🔒', '禁目标下回合出牌(剩2人禁用)');
        if (payload.stage === 'applied') {
          banner = `🔒 ${actorName} 对 ${ownerName} 发动【封印】生效！`;
          desc = `效果：${ownerName} 下 ${payload.turns ?? 1} 个回合禁止打出功能牌（只能抽牌结束）`;
          warnTone = true;
        } else {
          banner = `🔓 ${ownerName} 的【封印】已解除！`;
          desc = '效果：封印时效结束，下回合起恢复正常出牌';
        }
      } else if (payload.effect === 'pass_bomb') {
        card = makeCard('pass_bomb', '甩锅', '↪️', '待行动≥2时，转1次给任意人');
        if (payload.stage === 'applied') {
          banner = `↪️ ${actorName} 对 ${ownerName} 发动【甩锅】生效！`;
          desc = `效果：转移 1 次待行动回合（${ownerName} 当前累计待加 +${payload.turns ?? 1} 回合）`;
          warnTone = true;
        } else {
          banner = `⚡ ${ownerName} 承接【甩锅】回合！`;
          desc = `结果：本回合实际转入 +${payload.turns ?? 1} 次额外待行动`;
          warnTone = true;
        }
      }

      if (!card) return;
      window.PlatformSFX.abilityPop?.();
      this.stageQueue.push({
        kind: 'effect',
        card,
        banner,
        desc,
        warnTone,
        holdMs: 1650
      });
      if (!this.stageRunning) this.runNextStageItem();
    },

    enqueueStageCard(payload) {
      if (!payload?.card || !this.els.bcStageOverlay) return;
      this.stageQueue.push({ ...payload, holdMs: payload.holdMs || 800 });
      if (!this.stageRunning) this.runNextStageItem();
    },

    skipCurrentStage() {
      if (this.stageActiveTimer) {
        this.fxTimers.cancel(this.stageActiveTimer);
        this.stageActiveTimer = null;
      }
      this.els.bcStageOverlay?.classList.add('hidden');
      this.els.bcStageOverlay?.classList.remove('is-effect-stage', 'is-effect-warn');
      this.stageRunning = false;
      if (this.stageQueue.length > 0) {
        this.fxTimers.after(() => this.runNextStageItem(), 40);
      }
    },

    skipBombDrama() {
      if (this.bombDramaTimer) {
        this.fxTimers.cancel(this.bombDramaTimer);
        this.bombDramaTimer = null;
      }
      this.els.bcBombDrama?.classList.add('hidden');
      this.els.bcBombParticles?.replaceChildren();
      this.els.bcBombCardSlot?.replaceChildren();
      this.els.app?.classList.remove('bomb-shake');
      this.els.bombFxOverlay?.classList.remove('active');
    },

    runNextStageItem() {
      if (this.stageQueue.length === 0) {
        this.stageRunning = false;
        this.stageActiveTimer = null;
        this.els.bcStageOverlay.classList.add('hidden');
        this.els.bcStageOverlay.classList.remove('is-effect-stage', 'is-effect-warn');
        return;
      }
      // Wait cleanly if Defuse scissors overlay is currently playing so overlays never collide
      const defuseWaitMs = this.defuseFxUntil - Date.now();
      if (defuseWaitMs > 40 && !this.els.defuseFxOverlay?.classList.contains('hidden')) {
        this.stageRunning = true;
        this.stageActiveTimer = this.fxTimers.after(() => {
          this.stageActiveTimer = null;
          this.runNextStageItem();
        }, Math.min(defuseWaitMs + 30, 1250));
        return;
      }
      this.stageRunning = true;
      const item = this.stageQueue.shift();
      const isEffect = item.kind === 'effect';
      this.els.bcStageOverlay.classList.toggle('is-effect-stage', isEffect);
      this.els.bcStageOverlay.classList.toggle('is-effect-warn', Boolean(isEffect && item.warnTone));

      // Quick flight from actor seat/hand into center stage before showcase (~200ms visual trail)
      if (!isEffect && !this.reducedMotion && item.actorId) {
        const st = this.host.getState();
        const isActorMe = st?.me?.id === item.actorId;
        const fromEl = isActorMe ? this.els.myHand : this.host.getSeatAnchorElement(item.actorId);
        const fromRect = fromEl?.getBoundingClientRect();
        if (fromRect && fromRect.width > 0) {
          const cx = window.innerWidth / 2;
          const cy = window.innerHeight * 0.42;
          const centerRect = { left: cx - 34, top: cy - 47, width: 68, height: 94 };
          this.spawnFlyingCard(fromRect, centerRect, 0, 'bc-back-card');
        }
      }

      const bannerText = isEffect
        ? item.banner
        : item.targetName
          ? `${item.actorName} 对 ${item.targetName} 使用了【${item.card.name}】`
          : `${item.actorName} 打出了【${item.card.name}】${item.copiedActionName ? ` → 复制【${item.copiedActionName}】` : ''}`;
      this.els.bcStageBanner.textContent = bannerText;
      this.els.bcStageDesc.textContent = isEffect ? item.desc : item.card.desc || '';
      this.els.bcStageCardSlot.className = 'bc-stage-card-slot';
      this.els.bcStageCardSlot.innerHTML = '';
      this.els.bcStageCardSlot.appendChild(createCardElement(item.card, { clickable: false }));
      this.els.bcStageOverlay.classList.remove('hidden');

      const holdMs = this.reducedMotion ? Math.min(item.holdMs || 800, 620) : (item.holdMs || 800);
      this.stageActiveTimer = this.fxTimers.after(() => {
        this.stageActiveTimer = null;
        if (!isEffect && !this.reducedMotion) {
          const discardRect = this.els.discardPreview?.getBoundingClientRect();
          const stageRect = this.els.bcStageCardSlot?.getBoundingClientRect();
          if (discardRect && stageRect) {
            this.spawnFlyingCard(stageRect, discardRect, 0, 'bc-back-card');
          }
        }
        this.els.bcStageOverlay.classList.add('hidden');
        this.els.bcStageOverlay.classList.remove('is-effect-stage', 'is-effect-warn');
        this.fxTimers.after(() => this.runNextStageItem(), 90);
      }, holdMs);
    },

    showDeckCallout(text, durationMs = 2000) {
      if (!this.els.bcDeckCallout || !text) return;
      this.els.bcDeckCallout.textContent = text;
      this.els.bcDeckCallout.classList.remove('hidden');
      if (this.deckCalloutTimer) this.fxTimers.cancel(this.deckCalloutTimer);
      this.deckCalloutTimer = this.fxTimers.after(() => {
        this.deckCalloutTimer = null;
        this.els.bcDeckCallout?.classList.add('hidden');
      }, durationMs);
    },

    playPublicDeckPeekFx(actorName) {
      const label = actorName ? `🔮 ${actorName} 查看了牌堆顶` : '🔮 查看了牌堆顶';
      this.showDeckCallout(label, 2100);
      if (this.reducedMotion || !this.els.deckStackBox) return;
      this.els.deckStackBox.classList.remove('deck-peeking');
      void this.els.deckStackBox.offsetWidth;
      this.els.deckStackBox.classList.add('deck-peeking');
      this.fxTimers.after(() => this.els.deckStackBox?.classList.remove('deck-peeking'), 820);
    },

    playPublicHandPeekFx(actorName, targetId) {
      const toRect = this.host.getSeatAnchorElement(targetId)?.getBoundingClientRect();
      if (!toRect || !this.els.fxFlightLayer) return;
      const chip = document.createElement('div');
      chip.className = 'bc-public-peek-chip';
      chip.style.left = `${(toRect.left + toRect.width / 2).toFixed(1)}px`;
      chip.style.top = `${Math.max(58, toRect.top - 4).toFixed(1)}px`;
      const thumb = document.createElement('span');
      thumb.className = 'bc-public-peek-thumb';
      const txt = document.createElement('span');
      txt.textContent = `🔍 ${actorName || '玩家'} 查看了手牌`;
      chip.appendChild(thumb);
      chip.appendChild(txt);
      this.els.fxFlightLayer.appendChild(chip);
      this.fxTimers.after(() => chip.remove(), 1600);
    },

    playShuffleAnimation(actorName) {
      window.PlatformSFX.deal?.();
      this.showDeckCallout(actorName ? `🔀 ${actorName} 洗混了牌堆` : '🔀 牌堆重新洗牌', 1900);
      const deckRect = this.els.deckStackBox?.getBoundingClientRect();
      if (this.reducedMotion || !deckRect || deckRect.width === 0 || !this.els.fxFlightLayer) return;

      this.els.deckStackBox.classList.remove('deck-shuffling');
      void this.els.deckStackBox.offsetWidth;
      this.els.deckStackBox.classList.add('deck-shuffling');
      this.fxTimers.after(() => this.els.deckStackBox?.classList.remove('deck-shuffling'), 720);

      const offsets = [
        { sx: -68, sy: -18, rot: -18, delay: 0 },
        { sx: 68, sy: -16, rot: 18, delay: 0.04 },
        { sx: -52, sy: 24, rot: -12, delay: 0.08 },
        { sx: 54, sy: 22, rot: 14, delay: 0.12 },
        { sx: -26, sy: -34, rot: -8, delay: 0.15 },
        { sx: 28, sy: -32, rot: 9, delay: 0.18 }
      ];
      const cx = deckRect.left + deckRect.width / 2 - 33;
      const cy = deckRect.top + deckRect.height / 2 - 46;
      offsets.forEach((o) => {
        const card = document.createElement('div');
        card.className = 'bc-shuffle-card';
        card.style.left = `${cx.toFixed(1)}px`;
        card.style.top = `${cy.toFixed(1)}px`;
        card.style.setProperty('--sx', `${o.sx}px`);
        card.style.setProperty('--sy', `${o.sy}px`);
        card.style.setProperty('--srot', `${o.rot}deg`);
        card.style.setProperty('--delay', `${o.delay}s`);
        this.els.fxFlightLayer.appendChild(card);
        this.fxTimers.after(() => card.remove(), 960);
      });
    },

    playTurnGlide(fromId, toId, isSkip = false) {
      if (this.reducedMotion || !this.els.fxFlightLayer) return;
      const fromRect = this.host.getSeatAnchorElement(fromId)?.getBoundingClientRect();
      const toRect = this.host.getSeatAnchorElement(toId)?.getBoundingClientRect();
      if (!fromRect || !toRect || fromRect.width === 0 || toRect.width === 0) return;

      const x1 = fromRect.left + fromRect.width / 2;
      const y1 = fromRect.top + fromRect.height / 2;
      const x2 = toRect.left + toRect.width / 2;
      const y2 = toRect.top + toRect.height / 2;

      const token = document.createElement('div');
      token.className = `bc-turn-glide-token${isSkip ? ' is-skip' : ''}`;
      token.textContent = isSkip ? '⏭️ 跳过 · 下家' : '🐾 轮到行动';
      token.style.left = `${x1.toFixed(1)}px`;
      token.style.top = `${y1.toFixed(1)}px`;
      token.style.opacity = '1';
      this.els.fxFlightLayer.appendChild(token);

      requestAnimationFrame(() => {
        token.style.transform = `translate(calc(-50% + ${(x2 - x1).toFixed(1)}px), calc(-50% + ${(y2 - y1).toFixed(1)}px)) scale(1.04)`;
      });
      this.fxTimers.after(() => {
        token.style.opacity = '0';
      }, 420);
      this.fxTimers.after(() => token.remove(), 680);
    },

    playTargetRibbon(fromId, toId) {
      const fromEl = this.host.getSeatAnchorElement(fromId);
      const toEl = this.host.getSeatAnchorElement(toId);
      const fromRect = fromEl?.getBoundingClientRect();
      const toRect = toEl?.getBoundingClientRect();
      if (!fromRect || !toRect || !this.els.fxBoltLayer) return;

      if (!this.reducedMotion) {
        const x1 = fromRect.left + fromRect.width / 2;
        const y1 = fromRect.top + fromRect.height / 2;
        const x2 = toRect.left + toRect.width / 2;
        const y2 = toRect.top + toRect.height / 2;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2 - 48;
        const d = `M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
        const ns = 'http://www.w3.org/2000/svg';

        if (!this.els.fxBoltLayer.querySelector('#bc-arrow-head')) {
          const defs = document.createElementNS(ns, 'defs');
          const marker = document.createElementNS(ns, 'marker');
          marker.setAttribute('id', 'bc-arrow-head');
          marker.setAttribute('markerWidth', '11');
          marker.setAttribute('markerHeight', '11');
          marker.setAttribute('refX', '8');
          marker.setAttribute('refY', '4');
          marker.setAttribute('orient', 'auto');
          const poly = document.createElementNS(ns, 'polygon');
          poly.setAttribute('points', '0 0, 10 4, 0 8');
          poly.setAttribute('fill', '#f4a640');
          poly.setAttribute('stroke', '#2c1416');
          poly.setAttribute('stroke-width', '1.2');
          marker.appendChild(poly);
          defs.appendChild(marker);
          this.els.fxBoltLayer.appendChild(defs);
        }

        const outer = document.createElementNS(ns, 'path');
        outer.setAttribute('d', d);
        outer.setAttribute('class', 'target-ribbon-outer');
        const inner = document.createElementNS(ns, 'path');
        inner.setAttribute('d', d);
        inner.setAttribute('class', 'target-ribbon-inner');
        inner.setAttribute('marker-end', 'url(#bc-arrow-head)');
        this.els.fxBoltLayer.appendChild(outer);
        this.els.fxBoltLayer.appendChild(inner);
        this.fxTimers.after(() => {
          outer.remove();
          inner.remove();
        }, 1550);
      }

      // Shake + highlight + 3s last-targeted ring
      if (toEl.classList.contains('opponent-seat') && !this.reducedMotion) {
        toEl.classList.remove('seat-targeted-shake');
        void toEl.offsetWidth;
        toEl.classList.add('seat-targeted-shake');
        this.fxTimers.after(() => toEl.classList.remove('seat-targeted-shake'), 500);
      }
      this.lastTargetedId = toId;
      if (this.lastTargetedTimer) this.fxTimers.cancel(this.lastTargetedTimer);
      this.lastTargetedTimer = this.fxTimers.after(() => {
        this.lastTargetedId = null;
        const st = this.host.getState();
        if (st && st.gameType === 'bomb_cat' && st.status === 'playing') {
          this.renderOpponentSeats(st, st.players.filter((p) => !p.spectator));
        }
      }, 3000);
    },

    showVictimAlert(payload) {
      if (!this.els.bcAlertBanner) return;
      window.PlatformSFX.alertWarn?.();
      if (!this.reducedMotion) {
        try {
          if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
            navigator.vibrate([140, 60, 180]);
          }
        } catch (_) {}
      }
      this.els.bcAlertTitle.textContent = payload.title || '⚠️ 注意！你被针对了！';
      this.els.bcAlertDesc.textContent = payload.desc || '';
      this.els.bcAlertBanner.classList.remove('hidden');
      if (this.alertTimer) this.fxTimers.cancel(this.alertTimer);
      this.alertTimer = this.fxTimers.after(() => {
        this.els.bcAlertBanner.classList.add('hidden');
      }, Math.min(payload.durationMs || 3800, 5000));
    },

    // ===== FX & SOCKET EVENT HOOKS =====
    spawnFlyingCard(fromRect, toRect, delayMs = 0, extraClass = 'bc-back-card', icon = '', arcLift = 0) {
      if (this.reducedMotion || !fromRect || !toRect || !this.els.fxFlightLayer) return;
      this.fxTimers.after(() => {
        const card = document.createElement('div');
        card.className = `flying-card${extraClass ? ' ' + extraClass : ''}`;
        if (icon && !extraClass.includes('bc-back-card')) card.textContent = icon;
        const w = extraClass.includes('bc-back-card') ? 68 : 64;
        const h = extraClass.includes('bc-back-card') ? 94 : 90;
        const startX = fromRect.left + fromRect.width / 2 - w / 2;
        const startY = fromRect.top + fromRect.height / 2 - h / 2;
        const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
        const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
        const endRot = (Math.random() * 20 - 10).toFixed(1);
        card.style.left = `${startX}px`;
        card.style.top = `${startY}px`;
        card.style.transform = 'translate(0, 0) scale(0.86)';
        card.style.opacity = '1';
        this.els.fxFlightLayer.appendChild(card);

        if (arcLift && typeof card.animate === 'function') {
          const anim = card.animate(
            [
              { transform: 'translate(0px, 0px) scale(0.86) rotate(0deg)', opacity: 1 },
              {
                transform: `translate(${(dx * 0.5).toFixed(1)}px, ${(dy * 0.5 + arcLift).toFixed(1)}px) scale(0.98) rotate(${(arcLift > 0 ? 8 : -8)}deg)`,
                opacity: 1
              },
              { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.72) rotate(${endRot}deg)`, opacity: 0.25 }
            ],
            { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
          );
          anim.onfinish = () => card.remove();
          this.fxTimers.after(() => card.remove(), 540);
          return;
        }

        requestAnimationFrame(() => {
          card.style.transform = `translate(${dx}px, ${dy}px) scale(0.74) rotate(${endRot}deg)`;
          card.style.opacity = '0.24';
        });
        this.fxTimers.after(() => card.remove(), 520);
      }, delayMs);
    },

    playDealAnimation() {
      if (this.reducedMotion) return;
      const deckRect = this.els.btnDrawPile?.getBoundingClientRect();
      if (!deckRect || deckRect.width === 0) return;
      const targets = [
        ...this.els.opponentsLayer.querySelectorAll('.opponent-seat'),
        this.els.selfSeatBadge
      ];
      targets.forEach((el, idx) => {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0) {
          this.spawnFlyingCard(deckRect, rect, idx * 70, 'bc-back-card');
          this.fxTimers.after(() => window.PlatformSFX.deal(), idx * 70);
        }
      });
    },

    playAttackFx(payload) {
      window.PlatformSFX.attack();
      const fromEl = this.host.getSeatAnchorElement(payload?.attackerId);
      const toEl = this.host.getSeatAnchorElement(payload?.victimId);
      const fromRect = fromEl?.getBoundingClientRect();
      const toRect = toEl?.getBoundingClientRect();

      if (toEl) {
        toEl.classList.remove('seat-attack-flash');
        void toEl.offsetWidth;
        toEl.classList.add('seat-attack-flash');
        this.fxTimers.after(() => toEl.classList.remove('seat-attack-flash'), 1200);

        if (toRect && this.els.fxFlightLayer) {
          const pop = document.createElement('div');
          pop.className = 'bc-attack-turns-pop';
          pop.textContent = `🐾 还要行动 ${payload.turnsRemaining} 次！`;
          pop.style.left = `${(toRect.left + toRect.width / 2).toFixed(1)}px`;
          pop.style.top = `${Math.max(58, toRect.top - 4).toFixed(1)}px`;
          this.els.fxFlightLayer.appendChild(pop);
          this.fxTimers.after(() => pop.remove(), 2150);
        }
      }

      if (this.reducedMotion || !fromRect || !toRect || !this.els.fxBoltLayer) return;

      const x1 = fromRect.left + fromRect.width / 2;
      const y1 = fromRect.top + fromRect.height / 2;
      const x2 = toRect.left + toRect.width / 2;
      const y2 = toRect.top + toRect.height / 2;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 - 54;
      const d = `M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
      const ns = 'http://www.w3.org/2000/svg';

      if (!this.els.fxBoltLayer.querySelector('#bc-attack-arrow')) {
        const defs = document.createElementNS(ns, 'defs');
        const marker = document.createElementNS(ns, 'marker');
        marker.setAttribute('id', 'bc-attack-arrow');
        marker.setAttribute('markerWidth', '12');
        marker.setAttribute('markerHeight', '12');
        marker.setAttribute('refX', '9');
        marker.setAttribute('refY', '4.5');
        marker.setAttribute('orient', 'auto');
        const poly = document.createElementNS(ns, 'polygon');
        poly.setAttribute('points', '0 0, 11 4.5, 0 9');
        poly.setAttribute('fill', '#e24329');
        poly.setAttribute('stroke', '#2c1416');
        poly.setAttribute('stroke-width', '1.4');
        marker.appendChild(poly);
        defs.appendChild(marker);
        this.els.fxBoltLayer.appendChild(defs);
      }

      const outer = document.createElementNS(ns, 'path');
      outer.setAttribute('d', d);
      outer.setAttribute('class', 'bc-attack-arc-outer');
      const inner = document.createElementNS(ns, 'path');
      inner.setAttribute('d', d);
      inner.setAttribute('class', 'bc-attack-arc-inner');
      inner.setAttribute('marker-end', 'url(#bc-attack-arrow)');
      this.els.fxBoltLayer.appendChild(outer);
      this.els.fxBoltLayer.appendChild(inner);
      this.fxTimers.after(() => {
        outer.remove();
        inner.remove();
      }, 1580);

      // Stamp 4 hand-drawn orange cat paw-prints stepping along the attack arc
      const steps = [0.22, 0.42, 0.62, 0.82];
      steps.forEach((t, idx) => {
        const mt = 1 - t;
        const px = mt * mt * x1 + 2 * mt * t * mx + t * t * x2;
        const py = mt * mt * y1 + 2 * mt * t * my + t * t * y2;
        const dx = 2 * mt * (mx - x1) + 2 * t * (x2 - mx);
        const dy = 2 * mt * (my - y1) + 2 * t * (y2 - my);
        const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        this.fxTimers.after(() => {
          if (!this.els.fxFlightLayer) return;
          const paw = document.createElement('div');
          paw.className = 'bc-attack-paw';
          paw.style.left = `${px.toFixed(1)}px`;
          paw.style.top = `${py.toFixed(1)}px`;
          paw.style.setProperty('--rot', `${deg.toFixed(1)}deg`);
          paw.innerHTML = PAW_TRAIL_SVG;
          this.els.fxFlightLayer.appendChild(paw);
          this.fxTimers.after(() => paw.remove(), 1100);
        }, idx * 75);
      });
    },

    triggerBombDrama({ playerId, playerName, avatar, eliminated = false }) {
      window.PlatformSFX.bomb();
      const st = this.host.getState();
      const isMeDefusing = !eliminated && Boolean(st?.me && st.me.id === playerId);

      if (eliminated && playerId) {
        this.markSeatJustExploded(playerId);
      }

      if (!this.reducedMotion) {
        this.els.app.classList.remove('bomb-shake');
        this.els.bombFxOverlay.classList.remove('active');
        void this.els.app.offsetWidth;
        this.els.app.classList.add('bomb-shake');
        this.els.bombFxOverlay.classList.add('active');
        this.fxTimers.after(() => {
          this.els.app.classList.remove('bomb-shake');
          this.els.bombFxOverlay.classList.remove('active');
        }, 950);
      }

      // Do not obstruct the defuser's own placement modal when they have Defuse!
      if (isMeDefusing || !this.els.bcBombDrama) return;

      if (this.bombDramaTimer) {
        this.fxTimers.cancel(this.bombDramaTimer);
        this.bombDramaTimer = null;
      }

      const bombMeta = this.cardMeta.bomb || {
        id: 'fx_bomb_cat',
        type: 'bomb',
        name: '爆炸猫',
        emoji: '💣',
        category: 'bomb',
        desc: '抽到且无拆除立即出局！'
      };

      this.els.bcBombBanner.textContent = eliminated
        ? `💥 ${avatar ? avatar + ' ' : ''}${playerName || '玩家'} 抽到爆炸猫 · 轰然出局！`
        : `🚨 ${playerName || '玩家'} 抽到了【爆炸猫】！`;

      this.els.bcBombCardSlot.replaceChildren(
        createCardElement({ ...bombMeta, id: `fx_bomb_${Date.now()}` }, { clickable: false })
      );

      this.els.bcBombParticles.replaceChildren();
      if (!this.reducedMotion) {
        const smokeSpecs = [
          { tx: -148, ty: -92, sz: 62, bg: '#f2e4cc', delay: 0, dur: 1.15 },
          { tx: 146, ty: -98, sz: 58, bg: '#e8d4b8', delay: 0.04, dur: 1.18 },
          { tx: -172, ty: 18, sz: 54, bg: '#dfd0bc', delay: 0.07, dur: 1.12 },
          { tx: 170, ty: 26, sz: 56, bg: '#f2e4cc', delay: 0.05, dur: 1.14 },
          { tx: -112, ty: 118, sz: 50, bg: '#e5d6c3', delay: 0.09, dur: 1.1 },
          { tx: 116, ty: 114, sz: 52, bg: '#f2e4cc', delay: 0.06, dur: 1.12 },
          { tx: 0, ty: -148, sz: 60, bg: '#e9d8be', delay: 0.02, dur: 1.16 },
          { tx: -58, ty: -132, sz: 46, bg: '#f5ead6', delay: 0.1, dur: 1.08 }
        ];
        smokeSpecs.forEach((s) => {
          const puff = document.createElement('span');
          puff.className = 'bc-smoke-puff';
          puff.style.setProperty('--tx', `${s.tx}px`);
          puff.style.setProperty('--ty', `${s.ty}px`);
          puff.style.setProperty('--sz', `${s.sz}px`);
          puff.style.setProperty('--bg', s.bg);
          puff.style.setProperty('--delay', `${s.delay}s`);
          puff.style.setProperty('--dur', `${s.dur}s`);
          this.els.bcBombParticles.appendChild(puff);
        });

        const emberColors = ['#ffcf4d', '#f07b2e', '#e24329', '#ffe8a3'];
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI * 2) / 8 + 0.28;
          const dist = 128 + (i % 2) * 32;
          const ember = document.createElement('span');
          ember.className = 'bc-ember-spark';
          ember.style.setProperty('--tx', `${(Math.cos(ang) * dist).toFixed(0)}px`);
          ember.style.setProperty('--ty', `${(Math.sin(ang) * dist).toFixed(0)}px`);
          ember.style.setProperty('--bg', emberColors[i % emberColors.length]);
          ember.style.setProperty('--delay', `${(i * 0.025).toFixed(3)}s`);
          ember.style.setProperty('--dur', '0.78s');
          this.els.bcBombParticles.appendChild(ember);
        }
      }

      this.els.bcBombDrama.classList.remove('hidden');
      const holdMs = this.reducedMotion ? 850 : 1220;
      this.bombDramaTimer = this.fxTimers.after(() => {
        this.bombDramaTimer = null;
        this.els.bcBombDrama?.classList.add('hidden');
        this.els.bcBombParticles?.replaceChildren();
      }, holdMs);
    },

    playDefuseFx(payload) {
      window.PlatformSFX.defuseRelief();
      const playerName = payload?.playerName || '玩家';
      if (this.els.defuseFxLabel) {
        this.els.defuseFxLabel.textContent = `✂️ ${playerName} 拆除成功！`;
      }
      if (this.els.defuseFxSub) {
        this.els.defuseFxSub.textContent = '💣 炸弹已秘密放回牌堆';
      }

      // Replay SVG scissors-cut + spark-extinguish + emerald checkmark cleanly every time
      const sceneWrap = this.els.defuseFxOverlay?.querySelector('.wire-scene');
      const svg = sceneWrap?.querySelector('.defuse-scene-svg');
      if (sceneWrap && svg) {
        const freshSvg = svg.cloneNode(true);
        svg.replaceWith(freshSvg);
      }

      const cardBox = this.els.defuseFxOverlay?.querySelector('.defuse-fx-card');
      if (cardBox) {
        cardBox.style.animation = 'none';
        void cardBox.offsetWidth;
        cardBox.style.animation = '';
      }

      const defuseDuration = this.reducedMotion ? 900 : 1450;
      this.defuseFxUntil = Date.now() + defuseDuration;
      this.els.defuseFxOverlay?.classList.remove('hidden');
      this.fxTimers.after(() => {
        this.defuseFxUntil = 0;
        this.els.defuseFxOverlay?.classList.add('hidden');
      }, defuseDuration);

      // Secret bomb re-insert animation into center of draw pile (strictly zero position leak!)
      const insertDelay = this.reducedMotion ? 80 : 480;
      this.fxTimers.after(() => {
        this.showDeckCallout('💣 已秘密放回牌堆', 2200);
        if (this.reducedMotion) return;
        const deckRect = this.els.deckStackBox?.getBoundingClientRect();
        const actorEl = this.host.getSeatAnchorElement(payload?.playerId);
        const actorRect = actorEl?.getBoundingClientRect();
        const fallbackCenter = {
          left: window.innerWidth / 2 - 34,
          top: window.innerHeight * 0.44 - 47,
          width: 68,
          height: 94
        };
        if (deckRect && deckRect.width > 0) {
          this.spawnFlyingCard(
            actorRect && actorRect.width > 0 ? actorRect : fallbackCenter,
            deckRect,
            0,
            'bc-back-card bc-insert-card',
            '',
            -46
          );
          this.fxTimers.after(() => {
            this.els.deckStackBox?.classList.remove('deck-insert-bounce');
            void this.els.deckStackBox?.offsetWidth;
            this.els.deckStackBox?.classList.add('deck-insert-bounce');
            this.fxTimers.after(() => this.els.deckStackBox?.classList.remove('deck-insert-bounce'), 500);
          }, 360);
        }
      }, insertDelay);
    },

    playNopeFx(payload) {
      window.PlatformSFX.nopeSlam();
      const count = Math.max(1, Number(payload?.nopeCount || 1));
      const cancelled = Boolean(payload?.cancelled);

      // Show the affected played card directly under the crimson cross stack (shaken & grayed when cancelled!)
      if (this.els.nopeTargetCard) {
        this.els.nopeTargetCard.innerHTML = '';
        const st = this.host.getState();
        const actType = st?.pendingAction?.actionType || this.lastPendingAction?.actionType;
        const fallbackType =
          actType === 'cat_pair' || actType === 'cat_triple' ? 'cat_taco' : actType;
        const targetCardMeta =
          (fallbackType && this.cardMeta[fallbackType]) ||
          (st?.topDiscard && st.topDiscard.type !== 'nope' ? st.topDiscard : null);
        if (targetCardMeta) {
          this.els.nopeTargetCard.appendChild(
            createCardElement(
              { ...targetCardMeta, id: `nope_preview_${Date.now()}` },
              { clickable: false, mini: true }
            )
          );
        }
        this.els.nopeTargetCard.classList.remove('is-cancelled', 'is-restored');
        void this.els.nopeTargetCard.offsetWidth;
        this.els.nopeTargetCard.classList.add(cancelled ? 'is-cancelled' : 'is-restored');
      }

      // Build visual stacked crimson 「×」marks matching nope chain depth
      if (this.els.nopeCrossStack) {
        this.els.nopeCrossStack.innerHTML = '';
        const visualLayers = Math.min(count, 5);
        const offsets = [
          { ox: 0, oy: 0, rot: -7 },
          { ox: 8, oy: -4, rot: 8 },
          { ox: -8, oy: 5, rot: -13 },
          { ox: 6, oy: 6, rot: 12 },
          { ox: -5, oy: -6, rot: -4 }
        ];
        for (let i = 0; i < visualLayers; i++) {
          const isLayerCounter = (i + 1) % 2 === 0;
          const mark = document.createElement('div');
          mark.className = `nope-cross-mark${i === visualLayers - 1 ? ' is-latest' : ''}`;
          const o = offsets[i % offsets.length];
          mark.style.setProperty('--ox', `${o.ox}px`);
          mark.style.setProperty('--oy', `${o.oy}px`);
          mark.style.setProperty('--rot', `${o.rot}deg`);
          mark.innerHTML = createNopeCrossSvg(isLayerCounter);
          this.els.nopeCrossStack.appendChild(mark);
        }
      }

      this.els.nopeStampText.textContent = cancelled
        ? count === 1 ? '否决！' : `否决 ×${count}！`
        : `反否决 ×${count}！`;
      if (this.els.nopeStackSub) {
        this.els.nopeStackSub.textContent = cancelled
          ? `第 ${count} 层（奇数）· 原牌已被取消`
          : `第 ${count} 层（偶数）· 原牌恢复生效`;
      }
      this.els.nopeStampBox.classList.toggle('counter', !cancelled);
      this.els.nopeStampOverlay.classList.remove('hidden');
      this.els.nopeStampBox.style.animation = 'none';
      void this.els.nopeStampBox.offsetWidth;
      this.els.nopeStampBox.style.animation = '';

      // Shake and gray out the noped card on stage & discard (or restore on even counter-nope!)
      const stageCard = this.els.bcStageCardSlot;
      const discard = this.els.discardPreview;
      if (stageCard && !this.els.bcStageOverlay?.classList.contains('hidden')) {
        if (!this.reducedMotion) {
          stageCard.classList.remove('bc-noped-shake');
          void stageCard.offsetWidth;
          stageCard.classList.add('bc-noped-shake');
        }
        stageCard.classList.toggle('bc-noped-gray', cancelled);
      }
      if (discard) {
        discard.classList.toggle('bc-noped-gray', cancelled);
        if (!this.reducedMotion) {
          discard.classList.remove('bc-discard-shake');
          void discard.offsetWidth;
          discard.classList.add('bc-discard-shake');
          this.fxTimers.after(() => discard.classList.remove('bc-discard-shake'), 440);
        }
      }

      if (this.nopeStampTimer) {
        this.fxTimers.cancel(this.nopeStampTimer);
        this.nopeStampTimer = null;
      }
      this.nopeStampTimer = this.fxTimers.after(() => {
        this.nopeStampTimer = null;
        this.els.nopeStampOverlay?.classList.add('hidden');
      }, this.reducedMotion ? 850 : 1450);
    },

    onSocketEvent(eventName, payload) {
      const UI = window.PlatformUI;
      switch (eventName) {
        case 'future_peek': {
          this.els.futureCardsRow.innerHTML = '';
          const cards = payload?.cards || [];
          if (cards.length === 0) {
            this.els.futureCardsRow.innerHTML = '<div style="color:#d3c4ae">牌堆为空</div>';
          } else {
            cards.forEach((card, i) => {
              const wrap = document.createElement('div');
              wrap.className = `future-card-wrap fan-${i}`;
              const tag = document.createElement('div');
              tag.className = 'future-order-tag';
              tag.textContent = i === 0 ? '第 1 张（牌堆顶）' : `第 ${i + 1} 张`;
              wrap.appendChild(tag);
              const cardEl = createCardElement(card, { clickable: false });
              wrap.appendChild(this.reducedMotion ? cardEl : wrapPrivateFlipCard(cardEl, i * 0.14));
              this.els.futureCardsRow.appendChild(wrap);
            });
          }
          window.PlatformSFX.cardFlip?.();
          this.els.modalFuture.classList.remove('hidden');
          break;
        }
        case 'card_played': {
          window.PlatformSFX.playCard();
          this.els.discardPreview?.classList.remove('bc-noped-gray');
          this.enqueueStageCard(payload);
          if (
            payload?.actorId &&
            payload?.targetId &&
            payload.actorId !== payload.targetId &&
            payload.actionType !== 'attack'
          ) {
            this.playTargetRibbon(payload.actorId, payload.targetId);
          }
          break;
        }
        case 'nope_played': {
          this.playNopeFx(payload);
          break;
        }
        case 'action_cancelled': {
          if (this.lastPendingAction) this.lastPendingAction.isCancelled = true;
          if (this.els.bcStageCardSlot) {
            this.els.bcStageCardSlot.classList.add('bc-noped-gray');
            if (!this.reducedMotion) this.els.bcStageCardSlot.classList.add('shattered');
          }
          if (this.els.discardPreview) {
            this.els.discardPreview.classList.add('bc-noped-gray');
            if (!this.reducedMotion) {
              this.els.discardPreview.classList.add('shattered');
              this.fxTimers.after(() => this.els.discardPreview?.classList.remove('shattered'), 580);
            }
          }
          break;
        }
        case 'shield_blocked': {
          if (this.lastPendingAction) this.lastPendingAction.isCancelled = true;
          window.PlatformSFX.shieldBlock?.();
          if (this.els.shieldStampOverlay) {
            this.els.shieldStampOverlay.querySelector('.shield-stamp-box').textContent =
              `🛡️ ${payload.blockerName} 护盾抵消！`;
            this.els.shieldStampOverlay.classList.remove('hidden');
            this.fxTimers.after(() => this.els.shieldStampOverlay.classList.add('hidden'), this.reducedMotion ? 900 : 1500);
          }
          UI.showToast(`🛡️ ${payload.blockerName} 使用【护盾】抵消了 ${payload.attackerName} 的攻击！`, 'success', 3600);
          break;
        }
        case 'private_peek_card': {
          if (this.els.modalPeekCard && payload?.card) {
            this.els.peekCardDesc.textContent = `你私下透视到了 ${payload.targetName} 的 1 张手牌（仅你可见）：`;
            this.els.peekCardSlot.innerHTML = '';
            const cardEl = createCardElement(payload.card, { clickable: false });
            this.els.peekCardSlot.appendChild(
              this.reducedMotion ? cardEl : wrapPrivateFlipCard(cardEl, 0.06)
            );
            window.PlatformSFX.cardFlip?.();
            this.els.modalPeekCard.classList.remove('hidden');
          }
          break;
        }
        case 'coin_flipped': {
          window.PlatformSFX.coinFlip?.();
          if (this.els.coinFxOverlay) {
            const isHeads = payload.result === 'heads';
            this.els.coinDisc.className = `coin-disc${isHeads ? '' : ' tails'}`;
            this.els.coinDisc.textContent = isHeads ? '☀️' : '💣';
            this.els.coinCaption.textContent = isHeads
              ? `🪙 ${payload.actorName} 抛到正面！免抽牌结束回合`
              : `🪙 ${payload.actorName} 抛到反面！立即连抽 2 张！`;
            this.els.coinFxOverlay.classList.remove('hidden');
            this.fxTimers.after(() => this.els.coinFxOverlay.classList.add('hidden'), this.reducedMotion ? 1000 : 1800);
          }
          break;
        }
        case 'card_effect': {
          this.enqueueStageEffect(payload);
          break;
        }
        case 'target_alert': {
          this.showVictimAlert(payload);
          break;
        }
        case 'toast_info': {
          if (payload?.text) UI.showToast(payload.text, 'info', 3400);
          break;
        }
        case 'toast_warn': {
          if (payload?.text) UI.showToast(payload.text, 'warn', 3800);
          break;
        }
        case 'bomb_defused': {
          this.playDefuseFx(payload);
          break;
        }
        case 'player_attacked': {
          this.playAttackFx(payload);
          UI.showToast(
            `🐾 ${payload.attackerName} 发动攻击！${payload.victimName} 还要行动 ${payload.turnsRemaining} 次！`,
            'warn',
            4200
          );
          break;
        }
        case 'card_transferred': {
          window.PlatformSFX.playCard();
          const fromRect = this.host.getSeatAnchorElement(payload.fromPlayerId)?.getBoundingClientRect();
          const toRect = this.host.getSeatAnchorElement(payload.toPlayerId)?.getBoundingClientRect();
          if (fromRect && toRect) {
            let arcLift = -38;
            if (payload.kind === 'swap') {
              const now = Date.now();
              if (now - this.lastSwapTransferAt < 350) {
                this.swapArcSign *= -1;
              } else {
                this.swapArcSign = 1;
              }
              this.lastSwapTransferAt = now;
              arcLift = 48 * this.swapArcSign;
            }
            // Strictly face-down illustrated card back so nobody sees the transferred card face
            this.spawnFlyingCard(fromRect, toRect, 0, 'bc-back-card', '', arcLift);
          }
          break;
        }
        case 'card_drawn': {
          window.PlatformSFX.drawCard();
          this.recentlyDrawnCardId = payload?.card?.id || null;
          UI.showToast(`你抽到了【${payload.card.name} ${payload.card.emoji}】`, 'success', 2800);
          break;
        }
        case 'bomb_drawn': {
          this.triggerBombDrama({
            playerId: payload?.playerId,
            playerName: payload?.playerName,
            eliminated: false
          });
          UI.showToast(`🚨 ${payload.playerName} 抽到了爆炸猫！`, 'danger', 3800);
          break;
        }
        case 'player_exploded': {
          this.triggerBombDrama({
            playerId: payload?.playerId,
            playerName: payload?.playerName,
            avatar: payload?.avatar,
            eliminated: true
          });
          UI.showToast(`💥 ${payload.avatar} ${payload.playerName} 爆炸出局！`, 'danger', 4500);
          break;
        }
      }
    }
  };
})();
