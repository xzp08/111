(() => {
  const EDGE = '#341c33';

  // ==================== 1. UNIFIED HAND-DRAWN STORYBOOK SVG ICON SET ====================
  const ICON_PATHS = {
    crown:
      '<path d="M5 17 11 33H37L43 17 32 23 24 10 16 23Z" fill="#ffd24c" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<rect x="10" y="33" width="28" height="6" rx="2.5" fill="#f39c2b" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<circle cx="24" cy="9" r="3" fill="#fff5b8" stroke="' + EDGE + '" stroke-width="2.2"/>' +
      '<circle cx="6" cy="16" r="2.6" fill="#fff5b8" stroke="' + EDGE + '" stroke-width="2"/>' +
      '<circle cx="42" cy="16" r="2.6" fill="#fff5b8" stroke="' + EDGE + '" stroke-width="2"/>',
    check:
      '<circle cx="24" cy="24" r="18" fill="#3da365" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<path d="M15 24.5 21.5 31 34 17.5" fill="none" stroke="#fff9dd" stroke-width="4.6"/>',
    bot:
      '<path d="M24 6V13" stroke="' + EDGE + '" stroke-width="3.4"/>' +
      '<circle cx="24" cy="6" r="3.4" fill="#ffcf4d" stroke="' + EDGE + '" stroke-width="2.4"/>' +
      '<rect x="9" y="13" width="30" height="24" rx="8" fill="#89c4e1" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<rect x="14" y="19" width="20" height="10" rx="4.5" fill="#2c2440" stroke="' + EDGE + '" stroke-width="2.2"/>' +
      '<circle cx="19.5" cy="24" r="2.4" fill="#ffe66d" stroke="none"/>' +
      '<circle cx="28.5" cy="24" r="2.4" fill="#ffe66d" stroke="none"/>' +
      '<path d="M18 33H30" stroke="' + EDGE + '" stroke-width="2.6"/>' +
      '<path d="M5 21V29M43 21V29" stroke="' + EDGE + '" stroke-width="3.6"/>',
    soundOn:
      '<path d="M6 18H14L25 9V39L14 30H6Z" fill="#ffd966" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M31 16Q39 24 31 32M36 11Q47 24 36 37" fill="none" stroke="currentColor" stroke-width="3.6"/>',
    soundOff:
      '<path d="M6 18H14L25 9V39L14 30H6Z" fill="#c9b8a8" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M31 17 42 31M42 17 31 31" fill="none" stroke="#d9443e" stroke-width="4.2"/>',
    musicOn:
      '<path d="M17 34V12L39 7V29M17 19L39 14" fill="none" stroke="currentColor" stroke-width="4.2"/>' +
      '<ellipse cx="12.5" cy="35" rx="6.5" ry="5" fill="#ffd966" stroke="' + EDGE + '" stroke-width="2.8"/>' +
      '<ellipse cx="34.5" cy="30.5" rx="6.5" ry="5" fill="#ffd966" stroke="' + EDGE + '" stroke-width="2.8"/>',
    musicOff:
      '<path d="M17 34V12L39 7V29" fill="none" stroke="#a69588" stroke-width="4"/>' +
      '<ellipse cx="12.5" cy="35" rx="6" ry="4.6" fill="#c9b8a8" stroke="' + EDGE + '" stroke-width="2.6"/>' +
      '<path d="M9 9 40 40" stroke="#d9443e" stroke-width="4.2"/>',
    rules:
      '<path d="M5 10Q16 7 24 14Q32 7 43 10V38Q32 36 24 41Q16 36 5 38Z" fill="#e66746" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M8 7Q16 6 24 11Q32 6 40 7V34Q32 33 24 38Q16 33 8 34Z" fill="#fff4cf" stroke="' + EDGE + '" stroke-width="2.6"/>' +
      '<path d="M24 12V36M13 17H20M13 23H20M28 17H35M28 23H35" stroke="#6c3926" stroke-width="2.4"/>',
    exit:
      '<path d="M9 7H27V15M27 33V41H9V7Z" fill="#f7d288" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<path d="M21 24H41M34 16 42 24 34 32" fill="none" stroke="currentColor" stroke-width="4.2"/>',
    back:
      '<path d="M31 10 15 24 31 38" fill="none" stroke="currentColor" stroke-width="6.5"/>',
    copy:
      '<rect x="15" y="13" width="23" height="27" rx="5" fill="#fff3c6" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M11 33H10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v1" fill="none" stroke="currentColor" stroke-width="3.2"/>' +
      '<path d="M21 22H32M21 28H29" stroke="#7d4628" stroke-width="2.8"/>',
    link:
      '<path d="M19 29 29 19" stroke="currentColor" stroke-width="4"/>' +
      '<path d="M23 34 17 40a8 8 0 0 1-11-11l6-6" fill="none" stroke="currentColor" stroke-width="4"/>' +
      '<path d="M25 14 31 8a8 8 0 0 1 11 11l-6 6" fill="none" stroke="currentColor" stroke-width="4"/>',
    users:
      '<circle cx="18" cy="16" r="7.5" fill="#ffd966" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<circle cx="33" cy="18" r="5.8" fill="#ffb84d" stroke="' + EDGE + '" stroke-width="2.8"/>' +
      '<path d="M5 40C5 30 11 26 18 26S31 30 31 40Z" fill="#e87941" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M29 40C29 33 32 29 37 29S44 33 44 40Z" fill="#5aa897" stroke="' + EDGE + '" stroke-width="2.8"/>',
    clock:
      '<circle cx="24" cy="25" r="16.5" fill="#fff4cf" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<path d="M24 15V25L31 29" fill="none" stroke="#a63c2c" stroke-width="3.6"/>' +
      '<path d="M19 6H29M24 6V9" stroke="' + EDGE + '" stroke-width="3.2"/>',
    log:
      '<path d="M10 9H34a5 5 0 0 1 5 5v20a5 5 0 0 1-5 5H10a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4Z" fill="#fff2c8" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<path d="M14 17H31M14 24H31M14 31H24" stroke="#6f3b26" stroke-width="3"/>' +
      '<circle cx="38" cy="11" r="4" fill="#f3b647" stroke="' + EDGE + '" stroke-width="2.4"/>',
    roster:
      '<rect x="7" y="8" width="34" height="32" rx="7" fill="#fff2c8" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<circle cx="17" cy="19" r="4.5" fill="#f29f4b" stroke="' + EDGE + '" stroke-width="2.4"/>' +
      '<path d="M11 31C11 26 23 26 23 31" fill="#e06743" stroke="' + EDGE + '" stroke-width="2.4"/>' +
      '<path d="M27 18H35M27 25H35M27 31H32" stroke="#6c3926" stroke-width="2.8"/>',
    kick:
      '<circle cx="24" cy="24" r="17" fill="#d9443e" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<path d="M16 16 32 32M32 16 16 32" stroke="#fff5d6" stroke-width="4.4"/>',
    plus:
      '<circle cx="24" cy="24" r="17" fill="#ffe699" stroke="' + EDGE + '" stroke-width="3" stroke-dasharray="6 4"/>' +
      '<path d="M24 15V33M15 24H33" stroke="#6c3926" stroke-width="4.2"/>',
    play:
      '<path d="M13 10Q13 5 19 8L39 20Q44 24 39 28L19 40Q13 43 13 38Z" fill="#fff3b5" stroke="' + EDGE + '" stroke-width="3.2"/>',
    close:
      '<path d="M13 13 35 35M35 13 13 35" stroke="currentColor" stroke-width="5"/>',
    cards:
      '<rect x="9" y="12" width="19" height="27" rx="4" transform="rotate(-10 18 25)" fill="#ffd873" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<rect x="19" y="9" width="19" height="27" rx="4" transform="rotate(8 28 22)" fill="#fff5d2" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M28 18 32 23 28 28 24 23Z" fill="#d63b3b" stroke="none"/>',
    trophy:
      '<path d="M13 10H6Q6 24 18 24M35 10H42Q42 24 30 24" fill="none" stroke="' + EDGE + '" stroke-width="3.6"/>' +
      '<path d="M12 8H36Q36 26 26 29L27 35 33 38V41H15V38L21 35 22 29Q12 26 12 8Z" fill="#ffca42" stroke="' + EDGE + '" stroke-width="3"/>',
    refresh:
      '<path d="M37 22A13 13 0 1 0 34 32" fill="none" stroke="currentColor" stroke-width="4.4"/>' +
      '<path d="M37 12V23H26" fill="none" stroke="currentColor" stroke-width="4.4"/>',
    home:
      '<path d="M7 23 24 9 41 23V40H29V29H19V40H7Z" fill="#ffd970" stroke="' + EDGE + '" stroke-width="3.2"/>',
    eye:
      '<path d="M5 24Q24 9 43 24Q24 39 5 24Z" fill="#fff4cf" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<circle cx="24" cy="24" r="6.5" fill="#4f6d9a" stroke="' + EDGE + '" stroke-width="2.6"/>' +
      '<circle cx="26" cy="22" r="2" fill="#ffffff" stroke="none"/>',
    offline:
      '<circle cx="24" cy="24" r="16" fill="#9e95a3" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M16 24H32" stroke="#fff4d6" stroke-width="4.4"/>',
    info:
      '<circle cx="24" cy="24" r="18" fill="#4676c4" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<circle cx="24" cy="15" r="2.8" fill="#fff7d6" stroke="none"/>' +
      '<path d="M24 22V34" stroke="#fff7d6" stroke-width="4.2"/>',
    success:
      '<circle cx="24" cy="24" r="18" fill="#2f8f5b" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M15 24.5 21.5 31 33.5 17.5" fill="none" stroke="#fff9dd" stroke-width="4.4"/>',
    warn:
      '<path d="M24 7 43 39H5Z" fill="#f3b232" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<path d="M24 18V28" stroke="' + EDGE + '" stroke-width="4"/>' +
      '<circle cx="24" cy="34" r="2.3" fill="' + EDGE + '" stroke="none"/>',
    danger:
      '<circle cx="24" cy="24" r="18" fill="#cf373b" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<path d="M24 14V27" stroke="#fff7d6" stroke-width="4.4"/>' +
      '<circle cx="24" cy="33.5" r="2.5" fill="#fff7d6" stroke="none"/>',
    sliders:
      '<path d="M9 15H39M9 24H39M9 33H39" stroke="' + EDGE + '" stroke-width="3.2"/>' +
      '<circle cx="18" cy="15" r="4.5" fill="#ffd24c" stroke="' + EDGE + '" stroke-width="2.6"/>' +
      '<circle cx="31" cy="24" r="4.5" fill="#ff9457" stroke="' + EDGE + '" stroke-width="2.6"/>' +
      '<circle cx="21" cy="33" r="4.5" fill="#63c7b2" stroke="' + EDGE + '" stroke-width="2.6"/>',
    flag:
      '<path d="M12 8V42" stroke="' + EDGE + '" stroke-width="4"/>' +
      '<path d="M14 10H38L32 19 38 28H14Z" fill="#e5484d" stroke="' + EDGE + '" stroke-width="3"/>',
    qr:
      '<rect x="7" y="7" width="14" height="14" rx="2" fill="#fff3c6" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<rect x="27" y="7" width="14" height="14" rx="2" fill="#fff3c6" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<rect x="7" y="27" width="14" height="14" rx="2" fill="#fff3c6" stroke="' + EDGE + '" stroke-width="3"/>' +
      '<rect x="12" y="12" width="4" height="4" fill="' + EDGE + '" stroke="none"/>' +
      '<rect x="32" y="12" width="4" height="4" fill="' + EDGE + '" stroke="none"/>' +
      '<rect x="12" y="32" width="4" height="4" fill="' + EDGE + '" stroke="none"/>' +
      '<path d="M27 28H33V34H27ZM35 34H41V40H35ZM35 27H41" fill="' + EDGE + '" stroke="' + EDGE + '" stroke-width="2"/>'
  };

  function iconSvg(name, cls = '') {
    const inner = ICON_PATHS[name] || ICON_PATHS.info;
    return `<svg class="pc-icon${cls ? ' ' + cls : ''}" viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  function hydrateIcons(root = document) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-pc-icon]').forEach((el) => {
      const key = el.getAttribute('data-pc-icon');
      if (key) el.innerHTML = iconSvg(key);
    });
  }

  // ==================== 2. UNIFIED STABLE STORYBOOK AVATAR SYSTEM ====================
  // Hand-drawn warm-ink storybook portraits (100% consistent with PartyArt mascots)
  function catPortrait(bg, fur, earInner, stripe, scarf, eyes = '#2b1824', muzzle = '#fff5e1') {
    return `<svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="${bg}" stroke="${EDGE}" stroke-width="5"/>
      <path d="M22 106C25 84 40 76 60 76S95 84 98 106Z" fill="${scarf}" stroke="${EDGE}" stroke-width="4.5"/>
      <path d="M28 52 22 20 48 33Z" fill="${fur}" stroke="${EDGE}" stroke-width="4.5"/>
      <path d="M92 52 98 20 72 33Z" fill="${fur}" stroke="${EDGE}" stroke-width="4.5"/>
      <path d="M30 44 27 28 42 36Z" fill="${earInner}"/>
      <path d="M90 44 93 28 78 36Z" fill="${earInner}"/>
      <ellipse cx="60" cy="60" rx="36" ry="31" fill="${fur}" stroke="${EDGE}" stroke-width="4.5"/>
      ${stripe ? `<path d="M52 31V41M60 29V43M68 31V41" stroke="${stripe}" stroke-width="4"/>` : ''}
      <ellipse cx="60" cy="68" rx="16" ry="12" fill="${muzzle}"/>
      <circle cx="45" cy="56" r="5.5" fill="${eyes}"/>
      <circle cx="75" cy="56" r="5.5" fill="${eyes}"/>
      <circle cx="47" cy="54" r="2" fill="#ffffff"/>
      <circle cx="77" cy="54" r="2" fill="#ffffff"/>
      <ellipse cx="35" cy="64" rx="5.5" ry="3.2" fill="#f7968a" opacity="0.65"/>
      <ellipse cx="85" cy="64" rx="5.5" ry="3.2" fill="#f7968a" opacity="0.65"/>
      <path d="M56 64 60 68 64 64Z" fill="#e57272" stroke="${EDGE}" stroke-width="2"/>
      <path d="M53 72Q60 77 67 72" stroke="${EDGE}" stroke-width="3"/>
      <path d="M22 61 36 63M22 69 36 68M98 61 84 63M98 69 84 68" stroke="${EDGE}" stroke-width="2.6"/>
    </svg>`;
  }

  function animalPortrait(kind) {
    if (kind === 'cat_orange') return catPortrait('#fde6b8', '#f28b30', '#ffd0be', '#b84b14', '#2e9e96');
    if (kind === 'cat_black') return catPortrait('#d8d2f2', '#3a3448', '#8d6c88', '#221d2c', '#d94848', '#ffd859', '#564d68');
    if (kind === 'cat_cream') return catPortrait('#f8dfc2', '#fff4df', '#f7b9b2', '#e2be8d', '#d96b43', '#3b2421', '#ffffff');
    if (kind === 'cat_persian') return catPortrait('#e0ebf8', '#f7f1e8', '#f4b8c1', '', '#8c5ba8', '#4682b4', '#ffffff');
    if (kind === 'cat_ragdoll') return catPortrait('#d6eef5', '#f5eee4', '#d8b4a0', '#7e6357', '#3f6cb5', '#38a3e8', '#7d6356');
    if (kind === 'cat_tabby') return catPortrait('#dcebd4', '#b89f7d', '#eab5a8', '#5c4632', '#b85032', '#2f5d34', '#f4ead8');
    if (kind === 'cat_siamese') return catPortrait('#f4e2c8', '#f4e3c3', '#5c4338', '', '#c93b52', '#3b82f6', '#5c4338');

    if (kind === 'bear') {
      return `<svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill="#d9edd9" stroke="${EDGE}" stroke-width="5"/>
        <path d="M22 106C25 84 40 76 60 76S95 84 98 106Z" fill="#c94b3e" stroke="${EDGE}" stroke-width="4.5"/>
        <circle cx="31" cy="34" r="14" fill="#9c6239" stroke="${EDGE}" stroke-width="4.5"/>
        <circle cx="89" cy="34" r="14" fill="#9c6239" stroke="${EDGE}" stroke-width="4.5"/>
        <circle cx="31" cy="34" r="7" fill="#e6be94"/>
        <circle cx="89" cy="34" r="7" fill="#e6be94"/>
        <ellipse cx="60" cy="61" rx="37" ry="33" fill="#a86b3e" stroke="${EDGE}" stroke-width="4.5"/>
        <ellipse cx="60" cy="69" rx="18" ry="14" fill="#f3d8b1"/>
        <circle cx="45" cy="54" r="5" fill="#2b1824"/><circle cx="75" cy="54" r="5" fill="#2b1824"/>
        <circle cx="47" cy="52" r="1.8" fill="#fff"/><circle cx="77" cy="52" r="1.8" fill="#fff"/>
        <ellipse cx="60" cy="64" rx="7" ry="5" fill="#3a1f16"/>
        <path d="M52 73Q60 79 68 73" stroke="${EDGE}" stroke-width="3.2"/>
      </svg>`;
    }
    if (kind === 'fox') {
      return `<svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill="#f9e3bd" stroke="${EDGE}" stroke-width="5"/>
        <path d="M22 106C25 84 40 76 60 76S95 84 98 106Z" fill="#2f6c56" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M27 52 21 17 50 34Z" fill="#df6128" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M93 52 99 17 70 34Z" fill="#df6128" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M28 41 26 24 41 34Z" fill="#fff0d4"/><path d="M92 41 94 24 79 34Z" fill="#fff0d4"/>
        <path d="M24 62C24 40 40 31 60 31S96 40 96 62C96 81 74 91 60 91S24 81 24 62Z" fill="#e66c2c" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M26 65Q44 62 60 78Q76 62 94 65C91 81 73 91 60 91S29 81 26 65Z" fill="#fff5e0"/>
        <circle cx="45" cy="56" r="5" fill="#2b1824"/><circle cx="75" cy="56" r="5" fill="#2b1824"/>
        <circle cx="47" cy="54" r="1.8" fill="#fff"/><circle cx="77" cy="54" r="1.8" fill="#fff"/>
        <ellipse cx="60" cy="70" rx="5.5" ry="4" fill="#2c1722"/>
        <path d="M53 78Q60 83 67 78" stroke="${EDGE}" stroke-width="2.8"/>
      </svg>`;
    }
    if (kind === 'shiba') {
      return `<svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill="#fbe8c2" stroke="${EDGE}" stroke-width="5"/>
        <path d="M22 106C25 84 40 76 60 76S95 84 98 106Z" fill="#b83242" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M28 50 24 22 48 35Z" fill="#dc8a38" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M92 50 96 22 72 35Z" fill="#dc8a38" stroke="${EDGE}" stroke-width="4.5"/>
        <ellipse cx="60" cy="62" rx="37" ry="31" fill="#e59742" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M26 66Q45 55 60 66Q75 55 94 66C92 84 76 92 60 92S28 84 26 66Z" fill="#fff5df"/>
        <ellipse cx="47" cy="46" rx="4.5" ry="2.8" fill="#fff5df"/><ellipse cx="73" cy="46" rx="4.5" ry="2.8" fill="#fff5df"/>
        <circle cx="45" cy="56" r="5" fill="#2b1824"/><circle cx="75" cy="56" r="5" fill="#2b1824"/>
        <ellipse cx="60" cy="66" rx="6" ry="4.5" fill="#2b1824"/>
        <path d="M52 75Q60 81 68 75" stroke="${EDGE}" stroke-width="3"/>
      </svg>`;
    }
    if (kind === 'penguin') {
      return `<svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill="#d3edf7" stroke="${EDGE}" stroke-width="5"/>
        <path d="M22 106C25 84 40 76 60 76S95 84 98 106Z" fill="#e5534b" stroke="${EDGE}" stroke-width="4.5"/>
        <ellipse cx="60" cy="60" rx="36" ry="34" fill="#2f3f58" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M35 64C35 46 47 42 60 49C73 42 85 46 85 64C85 82 74 91 60 91S35 82 35 64Z" fill="#fffaf0"/>
        <circle cx="46" cy="56" r="5" fill="#1e2430"/><circle cx="74" cy="56" r="5" fill="#1e2430"/>
        <circle cx="48" cy="54" r="1.8" fill="#fff"/><circle cx="76" cy="54" r="1.8" fill="#fff"/>
        <path d="M51 64 60 74 69 64Q60 59 51 64Z" fill="#f5a623" stroke="${EDGE}" stroke-width="3"/>
        <ellipse cx="38" cy="66" rx="5" ry="3" fill="#f7968a" opacity="0.7"/>
        <ellipse cx="82" cy="66" rx="5" ry="3" fill="#f7968a" opacity="0.7"/>
      </svg>`;
    }
    if (kind === 'hamster') {
      return `<svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill="#fff0c9" stroke="${EDGE}" stroke-width="5"/>
        <path d="M22 106C25 84 40 76 60 76S95 84 98 106Z" fill="#5b88c9" stroke="${EDGE}" stroke-width="4.5"/>
        <circle cx="32" cy="36" r="11" fill="#e6a760" stroke="${EDGE}" stroke-width="4"/>
        <circle cx="88" cy="36" r="11" fill="#e6a760" stroke="${EDGE}" stroke-width="4"/>
        <circle cx="32" cy="36" r="5.5" fill="#f7b7b2"/><circle cx="88" cy="36" r="5.5" fill="#f7b7b2"/>
        <ellipse cx="60" cy="63" rx="39" ry="31" fill="#eba95e" stroke="${EDGE}" stroke-width="4.5"/>
        <ellipse cx="60" cy="70" rx="26" ry="20" fill="#fff6e2"/>
        <circle cx="44" cy="56" r="5.2" fill="#2b1824"/><circle cx="76" cy="56" r="5.2" fill="#2b1824"/>
        <circle cx="46" cy="54" r="2" fill="#fff"/><circle cx="78" cy="54" r="2" fill="#fff"/>
        <ellipse cx="34" cy="67" rx="7" ry="4.5" fill="#f7968a" opacity="0.75"/>
        <ellipse cx="86" cy="67" rx="7" ry="4.5" fill="#f7968a" opacity="0.75"/>
        <path d="M56 64 60 68 64 64Z" fill="#e57272"/>
        <path d="M54 73Q60 78 66 73" stroke="${EDGE}" stroke-width="2.8"/>
      </svg>`;
    }
    if (kind === 'knight_lance' || kind === 'knight_gawain') {
      const isGawain = kind === 'knight_gawain';
      const bg = isGawain ? '#f8e3b8' : '#d5e3f7';
      const plume = isGawain ? '#e59f24' : '#d13d48';
      const cloak = isGawain ? '#9a3426' : '#2f579a';
      return `<svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill="${bg}" stroke="${EDGE}" stroke-width="5"/>
        <path d="M58 14Q78 6 88 22Q72 28 60 28Z" fill="${plume}" stroke="${EDGE}" stroke-width="4"/>
        <path d="M22 106C25 84 40 76 60 76S95 84 98 106Z" fill="${cloak}" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M29 56C29 33 43 24 60 24S91 33 91 56V70Q60 84 29 70Z" fill="#c7d5e5" stroke="${EDGE}" stroke-width="4.5"/>
        <path d="M36 53H84V69Q60 78 36 69Z" fill="#fbe2c4" stroke="${EDGE}" stroke-width="3.5"/>
        <path d="M27 52H93V58H27Z" fill="#f3be48" stroke="${EDGE}" stroke-width="3.2"/>
        <circle cx="48" cy="61" r="4.5" fill="#2b1824"/><circle cx="72" cy="61" r="4.5" fill="#2b1824"/>
        <path d="M54 70Q60 74 66 70" stroke="${EDGE}" stroke-width="2.8"/>
      </svg>`;
    }
    return catPortrait('#fde6b8', '#f28b30', '#ffd0be', '#b84b14', '#2e9e96');
  }

  const MASCOT_KEYS = [
    { key: 'bomb_cat', label: '橘子猫', source: 'party' },
    { key: 'avalon', label: '小骑士', source: 'party' },
    { key: 'freak_games', label: '飞毛腿', source: 'party' },
    { key: 'banquet_bell', label: '金铃铛', source: 'party' },
    { key: 'sixth_barrel', label: '橡木桶', source: 'party' },
    { key: 'midnight_testimony', label: '提灯官', source: 'party' },
    { key: 'all_in_tavern', label: '酒馆掌柜', source: 'party' },
    { key: 'three_kingdoms', label: '小策士', source: 'party' },
    { key: 'cat_orange', label: '阿橘', source: 'custom' },
    { key: 'cat_black', label: '煤球', source: 'custom' },
    { key: 'cat_cream', label: '奶糖', source: 'custom' },
    { key: 'bear', label: '小棕熊', source: 'custom' },
    { key: 'fox', label: '小赤狐', source: 'custom' },
    { key: 'shiba', label: '大柴犬', source: 'custom' },
    { key: 'hamster', label: '胖仓鼠', source: 'custom' },
    { key: 'penguin', label: '小企鹅', source: 'custom' }
  ];

  const EXTRA_BOT_KEYS = ['cat_persian', 'cat_ragdoll', 'cat_tabby', 'cat_siamese', 'knight_lance', 'knight_gawain'];
  const ALL_VALID_KEYS = new Set([...MASCOT_KEYS.map((m) => m.key), ...EXTRA_BOT_KEYS]);
  const HUMAN_HASH_POOL = MASCOT_KEYS.map((m) => m.key);

  const BOT_NAME_RULES = [
    [/阿橘|橘猫|橘子/, 'cat_orange'],
    [/煤球|黑猫/, 'cat_black'],
    [/奶糖|白猫/, 'cat_cream'],
    [/波斯/, 'cat_persian'],
    [/布偶/, 'cat_ragdoll'],
    [/狸花/, 'cat_tabby'],
    [/暹罗/, 'cat_siamese'],
    [/兰斯/, 'knight_lance'],
    [/高文/, 'knight_gawain'],
    [/熊/, 'bear'],
    [/狐/, 'fox'],
    [/柴|狗|犬/, 'shiba'],
    [/鼠/, 'hamster'],
    [/企鹅/, 'penguin'],
    [/兔|飞毛腿/, 'freak_games'],
    [/骑士/, 'avalon'],
    [/铃/, 'banquet_bell'],
    [/桶/, 'sixth_barrel'],
    [/灯|鸮|猫头鹰/, 'midnight_testimony'],
    [/掌柜|酒馆/, 'all_in_tavern'],
    [/策士|军师/, 'three_kingdoms']
  ];

  function hashString(str) {
    const s = String(str || 'player');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function readSavedMyAvatar() {
    try {
      const raw = localStorage.getItem('party_prefs');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && ALL_VALID_KEYS.has(parsed.avatar)) return parsed.avatar;
      }
    } catch (_) {}
    return '';
  }

  function resolveKey(player, opts = {}) {
    const isMe = Boolean(opts.isMe);
    if (isMe) {
      const saved = readSavedMyAvatar();
      if (saved) return saved;
    }
    const name = typeof player === 'string' ? player : (player?.nickname || player?.name || '');
    const isBot = Boolean(opts.isBot || (typeof player === 'object' && player?.isBot));
    if (isBot && name) {
      for (const [re, key] of BOT_NAME_RULES) {
        if (re.test(name)) return key;
      }
    }
    // Check explicit keyword match for human nicknames too if they match a chosen animal?
    // Keep pure deterministic hash of nickname so the same human nickname ALWAYS resolves identically across rooms.
    const idx = hashString(name || (typeof player === 'object' ? player?.id : '')) % HUMAN_HASH_POOL.length;
    return HUMAN_HASH_POOL[idx];
  }

  let avatarSeq = 0;
  function renderByKey(key, prefix = 'av') {
    const safeKey = ALL_VALID_KEYS.has(key) ? key : 'bomb_cat';
    const partyItem = MASCOT_KEYS.find((m) => m.key === safeKey && m.source === 'party');
    if (partyItem && window.PartyArt?.mascot) {
      avatarSeq = (avatarSeq + 1) % 100000;
      return window.PartyArt.mascot(safeKey, `${prefix}_${avatarSeq}`);
    }
    return animalPortrait(safeKey);
  }

  function renderHtml(player, opts = {}) {
    const key = opts.key || resolveKey(player, opts);
    const sizeClass = opts.size ? ` pc-av-${opts.size}` : '';
    const extraClass = opts.className ? ` ${opts.className}` : '';
    return `<span class="pc-avatar-svg${sizeClass}${extraClass}" data-avatar-key="${key}" aria-hidden="true">${renderByKey(key, opts.prefix || 'av')}</span>`;
  }

  // ==================== 3. LOADING OVERLAY ====================
  let loadingTimer = null;
  function showLoading(message = '正在推开房间大门…') {
    const el = document.getElementById('pc-loading-overlay');
    const txt = document.getElementById('pc-loading-text');
    if (!el) return;
    if (txt) txt.textContent = message;
    el.classList.remove('hidden');
    if (loadingTimer) clearTimeout(loadingTimer);
    loadingTimer = setTimeout(() => hideLoading(), 9000);
  }

  function hideLoading() {
    if (loadingTimer) {
      clearTimeout(loadingTimer);
      loadingTimer = null;
    }
    document.getElementById('pc-loading-overlay')?.classList.add('hidden');
  }

  // ==================== 4. IMAGE SKELETON SHIMMER OBSERVER ====================
  function wireImageSkeleton(img) {
    if (!img || img.dataset.pcSkelWired) return;
    if (img.id === 'lobby-qr-img') return; // QR card has its own dedicated frame
    img.dataset.pcSkelWired = '1';
    if (img.complete && img.naturalWidth > 0) return;
    img.classList.add('pc-img-loading');
    const done = () => img.classList.remove('pc-img-loading');
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }

  function initImageSkeletons() {
    document.querySelectorAll('img').forEach(wireImageSkeleton);
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.tagName === 'IMG') wireImageSkeleton(node);
          else if (node.querySelectorAll) node.querySelectorAll('img').forEach(wireImageSkeleton);
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  // ==================== 5. UNIFIED LAST-5S COUNTDOWN URGENCY & TICK ====================
  function initCountdownMonitor() {
    const pill = document.getElementById('top-countdown-pill');
    if (!pill) return;
    let lastUrgentSec = null;
    const setUrgent = (on) => {
      const has = pill.classList.contains('is-urgent-5s');
      if (on && !has) pill.classList.add('is-urgent-5s');
      else if (!on && has) pill.classList.remove('is-urgent-5s');
    };
    const check = () => {
      if (pill.classList.contains('hidden')) {
        setUrgent(false);
        lastUrgentSec = null;
        return;
      }
      const match = String(pill.textContent || '').match(/(\d+)\s*(?:s|秒)?/i);
      const sec = match ? Number(match[1]) : NaN;
      if (Number.isFinite(sec) && sec > 0 && sec <= 5) {
        setUrgent(true);
        if (lastUrgentSec !== sec) {
          lastUrgentSec = sec;
          if (window.PlatformSFX?.tick) window.PlatformSFX.tick(sec <= 3);
        }
      } else {
        setUrgent(false);
        if (!Number.isFinite(sec) || sec > 5) lastUrgentSec = null;
      }
    };
    const obs = new MutationObserver(check);
    obs.observe(pill, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    check();
  }

  // ==================== 6. THEME META FOR LOBBY & GAME CHROME ====================
  const GAME_META = {
    bomb_cat: { name: '拆弹猫', pitch: '抽牌避雷、否决反制，把爆炸猫留给下家！', cover: '/images/covers/bomb_cat.webp', accent: '#d95d39' },
    avalon: { name: '圆桌骑士', pitch: '最会说服你的人，也许就是潜伏的刺客。', cover: '/images/covers/avalon.webp', accent: '#365da8' },
    freak_games: { name: '怪咖运动会', pitch: '四轮竞拍组建怪咖小队，狂野赛道夺金！', cover: '/images/covers/freak_games.webp', accent: '#1f7a64' },
    banquet_bell: { name: '宴会抢铃', pitch: '盯紧桌面果实，同种正好 5 个立刻拍金铃！', cover: '/images/covers/banquet_bell.webp', accent: '#8e3661' },
    sixth_barrel: { name: '第六桶', pitch: '暗中出牌按号入排，千万别吃下第六桶！', cover: '/images/covers/sixth_barrel.webp', accent: '#9a441f' },
    midnight_testimony: { name: '午夜证词', pitch: '六枚蜡印指引真相，仅有一次机会当场指控！', cover: '/images/covers/midnight_testimony.webp', accent: '#5d2638' },
    all_in_tavern: { name: '全押酒馆', pitch: '虚拟筹码仅供娱乐，收手保利还是再翻一张？', cover: '/images/covers/all_in_tavern.webp', accent: '#8c2c22' },
    three_kingdoms: { name: '三国风云', pitch: '主公亮旗、众将藏心，谋略与胆识定乾坤！', cover: '/images/covers/three_kingdoms.webp', accent: '#8f2d27' }
  };

  window.PlatformIcons = { svg: iconSvg, hydrate: hydrateIcons, paths: ICON_PATHS };
  window.PlatformAvatars = {
    resolveKey,
    renderByKey,
    renderHtml,
    getPickerList: () => MASCOT_KEYS.slice(),
    isValidKey: (k) => ALL_VALID_KEYS.has(k)
  };
  window.PlatformLoading = { show: showLoading, hide: hideLoading };
  window.PlatformGameMeta = GAME_META;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      hydrateIcons(document);
      initImageSkeletons();
      initCountdownMonitor();
    });
  } else {
    hydrateIcons(document);
    initImageSkeletons();
    initCountdownMonitor();
  }
})();
