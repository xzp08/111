// Original vector art for the party menu. Only the generated prefix enters SVG markup.
(() => {
  'use strict';
  const ink = '#292040', cream = '#fff8df';
  const repeat = (n, draw) => Array.from({ length: n }, (_, k) => draw(k)).join('');
  const at = (x, y, scale, angle, body) =>
    `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${body}</g>`;
  const path = (fill, d, w = 0, stroke = ink) =>
    `<path fill="${fill}" d="${d}" stroke="${w ? stroke : 'none'}" stroke-width="${w}"/>`;
  const ellipse = (x, y, rx, ry, fill, w = 0, stroke = ink) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${w ? stroke : 'none'}" stroke-width="${w}"/>`;
  const stroke = (d, w = 4, color = ink) => path('none', d, w, color);
  const star = (x, y, size, color = '#ffffcf', angle = 0) =>
    at(x,y,size/10,angle,path(color, 'M0-14Q2-2 11 0Q2 2 0 14Q-2 2-11 0Q-2-2 0-14'));
  const badge = (x,y,s,angle=0) =>
    at(x,y,s,angle,path('#ffe76c','M0-18L7-7L19-5L10 4L11 17L0 11L-11 17L-10 4L-19-5L-7-7Z',3)
      +path('#ff9e23','M0 0L16-4L8 4L9 14L0 9L-8 14L-5 5Z')+stroke('M-10-4L-5-5L-1-11',2.5,'#fff'));
  function eye(x,y,s=1,tone='#924a41') {
    return at(x,y,s,0,ellipse(0,0,11,16,ink)+ellipse(1,8,7,5,tone)+ellipse(-3,-6,4.6,5,'white')+ellipse(5,2,2.4,2.6,'white'));
  }
  function cheek(x,y) {
    return ellipse(x,y,13,7,'#ff8b79')+stroke(`M${x-2} ${y-3}l-4 6m10-6l-4 6`,2.5,'#ffd3a5');
  }
  function smile(x,y,s=1) {
    return at(x,y,s,0,path('#792543','M-15-5Q-2-1 15-6C14 19-13 22-15-5Z',4)
      +path('#ff747e','M-9 6Q-2-2 9 4Q1 17-9 6')+stroke('M-9-2L-5 1L-2-2',2,cream));
  }
  const gem = (x,y,r) => ellipse(x,y,r,r,'#ffb12a',2.4)+ellipse(x-1,y-1,r*.56,r*.5,cream);

  function kitten(paint) {
    const orange='#ff962c', red='#d75227', gold='#ffc048';
    return [
      // Curled striped tail, jumping feet and little mittens.
      stroke('M101 222C66 262 17 235 31 207',33),
      stroke('M101 222C66 262 17 235 31 207',22,orange),
      stroke('M28 221l20-3M40 237l11-15M65 241l1-14',7,red),
      stroke('M31 208q-2 2-2 7',17,cream),
      path(orange,'M92 201Q78 209 78 236Q57 252 71 269Q92 290 123 249L151 242Q172 287 193 270Q217 252 184 231L173 189Z',6),
      path(red,'M95 230Q124 251 161 227L180 245L165 256L151 242L123 249L111 261L89 249Z'),
      ellipse(128,216,33,24,cream),
      at(91,258,1,-25,ellipse(0,0,24,22,cream,5)+ellipse(0,5,10,8,'#fc9486')
        +repeat(3,i=>ellipse(-11+i*11,-6-(i%2)*4,4,4,'#fc9486'))),
      ellipse(184,256,21,19,cream,5),
      path(orange,'M84 171Q68 168 48 149L23 165Q29 199 72 214L89 201',6),
      at(31,155,1,-24,path(cream,'M-20 3Q-25-9-15-11Q-11-21-2-16Q7-24 14-10Q26-10 23 5Q19 22 0 21Q-17 20-20 3',5)
        +ellipse(0,7,10,7,'#fa8c80')+repeat(3,i=>ellipse(-11+i*11,-4-i%2*4,4,4,'#fa8c80'))),
      path('#f4423c','M87 177L70 205L44 202L57 195L44 184L85 168Z',4),
      path('#e23234','M77 172Q111 192 164 170L162 194Q119 220 80 193Z',5),
      gem(116,201,11),stroke('M109 205h13M116 206v4',2.5),
      // A wide, tilted head with soft cream muzzle and triangular ear tufts.
      at(115,117,1,-9,[
        path(orange,'M-78-31Q-86-68-72-91Q-65-101-28-69L-17-65Q-20-80-5-71Q2-83 12-74L25-67Q68-103 75-87Q85-60 77-27Q88-14 90 2L97 1L90 13L97 17L85 25Q65 69 0 69Q-56 70-82 33L-97 26L-88 20L-99 14L-91 11Q-90-14-78-31Z',6),
        path(cream,'M-74-35Q-79-66-69-88Q-63-93-34-67Q-61-82-63-73Q-73-55-74-35M28-65Q61-94 69-87Q75-78 77-57Q69-83 60-79Z'),
        path('#ff7a70','M-66-39Q-73-63-65-73L-40-56ZM44-54L63-73Q70-61 65-39Z',3.5,'#a43f2a'),
        path(gold,'M-79-12Q-65-62-3-65Q64-62 77-18Q26-24 0-6Q-29-17-79-12'),
        path('#e45924','M-14-64L-5-40Q0-29 5-40L12-64L8-71L0-67L-6-69L-12-66M-40-58L-28-40Q-20-30-22-45L-24-62L-33-62M21-61L23-42Q24-34 30-41L38-57M-86-11L-68-4L-86 0M-86 5L-71 10L-88 16M86-11L70-6L86 0M88 6L72 11L86 15'),
        path(cream,'M-80 28Q-74 12-43 17Q-25 17-13 6Q0-6 13 5Q24 18 43 16Q68 11 81 25Q61 65 0 66Q-57 67-80 28'),
        path('#ffd8a6','M-74 34Q-2 82 73 34Q54 63 2 66Q-52 66-74 34'),
        stroke('M-50-22Q-42-28-36-24M32-24Q39-29 48-23',4),
        eye(-41,0,1.07),eye(41,0,1.07),
        cheek(-53,22), cheek(53,22),
        path('#5c2643','M-15 20Q-2 16 15 19Q15 43 2 44Q-11 45-15 20',4),
        path('#ff6879','M-8 34Q-2 26 10 33Q2 50-8 34'),
        path(cream,'M-22 15Q-15 27 0 16Q13 25 22 15'),
        stroke('M-23 15Q-16 27 0 16Q15 26 22 15',3.5),
        path('#6d3134','M-6 9Q0 6 7 9Q9 13 1 17Q-7 15-6 9',2.2),
        stroke('M-73 14L-100 8M-71 24L-98 28M70 14L99 9M70 24L97 30',3.4),
        stroke('M-53-42Q-42-49-34-49',5,'#ffe780')
      ].join('')),
      // Fuse sparks and lacquered bomb.
      stroke('M227 152C250 131 223 101 257 96',13),
      stroke('M227 152C250 131 223 101 257 96',6,'#ffbe4c'),
      path('#45466b','M203 160L209 135L241 141L236 166Z',5),
      stroke('M215 142l-2 8',4,'#bbc4fa'),
      ellipse(219,203,51,50,paint('bomb'),6),
      path('#6a6fa2','M172 203Q182 159 222 157Q250 159 260 188Q222 152 172 203'),
      stroke('M184 192Q188 181 201 175',7,'#d0efff'),
      stroke('M250 228Q259 220 262 209',4,'#fb9040'),
      badge(224,207,1.12,16),
      path('#ff7133','M252 83L237 65L255 73L263 50L269 72L288 65L279 84L296 95L275 98L277 119L261 107L243 121L247 100L228 95Z',3.5),
      star(262,88,20,'#ffe939',12),star(262,88,10,'white'),
      ellipse(274,39,4,4,'#ffb943'),ellipse(221,72,5,5,'#ffb943'),
      at(166,219,1,20,path(cream,'M-14-18Q0-26 11-14Q22-13 20 0Q25 13 13 18Q5 26-10 22Q-33 14-14-18',5)
        +stroke('M11-14L6-10M20 0L12 1',3))
    ].join('');
  }

  function knight(paint) {
    const steel=paint('steel'), gold=paint('gold');
    return [
      // Cape folds behind the steel greaves.
      path('#d52b50','M121 173Q70 189 32 244L56 241L54 259Q89 260 133 237L187 193',6),
      path('#ff5a64','M93 196Q66 211 44 238Q62 229 89 223L74 244L114 211Z'),
      path(steel,'M109 225L177 224L194 247Q220 245 225 266Q228 274 208 275L166 275L151 249L136 273H79Q62 273 69 259Q75 246 94 247Z',6),
      stroke('M97 248L121 255M183 252L194 247M74 265H137M169 267H220',4),
      path(steel,'M107 179L87 215L111 239L181 239L204 184Z',6),
      path('#99603e','M104 224Q139 232 179 225V238Q140 244 108 236Z',4),
      path(gold,'M129 225H151V241H129Z',3.5),
      path('#dd3146','M104 170Q133 182 203 167L196 193Q152 212 103 191Z',5),
      path(steel,'M105 194Q98 176 82 183L64 203L77 222L100 217Z',5),
      // Double-edged sword, gold crossguard and pommel.
      at(68,201,1,-22,[
        path('#b4d0ef','M0-143L17-108L11-26H-11L-17-108Z',6),
        path('#f5ffff','M0-136L-13-107L-8-30L0-32Z'),
        stroke('M0-129V-29',2.8,'#7584b8'),
        path('#724979','M-8-24H8V31H-8Z',5),gem(0,36,10),
        path(gold,'M-31-37L-10-32H12L31-38Q41-38 37-23L9-16H-10L-35-22Q-44-39-31-37',5),
        path('#f45a48','M0-40L12-28L0-16L-12-28Z',3),
        path(steel,'M-18-4Q-18-17 1-15Q22-15 21 3Q20 19-1 19Q-20 17-18-4Z',5),
        stroke('M-17-4H-6M-17 6H-7',3),star(-10,-89,13)
      ].join('')),
      at(157,122,1,6,[
        path('#ff3952','M-19-63Q-18-94-56-94Q-73-94-78-77L-84-88L-99-79Q-96-122-42-116Q7-115 13-66Z',5.5),
        path('#c22456','M-85-91Q-64-106-35-99Q-8-91-10-70H9Q7-96-12-102Q-51-119-85-91'),
        stroke('M-77-106Q-53-116-29-108',4,'#ffa084'),
        path(gold,'M-21-62L-26-81L11-85L9-62Z',5),
        // Domed helmet with brushed metal facets and golden trim.
        path(steel,'M-89-7Q-84-77 1-76Q83-76 88-6L91 34Q81 73 7 75Q-88 73-89 30Z',6),
        path('#fbffff','M-80-21Q-64-69 0-72Q-34-61-43-29Z'),
        path('#92aeda','M24-70Q53-57 60-20L80-8Q75-60 24-70'),
        path(gold,'M-22-72Q-10-81 8-76Q-5-55-4-25L-25-24Q-28-58-22-72',4),
        stroke('M-16-65Q-21-49-19-39',4,cream),
        path('#1d1e39','M-85-12Q-22-40 74-16L67 37Q47 62-19 56Q-70 54-84 32Z',4.5),
        path('#403558','M-79 20Q-34 37 63 24L57 37Q28 52-8 51Q-66 53-79 29'),
        ellipse(-51,10,7.8,16,'#ffd570'),ellipse(14,9,7.8,16,'#ffd570'),
        ellipse(-52,5,4.2,8,cream),ellipse(13,4,4.2,8,cream),
        ellipse(-66,30,9,4,'#f9867d'),ellipse(28,30,9,4,'#f9867d'),
        stroke('M-29 22Q-18 33-10 21',3.6,'#ffd889'),
        path(steel,'M-97-14Q-64-38-12-39Q46-40 91-18L88-1Q38-24-13-22Q-66-20-91 2Z',5),
        stroke('M-85-15Q-63-28-35-29',5,'white'),
        path(steel,'M-91 31Q-34 53 55 33L59-12L84-6L86 38Q72 74 3 75Q-84 72-91 31Z',5),
        stroke('M-80 40Q-27 63 51 41',4,'#f2faff'),
        ...[-32,-17,-2,13].map((x,i)=>stroke(`M${x} 55v${8+i%2}`,5,'#536088')),
        ellipse(79,4,19,22,gold,5),ellipse(79,4,9,11,steel,3),
        badge(-13,-31,.93),star(43,-51,11)
      ].join('')),
      // Heraldic shield.
      at(218,222,.97,13,[
        path(gold,'M0-53Q18-40 53-38C56 5 46 39 0 59Q-55 36-54-37Q-19-42 0-53Z',6),
        path('#336ad7','M0-40Q23-29 41-28Q44 20 0 46Q-41 21-42-28Z',3),
        path('#26419c','M0-37L0 43Q35 24 39-26Q10-29 0-37'),
        path('#ffe994','M-27-12L-12-3L0-23L12-3L27-12L19 10H-19ZM-17 15H17V20H-17Z'),
        star(37,-36,9)
      ].join(''))
    ].join('');
  }

  function rabbit(paint) {
    const fur=paint('fur'), aqua='#28ddcc', coral='#ff563c';
    function sneaker(x,y,a) {
      return at(x,y,1,a,path(coral,'M-26-19L1-20Q5-11 19-9Q39-6 34 13Q14 22-27 16Q-32 2-26-19Z',5)
        +path(cream,'M-28 6Q4 12 34 3L34 13Q7 21-27 17Z',4)
        +stroke('M7-13L2-6M17-9L13-4',4,cream)+ellipse(-14,-5,6,6,'#fddb44'));
    }
    return [
      // Pumping arms, racing legs and oversized sneakers.
      path(fur,'M129 234Q63 258 40 220L57 204Q73 217 95 204L131 205Z',5),
      sneaker(41,208,-72),
      path(fur,'M158 211Q202 212 221 239L209 265L151 242Z',6),sneaker(229,256,-13),
      ellipse(83,216,21,19,fur,5),
      path('#483e93','M111 201L183 211L197 220L180 248L143 235L110 249L84 221Z',5),
      stroke('M92 222L110 241M187 218L175 240',4,'#958aff'),
      path(fur,'M185 173Q202 201 235 183L254 203Q207 239 164 200Z',6),
      at(256,186,1,27,path(fur,'M-17-8Q-19-23-5-21Q8-31 14-18Q32-15 21 9Q18 24-3 19Q-25 17-17-8',5)
        +stroke('M-5-21L-5-13M14-18L11-11',3)),
      path(aqua,'M108 156L86 198Q127 230 181 216L203 165Z',6),
      path('#137da2','M94 197L107 174L196 176L193 183Q141 181 152 216Q128 217 94 197'),
      stroke('M112 175L102 204M120 179L111 206',4,'#fafaec'),
      badge(159,201,.76,9),
      path(fur,'M117 151Q81 134 47 158L62 188Q75 174 100 184Z',6),
      path(coral,'M66 147L79 177L64 184L54 153Z',4),
      ellipse(43,175,23,21,fur,5),
      stroke('M25 185L30 179M36 194L40 185',3),
      // Wind-swept ears and headband.
      at(169,109,1,9,[
        path(fur,'M-45-34Q-153-15-150-65Q-143-107-44-49M-23-51C-131-113-37-144 1-58',6),
        path('#ffada4','M-58-44Q-125-42-132-65Q-126-81-58-44M-22-65Q-69-92-52-100Q-40-108-10-63Z'),
        path(coral,'M-68-18Q-128 3-156-22L-150-2L-166 9Q-137 28-71-3ZM-70-17Q-104 7-139 31L-116 30L-118 42Q-79 27-70-17Z',4),
        path(fur,'M-81-14Q-65-69 4-69Q7-76 18-72Q21-81 33-67Q68-60 82-13L86 4Q103 16 88 37Q74 68 8 68Q-60 69-80 37Q-95 31-92 13L-85 13Z',6),
        path('white','M-63 10Q-64-56 2-64L23-60Q71-59 79-7L84 7Q98 18 79 37Q39 65-7 56Q-64 56-63 10'),
        path('#f43b38','M-87-19Q-36-50 78-46Q88-32 85-18Q-14-22-86 9Q-95 3-87-19Z',5),
        path('#ffbd43','M-85-11Q-20-41 81-37L82-31Q-11-34-86-4Z'),
        ellipse(40,-32,17,17,aqua,4),path(cream,'M46-47L29-30H39L34-18L51-35H41Z'),
        eye(51,4,.91,'#329ed2'),eye(-15,12,.97,'#329ed2'),
        stroke('M-27-11L-11-9M44-15L53-17',4),
        cheek(-31,33), cheek(68,22),
        path('#ff7475','M14 14Q20 9 28 12L23 19Q20 23 14 14',2.5),
        at(23,34,1,-7,smile(0,0,1.15)+path('white','M-7-6L5-6L4 2L-5 2Z',2)),
        stroke('M-56 27L-71 23M-56 35L-69 36',3.4,'#8779a3')
      ].join('')),
      star(266,69,9),star(82,258,8)
    ].join('');
  }

  function bell(paint) {
    const gold=paint('gold');
    return [
      stroke('M103 217L84 258M187 216L206 256',17),
      ...[0,1].map(i=>`<g transform="${i?'translate(300 0) scale(-1 1)':''}">`+
        path('#e82c4f','M94 250Q70 246 56 255Q39 265 46 278Q74 286 106 274L104 259Z',5.5)
        +stroke('M52 274Q73 279 98 270',5,'#ffb63a')+stroke('M60 261L70 257',4,'#ffb3a1')
        +stroke('M76 167Q44 183 28 142',13)
        +path(cream,'M23 158Q2 148 6 128Q11 121 18 125Q18 105 30 112Q39 108 42 119Q58 124 42 150Q37 159 23 158',5)
        +stroke('M18 125L20 134M30 112V123M42 119L38 127',2.8)
        +path('#f24a4c','M23 154L45 143L52 155L27 166Z',4)+'</g>'),
      at(150,144,1,-7,[
        ellipse(0,-96,35,37,gold,6),
        ellipse(0,-96,19,21,'#68404c',4),
        stroke('M-26-105Q-24-120-8-122',5,'#fff4a1'),
        path(gold,'M-114 57Q-92 42-86-12Q-82-82 0-83Q82-82 86-12Q93 44 114 57Z',6),
        path('#fff69d','M-89 40Q-81 21-78-14Q-74-50-45-63L-30-67Q-53-54-56-12L-63 40Z'),
        path('#e57024','M44-68Q78-45 80-9Q83 32 98 47L58 49Q59-12 44-68'),
        path('#ffc946','M66-45Q83-26 83 0Q86 25 94 39L83 42Q70 19 74-9Q73-27 66-45'),
        stroke('M-68-26Q-61-44-49-50',6,'white'),
        stroke('M-46-29Q-38-34-30-31M30-31Q40-34 47-28',4),
        eye(-37,-7,1.02),eye(37,-7,1.02),cheek(-55,11),cheek(55,11),smile(0,9,1.12),
        path('#d67725','M-97 36Q-5 58 96 36L100 44Q-11 68-100 45Z'),
        path(gold,'M-109 43Q0 63 109 43Q130 59 118 80Q16 107-117 82Q-131 61-109 43Z',6),
        path('#703742','M-116 80Q-2 101 116 78Q73 112-14 110Q-100 107-116 80Z',4),
        ellipse(0,105,23,22,gold,5),ellipse(-7,100,6,5,cream),
        stroke('M-108 53L-81 57M84 58L107 52',5,'white'),
        ...[0,1].map(i=>`<g transform="scale(${i?-1:1} 1)">`+
          path('#d62747','M-12 70L-33 106L-39 93L-54 98L-37 65Z',4)+
          path('#ff4c55','M-8 55Q-67 14-58 68Q-58 98-9 77Z',5)+
          stroke('M-47 49L-37 53',5,'#ffa998')+stroke('M-12 66L-35 64L-15 72',4,'#bc2252')+'</g>'),
        badge(0,66,1.17,4),star(67,-45,10),star(-90,60,8)
      ].join('')),
      stroke('M51 47Q37 56 32 80M33 36Q21 46 18 59M239 29Q257 37 265 60M260 17L277 34',6,ink),
      stroke('M51 47Q37 56 32 80M239 29Q257 37 265 60',3,'#ffe26d')
    ].join('');
  }

  function barrel(paint) {
    const gold = paint('gold');
    const steel = paint('steel');
    return [
      // Little wooden boots & legs
      stroke('M108 228L96 266M192 228L204 266', 16),
      path('#78350f', 'M72 260Q94 252 114 266Q114 282 78 282Q62 280 72 260Z', 5.5),
      path('#78350f', 'M228 260Q206 252 186 266Q186 282 222 282Q238 280 228 260Z', 5.5),
      // Cheerful waving arms & cream gloves
      stroke('M72 162Q40 168 32 132', 13),
      stroke('M228 162Q260 168 268 132', 13),
      ellipse(32, 126, 20, 19, cream, 5),
      ellipse(268, 126, 20, 19, cream, 5),
      // Tilted jaunty oak barrel torso
      at(150, 154, 1, -5, [
        // Cork beret / stopper cap on top
        path('#d97706', 'M-30-98H30L24-72H-24Z', 5.5),
        path('#fde68a', 'M-22-94H8L5-76H-18Z'),
        // Oak cask body
        path('#9a4e24', 'M-74-74Q0-90 74-74Q104 0 74 74Q0 92-74 74Q-104 0-74-74Z', 6),
        path('#c47439', 'M-58-68Q-20-78 16-74Q4 0 12 76Q-32 78-58 68Q-82 0-58-68Z'),
        // Wooden stave lines
        stroke('M-40-78Q-58 0-40 78M40-78Q58 0 40 78', 4, '#5a2810'),
        // Top & bottom iron hoops with brass glint
        path(steel, 'M-82-40Q0-26 82-40L86-22Q0-8-86-22Z', 5),
        path(steel, 'M-86 24Q0 38 86 24L82 42Q0 56-82 42Z', 5),
        ellipse(-54, -30, 5, 5, gold, 2.5),
        ellipse(0, -24, 5, 5, gold, 2.5),
        ellipse(54, -30, 5, 5, gold, 2.5),
        ellipse(-54, 34, 5, 5, gold, 2.5),
        ellipse(0, 40, 5, 5, gold, 2.5),
        ellipse(54, 34, 5, 5, gold, 2.5),
        // Expressive face right in center oak band
        eye(-28, -2, 1.02, '#9a3412'),
        eye(28, -2, 1.02, '#9a3412'),
        cheek(-48, 13),
        cheek(48, 13),
        smile(0, 12, 1.15),
        // Little crimson wine drop charm hanging on brim
        path('#e11d48', 'M68-54C78-40 78-28 68-24C58-28 58-40 68-54Z', 3.5),
        ellipse(65, -36, 3, 4.5, '#fecdd3'),
        // Gold "6" badge on lower hoop
        ellipse(0, 62, 24, 24, gold, 5),
        path(ink, 'M8 50Q-8 48-10 62Q-11 74 1 74Q12 74 11 64Q10 56 0 57Q-5 57-7 61', 4.5),
        star(-74, -56, 10),
        star(82, 54, 9)
      ].join(''))
    ].join('');
  }

  function lanternKeeper(paint) {
    const gold = paint('gold');
    const steel = paint('steel');
    return [
      // Dark cloak silhouette & little boots
      path('#2a233d', 'M86 176Q148 158 214 176L234 256Q150 278 68 256Z', 6),
      path('#483663', 'M102 184Q150 172 198 184L210 248Q150 262 92 248Z'),
      // Burgundy scholar scarf with gold wax pin
      path('#8f2334', 'M98 170Q150 192 202 170L192 198Q150 218 108 198Z', 5),
      path('#b83446', 'M140 198L162 198L168 242L150 230L134 242Z', 4),
      ellipse(150, 190, 14, 14, '#b82837', 3.5),
      star(150, 190, 7, '#f7dd94'),
      // Warm brass lantern held on the right
      at(236, 178, 1, 8, [
        stroke('M-18-48Q0-70 18-48', 5, gold),
        path(gold, 'M-24-44H24L20-34H-20Z', 4),
        path('#fff0a6', 'M-20-34H20L16 14H-16Z', 4),
        path('#ff9d3b', 'M0-22Q11-8 0 6Q-11-8 0-22Z'),
        path(gold, 'M-24 14H24L20 26H-20Z', 4),
        stroke('M0-34V14', 3, '#54351c')
      ].join('')),
      // Little scroll tucked on the left
      at(66, 206, 1, -18, [
        path(cream, 'M-18-32H18V32H-18Z', 4.5),
        ellipse(0, -32, 20, 7, '#e6cf9c', 3.5),
        ellipse(0, 32, 20, 7, '#e6cf9c', 3.5),
        ellipse(4, 2, 10, 10, '#a82231', 2.5)
      ].join('')),
      // Expressive nocturnal owl-detective head & Victorian peaked hat
      at(150, 114, 1, -4, [
        ellipse(0, 8, 72, 62, '#efe3c6', 6),
        path('#c8b693', 'M-64 8Q-64-48 0-54Q64-48 64 8Q36-18 0-8Q-36-18-64 8Z'),
        // Round brass spectacles
        ellipse(-28, 6, 22, 22, '#fff9e6', 4.5, gold),
        ellipse(28, 6, 22, 22, '#fff9e6', 4.5, gold),
        stroke('M-6 6H6', 4.5, gold),
        eye(-28, 6, 0.88, '#c97e2c'),
        eye(28, 6, 0.88, '#c97e2c'),
        cheek(-48, 25),
        cheek(48, 25),
        path('#d98829', 'M-9 18L0 32L9 18Z', 3.5),
        // Detective deerstalker / midnight scholar hat
        path('#362b4d', 'M-76-36Q0-58 76-36Q60-16 0-20Q-60-16-76-36Z', 5),
        path('#493b66', 'M-56-38Q-46-96 0-98Q46-96 56-38Z', 5.5),
        path(gold, 'M-57-46Q0-36 57-46L54-34Q0-24-54-34Z', 3.5),
        ellipse(0, -38, 12, 12, steel, 3)
      ].join('')),
      star(72, 74, 10),
      star(244, 72, 11)
    ].join('');
  }

  function tavernHost(paint) {
    const gold = paint('gold');
    const steel = paint('steel');
    return [
      // Tavern keeper vest & apron
      path('#78222a', 'M92 178Q150 162 208 178L222 260Q150 278 78 260Z', 6),
      path(cream, 'M116 184H184L192 262Q150 272 108 262Z', 4.5),
      path('#b82834', 'M126 178L150 194L174 178L150 206Z', 4),
      ellipse(150, 193, 9, 9, gold, 3),
      // Foaming ale mug held on left
      at(64, 194, 1, -12, [
        path('#b06c36', 'M-22-26H22V34H-22Z', 5),
        path(gold, 'M-22-8H22V2H-22ZM-22 14H22V24H-22Z', 3),
        stroke('M22-14Q38-14 38 6Q38 22 22 22', 6, '#7a4520'),
        path('#fff9e6', 'M-26-26Q-24-44-6-38Q4-50 18-38Q30-40 26-26Z', 4)
      ].join('')),
      // Stacked golden virtual chips on right
      at(236, 206, 1, 10, [
        ellipse(0, 26, 28, 13, '#b8761f', 4.5),
        ellipse(0, 14, 28, 13, gold, 4.5),
        ellipse(0, 2, 28, 13, '#b8761f', 4.5),
        ellipse(0, -8, 28, 13, gold, 4.5),
        ellipse(0, -8, 16, 7, '#fff3c4', 2.5)
      ].join('')),
      // Cheerful fox/badger barkeep head with tavern cap & mustache
      at(150, 114, 1, -3, [
        path('#d97828', 'M-66-36L-58-82L-24-52Z', 5.5),
        path('#d97828', 'M66-36L58-82L24-52Z', 5.5),
        path('#ffe3c4', 'M-58-42L-53-68L-34-48ZM58-42L53-68L34-48Z'),
        ellipse(0, 10, 74, 60, '#e38736', 6),
        path(cream, 'M-66 16Q-36-2 0 12Q36-2 66 16Q52 64 0 66Q-52 64-66 16Z'),
        eye(-28, 2, 0.96, '#5c3118'),
        eye(28, 2, 0.96, '#5c3118'),
        cheek(-48, 22),
        cheek(48, 22),
        path('#4d2616', 'M-9 18Q0 12 9 18Q0 28-9 18Z', 2.5),
        // Handlebar mustache
        path('#5c341a', 'M-34 32Q-18 22 0 30Q18 22 34 32Q20 44 0 35Q-20 44-34 32Z', 3.5),
        // Jaunty flat tavern cap with brass badge
        path('#2d3a4b', 'M-76-30Q0-54 76-30Q58-12 0-16Q-58-12-76-30Z', 5),
        path('#3d4e63', 'M-58-32Q-44-86 0-88Q44-86 58-32Z', 5.5),
        ellipse(0, -40, 14, 14, gold, 3.5),
        ellipse(0, -40, 6, 6, steel, 2)
      ].join('')),
      star(78, 72, 10),
      star(238, 78, 11)
    ].join('');
  }

  function strategist(paint) {
    const gold = paint('gold');
    return [
      // Flowing celadon-ink scholar robe & sleeves
      path('#2b5954', 'M84 188C68 206 54 240 62 272H238C246 240 232 206 216 188Z', 6),
      path('#efe5cf', 'M106 182L150 250L194 182Z', 4.5),
      path('#b52828', 'M122 184L150 230L178 184L168 180L150 212L132 180Z'),
      // Scroll ribbon sash with antique gold buckle
      path('#8c2626', 'M92 222Q150 238 208 222V242Q150 256 92 242Z', 4.5),
      path(gold, 'M136 222H164V246H136Z', 4),
      // White feather fan held in right hand
      at(224, 198, 1, 18, [
        path('#fbf6ea', 'M-22 10C-18-32 22-46 38-18C44 8 18 32-12 22Z', 5),
        stroke('M-16 12L30-16M-8 16L34-4M4 18L30 8', 3, '#8c7e6a'),
        stroke('M-18 14L-38 42', 7, '#6b4728')
      ].join('')),
      // Bamboo scroll held on left
      at(78, 212, 1, -18, [
        path('#eddcb6', 'M-18-24H18V24H-18Z', 4.5),
        path('#7a4d28', 'M-24-28H24V-20H-24ZM-24 20H24V28H-24Z', 3),
        stroke('M-8-10H8M-8 0H8M-8 10H4', 3, '#5c4632')
      ].join('')),
      // Cute Guofeng tactician head & scholar guan cap
      at(150, 114, 1, -2, [
        ellipse(0, 10, 68, 58, '#fbe7cc', 5.5),
        path('#25201e', 'M-64-12C-62-56-30-72 0-72C30-72 62-56 64-12C44-24-44-24-64-12Z', 5),
        path('#2c3e45', 'M-42-50L-34-94H34L42-50Z', 5),
        path(gold, 'M-38-68H38V-56H-38Z', 3.5),
        ellipse(0, -62, 10, 10, '#b52828', 2.5),
        eye(-26, 8, 0.94, '#362c28'),
        eye(26, 8, 0.94, '#362c28'),
        cheek(-45, 26),
        cheek(45, 26),
        smile(0, 30, 0.85)
      ].join('')),
      star(76, 70, 10, '#fff2c2'),
      star(232, 74, 11, '#fff2c2')
    ].join('');
  }

  function mystery(paint) {
    return [
      path('#251d45','M44 215Q8 167 44 122L37 57L96 76Q161 28 206 81L264 62L253 129Q275 186 237 222Q214 262 136 246Q77 269 44 215Z',5,'#aa9eda'),
      stroke('M106 123C97 68 196 72 192 120C192 148 150 145 150 174',22,'#fed56c'),
      ellipse(150,207,13,13,'#fed56c'),
      at(219,214,.92,12,
        stroke('M-25 0V-23A25 25 0 0 1 25-23V0',23)+stroke('M-25 0V-23A25 25 0 0 1 25-23V0',13,'#d9eef3')
        +path(paint('gold'),'M-36-7H36Q45-7 45 4V48Q45 57 36 57H-36Q-45 57-45 48V4Q-45-7-36-7Z',5)
        +ellipse(0,18,10,10,ink)+path(ink,'M-5 16H5L10 44H-10Z')+star(35,-5,12))
    ].join('');
  }


  function scenery(id, body, gradient) {
    const palettes = {
      bomb_cat: ['#ec395c','#ff8f37','#ffd46c'],
      avalon: ['#161650','#4739a1','#74d6ff'],
      freak_games: ['#118edd','#66f7ef','#e5ff9e'],
      banquet_bell: ['#672246','#c93b52','#ffb442'],
      sixth_barrel: ['#311514','#7d331d','#e8a349'],
      midnight_testimony: ['#121622','#2a2339','#783948'],
      all_in_tavern: ['#24130c','#592718','#c97c2e'],
      three_kingdoms: ['#f4ead3','#e5d5b5','#cbb68d'],
      locked: ['#2b205b','#594ca3','#9580cd']
    };
    const sky = gradient('sky', palettes[id], 'y');
    const halo = gradient('halo', ['#ffffce','#ffe86b','#ffaf26'], 'y');
    const pile = [path(sky,'M0 0H600V390H0Z')];
    const sparkle = (i, color='#ffffcb') => star((i*233+17)%600, (i*131+48)%380, 2+i*11%9, color, i*45);
    const rays = (color, alpha, n) => `<g opacity="${alpha}">`+
      repeat(n,i=>at(300,212,1,i*360/n,path(color,'M0 0L-35-440H46Z')))+'</g>';
    const cloud = (x,y,s,color) => at(x,y,s,0,
      path(color,'M-120 0Q-111-18-82-18Q-76-46-41-37C-33-98 56-82 55-46Q92-52 92-20Q119-21 140 0Z'));
    const pennants = (x,y,angle,colors) => at(x,y,1,angle,
      stroke('M-20-20Q150 59 330-21',5,'#59315b')+
      repeat(8, i=>at(12+i*40,18-(i-3.5)**2*2.3,.9,(3.5-i)*6,
        path(colors[i%colors.length],'M-19 0H19L3 46Z',2,'#702c5d')+stroke('M-13 6H13',3,cream))));
    if (id==='bomb_cat') {
      pile.push(rays('#ffef91',.36,18),
        cloud(10,351,1.55,'#f65942'),cloud(591,340,1.65,'#f65942'),
        cloud(26,315,1.32,'#fff0a0'),cloud(606,312,1.48,'#fff0a0'),
        path('#f56032','M0 230L93 258L40 132L165 175L143 68L235 134L261 5L353 145L462 34L428 180L569 101L485 258L600 225V390H0Z'),
        path('#fff391','M0 272L121 293L78 183L196 214L158 113L249 163L265 53L333 161L432 90L398 217L534 147L447 286L600 258V390H0Z'),
        cloud(10,402,1.85,'#fff8e3'),cloud(593,395,1.67,'#fff8e3'),
        ...[[68,116,.65,-38],[503,242,.95,23],[108,306,.98,-22]].map(([x,y,s,a])=>at(x,y,s,a,
          stroke('M0-39Q-15-69 15-74',8)+stroke('M0-39Q-15-69 15-74',3,cream)+
          path('#665181','M-12-31V-52H12V-31Z',4)+ellipse(0,0,42,41,'#322345',5)+
          stroke('M-27-16L-16-26',8,'#be9dca')+badge(9,7,1,-7)+star(18,-75,21,'#fff38b',5))),
        star(117,72,21),star(529,98,23),star(450,327,16),repeat(15,i=>sparkle(i)));
    } else if (id==='avalon') {
      const tower = (x,y,s,flag) => at(x,y,s,0,
        path('#3a357b','M-37 0H37V264H-37Z',4)+path('#625eb2','M-32 0H0V254H-32Z')+
        path('#8d89d4','M-48-8H48L36 16H-36Z',3)+
        path('#201c57','M-53-9Q-13-48 0-105Q14-50 53-9Z',4)+path('#4371c7','M-43-14L-4-81L-14-14Z')+
        stroke('M0-108V-149',4,'#f1c466')+path(flag,'M2-145Q34-152 54-130Q38-140 28-118L2-125Z')+
        repeat(3,i=>at(0,29+i*50,1,0,path(halo,'M-9 29V7Q0-10 9 7V29Z',3)+stroke('M0 4V27',2))));
      pile.push(repeat(33,i=>sparkle(i)),ellipse(429,120,99,98,'#fffecb'),
        ellipse(468,75,15,13,'#ffecad'),ellipse(489,95,7,8,'#ffecad'),
        cloud(553,171,1.14,'#b5b7f0'),cloud(29,213,1.21,'#bcbaef'),
        tower(40,166,.7,'#f35c78'),tower(540,196,.86,'#f35c78'),
        tower(114,185,1.13,'#f45469'),tower(463,230,.73,'#f35c78'),
        path('#312b73','M0 240H600V390H0Z'),
        repeat(17,i=>at(i*37,240,1,0,path('#615eb0','M0 0V-23H21V0H37V14H0Z')+
          path('#ffd058','M4 66V38L10 30L16 38V66Z'))),
        path('#30214e','M0 307Q303 336 600 305V390H0Z'),
        pennants(-62,46,6,['#e74e6f','#fbb44a','#52a3f0']),
        ...[[45,310],[555,310]].map(([x,y])=>at(x,y,1,0,path('#da8532','M-9 80V8H9V80Z',4)
          +path('#ff583b','M-21 5Q-39-23-13-44L-12-31Q2-58 0-81Q19-60 18-37L26-48Q46-8 18 6Z')
          +path('#ffec59','M-14 0Q-17-18-6-31L-4-22L6-48Q24-10 10 0Z')+path(halo,'M-30 0H30L17 26H-17Z',4))),
        star(430,58,14),star(160,139,15),star(515,194,11));
    } else if (id==='freak_games') {
      pile.push(rays('#feffc3',.19,16),cloud(72,152,1.38,'white'),cloud(521,159,1.15,'white'),
        path('#2c679e','M0 114Q312 213 600 114V286H0Z'),
        repeat(42,i=>at(i*15,126+40*Math.sin(i/40*Math.PI),1,0,
          repeat(6,j=>ellipse((j%2)*7,j*14,6,6,['#ff733f','#ffe764','#68ddcf','#272666','#e7fff4'][(j*13+i*21)%5])))),
        path('#25417a','M0 200Q300 259 600 200V245Q300 299 0 245Z',3),
        repeat(15,i=>at(i*44,217+28*Math.sin(i/14*Math.PI),1,-12,path('#ffda57','M0-8H11L22 0L11 8H0L10 0Z'))),
        path('#86e444','M0 246Q300 292 600 246V390H0Z'),
        path('#fa534c','M0 316L600 275V390H0Z'),
        ...[305,340,382,443].map((y,i)=>stroke(`M0 ${y}L600 ${y-41-i*11}`,5,'#fff3d0')),
        at(464,282,1,-4,repeat(6,i=>at(i*19,i*19,1,0,repeat(2,j=>path((i+j)%2?'#463474':'white',`M${19*j} 0h19l19 19h-19Z`))))),
        pennants(-50,32,2,['#fa384a','#ffd54c','#2d8be4']),
        pennants(330,35,-2,['#ffd54c','#2d8be4','#fa384a']),
        repeat(25,i=>at((i*137+64)%600,(i*83+42)%285,.8,i*39,
          path(['#ffdc34','#fe4077','#3a49ca','#f2fffb'][i%4],'M-5-9L4-8L7 10L-3 7Z'))),
        stroke('M6 277L134 258M53 304L167 288M2 195L122 189',6,'#fffde0'));
    } else if (id==='banquet_bell') {
      pile.push(rays('#ffbf48',.15,19),
        ...[40,161,438,554].map(x=>at(x,102,1,0,
          path('#8d2447','M-48 200V-5Q-38-56 0-69Q46-40 48-5V200Z',5,'#531943')+
          path(halo,'M-37 180V0Q-35-39 0-53Q36-34 37 0V180Z')+
          stroke('M0-52V180M-38 0H38M-38 71H38M-35 0L37 71M37 0L-37 71',6,'#a63a40'))),
        ...[0,1].map(i=>`<g transform="${i?'translate(600 0) scale(-1 1)':''}">`+
          path('#be2048','M0 217L47 130Q136 102 211 0H0Z',5,'#8b183e')+
          path('#f23b52','M0 157Q114 97 158 0H112Q104 62 0 157')+
          stroke('M0 156Q113 125 211 0',9,'#ffc751')+'</g>'),
        path('#a11f46','M0 270Q300 221 600 270V390H0Z'),
        path('#e55256','M0 288Q300 244 600 288V390H0Z'),
        stroke('M0 314Q300 278 600 314',8,'#ffbd55'),
        ...[[68,206,-13,'#fe563c'],[489,175,17,'#54d7ff'],[122,302,15,'#ffc429'],[526,306,-14,'#b181eb']].map(([x,y,a,c],i)=>at(x,y,1,a,
          path(cream,'M-39-60H39Q48-60 48-51V51Q48 60 39 60H-39Q-48 60-48 51V-51Q-48-60-39-60Z',4)+
          path('none','M-40-51H40V51H-40Z',3,c)+
          ellipse(0,5,27,26,c,3)+path('#6fc44c','M3-22Q3-42 25-37Q23-21 3-22Z',3)+stroke('M1-19L-5-34',4)+
          (i===0?path('#ffee75','M-11 10Q-12 3 0-11Q14 4 10 12Q-1 22-11 10'):star(0,5,14,'white',i*33)))),
        repeat(25,i=>sparkle(i)));
    } else if (id==='sixth_barrel') {
      pile.push(
        rays('#f7c36a', .14, 16),
        // Vaulted cellar stone arches
        ...[95, 300, 505].map(x => at(x, 120, 1, 0,
          path('#4a221c', 'M-92 220V-15Q-86-82 0-92Q86-82 92-15V220Z', 6, '#28110e') +
          path('#24100d', 'M-72 220V-5Q-66-62 0-72Q66-62 72-5V220Z')
        )),
        // Wooden cellar barrel racks along both sides
        ...[76, 524].map(x => at(x, 225, 1, 0,
          path('#7a411e', 'M-64-56H64V-40H-64ZM-64 16H64V32H-64Z', 4, '#2d140a') +
          ellipse(-28, -72, 26, 20, '#9c5628', 4) +
          ellipse(28, -72, 26, 20, '#b86832', 4) +
          ellipse(-28, 0, 26, 20, '#85431c', 4) +
          ellipse(28, 0, 26, 20, '#9c2626', 4)
        )),
        // Stone cellar floor
        path('#361b17', 'M0 286Q300 264 600 286V390H0Z', 4, '#1e0d0a'),
        // Floating numbered wooden barrel cards
        ...[[96, 152, -14, '55', '#991b1b'], [504, 148, 15, '66', '#b45309'], [124, 302, 12, '11', '#7c2d12'], [484, 304, -12, '30', '#92400e']].map(([x, y, a, txt, c]) => at(x, y, 1, a,
          path(c, 'M-34-48Q0-54 34-48Q44 0 34 48Q0 54-34 48Q-44 0-34-48Z', 4.5) +
          path('#475569', 'M-36-24H36V-15H-36ZM-36 16H36V25H-36Z', 2.5) +
          `<text x="0" y="10" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="30" fill="#fef3c7" stroke="#28110e" stroke-width="3.5" paint-order="stroke">${txt}</text>`
        )),
        repeat(22, i => sparkle(i, '#ffe599'))
      );
    } else if (id==='midnight_testimony') {
      pile.push(
        rays('#f0c878', .14, 14),
        // Gothic mortuary pointed arch window & full moon
        ellipse(300, 122, 82, 82, '#f7ebbd'),
        ellipse(328, 92, 14, 12, '#e3d095'),
        ...[110, 490].map(x => at(x, 125, 1, 0,
          path('#232736', 'M-64 210V-10Q-58-68 0-88Q58-68 64-10V210Z', 5, '#11141c') +
          path('#363d54', 'M-44 190V0Q-40-44 0-60Q40-44 44 0V190Z')
        )),
        // Dark oak mortuary table foreground
        path('#2d1e15', 'M0 282Q300 264 600 282V390H0Z', 4, '#140c08'),
        // Floating parchment scene board cards with crimson wax seals
        ...[[94, 165, -12], [506, 158, 14], [118, 294, 10], [486, 296, -11]].map(([x, y, a]) => at(x, y, 1, a,
          path('#efe1c1', 'M-36-46H36V46H-36Z', 4, '#5e4326') +
          stroke('M-24-22H24M-24-6H20M-24 10H16', 3, '#6e5235') +
          ellipse(14, 22, 13, 13, '#9c1d2a', 3, '#4a0c12') +
          star(14, 22, 6, '#f2d085')
        )),
        repeat(20, i => sparkle(i, '#f7df99'))
      );
    } else if (id==='all_in_tavern') {
      pile.push(
        rays('#f7c663', .16, 16),
        // Warm cellar timber rafters & lantern wall
        ...[110, 300, 490].map(x => at(x, 128, 1, 0,
          path('#3d2214', 'M-76 210V-14Q-70-72 0-82Q70-72 76-14V210Z', 5, '#1f1008') +
          path('#24140d', 'M-56 196V-4Q-50-54 0-62Q50-54 56-4V196Z')
        )),
        // Green baize tavern table foreground with oak rim
        path('#5e371b', 'M0 264Q300 228 600 264V390H0Z', 5, '#261308'),
        path('#174d33', 'M0 282Q300 250 600 282V390H0Z', 4, '#b88635'),
        // Floating numbered tavern cards & virtual gold chips
        ...[[96, 152, -14, '10', '#a6262e'], [504, 150, 14, '21', '#232830'], [122, 304, 11, '7', '#a6262e'], [482, 302, -12, '4', '#232830']].map(([x, y, a, num, c]) => at(x, y, 1, a,
          path('#f5e8ca', 'M-34-48H34Q40-48 40-42V42Q40 48 34 48H-34Q-40 48-40 42V-42Q-40-48-34-48Z', 4, '#2b1b12') +
          `<text x="0" y="13" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="34" fill="${c}">${num}</text>`
        )),
        repeat(20, i => sparkle(i, '#ffe599'))
      );
    } else if (id==='three_kingdoms') {
      pile.push(
        // Ink-wash mountains, vermilion sun & war banners on Xuan rice paper
        ellipse(460, 96, 56, 56, '#c73a32'),
        path('#9e927d', 'M0 246Q110 132 230 208T470 162T600 218V390H0Z', 0),
        path('#6e6353', 'M0 286Q150 202 320 264T600 240V390H0Z', 0),
        path('#dfd0b0', 'M0 318Q300 286 600 318V390H0Z', 4, '#6b4f31'),
        // Left & right imperial banners
        ...[[76, 178, '#b52828', '主'], [524, 174, '#2f5c4e', '策']].map(([x, y, c, ch]) => at(x, y, 1, 0,
          stroke('M0-88V130', 6, '#4d331d') +
          path(c, 'M-36-74H36V44L0 72L-36 44Z', 4, '#241a14') +
          `<text x="0" y="10" text-anchor="middle" font-family="Noto Serif SC,serif" font-weight="900" font-size="38" fill="#fbf3dc">${ch}</text>`
        )),
        // Floating Xuan-paper cards & cinnabar seals
        ...[[142, 304, -12, '杀', '#b52828'], [456, 302, 12, '桃', '#2f8262']].map(([x, y, a, ch, c]) => at(x, y, 1, a,
          path('#fcf5e6', 'M-32-44H32V44H-32Z', 4, '#6b4f31') +
          `<text x="0" y="14" text-anchor="middle" font-family="Noto Serif SC,serif" font-weight="900" font-size="36" fill="${c}">${ch}</text>`
        ))
      );
    } else {
      pile.push(rays('#ebceff',.15,14),cloud(74,374,1.65,'#4a357a'),cloud(522,380,1.8,'#4a357a'),
        repeat(39,i=>sparkle(i,'#c4dbff')));
    }
    pile.push(ellipse(300,354,133,16,'#21113059'),
      at(112,2,1.26,0,body),star(116,208,12),star(476,108,9));
    return pile.join('');
  }

  const figures = { bomb_cat: kitten, avalon: knight, freak_games: rabbit, banquet_bell: bell, sixth_barrel: barrel, midnight_testimony: lanternKeeper, all_in_tavern: tavernHost, three_kingdoms: strategist, locked: mystery };
  function art(id, prefix, full) {
    if (!Object.hasOwn(figures, id)) id = 'locked';
    const key = 'party_' + String(prefix).replace(/[^\w-]/g, '_') + '_';
    const defs = [];
    function gradient(name, colors, axis='x') {
      const [tag, attr] = axis === 'radial' ? ['radialGradient', 'cx="35%" cy="28%" r="75%"']
        : ['linearGradient', axis==='y' ? 'x2="0" y2="1"' : 'x2="1" y2="0"'];
      defs.push(`<${tag} id="${key}${name}" ${attr}>`
        + colors.map((color, i) => `<stop offset="${i/(colors.length-1)}" stop-color="${color}"/>`).join('')
        + `</${tag}>`);
      return `url(#${key}${name})`;
    }
    const paints = {
      steel: gradient('steel',['#70aacb','#efffff','#bfd9ef','#7387b5','#bfe0ff']),
      gold: gradient('gold',['#dd6924','#ffbc29','#ffe964','#ffcb22','#f48113','#fff287']),
      fur: gradient('fur',['#fff','#fffef8','#d4c8ed'],'radial'),
      bomb: gradient('bomb',['#676f9c','#303154','#12132e'],'radial')
    };
    const figure = figures[id](name => paints[name]);
    const body = id === 'freak_games' ? at(10,21,.934,0,figure)
      : id === 'avalon' ? at(5,11,.968,0,figure) : figure;
    const drawing = full ? scenery(id, body, gradient) : body;
    return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" viewBox="0 0 ${full ? '600 390' : '300 300'}" fill="none" stroke-linecap="round" stroke-linejoin="round"><defs>${defs.join('')}</defs>${drawing}</svg>`;
  }
  window.PartyArt = {
    mascot: (id, prefix) => art(id, prefix, false),
    scene: (id, prefix) => art(id, prefix, true)
  };
})();
