// src/pictures.mjs — pozele animate incluse în card (`picture: ccu:nume`), fără casetă, în trei stiluri din aceeași geometrie:
// 'duo' (duoton, implicit), 'line' (linie), 'graphite' (grafit). Culorile vin din temă. Animațiile sunt în theme.js și rulează doar pe `.ccu-ico.pic[data-run]`.
import { t } from './i18n.mjs';

export const PICTURE_STYLES = ['duo', 'line', 'graphite'];

const TOKEN = { blue: 'var(--ccu-c-blue, #60a5fa)', amber: 'var(--ccu-c-yellow, #e3b341)', green: 'var(--ccu-c-green, #3fbf8a)', coral: 'var(--ccu-c-red, #f4694b)' };
const TEXT = 'var(--ccu-text, #e2e8f0)', MIX = (p) => `color-mix(in srgb, ${TEXT} ${p}%, var(--ccu-surface, #172236))`;

function painter(style, n) {
  return (role, width) => {
    const [k, c] = role.split(':'), acc = TOKEN[c];
    const stroke = (col, w) => `style="fill:none;stroke:${col};stroke-width:${w};stroke-linecap:round;stroke-linejoin:round"`;
    const fill = (col, extra = '') => `style="fill:${col};stroke:none${extra}"`;
    if (style === 'line') {
      if (k === 'a') return fill(acc);
      if (k === 'al') return stroke(acc, width || 5.5);
      return stroke(TEXT, width || (k === 'gs' ? 4.5 : 5.5));
    }
    if (style === 'duo') {
      if (k === 'm') return fill(TEXT);
      if (k === 's') return fill(MIX(45));
      if (k === 'h') return fill(MIX(34));
      if (k === 'g') return stroke(TEXT, width || 7);
      if (k === 'gs') return stroke(MIX(55), width || 5);
      return k === 'a' ? fill(acc) : stroke(acc, width || 6);
    }
    // graphite
    if (k === 'm') return `style="fill:url(#${n}m);stroke:#c9d3e2;stroke-opacity:.55;stroke-width:1.2"`;
    if (k === 's') return `style="fill:url(#${n}s);stroke:#9aa6b8;stroke-opacity:.35;stroke-width:1"`;
    if (k === 'h') return `style="fill:url(#${n}h);stroke:#aab5c6;stroke-opacity:.7;stroke-width:1.6"`;
    if (k === 'g') return stroke('#aab5c6', width || 6.5);
    if (k === 'gs') return stroke('#6c788d', width || 4.5);
    return k === 'a' ? fill(acc, ';filter:none') : stroke(acc, width || 5.5);
  };
}

