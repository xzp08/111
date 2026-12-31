(() => {
  const gold = '#ffc637', red = '#f75c46', cream = '#fff4bc';
  const shapes = {
    play: '<path fill="#ef762a" d="M10 9Q10 3 17 6L41 21Q46 25 41 29L17 44Q10 47 10 41Z"/><path fill="#fff3b3" d="M10 7Q10 2 17 5L40 19Q45 22 40 25L17 39Q10 43 10 36Z"/><path fill="#ffd754" stroke="none" d="M14 23L34 18 39 22 14 36Z"/>',
    join: '<path d="M17 43V16a12 12 0 0 1 24 0v27Z" fill="#ffd465"/><path d="M22 43V16a7 7 0 0 1 14 0v27" fill="#90452d"/><path d="M4 20h11v-8l15 13-15 13v-8H4Z" fill="#7efaff"/><path d="M7 22h10v-5l7 6H7" fill="white" stroke="none"/>',
    cup: '<path d="M13 9H3Q3 26 18 26M35 9H45Q45 26 30 26" fill="none" stroke-width="5"/><path d="M13 9H3Q3 26 18 26M35 9H45Q45 26 30 26" stroke="#ffda58" stroke-width="2" fill="none"/><path fill="#ffb524" d="M10 6H38Q38 26 27 29L28 35 35 39V43H13V39L20 35 21 29Q10 26 10 6Z"/><path d="M14 8H29L21 27Q14 24 14 8" stroke="none" fill="#ffe866"/><rect x="8" y="3" width="32" height="6" rx="3" fill="#fff8a3"/><path d="m24 11 2 5 6 .6-4.7 3.8 1.6 5.6-5-3-5 3 1.5-5.6-4.5-3.8 6-.6Z" fill="#fff8d5" stroke="#e17c12" stroke-width="1.4"/><path d="M13 40H35" stroke="#fff2a4"/>',
    cog: '<path fill="#a5cfed" d="M20 3H28L30 9 34 11 40 9 44 16 39 21V27L44 32 40 39 33 37 30 39 28 45H20L18 39 14 37 8 39 4 32 9 27V21L4 16 8 9 15 11 18 9Z"/><circle cx="24" cy="24" r="14" fill="#e7f7ff" stroke="#6485ac" stroke-width="2"/><circle cx="24" cy="24" r="8" fill="#8b533d"/>',
    book: '<path d="M3 9Q15 6 24 13Q33 6 45 9V40Q33 38 24 43Q15 38 3 40Z" fill="#f26742"/><path d="M6 6Q15 5 24 10Q33 5 42 6V35Q33 34 24 39Q15 34 6 35Z" fill="#fff4cd"/><path d="M24 11V38M11 15l8 2M11 21l8 2M11 27l8 2M29 27l8-2" stroke-width="2"/><path d="M31 8l6-1v14l-3-3-3 4Z" fill="#eb473e" stroke="none"/>',
    music: '<path d="M15 33V11L40 5V29M15 18L40 12" stroke="currentColor" stroke-width="5" fill="none"/><g fill="currentColor" stroke="none"><ellipse cx="10" cy="35" rx="9" ry="7"/><ellipse cx="35" cy="31" rx="9" ry="7"/></g>',
    sound: '<path d="M4 17H12L25 6V42L12 31H4Z" fill="currentColor" stroke="currentColor"/><path d="M31 15Q40 24 31 33M37 9Q52 24 37 39" fill="none" stroke="currentColor" stroke-width="4"/>',
    share: '<g fill="currentColor" stroke="currentColor"><path stroke-width="5" fill="none" d="M36 8 10 24 36 40"/><circle cx="36" cy="8" r="6"/><circle cx="10" cy="24" r="6"/><circle cx="36" cy="40" r="6"/></g>',
    edit: '<path d="M7 30 30 7 41 18 18 41 4 44Z" fill="currentColor" stroke-width="2"/><path d="M26 11 37 22M8 30 18 40" stroke-width="4"/>',
    left: '<path d="M30 10 15 24 30 38" stroke="currentColor" stroke-width="8" fill="none"/>',
    right: '<path d="M18 10 33 24 18 38" stroke="currentColor" stroke-width="8" fill="none"/>',
    clock: '<g stroke="currentColor" stroke-width="4" fill="none"><circle cx="24" cy="24" r="18"/><path d="M24 13V24L32 28"/></g>',
    friends: '<g stroke="none" fill="currentColor"><circle cx="17" cy="15" r="9"/><circle cx="35" cy="17" r="7"/><path d="M2 41Q2 26 17 26T32 41M30 27Q46 24 46 41H36Q35 31 30 27"/></g>'
  };
  const icon = key => '<svg aria-hidden="true" viewBox="0 0 48 48" stroke="#52283a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' + shapes[key] + '</svg>';
  const sparkle = (x, y, r, color = cream) => '<path transform="translate('+x+' '+y+') scale('+r/10+')" d="M0-11Q2-1 9 0 2 1 0 11-2 1-9 0-2-1 0-11" fill="'+color+'"/>';
  function logo() {
    const letters = [...'派对城堡'].map((c, i) =>
      '<text transform="translate('+[137,272,405,539][i]+' '+[212,193,193,210][i]+') rotate('+[-10,-4,4,10][i]+')" fill="url(#pm-'+(i<2?'ice':'sun')+')">'+c+'</text>'
    ).join('');
    return `<svg viewBox="0 0 680 322" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
      <defs>
        <linearGradient id="pm-ice" x2="0" y2="1">
          <stop stop-color="#fffffd"/><stop offset=".58" stop-color="#fffac9"/><stop offset="1" stop-color="#ffca5b"/>
        </linearGradient>
        <linearGradient id="pm-sun" x2="0" y2="1">
          <stop stop-color="#ffff9f"/><stop offset=".45" stop-color="#ffdb36"/><stop offset="1" stop-color="#fc8b24"/>
        </linearGradient>
        <g id="pm-chars" font-weight="900" font-size="132" text-anchor="middle" style="font-family:'Noto Sans SC','Microsoft YaHei',sans-serif">${letters}</g>
        <g id="pm-tower" stroke="#301c48" stroke-width="5">
          <path d="M-21 25H21V112H-21Z" fill="#fff1be"/><path d="M6 39H19V95H6Z" stroke="none" fill="#d29471"/>
          <path d="M0-38V-65Q17-74 42-60L27-55 36-47Q16-55 0-45Z" fill="${red}"/>
          <path d="M0-40Q13 8 33 31Q0 40-33 31Q-13 8 0-40" fill="#46cbfe"/>
          <path d="M0-34Q14 14 29 30L8 32Z" stroke="none" fill="#4654bf"/>
          <path d="M-33 31Q0 37 33 31V40Q0 47-33 40Z" fill="${gold}"/>
          <path d="M-6 67V57a6 7 0 0 1 12 0v10Z" fill="#ffba33"/>
          <circle cy="-39" r="6" fill="${gold}"/>
        </g>
      </defs>
      <g transform="translate(340 66)">
        <use href="#pm-tower" transform="translate(-46 14) scale(.62)"/><use href="#pm-tower" transform="translate(46 14) scale(.62)"/>
        <use href="#pm-tower" transform="translate(0 -3) scale(.84)"/>
      </g>
      <path fill="#2b1b49" d="M61 121Q340 25 614 118L612 210Q340 169 74 221Z"/>
      <g stroke="#2d1a40" stroke-width="6">
        <path d="M80 239L143 221 162 276 80 299 97 265Z M600 239L537 221 518 276 600 299 583 265Z" fill="#bb2744"/>
        <path d="M128 275L164 296 178 259M552 275 516 296 502 259" fill="#761740"/>
      </g>
      <g paint-order="stroke">
        <use href="#pm-chars" stroke="#27183e" stroke-width="29" y="13"/>
        <use href="#pm-chars" stroke="#321a40" stroke-width="26"/>
        <use href="#pm-chars" stroke="#92412b" stroke-width="14" y="8"/>
        <use href="#pm-chars" stroke="#ffbc38" stroke-width="9" y="5"/>
        <use href="#pm-chars" stroke="#61273b" stroke-width="6"/>
        <use href="#pm-chars" stroke="#fffcd8" stroke-width="1.6"/>
      </g>
      <path d="M126 227Q340 178 554 227L541 285Q340 239 139 285Z" fill="#ea3948" stroke="#381935" stroke-width="7"/>
      <path d="M133 232Q340 186 547 232M142 277Q340 233 538 277" stroke="#ffaf59" stroke-width="3" fill="none"/>
      <defs><path id="pm-curve" d="M142 272Q340 227 538 272"/></defs>
      <text fill="#fffbd1" stroke="#93244b" stroke-width="3" paint-order="stroke" font-size="33" font-weight="900" text-anchor="middle" letter-spacing="5"><textPath href="#pm-curve" startOffset="50%">和朋友一起胡闹</textPath></text>
      ${sparkle(177,247,12)}${sparkle(503,247,12)}${sparkle(49,119,23,'#ffe14e')}${sparkle(624,95,16)}${sparkle(215,52,14)}
      <path d="M77 92l-23-23M589 74l17-24" stroke="#ffca39" stroke-width="10"/>
      <path d="M101 72l-1-17M543 60l-2-19M632 156l21-9" stroke="#fd6462" stroke-width="10"/>
      <path d="M27 179q30-10 14 12t21 13M465 48q27-13 12-23t26-9" fill="none" stroke="#81ffef" stroke-width="6"/>
    </svg>`;
  }

  // Coordinates are in the 1600 × 900 cartoon hall-hero viewBox.
  // Subtle twinkling stars and warm lantern shimmers stay locked to the hero illustration.
  function castleDetails() {
    const stars = [
      [112, 118, 16], [244, 62, 22], [358, 140, 14], [472, 92, 15],
      [636, 142, 18], [716, 294, 18], [1142, 92, 18], [1330, 58, 18],
      [1490, 298, 14], [84, 322, 16]
    ];
    const lanterns = [
      [690, 618, 56], [748, 628, 56], [798, 620, 52],
      [866, 608, 44], [916, 598, 42],
      [1120, 582, 54], [1292, 604, 46], [1346, 616, 52],
      [1404, 624, 58], [1448, 628, 60], [1496, 616, 56]
    ];
    const confetti = [
      [840, 822, '#ff6b6b', -22], [932, 790, '#ffd44c', 18],
      [1188, 794, '#56d1c6', -14], [1268, 832, '#ff9f43', 26]
    ];
    function part(type, x, y, w, h, i) {
      const style = 'left:' + (x / 16).toFixed(3) + '%;top:' + (y / 9).toFixed(3) + '%;width:' +
        (w / 16).toFixed(3) + '%;height:' + (h / 9).toFixed(3) + '%;animation-delay:-' + (i * 0.53).toFixed(2) + 's';
      return '<span class="pm-' + type + '" style="' + style + '"></span>';
    }
    return stars.map(([x, y, s], i) => part('star', x - s / 2, y - s * 0.65, s, s * 1.3, i)).join('') +
      lanterns.map(([x, y, r], i) => part('light', x - r / 2, y - r / 2, r, r, i)).join('') +
      confetti.map(([x, y, c, rot], i) =>
        '<span class="pm-confetti" style="left:' + (x / 16).toFixed(3) + '%;top:' + (y / 9).toFixed(3) +
        '%;background:' + c + ';--rot:' + rot + 'deg;animation-delay:-' + (i * 1.1).toFixed(2) + 's"></span>'
      ).join('');
  }
  window.PartyDecor = { icon, logo, castleDetails };
})();
