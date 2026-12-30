// Original Victorian-Gothic Castle Mortuary SVG Artwork for 《午夜证词》
// 100% original vector illustrations for 60 weapons, 60 clues, 6 scene boards, 5 roles, wax seals & UI icons.
// Zero emojis, zero external images.
(() => {
  'use strict';

  const INK = '#241a15';
  const PARCHMENT = '#efe1c1';
  const CRIMSON = '#9c2632';
  const CRIMSON_LT = '#c9434e';
  const GOLD = '#d4a24c';
  const GOLD_LT = '#f2ce7e';
  const STEEL = '#9cb0c2';
  const STEEL_DK = '#5b6c7d';
  const WOOD = '#7c4d2b';
  const WOOD_LT = '#b07846';
  const POISON = '#4a8a56';
  const POISON_LT = '#87c47a';
  const INDIGO = '#3b5878';
  const INDIGO_LT = '#7da2c4';
  const VIOLET = '#6c4978';
  const AMBER = '#d97828';

  const svgWrap = (inner, cls = '', vb = '0 0 64 64') =>
    `<svg class="${cls}" viewBox="${vb}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  const WEAPON_DRAW = {
    // w1..w10 锐物穿刺
    w1: () => `<path d="M50 10L24 36L28 40L54 14Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.4"/><path d="M47 13L27 33" stroke="#e6eef5" stroke-width="1.6"/><path d="M18 32L32 46" stroke="${GOLD}" stroke-width="4.5"/><path d="M18 32L32 46" stroke="${INK}" stroke-width="1.5"/><path d="M22 42L13 51" stroke="${WOOD}" stroke-width="4.5"/><circle cx="11" cy="53" r="3.5" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>`,
    w2: () => `<path d="M32 6L41 26L36 58L28 26Z" fill="#b7dff2" stroke="${INK}" stroke-width="2.4"/><path d="M32 10L36 26L34 46L30 26Z" fill="#edf8ff"/><path d="M24 22L28 32M40 22L36 34" stroke="${INDIGO_LT}" stroke-width="1.8"/>`,
    w3: () => `<path d="M19 10C39 14 45 26 45 32C45 38 39 50 19 54" stroke="${WOOD}" stroke-width="4.5"/><path d="M19 10C39 14 45 26 45 32C45 38 39 50 19 54" stroke="${INK}" stroke-width="1.4"/><line x1="20" y1="12" x2="20" y2="52" stroke="${PARCHMENT}" stroke-width="1.8"/><line x1="12" y1="32" x2="54" y2="32" stroke="${INK}" stroke-width="2.4"/><path d="M54 32L46 27V37Z" fill="${STEEL}" stroke="${INK}" stroke-width="1.8"/><path d="M12 32L18 28M12 32L18 36" stroke="${CRIMSON}" stroke-width="2.2"/>`,
    w4: () => `<path d="M22 10V24C22 29 26 32 32 32C38 32 42 29 42 24V10" stroke="${STEEL}" stroke-width="3"/><line x1="28" y1="10" x2="28" y2="25" stroke="${STEEL}" stroke-width="2.8"/><line x1="36" y1="10" x2="36" y2="25" stroke="${STEEL}" stroke-width="2.8"/><path d="M32 32V55" stroke="${STEEL}" stroke-width="4.5"/><path d="M22 10V24C22 29 26 32 32 32C38 32 42 29 42 24V10M32 32V55" stroke="${INK}" stroke-width="1.6"/>`,
    w5: () => `<path d="M49 11C43 13 31 24 23 35L29 41C39 32 48 21 52 13Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.3"/><path d="M23 35L12 49L17 54L29 41Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.3"/><circle cx="17" cy="48" r="2" fill="${INK}"/>`,
    w6: () => `<path d="M34 8L49 25L39 55L17 44L22 19Z" fill="#c7e5f0" stroke="${INK}" stroke-width="2.3"/><path d="M34 8L30 34L49 25M30 34L17 44" stroke="#f7fdff" stroke-width="2"/><path d="M26 24L38 38" stroke="${CRIMSON}" stroke-width="2"/>`,
    w7: () => `<path d="M14 52C22 44 34 32 42 20" stroke="#3c6e47" stroke-width="3.2"/><path d="M23 42L19 37M31 35L36 37M35 28L30 24" stroke="${INK}" stroke-width="2.2"/><circle cx="44" cy="18" r="9" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.2"/><path d="M40 16C43 13 48 15 47 20C45 22 40 21 41 18" stroke="${PARCHMENT}" stroke-width="1.6"/>`,
    w8: () => `<path d="M16 54L36 14" stroke="${WOOD}" stroke-width="4.5"/><path d="M16 54L36 14" stroke="${INK}" stroke-width="1.6"/><path d="M34 14C46 11 54 18 53 31C48 24 41 21 31 22Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.4"/>`,
    w9: () => `<path d="M14 50L48 16" stroke="#f2e6cf" stroke-width="4.5"/><path d="M14 50L48 16" stroke="${INK}" stroke-width="1.8"/><path d="M24 34L30 40M30 28L36 34M36 22L42 28" stroke="${INK}" stroke-width="2.2"/><path d="M46 18L54 10L50 22Z" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/>`,
    w10: () => `<line x1="12" y1="52" x2="43" y2="21" stroke="${WOOD}" stroke-width="4.2"/><line x1="12" y1="52" x2="43" y2="21" stroke="${INK}" stroke-width="1.5"/><path d="M54 10L46 26L42 22L38 18Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.3"/><path d="M37 27L42 35L34 31Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.6"/>`,

    // w11..w20 钝器重击
    w11: () => `<path d="M22 54H42L38 48H26Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/><rect x="29" y="25" width="6" height="23" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/><path d="M24 25H40L37 30H27Z" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2"/><rect x="29" y="15" width="6" height="10" fill="#fbf3df" stroke="${INK}" stroke-width="2"/><path d="M32 6C35 10 35 14 32 15C29 14 29 10 32 6Z" fill="${AMBER}" stroke="${INK}" stroke-width="1.6"/>`,
    w12: () => `<circle cx="27" cy="34" r="16" fill="#414852" stroke="${INK}" stroke-width="2.6"/><circle cx="27" cy="34" r="10.5" fill="#2c3138" stroke="#6d7682" stroke-width="1.5"/><path d="M41 26L56 17" stroke="#414852" stroke-width="6"/><path d="M41 26L56 17" stroke="${INK}" stroke-width="1.8"/>`,
    w13: () => `<path d="M22 54H42L39 46H25Z" fill="#bfb8aa" stroke="${INK}" stroke-width="2.3"/><path d="M26 46L29 26H35L38 46Z" fill="#d9d3c7" stroke="${INK}" stroke-width="2.3"/><circle cx="32" cy="19" r="7" fill="#d9d3c7" stroke="${INK}" stroke-width="2.3"/><path d="M32 8V14M29 11H35" stroke="${INK}" stroke-width="2.2"/>`,
    w14: () => `<line x1="15" y1="51" x2="38" y2="28" stroke="${WOOD}" stroke-width="5"/><line x1="15" y1="51" x2="38" y2="28" stroke="${INK}" stroke-width="1.6"/><path d="M29 15L42 10L53 21L41 33L29 21Z" fill="${STEEL_DK}" stroke="${INK}" stroke-width="2.4"/><path d="M34 17L43 13" stroke="${STEEL}" stroke-width="2"/>`,
    w15: () => `<path d="M21 12H43C49 24 49 40 43 52H21C15 40 15 24 21 12Z" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.4"/><line x1="17" y1="23" x2="47" y2="23" stroke="${STEEL_DK}" stroke-width="3.2"/><line x1="17" y1="41" x2="47" y2="41" stroke="${STEEL_DK}" stroke-width="3.2"/><line x1="27" y1="13" x2="27" y2="51" stroke="${WOOD}" stroke-width="1.6"/><line x1="37" y1="13" x2="37" y2="51" stroke="${WOOD}" stroke-width="1.6"/>`,
    w16: () => `<path d="M32 10V36" stroke="${GOLD}" stroke-width="4.5"/><path d="M32 10V36" stroke="${INK}" stroke-width="1.8"/><circle cx="32" cy="43" r="9.5" fill="${GOLD}" stroke="${INK}" stroke-width="2.4"/><path d="M26 10L30 14L34 9L38 13" stroke="${INK}" stroke-width="2"/>`,
    w17: () => `<path d="M20 53L42 20C45 14 52 15 51 22" stroke="${WOOD}" stroke-width="5"/><path d="M20 53L42 20C45 14 52 15 51 22" stroke="${INK}" stroke-width="1.6"/><circle cx="46" cy="17" r="6" fill="${STEEL}" stroke="${INK}" stroke-width="2.2"/>`,
    w18: () => `<rect x="14" y="22" width="36" height="24" rx="4" fill="#d8d6cf" stroke="${INK}" stroke-width="2.4"/><path d="M18 30L28 38L36 27L46 36" stroke="#8d9196" stroke-width="2"/><path d="M14 27H50" stroke="#f5f3ee" stroke-width="2"/>`,
    w19: () => `<circle cx="32" cy="20" r="8" fill="${GOLD}" stroke="${INK}" stroke-width="2.3"/><circle cx="32" cy="38" r="14" stroke="${GOLD}" stroke-width="5.5"/><circle cx="32" cy="38" r="14" stroke="${INK}" stroke-width="1.8"/><circle cx="32" cy="20" r="3" fill="${INK}"/>`,
    w20: () => `<path d="M18 16V34C18 44 24 51 32 51C40 51 46 44 46 34V16" stroke="${STEEL_DK}" stroke-width="7"/><path d="M18 16V34C18 44 24 51 32 51C40 51 46 44 46 34V16" stroke="${INK}" stroke-width="2"/><circle cx="20" cy="24" r="1.6" fill="${PARCHMENT}"/><circle cx="44" cy="24" r="1.6" fill="${PARCHMENT}"/><circle cx="25" cy="45" r="1.6" fill="${PARCHMENT}"/><circle cx="39" cy="45" r="1.6" fill="${PARCHMENT}"/>`,

    // w21..w30 异物中毒
    w21: () => `<path d="M14 32H50C49 44 42 51 32 51C22 51 15 44 14 32Z" fill="#c8b89a" stroke="${INK}" stroke-width="2.4"/><ellipse cx="32" cy="32" rx="18" ry="5" fill="${POISON}" stroke="${INK}" stroke-width="2.2"/><path d="M25 27C25 21 39 21 39 27Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2"/><circle cx="30" cy="24" r="1.4" fill="#fff"/><circle cx="35" cy="25" r="1.2" fill="#fff"/><path d="M23 18Q21 13 24 10M39 17Q41 12 38 9" stroke="${POISON_LT}" stroke-width="2"/>`,
    w22: () => `<path d="M26 11H38L36 22L44 31V52H20V31L28 22Z" fill="${VIOLET}" stroke="${INK}" stroke-width="2.3"/><rect x="24" y="34" width="16" height="12" fill="${PARCHMENT}" stroke="${INK}" stroke-width="1.8"/><path d="M29 40L35 40M32 37V43" stroke="${CRIMSON}" stroke-width="2"/>`,
    w23: () => `<path d="M22 14L32 8L42 14V38C42 47 37 54 32 54C27 54 22 47 22 38Z" fill="#5e3e7a" stroke="${INK}" stroke-width="2.3"/><path d="M27 32C30 24 34 24 37 32C34 38 30 38 27 32Z" fill="${POISON_LT}" stroke="${INK}" stroke-width="1.6"/><rect x="28" y="8" width="8" height="6" fill="${WOOD_LT}" stroke="${INK}" stroke-width="1.8"/>`,
    w24: () => `<rect x="27" y="10" width="10" height="7" rx="1" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2"/><path d="M28 17V24L18 37C15 43 18 52 26 52H38C46 52 49 43 46 37L36 24V17Z" fill="#d9ecdf" stroke="${INK}" stroke-width="2.3"/><path d="M21 39H43C45 44 43 50 38 50H26C21 50 19 44 21 39Z" fill="${POISON}"/><circle cx="29" cy="44" r="2" fill="${POISON_LT}"/><circle cx="36" cy="46" r="1.5" fill="${POISON_LT}"/>`,
    w25: () => `<path d="M12 25L22 32L12 39Z" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="2"/><path d="M52 25L42 32L52 39Z" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="2"/><ellipse cx="32" cy="32" rx="12" ry="10" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.3"/><path d="M25 26C30 32 34 32 39 38" stroke="${POISON}" stroke-width="3"/>`,
    w26: () => `<path d="M16 32H45C44 43 38 50 30 50C22 50 17 43 16 32Z" fill="#f0e7d6" stroke="${INK}" stroke-width="2.3"/><path d="M45 35C51 35 51 44 44 45" stroke="${INK}" stroke-width="2.4"/><ellipse cx="30" cy="32" rx="14" ry="4" fill="#5b6f3b" stroke="${INK}" stroke-width="1.8"/><path d="M25 22C29 17 34 19 36 14" stroke="${POISON}" stroke-width="2.2"/>`,
    w27: () => `<rect x="20" y="25" width="24" height="26" rx="4" fill="#3a4554" stroke="${INK}" stroke-width="2.4"/><rect x="26" y="16" width="12" height="9" fill="${STEEL}" stroke="${INK}" stroke-width="2.2"/><path d="M23 36H41V46H23Z" fill="#cfd9e3"/><path d="M40 24L52 12L48 26Z" fill="${PARCHMENT}" stroke="${INK}" stroke-width="1.8"/>`,
    w28: () => `<path d="M13 38L32 22L51 38Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.3"/><rect x="14" y="38" width="36" height="12" rx="3" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.3"/><circle cx="26" cy="33" r="3" fill="${VIOLET}"/><circle cx="34" cy="31" r="3" fill="${CRIMSON}"/><circle cx="40" cy="34" r="2.6" fill="${VIOLET}"/>`,
    w29: () => `<path d="M26 14H38L35 22H29Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><path d="M22 24H42L47 46C42 52 22 52 17 46Z" fill="${VIOLET}" stroke="${INK}" stroke-width="2.3"/><path d="M25 24H39" stroke="${GOLD}" stroke-width="3"/><path d="M27 36L32 32L37 36L32 42Z" fill="${GOLD_LT}"/>`,
    w30: () => `<path d="M12 43L46 21L52 46H12Z" fill="#e6be53" stroke="${INK}" stroke-width="2.3"/><circle cx="28" cy="40" r="3.2" fill="${POISON}"/><circle cx="41" cy="39" r="3.8" fill="${POISON}"/><circle cx="35" cy="33" r="2.4" fill="#a8842a"/>`,

    // w31..w40 呼吸受阻
    w31: () => `<ellipse cx="32" cy="36" rx="14" ry="15" stroke="#b68a52" stroke-width="6"/><ellipse cx="32" cy="36" rx="14" ry="15" stroke="${INK}" stroke-width="1.8"/><path d="M32 9V21" stroke="#b68a52" stroke-width="5"/><path d="M27 17H37M27 21H37" stroke="${INK}" stroke-width="2.2"/>`,
    w32: () => `<path d="M13 21C22 17 42 17 51 21C54 29 54 39 51 47C42 51 22 51 13 47C10 39 10 29 13 21Z" fill="#ede6d5" stroke="${INK}" stroke-width="2.4"/><path d="M19 26C27 30 37 30 45 26M19 42C27 38 37 38 45 42" stroke="#b8ae98" stroke-width="2"/>`,
    w33: () => `<rect x="13" y="25" width="16" height="14" rx="7" stroke="${STEEL_DK}" stroke-width="4.5"/><rect x="24" y="25" width="16" height="14" rx="7" stroke="${STEEL}" stroke-width="4.5"/><rect x="35" y="25" width="16" height="14" rx="7" stroke="${STEEL_DK}" stroke-width="4.5"/><rect x="24" y="25" width="16" height="14" rx="7" stroke="${INK}" stroke-width="1.5"/>`,
    w34: () => `<path d="M16 18C26 14 40 16 48 24C44 33 34 32 24 30C18 29 16 24 16 18Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.2"/><path d="M28 30L22 52L30 49L35 31Z" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="2"/><path d="M38 29L44 51L50 47L44 27Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2"/>`,
    w35: () => `<rect x="18" y="14" width="28" height="34" rx="3" fill="#b7d2de" stroke="${INK}" stroke-width="2.3"/><line x1="18" y1="22" x2="46" y2="22" stroke="${INDIGO}" stroke-width="2.4"/><line x1="18" y1="40" x2="46" y2="40" stroke="${INDIGO}" stroke-width="2.4"/><path d="M24 53C24 50 26 48 26 48C26 48 28 50 28 53A2 2 0 1 1 24 53Z" fill="${INDIGO_LT}"/><path d="M37 55C37 52 39 50 39 50C39 50 41 52 41 55A2 2 0 1 1 37 55Z" fill="${INDIGO_LT}"/>`,
    w36: () => `<path d="M14 12H50V52C44 48 38 52 32 48C26 52 20 48 14 52Z" fill="#742031" stroke="${INK}" stroke-width="2.4"/><path d="M23 12V49M32 12V48M41 12V49" stroke="#a83b4c" stroke-width="2"/><line x1="10" y1="12" x2="54" y2="12" stroke="${GOLD}" stroke-width="4"/>`,
    w37: () => `<ellipse cx="32" cy="34" rx="20" ry="11" stroke="${WOOD}" stroke-width="6"/><ellipse cx="32" cy="34" rx="20" ry="11" stroke="${INK}" stroke-width="1.8"/><rect x="26" y="39" width="12" height="10" rx="2" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>`,
    w38: () => `<path d="M16 14C24 10 40 10 48 14V32C48 44 40 53 32 54C24 53 16 44 16 32Z" fill="#efe6d1" stroke="${INK}" stroke-width="2.4"/><path d="M22 27C25 24 28 24 29 27C27 29 24 29 22 27Z" fill="${INK}"/><path d="M35 27C37 24 40 24 42 27C40 29 37 29 35 27Z" fill="${INK}"/><path d="M25 40Q32 45 39 40" stroke="${CRIMSON}" stroke-width="2.5"/>`,
    w39: () => `<path d="M14 18C26 12 38 12 50 18L44 48C36 52 28 52 20 48Z" fill="rgba(130,145,155,0.22)" stroke="${INK}" stroke-width="2.2"/><path d="M18 28H46M20 38H44M26 16L24 49M38 16L40 49" stroke="${WOOD_LT}" stroke-width="2"/>`,
    w40: () => `<path d="M28 12H36L35 20C44 24 48 35 44 46C39 54 25 54 20 46C16 35 20 24 29 20Z" fill="#8f5832" stroke="${INK}" stroke-width="2.4"/><path d="M28 18H36" stroke="${GOLD}" stroke-width="2.5"/><path d="M25 32C25 39 28 45 33 47" stroke="#c28b5e" stroke-width="2"/>`,

    // w41..w50 烈焰灼伤
    w41: () => `<path d="M28 30H36L34 54H30Z" fill="${WOOD}" stroke="${INK}" stroke-width="2.2"/><path d="M24 25H40L37 31H27Z" fill="${STEEL_DK}" stroke="${INK}" stroke-width="2"/><path d="M32 8C39 14 40 21 36 26H28C24 21 25 14 32 8Z" fill="${AMBER}" stroke="${INK}" stroke-width="2"/><path d="M32 14C35 18 35 22 32 25C29 22 29 18 32 14Z" fill="${GOLD_LT}"/>`,
    w42: () => `<path d="M16 26H48L44 49H20Z" fill="#474d56" stroke="${INK}" stroke-width="2.4"/><ellipse cx="32" cy="26" rx="16" ry="5" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2"/><path d="M22 18Q24 12 22 9M32 16Q34 10 32 7M42 18Q44 12 42 9" stroke="${AMBER}" stroke-width="2"/>`,
    w43: () => `<path d="M14 50L38 26" stroke="${WOOD}" stroke-width="4.5"/><path d="M14 50L38 26" stroke="${INK}" stroke-width="1.6"/><circle cx="43" cy="21" r="9" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.4"/><path d="M39 21H47M43 17V25" stroke="${GOLD_LT}" stroke-width="2"/>`,
    w44: () => `<rect x="21" y="15" width="22" height="32" rx="4" fill="#f0c869" stroke="${INK}" stroke-width="2.3"/><path d="M18 15H46M18 47H46" stroke="${STEEL_DK}" stroke-width="4"/><path d="M25 22L36 33M35 20L27 36" stroke="${INK}" stroke-width="2"/><path d="M32 26C35 30 35 35 32 37C29 35 29 30 32 26Z" fill="${AMBER}"/>`,
    w45: () => `<path d="M16 40L44 18L50 26L22 48Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.3"/><path d="M20 44L14 50" stroke="${GOLD}" stroke-width="3"/><path d="M48 16L54 10M51 22L56 21M44 12L44 7" stroke="${AMBER}" stroke-width="2.2"/>`,
    w46: () => `<rect x="25" y="20" width="14" height="32" rx="3" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.3"/><path d="M25 28L39 34M25 38L39 44" stroke="${GOLD_LT}" stroke-width="2.5"/><path d="M32 19V11M26 13L32 10L38 13" stroke="${AMBER}" stroke-width="2.2"/>`,
    w47: () => `<path d="M14 30H50L44 46H20Z" fill="#43474f" stroke="${INK}" stroke-width="2.4"/><path d="M22 46L18 54M42 46L46 54" stroke="${INK}" stroke-width="3"/><path d="M20 30C24 20 30 22 32 14C36 22 42 20 44 30Z" fill="${AMBER}" stroke="${INK}" stroke-width="2"/>`,
    w48: () => `<path d="M16 32L38 18L44 26L24 44Z" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.3"/><path d="M41 22L54 15" stroke="${STEEL_DK}" stroke-width="4"/><path d="M51 12L57 10L54 19Z" fill="${AMBER}"/>`,
    w49: () => `<path d="M16 14L34 34L48 48M48 14L30 34L16 48" stroke="${STEEL_DK}" stroke-width="4.2"/><path d="M16 14L34 34L48 48M48 14L30 34L16 48" stroke="${INK}" stroke-width="1.4"/><circle cx="32" cy="32" r="3" fill="${GOLD}"/>`,
    w50: () => `<circle cx="28" cy="26" r="14" fill="#d8eff7" stroke="${GOLD}" stroke-width="4.2"/><circle cx="28" cy="26" r="14" stroke="${INK}" stroke-width="1.6"/><line x1="38" y1="36" x2="52" y2="50" stroke="${WOOD}" stroke-width="5"/><path d="M22 20L32 28" stroke="#ffffff" stroke-width="2.5"/>`,

    // w51..w60 机关意外
    w51: () => `<circle cx="32" cy="24" r="11" fill="${STEEL}" stroke="${INK}" stroke-width="2.4"/><circle cx="32" cy="24" r="4" fill="${INK}"/><line x1="21" y1="24" x2="21" y2="50" stroke="${WOOD_LT}" stroke-width="2.5"/><line x1="43" y1="24" x2="43" y2="44" stroke="${WOOD_LT}" stroke-width="2.5"/><rect x="36" y="42" width="14" height="12" rx="2" fill="${STEEL_DK}" stroke="${INK}" stroke-width="2"/>`,
    w52: () => `<path d="M10 44L46 28L50 36L14 52Z" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.3"/><line x1="16" y1="14" x2="42" y2="30" stroke="${STEEL_DK}" stroke-width="2.5"/><path d="M36 22L42 18" stroke="${CRIMSON}" stroke-width="2.5"/>`,
    w53: () => `<path d="M12 40C16 24 48 24 52 40Z" fill="${STEEL_DK}" stroke="${INK}" stroke-width="2.4"/><path d="M18 36L22 29L26 36L32 28L38 36L42 29L46 36" stroke="${PARCHMENT}" stroke-width="2.2"/><circle cx="32" cy="42" r="5" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>`,
    w54: () => `<rect x="18" y="38" width="28" height="12" rx="3" fill="${STEEL_DK}" stroke="${INK}" stroke-width="2.3"/><line x1="32" y1="38" x2="44" y2="16" stroke="${STEEL}" stroke-width="4.5"/><circle cx="46" cy="14" r="5.5" fill="${CRIMSON}" stroke="${INK}" stroke-width="2"/>`,
    w55: () => `<path d="M14 24H50L45 43H19Z" fill="${STEEL_DK}" stroke="${INK}" stroke-width="2.4"/><circle cx="22" cy="48" r="5" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><circle cx="42" cy="48" r="5" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><line x1="10" y1="53" x2="54" y2="53" stroke="${INK}" stroke-width="2.4"/>`,
    w56: () => `<g transform="rotate(14 32 32)"><rect x="16" y="12" width="32" height="40" rx="2" fill="${WOOD}" stroke="${INK}" stroke-width="2.3"/><line x1="16" y1="25" x2="48" y2="25" stroke="${INK}" stroke-width="2"/><line x1="16" y1="38" x2="48" y2="38" stroke="${INK}" stroke-width="2"/><rect x="20" y="15" width="6" height="9" fill="${CRIMSON}"/><rect x="28" y="15" width="6" height="9" fill="${INDIGO}"/><rect x="36" y="28" width="7" height="9" fill="${GOLD}"/></g>`,
    w57: () => `<circle cx="28" cy="34" r="14" stroke="${STEEL_DK}" stroke-width="4"/><line x1="28" y1="20" x2="28" y2="48" stroke="${STEEL_DK}" stroke-width="3"/><line x1="14" y1="34" x2="42" y2="34" stroke="${STEEL_DK}" stroke-width="3"/><path d="M28 34L48 20L52 24" stroke="${GOLD}" stroke-width="4.5"/>`,
    w58: () => `<line x1="32" y1="8" x2="32" y2="24" stroke="${GOLD}" stroke-width="2.8"/><path d="M14 36C20 44 44 44 50 36" stroke="${GOLD}" stroke-width="4"/><line x1="18" y1="36" x2="18" y2="26" stroke="#fbf3df" stroke-width="3"/><line x1="32" y1="40" x2="32" y2="28" stroke="#fbf3df" stroke-width="3"/><line x1="46" y1="36" x2="46" y2="26" stroke="#fbf3df" stroke-width="3"/><circle cx="18" cy="23" r="2.2" fill="${AMBER}"/><circle cx="32" cy="25" r="2.2" fill="${AMBER}"/><circle cx="46" cy="23" r="2.2" fill="${AMBER}"/>`,
    w59: () => `<path d="M14 24C24 14 40 14 50 24" stroke="${STEEL_DK}" stroke-width="4"/><line x1="32" y1="14" x2="32" y2="52" stroke="${WOOD}" stroke-width="5"/><line x1="15" y1="24" x2="49" y2="24" stroke="${PARCHMENT}" stroke-width="1.8"/><path d="M32 10L28 18H36Z" fill="${STEEL}" stroke="${INK}" stroke-width="1.8"/>`,
    w60: () => `<rect x="16" y="18" width="32" height="34" rx="2" fill="#4e5864" stroke="${INK}" stroke-width="2.4"/><line x1="26" y1="18" x2="26" y2="52" stroke="${STEEL}" stroke-width="2"/><line x1="38" y1="18" x2="38" y2="52" stroke="${STEEL}" stroke-width="2"/><path d="M26 10L32 16L38 10" stroke="${CRIMSON}" stroke-width="2.4"/>`
  };

  const CLUE_DRAW = {
    // c1..c10 宴会长厅
    c1: () => `<path d="M20 14H44L41 26C40 33 36 37 32 37C28 37 24 33 23 26Z" fill="#dcebf2" stroke="${INK}" stroke-width="2.3"/><path d="M29 14L32 21L36 14" fill="${PARCHMENT}" stroke="${INK}" stroke-width="1.8"/><line x1="32" y1="37" x2="32" y2="52" stroke="${INK}" stroke-width="2.5"/><line x1="23" y1="52" x2="41" y2="52" stroke="${INK}" stroke-width="2.8"/>`,
    c2: () => `<path d="M14 46C22 20 34 52 44 26C47 18 51 16 54 18" stroke="${CRIMSON}" stroke-width="3.6"/><path d="M14 46C22 20 34 52 44 26" stroke="${CRIMSON_LT}" stroke-width="1.4"/>`,
    c3: () => `<path d="M20 38C18 28 28 24 30 16C34 25 46 26 45 38C45 47 22 48 20 38Z" fill="#f2d68d" stroke="${INK}" stroke-width="2.2"/><circle cx="46" cy="48" r="4" fill="#f2d68d" stroke="${INK}" stroke-width="1.8"/>`,
    c4: () => `<ellipse cx="32" cy="33" rx="14" ry="18" fill="#f5ead2" stroke="${INK}" stroke-width="2.2"/><path d="M25 32C25 26 39 26 39 33C39 40 27 42 27 36C27 31 35 31 35 35" stroke="#99774d" stroke-width="2"/>`,
    c5: () => `<path d="M14 34A18 18 0 0 1 45 21L33 33L46 44A18 18 0 0 1 14 34Z" fill="#f2eee4" stroke="${INK}" stroke-width="2.2"/><path d="M21 31A11 11 0 0 1 39 24" stroke="${INDIGO}" stroke-width="2"/>`,
    c6: () => `<rect x="21" y="24" width="22" height="26" rx="5" fill="#d9c6e8" stroke="${INK}" stroke-width="2.3"/><rect x="27" y="15" width="10" height="9" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><path d="M22 14Q18 10 21 7M42 14Q46 10 43 7" stroke="${VIOLET}" stroke-width="2"/>`,
    c7: () => `<rect x="12" y="18" width="40" height="28" rx="3" fill="#f7eed7" stroke="${GOLD}" stroke-width="3.6"/><rect x="12" y="18" width="40" height="28" rx="3" stroke="${INK}" stroke-width="1.6"/><path d="M14 20L32 34L50 20" stroke="${GOLD}" stroke-width="2.2"/>`,
    c8: () => `<path d="M24 52C26 42 32 32 36 24" stroke="#4f6b47" stroke-width="3"/><path d="M36 22C42 18 48 24 44 30C40 34 32 30 36 22Z" fill="#9c4c58" stroke="${INK}" stroke-width="2"/><path d="M40 38L46 43" stroke="#9c4c58" stroke-width="3"/>`,
    c9: () => `<path d="M16 44L32 14L48 44Z" fill="#f2ebd9" stroke="${INK}" stroke-width="2.2"/><path d="M32 14V44M24 30L32 36L40 30" stroke="#b3a68d" stroke-width="1.8"/>`,
    c10: () => `<rect x="18" y="24" width="26" height="7" rx="3" transform="rotate(-18 31 27)" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2"/><circle cx="24" cy="45" r="2.5" fill="${WOOD}"/><circle cx="34" cy="42" r="2.2" fill="${WOOD}"/><circle cx="43" cy="46" r="2.8" fill="${WOOD}"/>`,

    // c11..c20 钟楼露台
    c11: () => `<path d="M32 14A19 19 0 1 0 32 52L35 42L29 33L35 23Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.3"/><path d="M32 20A13 13 0 1 0 32 46" fill="#f5ecd6"/><path d="M28 33H22M28 33V25" stroke="${INK}" stroke-width="2.2"/>`,
    c12: () => `<circle cx="32" cy="32" r="13" fill="#4f9687" stroke="${INK}" stroke-width="2.4"/><circle cx="32" cy="32" r="5" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2"/><path d="M32 14V19M32 45V50M14 32H19M45 32H50M19 19L23 23M41 41L45 45M45 19L41 23M19 45L23 41" stroke="${INK}" stroke-width="3"/>`,
    c13: () => `<ellipse cx="26" cy="24" rx="8" ry="11" fill="${INDIGO}" stroke="${INK}" stroke-width="2"/><ellipse cx="26" cy="43" rx="6" ry="7" fill="${INDIGO}" stroke="${INK}" stroke-width="2"/><ellipse cx="42" cy="33" rx="6" ry="9" fill="${INDIGO_LT}" stroke="${INK}" stroke-width="1.8"/>`,
    c14: () => `<path d="M16 50C20 32 34 16 50 12C48 28 34 42 16 50Z" fill="#f0ece3" stroke="${INK}" stroke-width="2.2"/><path d="M14 52L46 16" stroke="#999284" stroke-width="2"/>`,
    c15: () => `<path d="M16 18C26 24 38 40 48 46M18 46C28 40 36 26 46 18" stroke="#b68b52" stroke-width="3.5"/><path d="M24 22L20 29M40 42L44 35" stroke="${INK}" stroke-width="1.8"/>`,
    c16: () => `<path d="M14 38L30 16L50 28L40 48L18 46Z" fill="#9c4f3d" stroke="${INK}" stroke-width="2.3"/><path d="M22 36L40 24" stroke="#c97d69" stroke-width="2"/>`,
    c17: () => `<path d="M32 12C42 26 46 34 46 41A14 14 0 1 1 18 41C18 34 22 26 32 12Z" fill="#89bddb" stroke="${INK}" stroke-width="2.3"/><path d="M25 38A7 7 0 0 0 32 47" stroke="#f0f9ff" stroke-width="2.4"/>`,
    c18: () => `<line x1="16" y1="14" x2="48" y2="14" stroke="${WOOD}" stroke-width="4"/><rect x="20" y="18" width="5" height="24" rx="2" fill="#a66848" stroke="${INK}" stroke-width="1.8"/><rect x="30" y="18" width="5" height="32" rx="2" fill="#8f5538" stroke="${INK}" stroke-width="1.8"/><rect x="40" y="18" width="5" height="22" rx="2" fill="#a66848" stroke="${INK}" stroke-width="1.8"/>`,
    c19: () => `<circle cx="22" cy="24" r="9" fill="#b7d9ec" stroke="${INK}" stroke-width="2.3"/><circle cx="22" cy="24" r="3.5" fill="${PARCHMENT}"/><line x1="29" y1="30" x2="50" y2="50" stroke="#b7d9ec" stroke-width="4.5"/><line x1="29" y1="30" x2="50" y2="50" stroke="${INK}" stroke-width="1.6"/><path d="M40 40L45 35M45 45L50 40" stroke="${INK}" stroke-width="2.4"/>`,
    c20: () => `<path d="M16 14H48L42 46L29 36L16 48Z" fill="#9e6d68" stroke="${INK}" stroke-width="2.3"/><path d="M24 22H40M24 30H35" stroke="${PARCHMENT}" stroke-width="2"/>`,

    // c21..c30 草药花房
    c21: () => `<path d="M22 36C18 22 30 14 42 20C48 30 40 46 28 46C22 46 22 41 22 36Z" fill="#f7f2e8" stroke="${INK}" stroke-width="2.2"/><path d="M28 26C32 24 36 28 34 34" stroke="#d9cbb0" stroke-width="2"/>`,
    c22: () => `<path d="M12 46C14 34 22 26 32 26C42 26 50 34 52 46Z" fill="#6b4a33" stroke="${INK}" stroke-width="2.3"/><circle cx="24" cy="39" r="2.2" fill="#3d2718"/><circle cx="34" cy="35" r="2.5" fill="#3d2718"/><circle cx="42" cy="40" r="2" fill="#3d2718"/>`,
    c23: () => `<path d="M15 40C16 29 24 24 31 28C37 22 47 26 48 38C48 46 18 48 15 40Z" fill="#58824c" stroke="${INK}" stroke-width="2.3"/><circle cx="25" cy="35" r="3" fill="${POISON_LT}"/><circle cx="38" cy="34" r="3" fill="${POISON_LT}"/>`,
    c24: () => `<circle cx="32" cy="32" r="8" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><circle cx="20" cy="24" r="3" fill="${GOLD_LT}"/><circle cx="45" cy="22" r="3.5" fill="${GOLD_LT}"/><circle cx="44" cy="42" r="3" fill="${GOLD_LT}"/><circle cx="19" cy="44" r="2.5" fill="${GOLD_LT}"/><circle cx="33" cy="16" r="2.5" fill="${GOLD_LT}"/>`,
    c25: () => `<path d="M12 44C20 34 24 28 29 30M37 32C42 32 48 24 52 16" stroke="#3f7344" stroke-width="3.6"/><ellipse cx="22" cy="30" rx="5" ry="3" transform="rotate(-30 22 30)" fill="${POISON_LT}" stroke="${INK}" stroke-width="1.6"/><ellipse cx="45" cy="28" rx="5" ry="3" transform="rotate(25 45 28)" fill="${POISON_LT}" stroke="${INK}" stroke-width="1.6"/>`,
    c26: () => `<path d="M32 32C22 18 12 22 16 34C20 42 28 38 32 32ZM32 32C42 18 52 22 48 34C44 42 36 38 32 32Z" fill="#9c7fc4" stroke="${INK}" stroke-width="2.2"/><line x1="32" y1="22" x2="32" y2="44" stroke="${INK}" stroke-width="2.6"/><circle cx="22" cy="46" r="2" fill="${GOLD}"/><circle cx="42" cy="47" r="2" fill="${GOLD}"/>`,
    c27: () => `<path d="M16 44C14 36 24 32 34 34C44 36 52 40 48 47C42 52 18 52 16 44Z" fill="#89bddb" stroke="${INK}" stroke-width="2"/><circle cx="24" cy="24" r="3" fill="#89bddb"/><circle cx="34" cy="20" r="2.5" fill="#89bddb"/><circle cx="42" cy="25" r="3" fill="#89bddb"/>`,
    c28: () => `<rect x="14" y="14" width="36" height="36" rx="4" fill="#c7dfe8" stroke="${INK}" stroke-width="2.3"/><path d="M22 28C28 22 38 22 42 30C44 37 35 43 26 40C21 38 19 32 22 28Z" fill="#f3fafc"/><path d="M28 34L36 28" stroke="#7d9aa6" stroke-width="2"/>`,
    c29: () => `<path d="M20 48C22 34 32 20 46 16C44 32 34 44 20 48Z" fill="#708056" stroke="${INK}" stroke-width="2.3"/><path d="M20 48L44 18M30 35L26 28M36 29L41 31" stroke="#424d31" stroke-width="1.8"/>`,
    c30: () => `<path d="M20 28C22 18 36 16 42 26C48 36 40 48 28 46C18 44 18 35 20 28Z" fill="${AMBER}" stroke="${INK}" stroke-width="2.2"/><ellipse cx="29" cy="27" rx="4" ry="2.5" fill="${GOLD_LT}"/>`,

    // c31..c40 地下酒窖
    c31: () => `<path d="M23 14H41L38 50H26Z" fill="#b88854" stroke="${INK}" stroke-width="2.4"/><ellipse cx="32" cy="14" rx="9" ry="3.5" fill="#d4a672" stroke="${INK}" stroke-width="2"/><circle cx="30" cy="30" r="1.5" fill="${WOOD}"/><circle cx="35" cy="38" r="1.5" fill="${WOOD}"/>`,
    c32: () => `<circle cx="32" cy="32" r="16" stroke="#6c2345" stroke-width="5"/><circle cx="32" cy="32" r="11" fill="rgba(108,35,69,0.22)"/><circle cx="48" cy="44" r="3.5" fill="#6c2345"/>`,
    c33: () => `<path d="M18 14H40L48 24V50H18Z" fill="#dcd3b6" stroke="${INK}" stroke-width="2.2"/><circle cx="39" cy="24" r="3" fill="${PARCHMENT}" stroke="${INK}" stroke-width="1.8"/><circle cx="27" cy="40" r="5" fill="#6f875e"/><line x1="23" y1="30" x2="40" y2="30" stroke="${INK}" stroke-width="1.8"/>`,
    c34: () => `<path d="M16 44C22 36 42 36 48 44C42 50 22 50 16 44Z" fill="#595e66" stroke="${INK}" stroke-width="2.2"/><path d="M32 42C32 32 30 24 34 18" stroke="${INK}" stroke-width="3"/><circle cx="34" cy="16" r="3" fill="${AMBER}"/>`,
    c35: () => `<path d="M16 18H48L44 48H20Z" fill="#9c8a6b" stroke="${INK}" stroke-width="2.2"/><path d="M22 18V48M32 18V48M42 18V48M18 28H46M19 38H45" stroke="#6b5c44" stroke-width="1.6"/>`,
    c36: () => `<path d="M24 14V44M36 18V48M44 26V42" stroke="#7fb2cf" stroke-width="3"/><circle cx="24" cy="47" r="3.5" fill="#7fb2cf" stroke="${INK}" stroke-width="1.6"/><circle cx="36" cy="50" r="3.5" fill="#7fb2cf" stroke="${INK}" stroke-width="1.6"/>`,
    c37: () => `<path d="M20 20H44V34L38 29L32 36L26 29L20 34Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.3"/><path d="M23 44L31 40L39 46L33 50Z" fill="${CRIMSON_LT}" stroke="${INK}" stroke-width="1.8"/>`,
    c38: () => `<ellipse cx="32" cy="40" rx="8" ry="6" fill="${INK}"/><line x1="26" y1="34" x2="20" y2="22" stroke="${INK}" stroke-width="2.6"/><line x1="30" y1="33" x2="29" y2="18" stroke="${INK}" stroke-width="2.6"/><line x1="35" y1="33" x2="38" y2="19" stroke="${INK}" stroke-width="2.6"/><line x1="39" y1="35" x2="45" y2="24" stroke="${INK}" stroke-width="2.6"/>`,
    c39: () => `<rect x="14" y="16" width="36" height="32" rx="2" fill="#636b75" stroke="${INK}" stroke-width="2.2"/><path d="M14 32H50M32 16V32M24 32V48M42 32V48" stroke="#363c42" stroke-width="1.8"/><path d="M20 22L28 24L24 30M38 38L44 40L40 44" stroke="#eef5f7" stroke-width="2.4"/>`,
    c40: () => `<path d="M20 46H44L40 32H24Z" fill="#c7b287" stroke="${INK}" stroke-width="2.2"/><path d="M24 25C20 19 26 15 24 10M32 24C28 18 34 14 32 9M40 25C36 19 42 15 40 10" stroke="#e0c98d" stroke-width="2.4"/>`,

    // c41..c50 书房密室
    c41: () => `<path d="M16 14H46V44L40 40L34 48L28 42L22 50L16 44Z" fill="#efe2c4" stroke="${INK}" stroke-width="2.3"/><line x1="22" y1="22" x2="40" y2="22" stroke="${INK}" stroke-width="1.8"/><line x1="22" y1="29" x2="37" y2="29" stroke="${INK}" stroke-width="1.8"/><path d="M16 44L22 50L28 42L34 48L40 40L46 44" stroke="#3d2318" stroke-width="3.5"/>`,
    c42: () => `<rect x="12" y="18" width="40" height="28" rx="3" fill="#f2ead8" stroke="${INK}" stroke-width="2.3"/><path d="M13 20L32 34L51 20" stroke="${INK}" stroke-width="2"/>`,
    c43: () => `<path d="M14 16H34L31 28L36 38L30 48H14Z" fill="#e6d4ad" stroke="${INK}" stroke-width="2.2"/><path d="M39 18H50V48H37L42 38L37 28Z" fill="#e6d4ad" stroke="${INK}" stroke-width="2.2"/><path d="M20 26L28 32M42 26L46 34" stroke="${CRIMSON}" stroke-width="2"/>`,
    c44: () => `<circle cx="32" cy="34" r="15" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.4"/><circle cx="32" cy="34" r="9.5" fill="${CRIMSON_LT}" stroke="#59121b" stroke-width="1.8"/><path d="M28 34L32 28L36 34L32 40Z" fill="${GOLD_LT}"/>`,
    c45: () => `<circle cx="32" cy="38" r="10" fill="${INDIGO}" stroke="${INK}" stroke-width="1.8"/><path d="M23 32L18 20M28 29L27 15M33 28L35 15M38 30L43 19M41 36L49 32" stroke="${INDIGO}" stroke-width="4.5"/>`,
    c46: () => `<rect x="14" y="16" width="36" height="32" rx="3" fill="#8b8882" stroke="${INK}" stroke-width="2.2"/><rect x="22" y="22" width="20" height="20" rx="2" fill="#ece5d3" stroke="#5c5953" stroke-width="2" stroke-dasharray="3 2"/>`,
    c47: () => `<circle cx="32" cy="32" r="17" fill="#d3e7f0" stroke="${INK}" stroke-width="2.4"/><path d="M24 18L33 32L46 26M33 32L22 45M33 32L42 44" stroke="${INK}" stroke-width="2"/>`,
    c48: () => `<rect x="18" y="12" width="28" height="40" rx="3" fill="#f0e1be" stroke="${INK}" stroke-width="2.3"/><rect x="22" y="16" width="20" height="32" stroke="${GOLD}" stroke-width="1.8"/><path d="M26 28H38M28 34H36" stroke="${INK}" stroke-width="2"/>`,
    c49: () => `<path d="M18 12H46V38L36 52H18Z" fill="#f3ebd8" stroke="${INK}" stroke-width="2.3"/><path d="M36 52V38H46Z" fill="#d9cca8" stroke="${INK}" stroke-width="2"/><line x1="24" y1="22" x2="40" y2="22" stroke="#8c806a" stroke-width="2"/><line x1="24" y1="30" x2="36" y2="30" stroke="#8c806a" stroke-width="2"/>`,
    c50: () => `<circle cx="28" cy="28" r="13" fill="#d8edf5" stroke="${GOLD}" stroke-width="3.6"/><circle cx="28" cy="28" r="13" stroke="${INK}" stroke-width="1.5"/><path d="M40 33C46 38 44 48 52 52" stroke="${GOLD}" stroke-width="2.4"/>`,

    // c51..c60 马厩庭院
    c51: () => `<path d="M24 14H40L36 22L34 44L30 48L28 22Z" fill="${STEEL_DK}" stroke="${INK}" stroke-width="2.3"/><line x1="24" y1="14" x2="40" y2="14" stroke="${STEEL}" stroke-width="2"/>`,
    c52: () => `<line x1="14" y1="42" x2="48" y2="22" stroke="${GOLD}" stroke-width="3.5"/><line x1="18" y1="26" x2="46" y2="44" stroke="${GOLD_LT}" stroke-width="3.5"/><line x1="22" y1="48" x2="42" y2="16" stroke="#b88b32" stroke-width="2.5"/>`,
    c53: () => `<path d="M22 48V26C22 18 26 16 27 24V18C27 14 31 14 31 24V18C31 14 35 14 35 24V21C35 17 39 17 39 28L44 26C47 26 46 32 41 37V48Z" fill="#5e4332" stroke="${INK}" stroke-width="2.2"/><circle cx="46" cy="44" r="3" fill="#89bddb"/>`,
    c54: () => `<rect x="14" y="16" width="36" height="32" rx="5" fill="#8c542e" stroke="${INK}" stroke-width="2.3"/><path d="M22 24L42 36M20 32L38 42M26 20L44 30" stroke="#e6c49a" stroke-width="2.2"/>`,
    c55: () => `<path d="M12 46L28 16M26 48L42 18M40 48L54 22" stroke="#758491" stroke-width="4"/><path d="M12 46L28 16M40 48L54 22" stroke="#e3edf2" stroke-width="1.6"/>`,
    c56: () => `<ellipse cx="24" cy="36" rx="5" ry="9" transform="rotate(-25 24 36)" fill="#c9a557" stroke="${INK}" stroke-width="2"/><ellipse cx="38" cy="28" rx="5" ry="9" transform="rotate(20 38 28)" fill="#b38d3e" stroke="${INK}" stroke-width="2"/><ellipse cx="42" cy="44" rx="4" ry="7" transform="rotate(-10 42 44)" fill="#c9a557" stroke="${INK}" stroke-width="1.8"/>`,
    c57: () => `<path d="M26 14H38L50 50H14Z" fill="#434b57" stroke="${INK}" stroke-width="2.3"/><path d="M16 44H48L50 50H14Z" fill="#8f897e"/><circle cx="32" cy="18" r="3" fill="${GOLD}"/>`,
    c58: () => `<path d="M14 20C22 36 28 38 32 32M38 28C42 22 48 26 52 44" stroke="${WOOD}" stroke-width="4.5"/><path d="M14 20C22 36 28 38 32 32M38 28C42 22 48 26 52 44" stroke="${INK}" stroke-width="1.4"/><circle cx="14" cy="20" r="3.5" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/>`,
    c59: () => `<path d="M16 24C24 14 40 14 48 24" stroke="${INK}" stroke-width="2.4"/><path d="M18 24L22 33L26 24L32 31L38 24L42 33L46 24" fill="#f7f2e8" stroke="${INK}" stroke-width="2"/><path d="M20 46C28 50 36 50 44 46" stroke="${CRIMSON}" stroke-width="2.4"/>`,
    c60: () => `<path d="M16 46C24 36 24 22 34 20C42 18 46 28 38 36C32 42 42 48 50 44" stroke="#66503e" stroke-width="4.5"/><path d="M16 46C24 36 24 22 34 20C42 18 46 28 38 36" stroke="#b9d8e8" stroke-width="1.6"/>`
  };

  function renderCardIcon(cardId, cls = 'mt-card-svg') {
    const fn = WEAPON_DRAW[cardId] || CLUE_DRAW[cardId];
    if (fn) return svgWrap(fn(), cls);
    const isWeapon = String(cardId || '').startsWith('w');
    const fallback = isWeapon
      ? `<path d="M46 14L20 40L24 44L50 18Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.3"/><path d="M16 36L28 48" stroke="${GOLD}" stroke-width="4"/>`
      : `<circle cx="29" cy="29" r="13" fill="#d8edf5" stroke="${GOLD}" stroke-width="3.5"/><line x1="39" y1="39" x2="50" y2="50" stroke="${WOOD}" stroke-width="4.5"/>`;
    return svgWrap(fallback, cls);
  }

  function renderBoardIcon(boardId, cls = 'mt-board-svg') {
    const map = {
      cause: `<circle cx="32" cy="27" r="13" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2.4"/><circle cx="27" cy="26" r="2.6" fill="${INK}"/><circle cx="37" cy="26" r="2.6" fill="${INK}"/><path d="M26 39V46H38V39" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2.4"/><line x1="30" y1="41" x2="30" y2="46" stroke="${INK}" stroke-width="1.8"/><line x1="34" y1="41" x2="34" y2="46" stroke="${INK}" stroke-width="1.8"/>`,
      place: `<path d="M14 50V24L22 18V24H28V14L32 10L36 14V24H42V18L50 24V50Z" fill="#6f7b8a" stroke="${INK}" stroke-width="2.3"/><path d="M27 50V36A5 5 0 0 1 37 36V50Z" fill="${GOLD}"/>`,
      body: `<path d="M16 46H48M20 42C24 34 38 34 44 42" stroke="${INK}" stroke-width="2.5"/><circle cx="24" cy="31" r="5" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2.2"/><path d="M28 24L38 14M40 16L36 12" stroke="${CRIMSON}" stroke-width="2.4"/>`,
      weather: `<path d="M18 37H45C50 37 52 30 47 26C47 19 39 15 33 19C29 14 19 16 18 24C13 26 13 37 18 37Z" fill="${STEEL}" stroke="${INK}" stroke-width="2.3"/><path d="M24 44L21 51M33 44L30 51M42 44L39 51" stroke="${INDIGO_LT}" stroke-width="2.5"/>`,
      time: `<circle cx="32" cy="32" r="18" fill="${PARCHMENT}" stroke="${GOLD}" stroke-width="3.5"/><circle cx="32" cy="32" r="18" stroke="${INK}" stroke-width="1.8"/><path d="M32 20V32L41 37" stroke="${INK}" stroke-width="2.8"/>`,
      trait: `<path d="M16 48C18 36 24 31 32 31C40 31 46 36 48 48Z" fill="#465362" stroke="${INK}" stroke-width="2.3"/><circle cx="32" cy="21" r="8" fill="${PARCHMENT}" stroke="${INK}" stroke-width="2.3"/><path d="M24 19H40L37 12H27Z" fill="${INK}"/>`,
      sound: `<path d="M14 27H23L34 17V47L23 37H14Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.3"/><path d="M41 24C45 28 45 36 41 40M47 18C53 25 53 39 47 46" stroke="${CRIMSON}" stroke-width="2.6"/>`,
      trace: `<ellipse cx="24" cy="24" rx="7" ry="10" transform="rotate(-14 24 24)" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.1"/><ellipse cx="26" cy="40" rx="5.5" ry="6.5" transform="rotate(-14 26 40)" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.1"/><ellipse cx="42" cy="31" rx="6.5" ry="9" transform="rotate(10 42 31)" fill="${WOOD}" stroke="${INK}" stroke-width="2.1"/><ellipse cx="40" cy="46" rx="5" ry="6" transform="rotate(10 40 46)" fill="${WOOD}" stroke="${INK}" stroke-width="2.1"/>`,
      light: `<circle cx="32" cy="30" r="9" fill="${GOLD_LT}" stroke="${INK}" stroke-width="2.2"/><path d="M32 10V16M32 44V50M12 30H18M46 30H52M18 16L22 20M42 40L46 44M46 16L42 20M18 44L22 40" stroke="${AMBER}" stroke-width="2.8"/>`,
      nearby: `<path d="M16 14H48V48H16Z" fill="${WOOD_LT}" stroke="${INK}" stroke-width="2.3"/><line x1="16" y1="26" x2="48" y2="26" stroke="${INK}" stroke-width="2.2"/><line x1="16" y1="37" x2="48" y2="37" stroke="${INK}" stroke-width="2.2"/><rect x="21" y="17" width="6" height="8" fill="${CRIMSON}"/><rect x="30" y="17" width="7" height="8" fill="${INDIGO}"/><rect x="36" y="29" width="7" height="7" fill="${GOLD}"/>`,
      odor: `<path d="M22 48H42L39 34H25Z" fill="${VIOLET}" stroke="${INK}" stroke-width="2.2"/><path d="M24 28C20 22 28 18 24 12M32 27C28 21 36 17 32 11M40 28C36 22 44 18 40 12" stroke="#8966a3" stroke-width="2.6"/>`,
      air: `<path d="M12 24H38C44 24 44 15 37 15C33 15 31 18 31 20" stroke="${INDIGO_LT}" stroke-width="3"/><path d="M12 34H46C52 34 52 43 45 43C41 43 39 40 39 38" stroke="${STEEL}" stroke-width="3"/><path d="M16 44H32" stroke="${INDIGO}" stroke-width="2.8"/>`
    };
    return svgWrap(map[boardId] || map.cause, cls);
  }

  function renderWaxSealSvg(cls = 'mt-wax-svg') {
    return svgWrap(`
      <path d="M32 6C37 6 40 9 44 10C49 11 53 15 54 20C55 24 58 27 58 32C58 37 55 40 54 44C53 49 49 53 44 54C40 55 37 58 32 58C27 58 24 55 20 54C15 53 11 49 10 44C9 40 6 37 6 32C6 27 9 24 10 20C11 15 15 11 20 10C24 9 27 6 32 6Z" fill="#9c1d2a" stroke="#420910" stroke-width="2.5"/>
      <circle cx="32" cy="32" r="18" fill="#b82837" stroke="#66111b" stroke-width="2"/>
      <circle cx="32" cy="32" r="14" fill="none" stroke="#e89a9e" stroke-width="1.2" opacity="0.55"/>
      <path d="M32 20L36 29L44 32L36 35L32 44L28 35L20 32L28 29Z" fill="#f4d590" stroke="#63121a" stroke-width="1.2"/>
    `, cls);
  }

  const ROLE_META = {
    coroner: {
      name: '验尸官',
      team: 'investigators',
      teamLabel: '真相阵营',
      summary: '知晓完整真相，全程静默，靠 6 块场景板蜡印与证物指向引导破案。'
    },
    killer: {
      name: '凶手',
      team: 'killers',
      teamLabel: '暗影阵营',
      summary: '秘密选定 1 凶器与 1 线索；若案破且有目击者，仅指中「目击者」（猜第二目击者判负）方可翻盘。'
    },
    investigator: {
      name: '调查员',
      team: 'investigators',
      teamLabel: '真相阵营',
      summary: '对照场景板蜡印与指向记录推理；每人整局仅限 1 次正式指控，全对即胜。'
    },
    witness: {
      name: '目击者',
      team: 'investigators',
      teamLabel: '真相阵营',
      summary: '你知道凶手是谁，但不知道凶器与线索；暗中引导同伴，切勿暴露自己。'
    },
    second_witness: {
      name: '第二目击者',
      team: 'investigators',
      teamLabel: '真相阵营',
      summary: '掌握额外偏门视野（以本局身份卡提示为准）；凶手猜你判负，协助同伴推理。'
    },
    accomplice: {
      name: '共犯',
      team: 'killers',
      teamLabel: '暗影阵营',
      summary: '知晓凶手与完整真相，设法误导调查员、助凶手脱身。'
    }
  };

  // Six atmospheric midnight horror-noir crime-scene room backdrops (书房/厨房/卧室/浴室/客厅/庭院雨夜)
  const SCENE_ROOMS = [
    { id: 'study', name: '书房' },
    { id: 'kitchen', name: '厨房' },
    { id: 'bedroom', name: '卧室' },
    { id: 'bathroom', name: '浴室' },
    { id: 'living', name: '客厅' },
    { id: 'courtyard', name: '庭院雨夜' }
  ];

  function renderSceneBackdrop(slotIndex, cls = 'mt-scene-bg-svg') {
    const idx = ((Number(slotIndex) || 0) % 6 + 6) % 6;
    const draw = [
      // 0: 书房 (Study — towering shelves, arched rainy window, warm banker desk lamp cone)
      `
        <rect width="320" height="190" fill="#101824"/>
        <rect x="12" y="14" width="76" height="162" fill="#1a1615" stroke="#362c24" stroke-width="2"/>
        <line x1="12" y1="52" x2="88" y2="52" stroke="#3c2f24" stroke-width="3"/>
        <line x1="12" y1="92" x2="88" y2="92" stroke="#3c2f24" stroke-width="3"/>
        <line x1="12" y1="132" x2="88" y2="132" stroke="#3c2f24" stroke-width="3"/>
        <rect x="20" y="26" width="8" height="24" fill="#4f2228"/><rect x="31" y="22" width="10" height="28" fill="#2c3a4d"/>
        <rect x="44" y="28" width="9" height="22" fill="#54422a"/><rect x="58" y="24" width="12" height="26" fill="#2b3d35"/>
        <rect x="22" y="64" width="11" height="26" fill="#3a2f26"/><rect x="38" y="68" width="9" height="22" fill="#57262d"/>
        <path d="M124 148 V48 A36 36 0 0 1 196 48 V148 Z" fill="#162436" stroke="#3d4f63" stroke-width="2.5"/>
        <line x1="160" y1="12" x2="160" y2="148" stroke="#2c3a4a" stroke-width="2"/>
        <line x1="124" y1="74" x2="196" y2="74" stroke="#2c3a4a" stroke-width="2"/>
        <line x1="136" y1="30" x2="128" y2="56" stroke="#85a8c9" stroke-width="1.2" opacity="0.45"/>
        <line x1="176" y1="42" x2="168" y2="68" stroke="#85a8c9" stroke-width="1.2" opacity="0.45"/>
        <polygon points="248,96 202,178 298,178" fill="#d99a3e" opacity="0.22"/>
        <path d="M236 96 H264 L258 84 H242 Z" fill="#2d6346" stroke="#c99b49" stroke-width="1.6"/>
        <line x1="250" y1="96" x2="250" y2="136" stroke="#b5883b" stroke-width="3"/>
        <rect x="200" y="136" width="108" height="44" fill="#211814" stroke="#473527" stroke-width="2"/>
      `,
      // 1: 厨房 (Kitchen — stone hearth, dying embers, hanging knives & copper pots)
      `
        <rect width="320" height="190" fill="#11161f"/>
        <path d="M18 164 V64 A48 42 0 0 1 114 64 V164 Z" fill="#191618" stroke="#423b3b" stroke-width="2.5"/>
        <path d="M36 164 V88 A30 28 0 0 1 96 88 V164 Z" fill="#0d0a0c"/>
        <ellipse cx="66" cy="154" rx="22" ry="8" fill="#9c2e1f" opacity="0.52"/>
        <path d="M56 154 C60 138 72 138 76 154 Z" fill="#d96b27" opacity="0.55"/>
        <line x1="140" y1="36" x2="304" y2="36" stroke="#5e4b3c" stroke-width="4"/>
        <path d="M164 36 V62 C154 68 154 88 164 94 H182 C192 88 192 68 182 62 V36" fill="#4f3524" stroke="#9e6d43" stroke-width="2"/>
        <path d="M214 36 V54 L208 104 L220 100 L220 54 Z" fill="#8292a3" stroke="#222a33" stroke-width="1.8"/>
        <path d="M242 36 V56 L235 94 H255 L252 56 Z" fill="#6f7e8f" stroke="#222a33" stroke-width="1.8"/>
        <circle cx="282" cy="76" r="18" fill="#5e3e28" stroke="#a67546" stroke-width="2.2"/>
        <rect x="130" y="138" width="176" height="40" fill="#1e1917" stroke="#40352e" stroke-width="2"/>
        <path d="M10 176 H310" stroke="#333c4a" stroke-width="2"/>
      `,
      // 2: 卧室 (Bedroom — four-poster canopy bed, parted curtains, pale moonbeams, tall mirror)
      `
        <rect width="320" height="190" fill="#0d1421"/>
        <rect x="20" y="20" width="64" height="106" fill="#18273b" stroke="#3f5166" stroke-width="2"/>
        <polygon points="20,126 84,126 154,186 58,186" fill="#7ba2c7" opacity="0.14"/>
        <path d="M18 20 Q34 62 24 126 M86 20 Q70 62 80 126" stroke="#361c24" stroke-width="8"/>
        <rect x="112" y="24" width="128" height="150" fill="none" stroke="#453225" stroke-width="5"/>
        <path d="M114 26 Q142 74 124 146 M238 26 Q210 74 228 146" fill="none" stroke="#4a1d26" stroke-width="12" opacity="0.82"/>
        <rect x="120" y="120" width="112" height="44" rx="4" fill="#2c2429" stroke="#59464d" stroke-width="2"/>
        <rect x="132" y="106" width="38" height="16" rx="5" fill="#7a746e" opacity="0.65"/>
        <ellipse cx="282" cy="96" rx="22" ry="48" fill="#192838" stroke="#8a6c3f" stroke-width="3"/>
        <line x1="270" y1="68" x2="292" y2="112" stroke="#9bc0de" stroke-width="1.6" opacity="0.35"/>
      `,
      // 3: 浴室 (Bathroom — clawfoot tub, misty tiles, foggy mirror with water drips)
      `
        <rect width="320" height="190" fill="#0d161f"/>
        <g stroke="#223342" stroke-width="1.2" opacity="0.65">
          <line x1="0" y1="108" x2="320" y2="108"/><line x1="0" y1="136" x2="320" y2="136"/>
          <line x1="0" y1="164" x2="320" y2="164"/>
          <line x1="40" y1="108" x2="40" y2="190"/><line x1="80" y1="108" x2="80" y2="190"/>
          <line x1="120" y1="108" x2="120" y2="190"/><line x1="160" y1="108" x2="160" y2="190"/>
          <line x1="200" y1="108" x2="200" y2="190"/><line x1="240" y1="108" x2="240" y2="190"/>
          <line x1="280" y1="108" x2="280" y2="190"/>
        </g>
        <rect x="40" y="22" width="76" height="68" rx="6" fill="#213545" stroke="#5b7285" stroke-width="2.5"/>
        <ellipse cx="78" cy="54" rx="22" ry="16" fill="#89afc9" opacity="0.24"/>
        <line x1="68" y1="62" x2="68" y2="82" stroke="#a6cadf" stroke-width="1.6" opacity="0.5"/>
        <line x1="86" y1="58" x2="86" y2="84" stroke="#a6cadf" stroke-width="1.6" opacity="0.5"/>
        <path d="M138 112 H296 C294 148 278 164 258 164 H176 C154 164 140 148 138 112 Z" fill="#2c3a47" stroke="#6c8094" stroke-width="2.6"/>
        <path d="M164 164 L156 178 M268 164 L276 178" stroke="#9e804e" stroke-width="4"/>
        <path d="M274 96 C274 82 288 82 288 94 V112" stroke="#9e804e" stroke-width="3.2"/>
        <circle cx="274" cy="103" r="2.2" fill="#8ec2e0"/>
      `,
      // 4: 客厅 (Living Parlor — extinguished fireplace, tall grandfather clock, wingback chair)
      `
        <rect width="320" height="190" fill="#101520"/>
        <rect x="108" y="66" width="112" height="106" fill="#201b1b" stroke="#574638" stroke-width="2.5"/>
        <rect x="98" y="56" width="132" height="12" rx="2" fill="#33261d" stroke="#75583a" stroke-width="2"/>
        <path d="M132 172 V108 A32 24 0 0 1 196 108 V172 Z" fill="#0b0c10"/>
        <rect x="122" y="34" width="6" height="22" fill="#d9cca8"/><circle cx="125" cy="30" r="4" fill="#e69b3e" opacity="0.8"/>
        <rect x="198" y="34" width="6" height="22" fill="#d9cca8"/><circle cx="201" cy="30" r="4" fill="#e69b3e" opacity="0.8"/>
        <rect x="24" y="24" width="46" height="150" rx="4" fill="#261c16" stroke="#6b4e31" stroke-width="2.4"/>
        <circle cx="47" cy="56" r="14" fill="#d4c49c" stroke="#8a6532" stroke-width="2.2"/>
        <path d="M47 46 V56 L55 58" stroke="#1e1712" stroke-width="2.2"/>
        <circle cx="47" cy="134" r="6" fill="#b88c3e"/>
        <line x1="47" y1="84" x2="47" y2="128" stroke="#b88c3e" stroke-width="2"/>
        <path d="M244 102 C244 84 294 84 294 102 V168 H244 Z" fill="#3d1c24" stroke="#703542" stroke-width="2.4"/>
      `,
      // 5: 庭院雨夜 (Rainy Courtyard — wrought-iron gate, dead branches, stone lantern, slanted rain)
      `
        <rect width="320" height="190" fill="#09111c"/>
        <circle cx="260" cy="38" r="18" fill="#c7d8e8" opacity="0.22"/>
        <path d="M18 176 Q34 114 22 52 M24 96 L58 66 M26 122 L66 106" stroke="#1c2736" stroke-width="4.5"/>
        <g stroke="#29384a" stroke-width="3">
          <line x1="94" y1="44" x2="94" y2="176"/><line x1="122" y1="36" x2="122" y2="176"/>
          <line x1="150" y1="30" x2="150" y2="176"/><line x1="178" y1="30" x2="178" y2="176"/>
          <line x1="206" y1="36" x2="206" y2="176"/><line x1="234" y1="44" x2="234" y2="176"/>
          <path d="M94 46 Q164 16 234 46" fill="none"/>
          <line x1="94" y1="114" x2="234" y2="114"/>
        </g>
        <circle cx="268" cy="112" r="34" fill="#d99a3e" opacity="0.16"/>
        <rect x="260" y="102" width="16" height="22" fill="#2c333d" stroke="#85745b" stroke-width="1.8"/>
        <rect x="264" y="106" width="8" height="14" fill="#e6aa4c" opacity="0.72"/>
        <rect x="263" y="124" width="10" height="50" fill="#252c36"/>
        <g stroke="#8fb5d6" stroke-width="1.2" opacity="0.38">
          <line x1="48" y1="14" x2="32" y2="62"/><line x1="108" y1="22" x2="90" y2="74"/>
          <line x1="174" y1="10" x2="158" y2="58"/><line x1="222" y1="48" x2="206" y2="96"/>
          <line x1="288" y1="20" x2="270" y2="72"/><line x1="76" y1="96" x2="60" y2="146"/>
          <line x1="196" y1="112" x2="180" y2="162"/>
        </g>
      `
    ];
    return svgWrap(draw[idx], cls, '0 0 320 190');
  }

  function renderPointerTackSvg(cls = 'mt-pointer-tack-svg') {
    return svgWrap(`
      <circle cx="32" cy="30" r="21" fill="#8f1822" stroke="#f0c975" stroke-width="2.8"/>
      <circle cx="32" cy="30" r="15" fill="#b32430" stroke="#590c12" stroke-width="1.8"/>
      <circle cx="32" cy="30" r="5.5" fill="#ffe299" stroke="#590c12" stroke-width="1.5"/>
      <path d="M32 51 L27 61 L37 61 Z" fill="#d9a441"/>
    `, cls, '0 0 64 64');
  }

  function renderRoleCrestSvg(role, cls = 'mt-role-crest') {
    const draw = {
      coroner: `
        <rect x="10" y="10" width="44" height="44" rx="10" fill="#233040" stroke="${GOLD}" stroke-width="2.5"/>
        <path d="M24 22H40L38 42H26Z" fill="#f3d280" stroke="${INK}" stroke-width="2"/>
        <path d="M21 22H43M23 42H41" stroke="${GOLD}" stroke-width="3"/>
        <path d="M28 16C28 13 36 13 36 16" stroke="${GOLD}" stroke-width="2.4"/>
        <path d="M32 26C35 30 35 35 32 37C29 35 29 30 32 26Z" fill="${AMBER}"/>
      `,
      killer: `
        <rect x="10" y="10" width="44" height="44" rx="10" fill="#3a161d" stroke="${CRIMSON_LT}" stroke-width="2.5"/>
        <path d="M46 16L24 38L27 41L49 19Z" fill="#d9e4ed" stroke="${INK}" stroke-width="2"/>
        <path d="M20 34L31 45" stroke="${GOLD}" stroke-width="4"/>
        <path d="M23 42L16 49" stroke="#66242c" stroke-width="4"/>
        <circle cx="44" cy="44" r="4" fill="${CRIMSON_LT}"/>
      `,
      investigator: `
        <rect x="10" y="10" width="44" height="44" rx="10" fill="#1f323d" stroke="${GOLD}" stroke-width="2.5"/>
        <circle cx="29" cy="28" r="11" fill="#d7ebf2" stroke="${GOLD}" stroke-width="3.2"/>
        <line x1="37" y1="36" x2="48" y2="47" stroke="${GOLD}" stroke-width="4.5"/>
        <path d="M24 24L31 28" stroke="#ffffff" stroke-width="2"/>
      `,
      witness: `
        <rect x="10" y="10" width="44" height="44" rx="10" fill="#24352c" stroke="#7ec495" stroke-width="2.5"/>
        <path d="M15 32C20 22 44 22 49 32C44 42 20 42 15 32Z" fill="#f3ebd8" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="32" cy="32" r="6.5" fill="#2b6b4f" stroke="${INK}" stroke-width="2"/>
        <circle cx="32" cy="32" r="2.6" fill="${INK}"/>
        <circle cx="34" cy="30" r="1.4" fill="#ffffff"/>
      `,
      second_witness: `
        <rect x="10" y="10" width="44" height="44" rx="10" fill="#20313a" stroke="#79b8cf" stroke-width="2.5"/>
        <circle cx="24" cy="33" r="8.5" fill="#e6f2f6" stroke="${GOLD}" stroke-width="2.4"/>
        <circle cx="40" cy="33" r="8.5" fill="#e6f2f6" stroke="${GOLD}" stroke-width="2.4"/>
        <path d="M29 27H35M19 25L23 20H27M45 25L41 20H37" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="24" cy="33" r="3" fill="${INDIGO}"/>
        <circle cx="40" cy="33" r="3" fill="${INDIGO}"/>
      `,
      accomplice: `
        <rect x="10" y="10" width="44" height="44" rx="10" fill="#381d2c" stroke="#c96b86" stroke-width="2.5"/>
        <path d="M17 26C22 18 42 18 47 26C46 37 39 42 32 39C25 42 18 37 17 26Z" fill="#efe2c8" stroke="${INK}" stroke-width="2.2"/>
        <ellipse cx="26" cy="29" rx="3.8" ry="2.4" fill="${INK}"/>
        <ellipse cx="38" cy="29" rx="3.8" ry="2.4" fill="${INK}"/>
      `
    };
    return svgWrap(draw[role] || draw.investigator, cls);
  }

  function renderCardBackSvg(cls = 'mt-cardback-svg') {
    return svgWrap(`
      <rect x="8" y="6" width="48" height="52" rx="6" fill="#241c1a" stroke="${GOLD}" stroke-width="2.2"/>
      <rect x="13" y="11" width="38" height="42" rx="3" fill="none" stroke="${GOLD}" stroke-width="1.2" opacity="0.6"/>
      <path d="M26 24H38L36 40H28Z" fill="#f2cf7c" stroke="${INK}" stroke-width="1.8"/>
      <path d="M23 24H41M25 40H39" stroke="${GOLD}" stroke-width="2.6"/>
      <path d="M32 28C34 31 34 35 32 37C30 35 30 31 32 28Z" fill="${AMBER}"/>
      <circle cx="32" cy="17" r="2.6" fill="${CRIMSON_LT}"/>
    `, cls);
  }

  function renderUiIcon(name, cls = 'mt-ui-icon') {
    const icons = {
      gavel: `<path d="M14 26L28 12L38 22L24 36Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><line x1="31" y1="29" x2="50" y2="48" stroke="${WOOD_LT}" stroke-width="5"/><line x1="12" y1="50" x2="36" y2="50" stroke="${GOLD}" stroke-width="4"/>`,
      clock: `<circle cx="32" cy="32" r="20" stroke="currentColor" stroke-width="4"/><path d="M32 20V33L42 38" stroke="currentColor" stroke-width="4"/>`,
      mute: `<path d="M14 26H24L38 14V50L24 38H14Z" fill="currentColor"/><line x1="44" y1="24" x2="56" y2="40" stroke="#e2555d" stroke-width="4.5"/><line x1="56" y1="24" x2="44" y2="40" stroke="#e2555d" stroke-width="4.5"/>`,
      zoom: `<circle cx="28" cy="28" r="15" stroke="currentColor" stroke-width="4"/><line x1="39" y1="39" x2="52" y2="52" stroke="currentColor" stroke-width="5"/>`,
      check: `<path d="M14 33L27 46L50 18" stroke="currentColor" stroke-width="6"/>`,
      cross: `<path d="M16 16L48 48M48 16L16 48" stroke="currentColor" stroke-width="6"/>`,
      seal: `<circle cx="32" cy="32" r="20" fill="${CRIMSON}" stroke="${GOLD_LT}" stroke-width="3"/><path d="M32 19L36 28L45 32L36 36L32 45L28 36L19 32L28 28Z" fill="${GOLD_LT}"/>`,
      speech: `<path d="M12 16H52V42H28L16 52V42H12Z" stroke="currentColor" stroke-width="4"/>`,
      eye: `<path d="M10 32C18 18 46 18 54 32C46 46 18 46 10 32Z" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="32" r="7" fill="currentColor"/>`,
      lantern: `<path d="M23 20H41L38 46H26Z" fill="#f3d280" stroke="currentColor" stroke-width="3"/><line x1="20" y1="20" x2="44" y2="20" stroke="currentColor" stroke-width="4"/><line x1="22" y1="46" x2="42" y2="46" stroke="currentColor" stroke-width="4"/><path d="M32 27C35 31 35 36 32 39C29 36 29 31 32 27Z" fill="${AMBER}"/>`,
      weapon: `<path d="M48 14L20 42L24 46L52 18Z" fill="currentColor"/><path d="M16 36L28 48" stroke="currentColor" stroke-width="4"/>`,
      clue: `<path d="M16 12H40L48 20V52H16Z" stroke="currentColor" stroke-width="3.6"/><line x1="24" y1="26" x2="40" y2="26" stroke="currentColor" stroke-width="3"/><line x1="24" y1="35" x2="36" y2="35" stroke="currentColor" stroke-width="3"/>`,
      history: `<path d="M14 26A18 18 0 1 1 18 42" stroke="currentColor" stroke-width="4"/><path d="M10 16L14 27L25 23" stroke="currentColor" stroke-width="4"/><path d="M32 22V33L40 37" stroke="currentColor" stroke-width="3.8"/>`,
      badge: `<path d="M32 10L48 17V32C48 43 41 51 32 55C23 51 16 43 16 32V17Z" fill="currentColor" opacity="0.22"/><path d="M32 10L48 17V32C48 43 41 51 32 55C23 51 16 43 16 32V17Z" stroke="currentColor" stroke-width="3.8"/><path d="M32 21L35 28L42 31L35 34L32 41L29 34L22 31L29 28Z" fill="currentColor"/>`,
      lock: `<rect x="16" y="28" width="32" height="24" rx="4" stroke="currentColor" stroke-width="4"/><path d="M23 28V20A9 9 0 0 1 41 20V28" stroke="currentColor" stroke-width="4"/>`,
      swap: `<path d="M14 22H48L40 14M50 42H16L24 50" stroke="currentColor" stroke-width="4"/>`,
      kick: `<circle cx="26" cy="24" r="9" stroke="currentColor" stroke-width="3.8"/><path d="M12 50C13 40 19 36 26 36C33 36 39 40 40 50" stroke="currentColor" stroke-width="3.8"/><path d="M42 22L54 34M54 22L42 34" stroke="currentColor" stroke-width="4"/>`,
      bot: `<rect x="14" y="20" width="36" height="28" rx="6" stroke="currentColor" stroke-width="3.8"/><line x1="32" y1="10" x2="32" y2="20" stroke="currentColor" stroke-width="3.8"/><circle cx="25" cy="34" r="3" fill="currentColor"/><circle cx="39" cy="34" r="3" fill="currentColor"/>`,
      pin: `<path d="M22 14H42L38 28L46 36H34V54L30 54V36H18L26 28Z" fill="currentColor"/>`,
      tag: `<path d="M12 32V14H30L52 36L34 54Z" stroke="currentColor" stroke-width="3.8"/><circle cx="22" cy="24" r="3" fill="currentColor"/>`,
      ledger: `<rect x="14" y="10" width="36" height="44" rx="4" stroke="currentColor" stroke-width="3.6"/><line x1="22" y1="22" x2="42" y2="22" stroke="currentColor" stroke-width="3"/><line x1="22" y1="32" x2="42" y2="32" stroke="currentColor" stroke-width="3"/><line x1="22" y1="42" x2="36" y2="42" stroke="currentColor" stroke-width="3"/>`,
      sound: `<path d="M12 24H22L36 12V52L22 40H12Z" fill="currentColor"/><path d="M43 22C48 27 48 37 43 42M49 16C57 24 57 40 49 48" stroke="currentColor" stroke-width="3.8"/>`
    };
    return svgWrap(icons[name] || icons.seal, cls);
  }

  window.MidnightArt = {
    ROLE_META,
    SCENE_ROOMS,
    renderCardIcon,
    renderBoardIcon,
    renderSceneBackdrop,
    renderPointerTackSvg,
    renderWaxSealSvg,
    renderRoleCrestSvg,
    renderCardBackSvg,
    renderUiIcon
  };
})();