const rr = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0z`;
const drop = (x, y, s) => `M${x} ${y - 8 * s}c${3 * s} ${4.5 * s} ${6 * s} ${7.5 * s} ${6 * s} ${10.5 * s}a${6 * s} ${6 * s} 0 0 1 -${12 * s} 0c0 -${3 * s} ${3 * s} -${6 * s} ${6 * s} -${10.5 * s}z`;
const at = (x, y, d) => `style="transform-origin:${x}px ${y}px${d !== undefined ? `;animation-delay:${d}s` : ''}"`;
const lag = (d) => `style="animation-delay:${d}s"`;

// fiecare poză: (P, o) → conținut; P(rol, grosime) = atributul de culoare, o.line / o.n
const ART = {
  grid: (P) => `<path d="M30 83L44 21Q50 11 56 21L70 83M16 36H84M16 36L40 24H60L84 36" ${P('g')}/><path d="M39 47L64 64M61 47L36 64M36 64L68 81M64 64L32 81" ${P('gs')}/>
    ${[[11, 0], [75, .8]].map(([x, d]) => `<g class="m-blink" ${lag(d)}><path d="${rr(x, 41, 14, 6, 3)}" ${P('a:blue')}/><path d="${rr(x, 50, 14, 6, 3)}" ${P('a:blue')}/></g>`).join('')}<path d="${rr(21, 83, 18, 6, 3)}" ${P('m')}/><path d="${rr(61, 83, 18, 6, 3)}" ${P('m')}/>`,
  solar: (P, o) => `<g class="m-turn" ${at(75, 22)}>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M75 5v4" transform="rotate(${a} 75 22)" ${P('al:amber', 4.5)}/>`).join('')}</g><path class="m-pulse" ${at(75, 22)} d="${circ(75, 22, 8)}" ${P(o.line ? 'al:amber' : 'a:amber')}/>
    <path d="M24 43H70Q74 43 75 47L84 73Q85 78 80 78H15Q10 78 11 73L19 47Q20 43 24 43Z" ${P('m')}/>
    ${o.line ? `<path d="M39 43L36 78M57 43L60 78M15 60H80" ${P('gs')}/>` : `<g ${P('h')}><path d="M24.5 48H37L35.5 58H21.5ZM41 48H53.5L54 58H39.5ZM57.5 48H70L73 58H58ZM20.5 62H35L33 73H17ZM39 62H54.5L55 73H38ZM58.5 62H74L77.5 73H59.5Z"/></g>`}
    <path d="${rr(43, 79, 9, 8, 1)}" ${P('s')}/><path d="${rr(30, 86, 35, 5, 2.5)}" ${P('m')}/>`,
  battery: (P) => `<path d="${rr(40, 8, 20, 9, 3)}" ${P('s')}/><path d="${rr(27, 17, 46, 73, 10)}" ${P('m')}/>${[[68, 0], [49.5, .5], [31, 1]].map(([y, d]) => `<path class="m-cell" ${lag(d)} d="${rr(36, y, 28, 13, 3.5)}" ${P('a:green')}/>`).join('')}`,
  home: (P) => `<path d="M24 50L50 27L76 50V83Q76 88 71 88H29Q24 88 24 83Z" ${P('m')}/>${[[37, 57], [52.5, 57], [37, 71], [52.5, 71]].map(([x, y], i) => `<path class="m-flicker" ${lag(i * .4)} d="${rr(x, y, 10.5, 10, 2)}" ${P('a:amber')}/>`).join('')}<path d="M12 46L50 13L88 46" ${P('al:blue', 8)}/>`,
  car: (P) => `<path d="${rr(21, 75, 13, 12, 4)}" ${P('s')}/><path d="${rr(66, 75, 13, 12, 4)}" ${P('s')}/><path d="${rr(8, 39, 11, 8, 4)}" ${P('m')}/><path d="${rr(81, 39, 11, 8, 4)}" ${P('m')}/>
    <path d="M31 26Q34 19 42 19H58Q66 19 69 26L78 46Q87 49 87 58V70Q87 76 81 76H19Q13 76 13 70V58Q13 49 22 46Z" ${P('m')}/><path d="M36 27Q37 25 40 25H60Q63 25 64 27L72 45H28Z" ${P('h')}/>
    <g class="m-blink"><path d="M21 56Q31 54 36 61Q25 65 21 56Z" ${P('a:green')}/><path d="M79 56Q69 54 64 61Q75 65 79 56Z" ${P('a:green')}/></g><path d="M40 68H60" ${P('gs')}/>`,
  'ev-charger': (P) => `<path d="${rr(13, 11, 43, 66, 10)}" ${P('m')}/><path class="m-pulse" ${at(34.5, 34)} d="M39 20L25 37h8l-3 12 14-18h-8z" ${P('a:blue')}/><path d="${rr(26, 55, 17, 13, 3)}" ${P('h')}/>
    <path d="M34.500 68V78Q34.500 89 48 89H62Q75 89 75 76V52" ${P('al:blue', 6)}/><path class="m-flow" d="M34.500 68V78Q34.500 89 48 89H62Q75 89 75 76V52" style="fill:none;stroke:#fff;stroke-opacity:.8;stroke-width:2.2;stroke-linecap:round;stroke-dasharray:3 12"/>
    <path d="M66 29Q66 23 73 24L82 28Q87 31 87 36V47Q87 52 82 52H71Q66 52 66 47Z" ${P('m')}/>`,
  pool: (P, o) => `<path d="${rr(8, 45, 84, 43, 21)}" ${P('m')}/>${o.line ? '' : `<path d="${rr(16, 52, 68, 29, 14)}" ${P('a:blue')}/>`}<clipPath id="${o.n}c"><path d="${rr(17, 53, 66, 27, 13)}"/></clipPath>
    <g clip-path="url(#${o.n}c)">${[[63, ''], [73, ' back']].map(([y, b]) => `<path class="m-wave${b}" d="M-20 ${y}q6-5 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0" ${o.line ? P('al:blue', 4.5) : 'style="fill:none;stroke:#e8f4ff;stroke-width:3.6;stroke-linecap:round"'}/>`).join('')}</g>
    <path d="M55 60V24Q55 15 65 16M72 60V24Q72 15 82 16M55 36H72M55 47H72" ${P('g', 5)}/>`,
  'heat-pump': (P) => `<path d="${rr(17, 77, 12, 9, 3)}" ${P('s')}/><path d="${rr(71, 77, 12, 9, 3)}" ${P('s')}/><path d="${rr(7, 22, 86, 56, 10)}" ${P('m')}/><path d="${circ(39, 50, 21)}" ${P('h')}/>
    <g class="m-spin" ${at(39, 50)}>${[0, 90, 180, 270].map((a) => `<path d="M38 48C31 46 27 39 31 35S44 33 44 40Q44 45 40 48Z" transform="rotate(${a} 39 50)" ${P('a:coral')}/>`).join('')}</g><path d="${circ(39, 50, 5)}" ${P('m')}/>${[36, 48, 60].map((y) => `<path d="${rr(69, y, 15, 5, 2.5)}" ${P('s')}/>`).join('')}`,
  boiler: (P, o) => `<path d="${rr(33, 83, 9, 8, 3)}" ${P('s')}/><path d="${rr(58, 83, 9, 8, 3)}" ${P('s')}/><path d="M25 23Q25 10 50 10T75 23V76Q75 84 67 84H33Q25 84 25 76Z" ${P('m')}/><path class="m-pulse" ${at(50, 33)} d="${drop(50, 32, 1.1)}" ${P('a:blue')}/>
    <g class="m-flame" ${at(50, 75)}><path d="M52 46C53 55 64 58 64 66A14 11 0 0 1 36 66C36 61 39 58 42 55Q43 58 46 59C46 54 48 50 52 46Z" ${P('a:coral')}/><path d="M50 60C53 65 57 66 57 70A7 5.500 0 0 1 43 70C43 66 48 64 50 60Z" ${P('a:amber')}/></g>`,
  washer: (P, o) => `<path d="${rr(17, 9, 66, 82, 10)}" ${P('m')}/><path d="M17 30H83" ${P('gs', 3)}/><path class="m-blink" d="${rr(25, 16, 19, 7.500, 3.700)}" ${P('a:blue')}/><path d="${circ(63, 20, 3.600)}" ${P('s')}/><path d="${circ(74, 20, 3.600)}" ${P('s')}/>
    <path d="${circ(50, 60, 22)}" ${P('h')}/><clipPath id="${o.n}c"><path d="${circ(50, 60, o.line ? 20 : 21)}"/></clipPath><g clip-path="url(#${o.n}c)"><g class="m-rock" ${at(50, 60)}>${o.line ? `<path class="m-wave" d="M-6 61q8-7 16 0t16 0 16 0 16 0 16 0 16 0 16 0" ${P('al:blue')}/>` : `<path class="m-wave" d="M-6 60q8-7 16 0t16 0 16 0 16 0 16 0 16 0 16 0v30H-6z" ${P('a:blue')}/>`}</g></g>`,
  dryer: (P) => `<path d="${rr(17, 9, 66, 82, 10)}" ${P('m')}/><path d="M17 30H83" ${P('gs', 3)}/><path class="m-blink" d="${rr(25, 16, 19, 7.500, 3.700)}" ${P('a:amber')}/><path d="${circ(63, 20, 3.600)}" ${P('s')}/><path d="${circ(74, 20, 3.600)}" ${P('s')}/>
    <path d="${circ(50, 60, 22)}" ${P('h')}/>${[[39, 0], [50, .35], [61, .7]].map(([x, d]) => `<path class="m-heat" ${lag(d)} d="M${x} 71q-5-5.500 0-11t0-11" ${P('al:amber', 5)}/>`).join('')}`,
  dishwasher: (P, o) => `<path d="${rr(14, 9, 72, 82, 9)}" ${P('m')}/><path class="m-blink" d="${rr(22, 16, 19, 7.500, 3.700)}" ${P('a:green')}/><path d="${circ(64, 20, 3.600)}" ${P('s')}/><path d="${circ(75, 20, 3.600)}" ${P('s')}/>
    <path d="${rr(22, 31, 56, 52, 6)}" ${P('h')}/><path d="${circ(50, 57, 14)}" ${P('m')}/>${o.line ? '' : `<path d="${circ(50, 57, 7.500)}" ${P('s')}/>`}${[[30, 39, 0], [70, 40, .5], [31, 73, 1], [69, 74, .25]].map(([x, y, d]) => `<g class="m-spray" ${at(x, y, d)}><path d="${drop(x, y, .72)}" ${P('a:blue')}/></g>`).join('')}`,
  ac: (P) => `<path d="${rr(7, 19, 86, 41, 12)}" ${P('m')}/><path d="M19 49H81" ${P('gs', 4.5)}/><path class="m-blink" d="${rr(41, 31, 18, 6, 3)}" ${P('a:blue')}/>${[[30, 0], [50, .35], [70, .7]].map(([x, d]) => `<path class="m-air" ${lag(d)} d="M${x} 68q1 12-9 18" ${P('al:blue', 6.5)}/>`).join('')}`,
  bulb: (P, o) => `<g class="m-glow">${['M7 39h7', 'M93 39h-7', 'M17 11l5 5', 'M83 11l-5 5', 'M17 66l5-4', 'M83 66l-5-4'].map((d) => `<path d="${d}" ${P('al:amber', 4.5)}/>`).join('')}</g>
    <path d="M50 8A28 28 0 0 1 67 58Q62 62 62 69H38Q38 62 33 58A28 28 0 0 1 50 8Z" ${P(o.line ? 'al:amber' : 'a:amber')}/><path d="${rr(37, 73, 26, 7, 3.500)}" ${P('m')}/><path d="${rr(40, 84, 20, 7, 3.500)}" ${P('s')}/>`,
  camera: (P) => `<path d="${rr(80, 52, 10, 36, 5)}" ${P('m')}/><path d="M55 60V66Q55 72 62 72H80" ${P('g')}/><g class="m-pan" ${at(55, 54)}><path d="M11 29Q13 18 25 19L72 24Q84 26 82 38L80 48Q78 58 67 58L23 54Q10 52 10 41Z" ${P('m')}/><path d="${circ(31, 37, 11.500)}" ${P('h')}/><path class="m-rec" d="${circ(31, 37, 5.500)}" ${P('a:coral')}/></g>`,
  garage: (P, o) => `<path d="M19 45V88H81V45" ${P('g')}/><clipPath id="${o.n}c"><path d="M26 45H74V86H26z"/></clipPath><g clip-path="url(#${o.n}c)"><path d="${rr(36, 70, 28, 11, 4)}" ${P('s')}/><path d="${rr(38, 80, 6, 6, 2)}" ${P('s')}/><path d="${rr(56, 80, 6, 6, 2)}" ${P('s')}/>
    <g class="m-door">${[47, 56, 65].map((y) => `<path d="${rr(28, y, 44, 6.500, 2)}" ${P('a:amber')}/>`).join('')}</g></g><path d="M9 44L50 13L91 44" ${P('al:blue', 8)}/>`,
  water: (P, o) => `<path d="${circ(50, 50, 39)}" ${P('m')}/>${[-90, -55, 55, 90].map((a) => `<path d="M50 19v6" transform="rotate(${a} 50 50)" ${P('gs', 4)}/>`).join('')}<path class="m-pulse" ${at(50, 37)} d="${drop(50, 36, 1.4)}" ${P('a:blue')}/>
    <g class="m-needle" ${at(50, 67)}><path d="M50 67L69 53" ${P('al:blue', 6)}/></g><path d="${circ(50, 67, 6.500)}" ${P(o.line ? 'm' : 'h')}/>`,
  // coșul întreg ia culoarea de colectare (o.color); săgețile se văd pe orice culoare
  waste: (P, o) => {
    const c = o.color, mark = c.light ? '#334155' : '#ffffff';
    const bin = o.style === 'line' ? `style="fill:none;stroke:${c.hex};stroke-width:5.5;stroke-linejoin:round"`
      : o.style === 'duo' ? `style="fill:${c.hex};stroke:none"` : `style="fill:url(#${o.n}w);stroke:#fff;stroke-opacity:.4;stroke-width:1.2"`;
    const ink = o.style === 'line' ? c.hex : mark;
    const shade = o.style === 'graphite' ? `<defs><linearGradient id="${o.n}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.hex}"/><stop offset="1" style="stop-color:color-mix(in srgb, ${c.hex} 55%, #111827)"/></linearGradient></defs>` : '';
    return `${shade}<path d="M22 40H78L74 83Q73 90 66 90H34Q27 90 26 83Z" ${bin}/><g class="m-turn slow" ${at(50, 64)}>${[0, 120, 240].map((a) => `<g transform="rotate(${a} 50 64)"><path d="M49 52A12 12 0 0 1 60.400 58" style="fill:none;stroke:${ink};stroke-width:5;stroke-linecap:round"/><path d="M63.800 64L65.400 55L55.400 60.800Z" style="fill:${ink};stroke:none"/></g>`).join('')}</g>
    <g class="m-lid" ${at(83, 31)}><path d="M40 20V16Q40 11 45 11H55Q60 11 60 16V20" style="fill:none;stroke:${c.hex};stroke-width:5.5;stroke-linecap:round"/><path d="${rr(15, 21, 70, 11, 5)}" ${bin}/></g>`;
  },
};

// culorile uzuale la colectarea selectivă; se poate da și un cod propriu (#rrggbb)
const BINS = { yellow: '#f2c230', blue: '#3b82f6', green: '#2fa86e', brown: '#a8714a', black: '#6b7280', red: '#e5533d', white: '#e2e8f0' };
function binColor(v) {
  const hex = BINS[v] || (/^#[0-9a-f]{6}$/i.test(v || '') ? v : BINS.green), n = parseInt(hex.slice(1), 16);
  return { hex, light: (n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 175 };   // pe culori deschise săgețile sunt închise
}
const lg = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
// un element cu două atribute `style` (întârzierea animației + culoarea) le păstrează doar pe primele: le unim
const merge = (m) => m.replace(/style="([^"]*)"([^<>]*?)\sstyle="([^"]*)"/g, 'style="$1;$3"$2');
function draw(name, style, uid, color) {
  const n = `f${uid}${style[0]}`;
  const defs = style === 'graphite' ? `<defs>${lg(n + 'm', '#b9c4d4', '#56627a')}${lg(n + 's', '#8b96aa', '#3a445a')}${lg(n + 'h', '#18202f', '#2c374c')}</defs>` : '';
  return `<svg class="ccup flat s-${style} p-${name}" viewBox="4 4 92 92" aria-hidden="true">${defs}${merge(ART[name](painter(style, n), { line: style === 'line', n, style, color: binColor(color) }))}</svg>`;
}

const LABELS = { grid: () => t('Rețea'), solar: () => t('Solar'), home: () => t('Casă'), battery: () => t('Baterie'), car: () => t('Mașină'), 'ev-charger': () => t('Încărcător auto'), pool: () => t('Piscină'), 'heat-pump': () => t('Pompă de căldură'), boiler: () => t('Boiler'), washer: () => t('Mașină de spălat'), dryer: () => t('Uscător'), dishwasher: () => t('Mașină de vase'), ac: () => t('Aer condiționat'), bulb: () => t('Bec'), camera: () => t('Cameră'), garage: () => t('Garaj'), water: () => t('Apă'), waste: () => t('Gunoi') };
export const PICTURE_NAMES = Object.keys(ART);
export const BIN_COLORS = Object.keys(BINS);
export const pictureLabel = (name) => (LABELS[name] ? LABELS[name]() : name);
export const pictureStyleLabel = (s) => ({ duo: t('Duoton'), line: t('Linie'), graphite: t('Grafit') })[s] || s;
export const binColorLabel = (c) => ({ yellow: t('Galben (plastic, metal)'), blue: t('Albastru (hârtie)'), green: t('Verde (sticlă)'), brown: t('Maro (bio)'), black: t('Gri (rezidual)'), red: t('Roșu (periculos)'), white: t('Alb (sticlă albă)') })[c] || c;
export const isBinColor = (c) => typeof c === 'string' && (Object.prototype.hasOwnProperty.call(BINS, c) || /^#[0-9a-f]{6}$/i.test(c));
/** SVG-ul pozei; `uid` deosebește degradeurile când aceeași poză apare de mai multe ori pe un card; `color` contează doar la coș. */
export function pictureSvg(name, uid, style, color) {
  return Object.prototype.hasOwnProperty.call(ART, name) ? draw(name, PICTURE_STYLES.includes(style) ? style : 'duo', uid, color) : '';
}
