(() => {
  const ROLE_META = {
    merlin: {
      id: 'merlin',
      name: '梅林',
      camp: 'good',
      campLabel: '正义阵营',
      accent: '#27448a',
      shortDesc: '洞悉除莫德雷德外的所有坏人，须藏身防刺杀。'
    },
    percival: {
      id: 'percival',
      name: '派西维尔',
      camp: 'good',
      campLabel: '正义阵营',
      accent: '#3b6ea5',
      shortDesc: '能见梅林与莫甘娜二人，但无法分辨真假。'
    },
    loyal: {
      id: 'loyal',
      name: '亚瑟的忠臣',
      camp: 'good',
      campLabel: '正义阵营',
      accent: '#1e40af',
      shortDesc: '无特殊视野，凭借发言与投票守护正义。'
    },
    morgana: {
      id: 'morgana',
      name: '莫甘娜',
      camp: 'evil',
      campLabel: '邪恶阵营',
      accent: '#5b21b6',
      shortDesc: '在派西维尔视野中伪装成梅林干扰判断。'
    },
    assassin: {
      id: 'assassin',
      name: '刺客',
      camp: 'evil',
      campLabel: '邪恶阵营',
      accent: '#7f1d1d',
      shortDesc: '好人赢 3 轮任务后，由你指认刺杀梅林反胜。'
    },
    mordred: {
      id: 'mordred',
      name: '莫德雷德',
      camp: 'evil',
      campLabel: '邪恶阵营',
      accent: '#991b1b',
      shortDesc: '邪恶首领，对梅林完全隐身。'
    },
    oberon: {
      id: 'oberon',
      name: '奥伯伦',
      camp: 'evil',
      campLabel: '邪恶阵营',
      accent: '#115e59',
      shortDesc: '孤狼坏人：互不可见同伴，但梅林可见你。'
    },
    minion: {
      id: 'minion',
      name: '爪牙',
      camp: 'evil',
      campLabel: '邪恶阵营',
      accent: '#7c2d12',
      shortDesc: '普通坏人，与非奥伯伦邪恶同伴互认。'
    }
  };

  const ROLE_ORDER = [
    'merlin',
    'percival',
    'loyal',
    'morgana',
    'assassin',
    'mordred',
    'oberon',
    'minion'
  ];

  // 8 original hand-crafted storybook/comic inline SVG portraits (viewBox 0 0 180 210)
  const PORTRAITS = {
    // 1. 梅林: 白胡子老法师，尖帽，拄法杖，眼神睿智，背景星空
    merlin: `<svg viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg-merlin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0b1330"/><stop offset="65%" stop-color="#1d326b"/><stop offset="100%" stop-color="#2c498e"/>
        </linearGradient>
        <radialGradient id="orb-merlin" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fff8d6"/><stop offset="55%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="180" height="210" fill="url(#bg-merlin)"/>
      <!-- Stars & Crescent Moon -->
      <path d="M142 24 A16 16 0 1 0 156 46 A12 12 0 1 1 142 24 Z" fill="#fde68a"/>
      <g fill="#fef3c7">
        <circle cx="26" cy="28" r="2"/><circle cx="52" cy="18" r="1.4"/><circle cx="116" cy="22" r="1.8"/>
        <circle cx="158" cy="72" r="1.5"/><circle cx="20" cy="76" r="1.6"/><circle cx="138" cy="96" r="1.3"/>
        <path d="M36 52 L38 46 L40 52 L46 54 L40 56 L38 62 L36 56 L30 54 Z"/>
      </g>
      <!-- Wizard Robe -->
      <path d="M22 210 C28 156, 52 138, 90 138 C128 138, 152 156, 158 210 Z" fill="#1e3a8a" stroke="#0d1424" stroke-width="4"/>
      <path d="M68 142 L90 210 L112 142" fill="#172554" stroke="#f2cf7e" stroke-width="2.6"/>
      <!-- Face -->
      <ellipse cx="90" cy="100" rx="28" ry="30" fill="#f6d5b8" stroke="#1b1410" stroke-width="3.5"/>
      <!-- Wise Eyes & Brows -->
      <path d="M69 91 Q78 86 85 91" stroke="#f8fafc" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <path d="M95 91 Q102 86 111 91" stroke="#f8fafc" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <circle cx="78" cy="98" r="3.8" fill="#1e3a8a"/><circle cx="79.5" cy="96.5" r="1.4" fill="#fff"/>
      <circle cx="102" cy="98" r="3.8" fill="#1e3a8a"/><circle cx="103.5" cy="96.5" r="1.4" fill="#fff"/>
      <path d="M87 104 Q90 109 93 104" stroke="#c89472" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <!-- Flowing White Beard & Mustache -->
      <path d="M62 108 C58 142, 70 182, 90 192 C110 182, 122 142, 118 108 C108 118, 72 118, 62 108 Z" fill="#f8fafc" stroke="#1b1410" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M74 134 C76 154, 82 170, 90 178 C98 170, 104 154, 106 134" stroke="#cbd5e1" stroke-width="2.2" fill="none"/>
      <path d="M66 114 C74 106, 86 108, 90 115 C94 108, 106 106, 114 114 C106 122, 95 122, 90 118 C85 122, 74 122, 66 114 Z" fill="#ffffff" stroke="#1b1410" stroke-width="2.5"/>
      <!-- Pointed Wizard Hat -->
      <ellipse cx="90" cy="76" rx="58" ry="14" fill="#1e3a8a" stroke="#0d1424" stroke-width="3.8"/>
      <path d="M46 74 L88 12 C92 7, 98 10, 96 16 L134 74 Z" fill="#1d4ed8" stroke="#0d1424" stroke-width="3.8" stroke-linejoin="round"/>
      <path d="M52 67 Q90 77 128 67" stroke="#f2cf7e" stroke-width="6" fill="none"/>
      <path d="M84 42 L87 34 L90 42 L98 44 L90 46 L87 54 L84 46 L76 44 Z" fill="#fde68a"/>
      <!-- Wooden Staff & Glowing Orb -->
      <line x1="146" y1="88" x2="152" y2="210" stroke="#5c3a1e" stroke-width="8" stroke-linecap="round"/>
      <line x1="146" y1="88" x2="152" y2="210" stroke="#1b1410" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="145" cy="76" r="24" fill="url(#orb-merlin)"/>
      <circle cx="145" cy="76" r="11" fill="#e0f2fe" stroke="#f2cf7e" stroke-width="3"/>
    </svg>`,

    // 2. 派西维尔: 年轻骑士，银甲，持剑肃立，表情坚定，背景晨光
    percival: `<svg viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg-percival" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3b6ea5"/><stop offset="55%" stop-color="#93c5fd"/><stop offset="100%" stop-color="#fde68a"/>
        </linearGradient>
      </defs>
      <rect width="180" height="210" fill="url(#bg-percival)"/>
      <!-- Dawn Sun & Rays -->
      <circle cx="90" cy="112" r="56" fill="#fef3c7" opacity="0.58"/>
      <g stroke="#fffbeb" stroke-width="5" opacity="0.35">
        <line x1="90" y1="10" x2="90" y2="52"/><line x1="20" y1="34" x2="54" y2="66"/>
        <line x1="160" y1="34" x2="126" y2="66"/><line x1="10" y1="98" x2="42" y2="104"/>
        <line x1="170" y1="98" x2="138" y2="104"/>
      </g>
      <!-- Silver Armor & Pauldrons -->
      <path d="M22 210 L32 146 C48 134, 68 132, 90 132 C112 132, 132 134, 148 146 L158 210 Z" fill="#cbd5e1" stroke="#1e293b" stroke-width="4"/>
      <path d="M18 158 C24 134, 50 128, 66 142 L58 168 Z" fill="#e2e8f0" stroke="#1e293b" stroke-width="3.5"/>
      <path d="M162 158 C156 134, 130 128, 114 142 L122 168 Z" fill="#e2e8f0" stroke="#1e293b" stroke-width="3.5"/>
      <path d="M58 142 H122 L114 210 H66 Z" fill="#f1f5f9" stroke="#d8a94b" stroke-width="3"/>
      <!-- Young Knight Hair & Face -->
      <path d="M56 76 C56 44, 72 34, 90 34 C108 34, 124 44, 124 76 C124 88, 120 96, 116 98 L64 98 C60 96, 56 88, 56 76 Z" fill="#78350f" stroke="#1e293b" stroke-width="3.5"/>
      <ellipse cx="90" cy="86" rx="27" ry="30" fill="#f7d5b5" stroke="#1e293b" stroke-width="3.5"/>
      <path d="M62 74 C70 54, 108 50, 118 74 C108 66, 98 62, 90 67 C80 61, 70 66, 62 74 Z" fill="#92400e" stroke="#1e293b" stroke-width="2.5"/>
      <!-- Determined Eyes & Mouth -->
      <path d="M71 80 L84 83 M109 80 L96 83" stroke="#451a03" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="78" cy="88" r="3.6" fill="#0f172a"/><circle cx="79.2" cy="86.8" r="1.3" fill="#fff"/>
      <circle cx="102" cy="88" r="3.6" fill="#0f172a"/><circle cx="103.2" cy="86.8" r="1.3" fill="#fff"/>
      <path d="M82 104 Q90 102 98 104" stroke="#8c4a2f" stroke-width="2.8" stroke-linecap="round" fill="none"/>
      <!-- Silver Circlet -->
      <path d="M64 68 Q90 60 116 68" stroke="#f8fafc" stroke-width="5" fill="none"/>
      <circle cx="90" cy="64" r="4" fill="#38bdf8" stroke="#1e293b" stroke-width="1.5"/>
      <!-- Upright Broadsword Held at Center -->
      <polygon points="90,94 84,158 96,158" fill="#f8fafc" stroke="#1e293b" stroke-width="3" stroke-linejoin="round"/>
      <line x1="90" y1="100" x2="90" y2="156" stroke="#94a3b8" stroke-width="2"/>
      <rect x="64" y="156" width="52" height="10" rx="4" fill="#f2cf7e" stroke="#1e293b" stroke-width="3"/>
      <rect x="84" y="166" width="12" height="28" rx="3" fill="#1e3a8a" stroke="#1e293b" stroke-width="3"/>
      <circle cx="90" cy="198" r="8" fill="#f2cf7e" stroke="#1e293b" stroke-width="3"/>
    </svg>`,

    // 3. 忠臣: 普通骑士，蓝披风，盾牌纹章，背景城堡旗帜
    loyal: `<svg viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg-loyal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e3a5f"/><stop offset="100%" stop-color="#4b6b94"/>
        </linearGradient>
      </defs>
      <rect width="180" height="210" fill="url(#bg-loyal)"/>
      <!-- Castle Battlements & Banners -->
      <path d="M0 150 H22 V132 H38 V150 H56 V132 H72 V150 H108 V132 H124 V150 H142 V132 H158 V150 H180 V210 H0 Z" fill="#2c3e55" stroke="#121c29" stroke-width="2.5"/>
      <path d="M18 32 H44 V88 L31 100 L18 88 Z" fill="#2563eb" stroke="#f2cf7e" stroke-width="2.2"/>
      <path d="M136 32 H162 V88 L149 100 L136 88 Z" fill="#2563eb" stroke="#f2cf7e" stroke-width="2.2"/>
      <!-- Royal Blue Cloak -->
      <path d="M18 210 L36 126 C56 114, 124 114, 144 126 L162 210 Z" fill="#1d4ed8" stroke="#0f172a" stroke-width="4"/>
      <path d="M50 136 L60 210 H120 L130 136 Z" fill="#94a3b8" stroke="#0f172a" stroke-width="3.5"/>
      <!-- Open-Face Steel Helm & Friendly Steadfast Face -->
      <ellipse cx="90" cy="88" rx="26" ry="29" fill="#f5d0b0" stroke="#0f172a" stroke-width="3.5"/>
      <path d="M58 84 C58 46, 72 34, 90 34 C108 34, 122 46, 122 84 L116 92 C114 70, 104 64, 90 64 C76 64, 66 70, 64 92 Z" fill="#cbd5e1" stroke="#0f172a" stroke-width="3.8"/>
      <path d="M90 34 V64" stroke="#f2cf7e" stroke-width="4"/>
      <circle cx="79" cy="88" r="3.4" fill="#0f172a"/><circle cx="80.2" cy="86.8" r="1.2" fill="#fff"/>
      <circle cx="101" cy="88" r="3.4" fill="#0f172a"/><circle cx="102.2" cy="86.8" r="1.2" fill="#fff"/>
      <path d="M81 102 Q90 107 99 102" stroke="#7c4228" stroke-width="2.6" stroke-linecap="round" fill="none"/>
      <!-- Heraldic Kite Shield -->
      <path d="M98 128 H158 V164 C158 188, 140 202, 128 208 C116 202, 98 188, 98 164 Z" fill="#2563eb" stroke="#f2cf7e" stroke-width="4.5"/>
      <path d="M128 140 V192 M110 162 H146" stroke="#fef08a" stroke-width="7" stroke-linecap="round"/>
    </svg>`,

    // 4. 莫甘娜: 女巫，深紫长袍，兜帽半遮脸，手托水晶球，背景紫雾
    morgana: `<svg viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg-morgana" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e0b36"/><stop offset="65%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#7e22ce"/>
        </linearGradient>
        <radialGradient id="mist-morgana" cx="50%" cy="80%" r="60%">
          <stop offset="0%" stop-color="#e879f9" stop-opacity="0.55"/><stop offset="100%" stop-color="#4c1d95" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="180" height="210" fill="url(#bg-morgana)"/>
      <rect width="180" height="210" fill="url(#mist-morgana)"/>
      <ellipse cx="42" cy="156" rx="52" ry="20" fill="#c084fc" opacity="0.22"/>
      <ellipse cx="142" cy="138" rx="48" ry="18" fill="#e879f9" opacity="0.2"/>
      <!-- Deep Purple Hooded Cloak -->
      <path d="M16 210 C24 140, 44 122, 90 122 C136 122, 156 140, 164 210 Z" fill="#2e1065" stroke="#0f0720" stroke-width="4"/>
      <path d="M40 126 C36 62, 56 26, 90 22 C124 26, 144 62, 140 126 Z" fill="#3b0764" stroke="#0f0720" stroke-width="4"/>
      <path d="M48 122 C46 70, 62 42, 90 38 C118 42, 134 70, 132 122 Z" fill="#1a0630" stroke="#c084fc" stroke-width="2"/>
      <!-- Half-Shadowed Pale Face -->
      <ellipse cx="90" cy="90" rx="25" ry="28" fill="#f3e2e6" stroke="#1a0630" stroke-width="3"/>
      <path d="M64 62 H116 V80 C102 88, 78 88, 64 80 Z" fill="#1a0630" opacity="0.82"/>
      <!-- Luminous Purple Eyes & Smirk -->
      <ellipse cx="79" cy="89" rx="5" ry="3.2" fill="#e879f9"/><circle cx="79" cy="89" r="1.8" fill="#1a0630"/>
      <ellipse cx="101" cy="89" rx="5" ry="3.2" fill="#e879f9"/><circle cx="101" cy="89" r="1.8" fill="#1a0630"/>
      <path d="M82 104 Q92 109 100 102" stroke="#9d174d" stroke-width="2.6" stroke-linecap="round" fill="none"/>
      <!-- Glowing Crystal Ball -->
      <circle cx="90" cy="166" r="32" fill="#e879f9" opacity="0.28"/>
      <circle cx="90" cy="166" r="22" fill="#a855f7" stroke="#f5d0fe" stroke-width="3"/>
      <path d="M78 160 Q90 148 102 162 Q90 176 78 160 Z" fill="#f0abfc" opacity="0.72"/>
      <circle cx="83" cy="157" r="4" fill="#ffffff" opacity="0.8"/>
    </svg>`,

    // 5. 刺客: 兜帽刺客，只露眼睛，腰间匕首，背景暗巷阴影
    assassin: `<svg viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg-assassin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#090c12"/><stop offset="100%" stop-color="#22171d"/>
        </linearGradient>
      </defs>
      <rect width="180" height="210" fill="url(#bg-assassin)"/>
      <!-- Dark Alleyway Walls -->
      <polygon points="0,0 56,28 56,210 0,210" fill="#151a24" stroke="#05070a" stroke-width="2.5"/>
      <polygon points="180,0 124,28 124,210 180,210" fill="#11161f" stroke="#05070a" stroke-width="2.5"/>
      <rect x="78" y="34" width="24" height="58" fill="#3a1620" opacity="0.35"/>
      <!-- Shadow Cloak & High Collar -->
      <path d="M18 210 L32 134 C54 118, 126 118, 148 134 L162 210 Z" fill="#181c24" stroke="#05070a" stroke-width="4"/>
      <path d="M44 126 C40 60, 60 28, 90 22 C120 28, 140 60, 136 126 Z" fill="#202632" stroke="#05070a" stroke-width="4"/>
      <ellipse cx="90" cy="86" rx="26" ry="30" fill="#0b0e14"/>
      <!-- Narrow Visible Eye Slit & Piercing Eyes -->
      <rect x="68" y="79" width="44" height="17" rx="6" fill="#d9b49a"/>
      <path d="M70 84 L85 88 M110 84 L95 88" stroke="#0b0e14" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="78" cy="89" r="3" fill="#ef4444"/><circle cx="79" cy="88" r="1.1" fill="#fff"/>
      <circle cx="102" cy="89" r="3" fill="#ef4444"/><circle cx="103" cy="88" r="1.1" fill="#fff"/>
      <!-- Crimson Scarf / Face Mask -->
      <path d="M62 94 H118 L112 126 H68 Z" fill="#7f1d1d" stroke="#0b0e14" stroke-width="3"/>
      <path d="M64 106 Q90 114 116 106" stroke="#450a0a" stroke-width="2.5" fill="none"/>
      <!-- Glinting Dagger at Belt -->
      <g transform="translate(38, 166) rotate(-14)">
        <polygon points="0,12 72,2 88,10 72,18" fill="#e2e8f0" stroke="#090c12" stroke-width="3" stroke-linejoin="round"/>
        <rect x="70" y="-4" width="8" height="28" rx="3" fill="#d8a94b" stroke="#090c12" stroke-width="2.5"/>
        <rect x="78" y="4" width="24" height="12" rx="3" fill="#450a0a" stroke="#090c12" stroke-width="2.5"/>
      </g>
    </svg>`,

    // 6. 莫德雷德: 黑甲骑士，牛角头盔，红披风，背景火焰
    mordred: `<svg viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg-mordred" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1c0606"/><stop offset="55%" stop-color="#7f1d1d"/><stop offset="100%" stop-color="#f97316"/>
        </linearGradient>
      </defs>
      <rect width="180" height="210" fill="url(#bg-mordred)"/>
      <!-- Roaring Flames -->
      <path d="M0 160 Q28 96 48 148 Q72 68 92 138 Q116 64 138 144 Q160 100 180 156 V210 H0 Z" fill="#fb923c" opacity="0.52"/>
      <path d="M0 182 Q34 132 58 174 Q90 112 118 172 Q150 130 180 178 V210 H0 Z" fill="#fde047" opacity="0.4"/>
      <!-- Sweeping Crimson Cape -->
      <path d="M10 210 L32 124 H148 L170 210 Z" fill="#991b1b" stroke="#180505" stroke-width="4"/>
      <!-- Black Dread Armor -->
      <path d="M36 210 L46 136 C64 126, 116 126, 134 136 L144 210 Z" fill="#18181b" stroke="#000" stroke-width="4"/>
      <path d="M68 144 L90 198 L112 144" fill="#27272a" stroke="#ef4444" stroke-width="3"/>
      <!-- Curved Horns -->
      <path d="M60 66 C34 54, 24 30, 32 14 C40 28, 50 40, 68 48 Z" fill="#e5e7eb" stroke="#09090b" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M120 66 C146 54, 156 30, 148 14 C140 28, 130 40, 112 48 Z" fill="#e5e7eb" stroke="#09090b" stroke-width="3.5" stroke-linejoin="round"/>
      <!-- Black Iron Helm -->
      <path d="M56 78 C56 46, 70 36, 90 36 C110 36, 124 46, 124 78 L116 118 L90 130 L64 118 Z" fill="#18181b" stroke="#000" stroke-width="4" stroke-linejoin="round"/>
      <path d="M90 36 V130" stroke="#3f3f46" stroke-width="3.5"/>
      <!-- Glowing Fierce Red Eyes -->
      <polygon points="68,80 86,86 72,92" fill="#ef4444"/>
      <polygon points="112,80 94,86 108,92" fill="#ef4444"/>
      <circle cx="77" cy="86" r="2.2" fill="#fef08a"/>
      <circle cx="103" cy="86" r="2.2" fill="#fef08a"/>
    </svg>`,

    // 7. 奥伯伦: 孤影人，半透明斗篷，面容模糊，背景迷雾森林
    oberon: `<svg viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg-oberon" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0a2424"/><stop offset="65%" stop-color="#154d4a"/><stop offset="100%" stop-color="#2d7a74"/>
        </linearGradient>
      </defs>
      <rect width="180" height="210" fill="url(#bg-oberon)"/>
      <!-- Misty Forest Pine Silhouettes -->
      <g fill="#081d1d" opacity="0.65">
        <polygon points="24,180 6,210 42,210"/><polygon points="24,142 8,186 40,186"/><polygon points="24,108 12,150 36,150"/>
        <polygon points="154,180 134,210 174,210"/><polygon points="154,136 138,184 170,184"/><polygon points="154,96 142,144 166,144"/>
        <polygon points="56,150 42,210 70,210"/><polygon points="124,148 110,210 138,210"/>
      </g>
      <!-- Translucent Spectral Cloak -->
      <path d="M24 210 C32 138, 52 120, 90 120 C128 120, 148 138, 156 210 Z" fill="#0f3332" fill-opacity="0.72" stroke="#5eead4" stroke-width="2.5"/>
      <path d="M48 126 C44 62, 62 32, 90 26 C118 32, 136 62, 132 126 Z" fill="#134e4a" fill-opacity="0.78" stroke="#99f6e4" stroke-width="2.8"/>
      <!-- Blurred / Shadowed Mysterious Face -->
      <ellipse cx="90" cy="86" rx="24" ry="28" fill="#071919" opacity="0.9"/>
      <ellipse cx="90" cy="86" rx="16" ry="20" fill="#5eead4" opacity="0.16"/>
      <circle cx="80" cy="84" r="3" fill="#99f6e4" opacity="0.75"/>
      <circle cx="100" cy="84" r="3" fill="#99f6e4" opacity="0.75"/>
      <!-- Drifting Fog Wisps -->
      <ellipse cx="90" cy="186" rx="95" ry="22" fill="#ccfbf1" opacity="0.22"/>
      <ellipse cx="64" cy="148" rx="58" ry="12" fill="#99f6e4" opacity="0.16"/>
      <ellipse cx="122" cy="166" rx="56" ry="12" fill="#99f6e4" opacity="0.18"/>
    </svg>`,

    // 8. 爪牙: 蒙面小卒，短刀，背景石墙火把
    minion: `<svg viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg-minion" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1f1714"/><stop offset="100%" stop-color="#3c261c"/>
        </linearGradient>
      </defs>
      <rect width="180" height="210" fill="url(#bg-minion)"/>
      <!-- Stone Brick Wall -->
      <g stroke="#120c0a" stroke-width="2" fill="none" opacity="0.75">
        <line x1="0" y1="42" x2="180" y2="42"/><line x1="0" y1="84" x2="180" y2="84"/><line x1="0" y1="126" x2="180" y2="126"/>
        <line x1="48" y1="0" x2="48" y2="42"/><line x1="124" y1="0" x2="124" y2="42"/>
        <line x1="88" y1="42" x2="88" y2="84"/><line x1="36" y1="84" x2="36" y2="126"/><line x1="146" y1="84" x2="146" y2="126"/>
      </g>
      <!-- Wall Torch -->
      <circle cx="148" cy="56" r="30" fill="#fb923c" opacity="0.28"/>
      <rect x="144" y="64" width="8" height="36" fill="#451a03" stroke="#0c0705" stroke-width="2"/>
      <path d="M148 36 C158 50, 158 64, 148 66 C138 64, 138 50, 148 36 Z" fill="#f97316"/>
      <path d="M148 46 C153 54, 153 62, 148 63 C143 62, 143 54, 148 46 Z" fill="#fef08a"/>
      <!-- Rugged Tunic -->
      <path d="M26 210 L38 136 C56 124, 124 124, 142 136 L154 210 Z" fill="#442416" stroke="#120a07" stroke-width="4"/>
      <path d="M52 132 L128 210 M128 132 L52 210" stroke="#78350f" stroke-width="9"/>
      <!-- Masked Hood & Eyes -->
      <ellipse cx="86" cy="86" rx="28" ry="30" fill="#291d18" stroke="#0f0907" stroke-width="3.8"/>
      <rect x="64" y="76" width="44" height="16" rx="6" fill="#e2be9e"/>
      <path d="M67 80 L81 85 M105 80 L91 85" stroke="#120a07" stroke-width="3" stroke-linecap="round"/>
      <circle cx="75" cy="85" r="3" fill="#120a07"/><circle cx="97" cy="85" r="3" fill="#120a07"/>
      <path d="M60 92 H112 L108 118 H64 Z" fill="#572017" stroke="#0f0907" stroke-width="3"/>
      <!-- Short Curved Dagger -->
      <g transform="translate(116, 122) rotate(22)">
        <path d="M10 0 C22 14, 24 38, 14 58 L4 54 C10 38, 10 20, 10 0 Z" fill="#cbd5e1" stroke="#0f0907" stroke-width="3"/>
        <rect x="-2" y="54" width="22" height="7" rx="2" fill="#92400e" stroke="#0f0907" stroke-width="2.5"/>
        <rect x="4" y="61" width="10" height="20" rx="2" fill="#291d18" stroke="#0f0907" stroke-width="2.5"/>
      </g>
    </svg>`
  };

  function getRoleMeta(roleId) {
    return ROLE_META[roleId] || ROLE_META.loyal;
  }

  function getPortraitSvg(roleId) {
    return PORTRAITS[roleId] || PORTRAITS.loyal;
  }

  function getPortraitUrl(roleId) {
    return `/images/avalon/${ROLE_META[roleId] ? roleId : 'loyal'}.jpg`;
  }

  function renderPortraitImg(roleId, altName = '') {
    const src = getPortraitUrl(roleId);
    return `<img class="av-portrait-img" src="${src}" alt="${altName}" draggable="false" decoding="async" onload="this.parentElement && this.parentElement.classList.add('has-av-art')" onerror="this.remove()" />`;
  }

  /**
   * Renders a unified vertical character portrait card HTML used in:
   * - bottom-left flippable identity card (full)
   * - sidebar role guide (compact)
   * - gallery & preview modal (large)
   * - assassination & settlement reveal stage (reveal)
   */
  function renderCardHtml(roleId, { size = 'full', count = 0, visionHtml = '', footerTip = '', clickable = false } = {}) {
    const meta = getRoleMeta(roleId);
    const campCls = meta.camp === 'good' ? 'camp-good' : 'camp-evil';
    const countBadge = count > 1 ? `<span class="pc-count-badge">×${count}</span>` : '';
    const extraCls = `avalon-portrait-card size-${size} ${campCls}${clickable ? ' is-clickable' : ''}`;

    return `
      <div class="${extraCls}" data-role-card="${meta.id}">
        ${countBadge}
        <div class="pc-art-stage">
          ${getPortraitSvg(meta.id)}
          ${renderPortraitImg(meta.id, meta.name)}
          <div class="pc-art-vignette"></div>
        </div>
        <div class="pc-info-stage">
          <div class="pc-head-row">
            <span class="pc-role-name">${meta.name}</span>
            <span class="pc-camp-pill ${meta.camp}">${meta.camp === 'good' ? '正义' : '邪恶'}</span>
          </div>
          <div class="pc-role-desc">${meta.shortDesc}</div>
          ${visionHtml ? `<div class="pc-vision-list">${visionHtml}</div>` : ''}
          ${footerTip ? `<div class="pc-footer-tip">${footerTip}</div>` : ''}
        </div>
      </div>
    `;
  }

  window.AvalonPortraits = {
    ROLE_META,
    ROLE_ORDER,
    getRoleMeta,
    getPortraitSvg,
    getPortraitUrl,
    renderPortraitImg,
    renderCardHtml
  };
})();
