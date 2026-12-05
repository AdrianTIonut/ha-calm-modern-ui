// src/render.mjs — șabloane HTML (șiruri) și patchNodes. Funcții PURE: nu ating DOM-ul, nu au efecte.
// Tot ce vine din config/entități trece prin esc().
import { t, intlLocale, getLang, decSep } from './i18n.mjs';
import { str } from './config.mjs';
import { stateOf, secondaryText, formatNumber } from './state.mjs';
import { iconSvg, iconAnim, iconKey, DEFAULT_ANIM } from './icons.mjs';
import { PICTURE_NAMES, PICTURE_STYLES, pictureSvg, isBinColor } from './pictures.mjs';
import { colorVars } from './presets.mjs';

// obiectele și NaN (un titlu / nume scris greșit în YAML) nu mai apar ca „[object Object]” / „NaN” pe ecran
export const esc = (v) => String(v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v)) || (typeof v === 'object' && !Array.isArray(v)) ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DAYS = ['dum', 'lun', 'mar', 'mie', 'joi', 'vin', 'sâm'];
const MONTHS = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const SIZES = ['xs', 's', 'm', 'l', 'xl'];
const NUMERIC_DOMAINS = ['sensor', 'number', 'input_number', 'counter', 'weather', 'sun', 'person'];
const SHAPES = ['chamfer', 'round', 'pill', 'square'];
const TOKENS = ['accent', 'on', 'alert', 'ok', 'muted'];
const IC = ['green', 'yellow', 'orange', 'blue', 'cyan', 'red', 'white'];
const RULE_KEYS = ['alert_above', 'alert_below', 'ok_above', 'ok_below', 'device_class'];

/** { time: '19:17', date: 'sâm 14 nov' } în fusul local al dispozitivului. */
export function formatClock(d) {
  const p = (n) => String(n).padStart(2, '0');
  let date = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;   // română: forma scurtă proprie
  if (getLang() !== 'ro') { try { const f = (o) => d.toLocaleDateString(intlLocale(), o).replace(/\./g, ''); date = `${f({ weekday: 'short' })} ${d.getDate()} ${f({ month: 'short' })}`; } catch (e) { /* rămâne forma de mai sus */ } }
  return { time: `${p(d.getHours())}:${p(d.getMinutes())}`, date };
}

/** Puterea în W ≥ 1000 se arată în kW („1 820 W” → „1,82 kW”); restul ca în secondaryText. */
function kwText(s, hass) {
  const unit = s?.attributes?.unit_of_measurement, n = Number(s?.state);
  if (unit === 'W' && s.state !== '' && Number.isFinite(n) && Math.abs(n) >= 1000) return `${formatNumber(n / 1000)} kW`;
  return secondaryText(s, hass);
}

const autoName = (id) => String(id || '').replace(/^[^.]+\./, '').replace(/_/g, ' ');
const pickInt = (v, lo, hi, d) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : d; };

/** Acțiunile implicite: lumini/prize/lacăte… = toggle; restul = more-info. */
const TOGGLE_DOMAINS = ['light', 'switch', 'fan', 'input_boolean', 'lock', 'cover', 'button', 'input_button', 'scene', 'script', 'automation', 'siren', 'valve'];
export function defaultTap(entityId) {
  const d = String(entityId || '').split('.')[0];
  return TOGGLE_DOMAINS.includes(d) ? 'toggle' : 'more-info';
}

/** Modelul unui buton/chip: tot ce trebuie desenat, calculat din config + hass. */
export function entityModel(e, idx, hass, config = {}) {
  const raw = hass?.states?.[e.entity];
  // starea din HA are mereu entity_id; o completăm dacă lipsește (domeniul decide stările și textele)
  const stateObj = raw ? (raw.entity_id ? raw : { ...raw, entity_id: e.entity }) : undefined;
  const attrs = stateObj?.attributes || {};
  const rule = { entity_id: e.entity };
  for (const k of RULE_KEYS) if (e[k] !== undefined) rule[k] = e[k];
  if (rule.device_class === undefined && attrs.device_class) rule.device_class = attrs.device_class;
  let state = stateObj ? stateOf(stateObj, rule) : 'unavailable';
  if (e.active === true && state !== 'unavailable') state = 'on'; // card „erou”/evidențiat: verde indiferent de valoare
  // on_states: stări text care înseamnă „pornit” (ex. mașina de spălat: spinning, rinsing …)
  if (Array.isArray(e.on_states) && stateObj && e.on_states.map(String).includes(String(stateObj.state))) state = 'on';
  // show_if: { attribute?, min, alert_at? } — se vede doar când valoarea (atributul sau starea) e un număr ≥ min; alertă când ≤ alert_at (ex. „zile rămase” la citirea contorului)
  let hiddenIf = false;
  if (e.show_if && typeof e.show_if === 'object') {
    const v = Number(e.show_if.attribute ? stateObj?.attributes?.[e.show_if.attribute] : stateObj?.state);
    const min = Number.isFinite(Number(e.show_if.min)) ? Number(e.show_if.min) : 0;
    const okv = !!stateObj && !['unavailable', 'unknown'].includes(String(stateObj.state)) && Number.isFinite(v) && v >= min;
    hiddenIf = !okv;
    if (okv) state = Number.isFinite(Number(e.show_if.alert_at)) && v <= Number(e.show_if.alert_at) ? 'alert' : 'on';
  }
  const isOn = (id) => !!(hass && hass.states && hass.states[id] && hass.states[id].state === 'on');
  // `group: [entity_id…]`: starea e „atenție” dacă oricare membru e „on” (ex. persoane detectate pe camere); textul: group_text cu {n} / group_idle
  const gids = Array.isArray(e.group) ? e.group.filter((id) => typeof id === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(id)) : [];
  const groupN = gids.length ? gids.filter(isOn).length : null;
  if (groupN !== null) state = groupN > 0 ? 'alert' : 'off';
  // `count: true` pe o entitate group.*: câte dintre membrii ei sunt „on” (ex. lumini aprinse)
  const members = e.count === true && Array.isArray(attrs.entity_id) ? attrs.entity_id : null;
  const count = members ? members.filter(isOn).length : null;
  if (e.on_as === 'alert' && state === 'on') state = 'alert'; // ex. fum / scurgere de apă: când e „on” nu e „activ”, e alertă
  // pericol (roșu, separat de „atenție”/chihlimbar): `danger: true` = alerta entității se arată ca pericol; `danger_above` / `danger_below` = peste / sub pragul acesta e alertă de pericol
  const nOf = (v) => (v === undefined || v === null || v === '' || typeof v === 'boolean' ? NaN : Number(v));
  const dA = nOf(e.danger_above), dB = nOf(e.danger_below), nv = stateObj ? Number(stateObj.state) : NaN;
  let level = '';
  if (Number.isFinite(nv) && stateObj && ((Number.isFinite(dA) && nv > dA) || (Number.isFinite(dB) && nv < dB))) { state = 'alert'; level = 'danger'; }
  else if (e.danger === true && state === 'alert') level = 'danger';
  const given = str(e.name);   // un nume care nu e text (obiect, NaN) se ignoră
  const name = given && given !== autoName(e.entity) ? given : (attrs.friendly_name || given || autoName(e.entity));
  const size = SIZES.includes(e.size) ? e.size : 'm';
  const shape = SHAPES.includes(e.shape) ? e.shape : 'chamfer';

  let secondary = '';
  const sec = e.secondary;
  if (sec === false || sec === 'none') secondary = '';
  else if (typeof sec === 'string' && sec) secondary = sec;
  else if (sec && typeof sec === 'object' && sec.attribute) {
    const v = attrs[sec.attribute];
    secondary = v === undefined || v === null ? '—' : (typeof v === 'number' ? formatNumber(v) : String(v)) + (sec.unit ? ' ' + sec.unit : '');
  } else if (sec && typeof sec === 'object' && sec.entity) {
    const o = hass?.states?.[sec.entity];
    secondary = o ? secondaryText(o.entity_id ? o : { ...o, entity_id: sec.entity }, hass) : '—'; // domeniul decide formatul (climate → temperatura curentă)
  } else if (!stateObj) secondary = '—';
  else if (size !== 'xs') secondary = e.auto_kw === false ? secondaryText(stateObj, hass) : kwText(stateObj, hass);

  // text_map: traduce starea text a entității (ex. spinning → Centrifugă) când nu e dat un `secondary`
  if (e.text_map && typeof e.text_map === 'object' && stateObj && e.secondary === undefined && e.text_map[String(stateObj.state)] !== undefined) secondary = String(e.text_map[String(stateObj.state)]);
  if (groupN !== null) secondary = groupN > 0 ? String(e.group_text || t('{n} active')).replace('{n}', groupN) : String(e.group_idle || t('Fără activitate'));

  // climate: modul (cool/heat/auto/…) colorează iconița; „lucrează” = nu e oprit și hvac_action nu e idle/off (fără hvac_action: după mod)
  let mode = '', run = '';
  if (String(e.entity).startsWith('climate.') && stateObj) {
    const s = String(stateObj.state);
    mode = s === 'heat_cool' ? 'auto' : s;
    const act = attrs.hvac_action;
    run = s !== 'off' && s !== 'unavailable' && s !== 'unknown' ? '1' : '';   // aparat pornit = ventilatorul se învârte (ca la vechiul badge)
  }
  if (!run && state === 'on' && !mode && DEFAULT_ANIM[iconKey(e.icon, e.entity)] === 'a-fan') run = '1';
  // icon_color: culoare fixă a iconiței, în orice stare (verde/galben/portocaliu/albastru/cyan/roșu/alb)
  const ic = IC.includes(e.icon_color) ? e.icon_color : '';
  // delta: indicator de variație sub valoare (doar xl): { entity?, attribute?, text? }
  let delta = null;
  if (e.delta && size === 'xl') {
    const d = e.delta; let txt = '', n = NaN;
    if (typeof d.text === 'string') txt = d.text;
    else if (d.entity) { const o = hass?.states?.[d.entity]; txt = o ? secondaryText(o, hass) : '—'; n = Number(o?.state); }
    if (d.percent_entity && txt && txt !== '—') { const pn = Number(hass?.states?.[d.percent_entity]?.state); if (Number.isFinite(pn)) txt += ` (${formatNumber(pn)}%)`; }
    if (txt && txt !== '—') delta = { text: txt, dir: Number.isFinite(n) ? (n < 0 ? 'down' : 'up') : (/^[−-]/.test(txt) ? 'down' : 'up') };
  }
  // ce se vede pe buton: pe buton (e.show_*) > pe card (config.show_*) > implicit (iconiță, nume, valoare da; starea nu)
  const flag = (k, d) => (typeof e[k] === 'boolean' ? e[k] : typeof config[k] === 'boolean' ? config[k] : d);
  const showIcon = flag('show_icon', true), showName = flag('show_name', true), showValue = flag('show_value', true), showState = flag('show_state', false);
  const wave = size === 'xl' && flag('wave', false);   // val luminos: doar pe cardurile mari (xl)
  const stateStyle = ['dot', 'text'].includes(e.state_style) ? e.state_style : ['dot', 'text'].includes(config.state_style) ? config.state_style : 'dot';
  const labelOf = (k) => { const own = e.state_labels && typeof e.state_labels[k] === 'string' && e.state_labels[k].trim(); const card = config.state_labels && typeof config.state_labels[k] === 'string' && config.state_labels[k].trim();
    return own || card || { on: t('Pornit'), off: t('Oprit'), alert: level === 'danger' ? t('Alertă') : t('Atenție'), ok: 'OK', unavailable: t('Indisponibil') }[k] || ''; };
  // senzorii numerici nu sunt „pornit / oprit”: la ei linia de stare apare doar pentru atenție / ok / indisponibil
  const numeric = NUMERIC_DOMAINS.includes(String(e.entity).split('.')[0]);
  const stateText = numeric && (state === 'on' || state === 'off') ? '' : labelOf(state);
  const valueText = secondary;
  if (!showValue) secondary = '';
  return {
    idx, entity: e.entity, name, size, shape, state, level, selected: e.selected === true, secondary, valueText, mode, run, ic, delta, count,
    showIcon, showName, showValue, stateText, showState: showState && !!stateText, stateStyle, wave,
    named: !!(given && given !== autoName(e.entity)), hidden: e.show_if ? hiddenIf : e.hide_off === true && state !== 'on' && state !== 'alert',
    toggle: e.toggle === true && size === 'l', spark: size === 'xl' && e.spark ? (e.spark.entity || e.entity) : '',
    sparkHours: e.spark && Number.isFinite(Number(e.spark.hours)) ? Math.min(48, Math.max(1, Number(e.spark.hours))) : 6,
    icon: iconSvg(e.icon || (String(e.entity).startsWith('weather.') && stateObj ? WEATHER_ICON[String(stateObj.state)] || 'w-cloud' : undefined), e.entity),
    anim: iconAnim(e.icon, e.entity, config.animations !== false),
    lamp: iconKey(e.icon, e.entity) === 'bulb',   // becurile primesc stilul „lampă” (strălucire caldă)
    style: Object.entries(colorVars(e.colors).vars).map(([k, v]) => `${k}:${v}`).join(';'),
  };
}

// entitate weather.* fără icon în config: pictograma după condiția curentă
const WEATHER_ICON = { sunny: 'w-sun', 'clear-night': 'w-moon', partlycloudy: 'w-partly', cloudy: 'w-cloud', fog: 'w-fog', rainy: 'w-rain', pouring: 'w-pour', snowy: 'w-snow', 'snowy-rainy': 'w-sleet',
  lightning: 'w-storm', 'lightning-rainy': 'w-storm', hail: 'w-hail', windy: 'w-wind', 'windy-variant': 'w-wind', exceptional: 'w-cloud' };
const modeAttrs = (m) => (m.mode ? ` data-mode="${esc(m.mode)}" data-run="${m.run ? 1 : 0}"` : m.run ? ' data-run="1"' : '');
const styleAttr = (s) => (s ? ` style="${esc(s)}"` : '');

// „1,82 kW” → <b>1,82</b> kW (valoarea mare a cardului erou)
function bigValue(t) {
  const m = /^([−-]?[\d\s., ]+)(.*)$/.exec(t);
  return m ? `<b>${esc(m[1].trim())}</b>${m[2].trim() ? ' ' + esc(m[2].trim()) : ''}` : esc(t);
}

/** Linie + zonă dintr-o serie numerică, normalizate într-un viewBox 100×40 (≤ 40 de puncte). Gol dacă < 2 puncte. */
export function sparkPath(values, w = 100, h = 40, pad = 3) {
  const v = (values || []).map(Number).filter(Number.isFinite);
  if (v.length < 2) return { line: '', fill: '' };
  const N = Math.min(40, v.length), out = [];
  for (let i = 0; i < N; i++) { const a = Math.floor(i * v.length / N), b = Math.max(a + 1, Math.floor((i + 1) * v.length / N)); const s = v.slice(a, b); out.push(s.reduce((x, y) => x + y, 0) / s.length); }
  const lo = Math.min(...out), hi = Math.max(...out), span = hi - lo || 1;
  const pts = out.map((y, i) => [(i / (N - 1)) * w, pad + (1 - (y - lo) / span) * (h - 2 * pad)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  return { line, fill: `${line} L${w} ${h} L0 ${h} Z` };
}

// ---- val luminos pe cardurile xl (opțiunea `wave`): SVG simplu, fără filtre (ușor pentru tablete slabe) ----
// Forma e măsurată pe imaginea Quiet Slate cu stylex trace (x și y în % din cardul-erou); creasta e mapată pe jumătatea de jos a cardului.
const WAVE_PTS = [[0, 93.6], [6.3, 86.6], [12.4, 79.7], [18.5, 74.3], [24.6, 72.3], [30.7, 74.3], [36.8, 78.7], [42.9, 80.2], [48.9, 76.2], [55, 68.3], [61.1, 60.4], [67.2, 55], [73.3, 53], [79.4, 55.4], [85.5, 61.4], [91.6, 70.3], [100, 81]];
const splineD = (P) => {
  let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(i - 1, 0)], b = P[i], c = P[i + 1], e = P[Math.min(i + 2, P.length - 1)];
    d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d;
};
const WAVE_D = splineD(WAVE_PTS.map(([x, y]) => [x, Math.max(0, Math.min(40, ((y - 45) / 55) * 40))]));   // forma decorativă (fără istoric)

/**
 * Valul din datele reale ale zilei. `rows` = [[timp_ms, valoare], …] de la miezul nopții, `now` = ms.
 * Axa X: de la începutul producției de azi până acum (sau până la ultima producție, după apus); axa Y: 0 … maximul zilei.
 * Întoarce { d, fill, peak: {x, top}|null, k (0–1, cât de aproape de maxim e producția de acum), idle } sau null fără date (atunci se folosește forma decorativă).
 */
export function waveModel(rows, now) {
  const r = (Array.isArray(rows) ? rows : []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).sort((a, b) => a[0] - b[0]);
  if (!r.length) return null;
  const hi = Math.max(...r.map((p) => p[1])), last = r[r.length - 1][1];
  if (!(hi > 0)) return { d: 'M0 35.9 L100 36', fill: '', peak: null, k: 0, idle: true };   // nicio producție azi: linie plată, fără strălucire
  const first = r.find((p) => p[1] > 0)[0];
  let lastProd = r[0][0]; for (const p of r) if (p[1] > 0) lastProd = p[0];
  const t0 = Math.max(r[0][0], first - 20 * 60e3);
  let t1 = last > 0 ? Math.max(now, r[r.length - 1][0]) : lastProd + 20 * 60e3;
  if (t1 - t0 < 3600e3) t1 = t0 + 3600e3;
  const B = 48, vals = [];
  let j = 0, cur = r[0][1];
  for (let i = 0; i < B; i++) {
    const tc = t0 + ((i + 0.5) / B) * (t1 - t0), te = t0 + ((i + 1) / B) * (t1 - t0);
    let mx = -Infinity;
    while (j < r.length && r[j][0] <= te) { if (r[j][0] >= t0) mx = Math.max(mx, r[j][1]); cur = r[j][1]; j++; }
    vals.push(Number.isFinite(mx) ? (mx + cur) / 2 : cur);   // în găleată: media dintre maxim și ultima valoare; fără puncte: se ține ultima valoare
  }
  for (let pass = 0; pass < 2; pass++) { const c = vals.slice(); for (let i = 1; i < B - 1; i++) vals[i] = (c[i - 1] + 2 * c[i] + c[i + 1]) / 4; }   // netezire ușoară
  const vmax = Math.max(...vals);
  const P = vals.map((v, i) => [(i / (B - 1)) * 100, 36 - (Math.max(0, v) / vmax) * 32]);
  const pk = P.reduce((m, p) => (p[1] < m[1] ? p : m), P[0]);
  const d = splineD(P);
  return { d, fill: `${d} L100 40 L0 40Z`, peak: { x: +pk[0].toFixed(1), top: +(44 + (pk[1] / 40) * 56).toFixed(1) }, k: last > 0 ? Math.min(1, Math.max(0.12, last / hi)) : 0.12, idle: false };
}
const waveSvg = (k, wm) => {
  const d = wm ? wm.d : WAVE_D, fill = wm ? wm.fill : `${WAVE_D} L100 40 L0 40Z`;
  return `<svg class="ccu-wave${wm && wm.idle ? ' idle' : ''}" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"${wm ? ` style="--wk:${wm.k.toFixed(2)}"` : ''}><defs>`
  + `<linearGradient id="ccu-wv-f${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".36"/><stop offset=".45" stop-color="currentColor" stop-opacity=".13"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/></linearGradient>`
  + `<linearGradient id="ccu-wv-s${k}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="currentColor" stop-opacity=".35"/><stop offset=".3" stop-color="currentColor" stop-opacity=".85"/><stop offset=".62" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity=".6"/></linearGradient></defs>`
  + `<path class="wf" fill="url(#ccu-wv-f${k})" d="${fill}"/><path class="w2" transform="translate(0 4)" d="${d}"/><path class="w3" transform="translate(-6 8) scale(1.06 .72)" d="${d}"/>`
  + `<path class="wh" d="${d}"/><path class="wm" d="${d}"/><path class="wc" stroke="url(#ccu-wv-s${k})" d="${d}"/></svg>`;
};
// vârful (diamant / stea, efectul peak): la maximul real al zilei; fără date, în poziția formei decorative
const wavePeak = (wm) => (wm && wm.idle ? '' : `<i class="ccu-wd" aria-hidden="true"${wm && wm.peak ? ` style="left:${wm.peak.x}%;top:${wm.peak.top}%"` : ''}></i>`);

// element decorativ (aria-hidden): colțuri tăiate + semnul „//”; ascuns (display: none) dacă tema nu pornește efectele cut / mark
const CUT_EL = '<i class="ccu-cut" aria-hidden="true"></i>';

export function renderButton(m, sparks, now) {
  const wm = m.wave ? waveModel(sparks && sparks['wave:' + m.entity], now === undefined ? Date.now() : now) : null;
  const sp = m.spark ? (sparks && sparks[m.spark]) : null;
  const spark = m.spark ? `<svg class="ccu-spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="${sp ? sp.fill : ''}"/><path d="${sp ? sp.line : ''}"/></svg>` : '';
  const sec = m.secondary ? `<span class="ccu-sec">${m.size === 'xl' ? bigValue(m.secondary) : esc(m.secondary)}</span>` : '';
  const delta = m.delta ? `<span class="ccu-delta" data-dir="${m.delta.dir}">${m.delta.dir === 'down' ? '▼' : '▲'} ${esc(m.delta.text)}</span>` : '';
  const st = m.showState ? `<span class="ccu-st" data-style="${m.stateStyle}">${m.stateStyle === 'dot' ? '<i></i>' : ''}<span class="t">${esc(m.stateText)}</span></span>` : '';
  const ico = m.showIcon === false ? '' : `<span class="ccu-ico ${m.anim}">${m.icon}</span>`;
  const nm = m.showName === false ? '' : `<span class="ccu-name">${esc(m.name)}</span>`;
  // când ceva e ascuns din ochi, cititoarele de ecran tot primesc numele, starea și valoarea
  const cls = (m.showIcon === false ? ' no-ico' : '') + (m.showName === false ? ' no-name' : '') + (st ? ' has-st' : '') + (m.wave ? ' has-wave' : '');
  const aria = m.showName === false || m.showValue === false ? ` aria-label="${esc([m.name, m.stateText, m.valueText].filter(Boolean).join(', '))}"` : '';
  return `<button type="button" class="ccu-btn ${m.size} ${m.shape}${cls}"${aria}${m.lamp ? ' data-lamp="1"' : ''} data-state="${m.state}"${m.level ? ` data-level="${m.level}"` : ''}${m.selected ? ' data-sel="1"' : ''} data-id="${m.idx}" data-entity="${esc(m.entity)}"${m.ic ? ` data-ic="${m.ic}"` : ''}${modeAttrs(m)}${styleAttr(m.style)}>`
    + ico + nm + st + sec + delta + spark + (m.wave ? waveSvg(m.idx, wm) + wavePeak(wm) : '') + CUT_EL
    + (m.toggle ? `<span class="ccu-sw" aria-hidden="true"><i></i></span>` : '') + `</button>`;
}

export function renderChip(m, e, hass) {
  const hasCount = m.count !== null && m.count !== undefined, hasVal = !!e.show_state;
  const showName = m.showName !== false, showIcon = m.showIcon !== false || (!showName && !hasCount && !hasVal);   // fără nimic de arătat → iconița rămâne
  let label = hasCount ? `<b>${m.count}</b>${m.named && showName ? ' ' + esc(m.name) : ''}` : showName ? esc(m.name) : '';
  if (!hasCount && hasVal) {
    const raw = hass?.states?.[e.entity];
    let t = m.secondary || (raw ? secondaryText(raw, hass) : '—');
    // text_map: traduce starea text (spinning → Centrifugare); cu `secondary: {entity}` se adaugă și a doua valoare (ex. timpul rămas)
    if (e.text_map && typeof e.text_map === 'object' && raw && e.text_map[raw.state] !== undefined) { t = String(e.text_map[raw.state]); if (e.secondary !== undefined && m.secondary && m.secondary !== '—') t += ' · ' + m.secondary; }   // doar dacă `secondary` e dat în config; altfel m.secondary e chiar valoarea tradusă (altfel „Spin · Spin”)
    label += (label ? ' ' : '') + `<b>${esc(t)}</b>`;
  }
  const aria = !showName ? ` aria-label="${esc(m.name)}"` : '';
  return `<span class="ccu-chip" role="button" tabindex="0" data-state="${m.state}"${m.level ? ` data-level="${m.level}"` : ''} data-id="${m.idx}" data-entity="${esc(m.entity)}"${m.ic ? ` data-ic="${m.ic}"` : ''}${aria}${modeAttrs(m)}${styleAttr(m.style)}>`
    + (showIcon ? `<span class="ccu-ico ${m.anim}">${m.icon}</span>` : '') + label + `</span>`;
}

const notes = (warnings) => (warnings && warnings.length ? `<div class="ccu-note">${warnings.slice(0, 3).map(esc).join('<br>')}</div>` : '');

/** Card de butoane: grila + titlu opțional + avertismente. */
export function renderButtons(config, hass, opts = {}) {
  const cols = pickInt(config.columns, 1, 6, 2);
  const wide = pickInt(config.columns_wide, 1, 8, cols);
  // lățimea minimă a unei plăci (px): coloanele de pe ecran lat se reduc singure ca numele și valorile să nu se taie
  const minTile = Math.max(0, ...(config.entities || []).map((e) => ({ m: 168, l: 240 }[SIZES.includes(e.size) ? e.size : 'm'] || 0)));
  const items = (config.entities || []).map((e, i) => renderButton(entityModel(e, i, hass, config), opts.sparks, opts.now)).join('');
  const title = config.title ? `<div class="ccu-title">${esc(config.title)}</div>` : '';
  return `<div class="ccu-card${config.panel ? ' panel' : ''}">${title}<div class="ccu-grid" data-cols="${cols}" style="--cols:${cols};--cols-wide:${wide};--min-tile:${minTile}px">${items}</div>${notes(opts.warnings)}</div>`;
}

/** Rând de chips. */
/** Câte chips-uri se văd acum (cele cu hide_off dispar când nu sunt „on”). */
export function visibleChips(config, hass) {
  return (config.entities || []).reduce((n, e, i) => n + (entityModel(e, i, hass, config).hidden ? 0 : 1), 0);
}

/** Normalizează `waste` (calendarul de colectare): { calendar, next_days, hide_today_after: 'HH:MM', patterns: [{ match, label, icon, exact }] }. */
export function normalizeWaste(w) {
  if (!w || typeof w !== 'object' || typeof w.calendar !== 'string' || !/^calendar\.[a-z0-9_]+$/.test(w.calendar)) return null;
  const hm = /^(\d{1,2}):(\d\d)$/.exec(String(w.hide_today_after || '11:00'));
  const patterns = (Array.isArray(w.patterns) ? w.patterns : []).filter((p) => p && typeof p.match === 'string' && p.match).map((p) => ({ match: p.match, label: String(p.label || p.match), icon: p.icon || 'mdi:trash-can', exact: p.exact === true }));
  const nd = Number(w.next_days);
  return { calendar: w.calendar, next_days: Number.isFinite(nd) ? Math.min(7, Math.max(0, Math.round(nd))) : 1, hide_today_after: hm ? Number(hm[1]) * 60 + Number(hm[2]) : 660, patterns };
}

/** Chips-urile de gunoi: evenimentele de azi / următoarele `next_days` zile care se potrivesc cu un pattern (azi se ascund după ora `hide_today_after`). */
export function wasteModel(waste, events, now = new Date()) {
  if (!waste || !Array.isArray(events)) return [];
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out = [];
  for (const ev of events) {
    const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(ev && ev.start || ''));
    if (!m) continue;
    const diff = Math.round((new Date(+m[1], +m[2] - 1, +m[3]) - today0) / 864e5);
    if (diff < 0 || diff > waste.next_days) continue;
    if (diff === 0 && now.getHours() * 60 + now.getMinutes() >= waste.hide_today_after) continue;
    const sum = String(ev.summary || '');
    const p = waste.patterns.find((q) => (q.exact ? sum === q.match : sum.includes(q.match)));
    if (p) out.push({ label: p.label, icon: p.icon, diff });
  }
  return out;
}

export function renderChips(config, hass, opts = {}) {
  const lastCh = (id) => { const ts = Date.parse(hass?.states?.[id]?.last_changed || ''); return Number.isFinite(ts) ? ts : 0; };   // momentul activării (pentru `sort: activated`)
  const itemList = (config.entities || []).map((e, i) => { const m = entityModel(e, i, hass, config); if (m.hidden && !opts.preview) return null; const h = renderChip(m, e, hass); return { h: m.hidden ? h.replace(/^(\s*<\w+)/, '$1 data-inactive="1" title="' + esc(t('Inactiv: nu se vede pe dashboard')) + '"') : h, ts: lastCh(e.entity) }; }).filter(Boolean); // hide_off: chip-ul dispare când nu e „on”
  const waste = wasteModel(config.waste, opts.events, opts.now || new Date()).map((w) =>
    `<span class="ccu-chip" data-state="${w.diff === 0 ? 'alert' : 'on'}" data-waste="1" data-entity="${esc(config.waste.calendar)}"><span class="ccu-ico">${iconSvg(w.icon)}</span>${esc(w.label)} <b>${w.diff === 0 ? t('azi') : w.diff === 1 ? t('mâine') : t('în {n} zile', { n: w.diff })}</b></span>`).join('');
  // baterii slabe: un singur chip, doar când există; cu o singură baterie arată numele și procentul, altfel numărul
  const lb = opts.lowBat && opts.lowBat.count > 0 ? opts.lowBat : null;
  const lowChip = lb ? `<span class="ccu-chip" role="button" tabindex="0" data-state="alert" data-bat="1" data-entity="${esc(lb.low[0].entity)}"><span class="ccu-ico">${iconSvg('battery')}</span>${lb.count === 1 && !(config.low_batteries && config.low_batteries.label) ? `${esc(lb.low[0].name)} <b>${lb.low[0].binary ? esc(t('slabă')) : Math.round(lb.low[0].pct) + '%'}</b>` : `${esc((config.low_batteries && config.low_batteries.label) || t('Baterii slabe'))} <b>${lb.count}</b>`}</span>` : '';
  // termene (RCA, ITP, rovinietă, ulei…): un chip cât timp ceva se apropie sau a expirat; cu unul singur arată documentul și termenul, altfel numărul
  const due = opts.due && opts.due.length ? opts.due : null, dl = config.deadlines;
  const dueChip = due ? `<span class="ccu-chip" role="button" tabindex="0" data-state="alert" data-due="1"><span class="ccu-ico">${iconSvg('calendar')}</span>${due.length === 1 && !(dl && dl.label) ? `${esc(due[0].label)} ${esc(due[0].vehicle)} <b>${esc(due[0].text)}</b>` : `${esc((dl && dl.label) || t('Termene mașini'))} <b>${due.length}</b>`}</span>` : '';
  let parts = [{ h: dueChip, ts: 0 }, { h: lowChip, ts: lb ? Math.min(...lb.low.map((x) => lastCh(x.entity)).filter(Boolean), Infinity) : 0 }, { h: waste, ts: config.waste ? lastCh(config.waste.calendar) : 0 }, ...itemList];
  if (config.sort === true || config.sort === 'activated') parts = parts.map((p, i) => ({ ...p, i, ts: Number.isFinite(p.ts) ? p.ts : 0 })).sort((a, b) => a.ts - b.ts || a.i - b.i);   // cel mai vechi activat primul
  return `<div class="ccu-chips">${parts.map((p) => p.h).join('')}</div>${notes(opts.warnings)}`;
}

/** Normalizează secțiunea `header` (iconiță, ≤ 3 valori, ceas). */
export function normalizeHeader(h) {
  const src = h && typeof h === 'object' ? h : {};
  const warnings = [];
  const values = (Array.isArray(src.values) ? src.values : []).slice(0, 6).map((v, i) => {
    const o = typeof v === 'string' ? { entity: v } : { ...v };
    if (!o.entity || !/^[a-z_]+\.[a-z0-9_]+$/.test(o.entity)) { warnings.push(t('Valoarea #{n}: entity_id lipsă sau invalid.', { n: i + 1 })); return null; }
    if (o.color === true) o.color = 'on'; // YAML: `color: on` fără ghilimele devine boolean true
    if (o.color && !TOKENS.includes(o.color)) { warnings.push(t('Valoarea #{n}: culoare "{c}" necunoscută (folosește {l}).', { n: i + 1, c: o.color, l: TOKENS.join('/') })); delete o.color; }
    // autonomia sub valoare (când valoarea e procentul bateriei): chei `runtime_*` (din editor) sau `runtime: { load, … }`
    const nested = o.runtime && typeof o.runtime === 'object' ? o.runtime : {}, rt = {};
    for (const k of ['load', 'load_entities', 'capacity_source', 'capacity_entity', 'capacity_kwh', 'capacity_ah_entity', 'capacity_ah', 'nominal_voltage', 'grid_present', 'reserve_pct', 'shutdown_pct', 'power', 'power_invert', 'charge_eta', 'while_charging']) {
      const v = o['runtime_' + k] !== undefined && o['runtime_' + k] !== '' ? o['runtime_' + k] : nested[k];
      if (v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)) rt[k] = v;
    }
    o.runtimeCfg = rt.load || (Array.isArray(rt.load_entities) && rt.load_entities.length) ? rt : null;
    // imagine în loc de iconiță: `show_picture: true` (imaginea entității) sau `picture: /local/x.png`; doar adrese din HA
    o.builtin = '';
    if (typeof o.picture === 'string' && o.picture.startsWith('ccu:')) {   // poză inclusă în card: `picture: ccu:washer`
      if (PICTURE_NAMES.includes(o.picture.slice(4))) o.builtin = o.picture.slice(4);
      else { warnings.push(t('Valoarea #{n}: poza „{p}” nu există în card — ignorată.', { n: i + 1, p: o.picture })); delete o.picture; }
    } else if (o.picture !== undefined && o.picture !== '' && !safePicture(o.picture)) { warnings.push(t('Valoarea #{n}: „picture” trebuie să fie o adresă din HA, care începe cu / — ignorată.', { n: i + 1 })); delete o.picture; }
    o.usePicture = o.show_picture !== false && (o.show_picture === true || !!o.picture);
    if (o.active_entity && !/^[a-z_]+\.[a-z0-9_]+$/.test(o.active_entity)) { warnings.push(t('Valoarea #{n}: „active_entity” invalid — ignorat.', { n: i + 1 })); delete o.active_entity; }
    if (o.picture_style && !PICTURE_STYLES.includes(o.picture_style)) { warnings.push(t('Valoarea #{n}: stil de poză necunoscut „{s}” — ignorat.', { n: i + 1, s: o.picture_style })); delete o.picture_style; }
    if (o.picture_color && !isBinColor(o.picture_color)) { warnings.push(t('Valoarea #{n}: culoare de coș necunoscută „{c}” — ignorată.', { n: i + 1, c: o.picture_color })); delete o.picture_color; }
    // `sub_entity`: al doilea rând sub valoare, din alt senzor (ex. kWh de azi); `sub_label` = text după el
    if (o.sub_entity && !/^[a-z_]+\.[a-z0-9_]+$/.test(o.sub_entity)) { warnings.push(t('Valoarea #{n}: „sub_entity” invalid — ignorat.', { n: i + 1 })); delete o.sub_entity; }
    return o;
  }).filter(Boolean);
  if (Array.isArray(src.values) && src.values.length > 6) warnings.push(t('Header: maximum 6 valori; restul sunt ignorate.'));
  // `right`: în locul ceasului, o valoare (ex. temperatura exterioară): { entity, attribute?, label?, unit?, decimals? }.
  let right = null;
  if (src.right) {
    const r = typeof src.right === 'string' ? { entity: src.right } : { ...src.right };
    if (!r.entity || !/^[a-z_]+\.[a-z0-9_]+$/.test(r.entity)) warnings.push(t('Header: `right` are entity_id lipsă sau invalid — se arată ceasul.'));
    else right = r;
  }
  const style = PICTURE_STYLES.includes(src.picture_style) ? src.picture_style : '';
  if (src.picture_style && !style) warnings.push(t('Header: `picture_style` necunoscut (folosește {l}).', { l: PICTURE_STYLES.join(' / ') }));
  return { header: { icon: src.icon || 'home', picture_style: style || 'duo', values, right, clock: right ? false : src.clock !== false, auto_kw: src.auto_kw !== false, tap_action: src.tap_action }, warnings };
}

const ACTIVE_STATES = ['on', 'open', 'opening', 'closing', 'cleaning', 'running', 'heating', 'cooling', 'heat', 'cool', 'playing', 'charging', 'washing', 'drying', 'recording', 'streaming', 'mowing'];

/**
 * Se mișcă poza? `picture_static` = niciodată, `animate_always` = mereu; altfel doar când aparatul e activ:
 * după `active_entity` sau după valoare (peste 10 W / 0,01 kW / 0,1 A, ori stare „pornit”). La baterie cu `runtime_power`: cât se încarcă.
 */
export function pictureActive(v, hass) {
  if (v.picture_static === true) return false;
  if (v.animate_always === true) return true;
  const rc = v.runtimeCfg;
  if (!v.active_entity && rc && rc.power) {
    const p = hass?.states?.[rc.power], n = Number(p?.state), k = p?.attributes?.unit_of_measurement === 'kW' ? 1000 : 1;
    return Number.isFinite(n) && n * k * (rc.power_invert === true || rc.power_invert === 'true' ? -1 : 1) < -10;
  }
  const s = hass?.states?.[v.active_entity || v.entity];
  if (!s) return false;
  const n = Number(s.state);
  if (s.state === '' || !Number.isFinite(n)) return ACTIVE_STATES.includes(String(s.state).toLowerCase());
  const min = { W: 10, kW: 0.01, A: 0.1 }[s.attributes?.unit_of_measurement];
  if (min !== undefined) return Math.abs(n) > min;
  return !!v.active_entity && n > 0;   // alte numere (%, zile, litri) mișcă poza doar dacă senzorul e ales anume
}

function headerValue(v, hass, autoKw) {
  const s = hass?.states?.[v.entity];
  if (!s) return '—';
  const unit = s.attributes?.unit_of_measurement;
  const n = Number(s.state);
  if (autoKw && unit === 'W' && s.state !== '' && Number.isFinite(n) && Math.abs(n) >= 1000) return `${formatNumber(n / 1000)} kW`;
  return secondaryText(s, hass);
}

/** Valoarea din dreapta: număr din stare sau dintr-un atribut (ex. weather.acasa → temperature), cu unitate. */
function rightValue(r, hass) {
  const s = hass?.states?.[r.entity];
  if (!s) return '—';
  const raw = r.attribute ? s.attributes?.[r.attribute] : s.state;
  const n = Number(raw);
  if (raw === undefined || raw === null || raw === '' || !Number.isFinite(n)) return '—';
  const unit = r.unit ?? (r.attribute ? (hass?.config?.unit_system?.temperature || '°C') : (s.attributes?.unit_of_measurement || ''));
  const dec = Number.isInteger(r.decimals) && r.decimals >= 0 && r.decimals <= 2 ? r.decimals : 1;
  const txt = n.toFixed(dec).replace(/\.0+$/, '').replace('.', decSep());
  return unit ? `${txt} ${unit}` : txt;
}

/** Header-ul: iconiță, valori colorate cu token, ceas. `now` e dat de apelant (funcția rămâne pură). */
export function renderHeader(config, hass, now, opts = {}) {
  const h = config.header || normalizeHeader(config).header;
  const vals = h.values.map((v, i) => {
    const t = esc(headerValue(v, hass, h.auto_kw));
    // imaginea (cea scrisă, altfel a entității); dacă nu există, rămâne iconița
    const pic = v.usePicture ? safePicture(v.picture) || safePicture(hass?.states?.[v.entity]?.attributes?.entity_picture) : '';
    const ico = v.usePicture && v.builtin ? `<span class="ccu-ico pic flat"${pictureActive(v, hass) ? ' data-run="1"' : ''}>${pictureSvg(v.builtin, i, v.picture_style || h.picture_style, v.picture_color)}</span>` : pic ? `<span class="ccu-ico pic${v.picture_square === true ? ' sq' : ''}"><img src="${esc(pic)}" alt="" loading="lazy"></span>` : v.icon ? `<span class="ccu-ico${v.color ? ` c-${v.color}` : ''}">${iconSvg(v.icon)}</span>` : '';
    // cu etichetă: valoare sus, etichetă mică dedesubt; textul de autonomie (opts.subs) ia locul etichetei
    const sub = opts.subs && opts.subs[i], lab = (Array.isArray(sub) ? sub.join('') : sub) || v.label;   // autonomia / „plin în” (`rt`) rămâne vizibilă și pe telefon; etichetele obișnuite se ascund acolo
    // prioritate sub valoare: autonomia, apoi al doilea rând din `sub_entity`, apoi eticheta
    if (v.sub_entity && !(Array.isArray(sub) ? sub.length : sub)) {
      const second = esc(headerValue({ entity: v.sub_entity }, hass, h.auto_kw));
      return `<span class="has-label">${ico}<span class="tx has-sub"><b${!ico && v.color ? ` class="c-${v.color}"` : ''}>${t}</b><small class="sub">${second}${v.sub_label ? `<i> ${esc(v.sub_label)}</i>` : ''}</small></span></span>`;
    }
    const below = sub && h.values.some((x) => x.sub_entity) ? ' has-sub' : '';   // lângă un al doilea rând din senzor, autonomia stă tot sub valoare (și în stilul „bar”)
    if (lab) return `<span class="has-label">${ico}<span class="tx${below}"><b${!ico && v.color ? ` class="c-${v.color}"` : ''}>${t}</b>${Array.isArray(sub) ? sub.map((x) => `<small class="rt">${esc(x)}</small>`).join('') : `<small${sub ? ' class="rt"' : ''}>${esc(lab)}</small>`}</span></span>`;
    if (ico) return `<span>${ico}${t}</span>`;
    return `<span${v.color ? ` class="c-${v.color}"` : ''}>${t}</span>`;
  }).join('');
  let clock = '';
  if (h.right) clock = `<span class="clock right">${esc(rightValue(h.right, hass))}${h.right.label ? `<small>${esc(h.right.label)}</small>` : ''}</span>`;
  else if (h.clock && now) { const c = formatClock(now); clock = `<span class="clock"><span class="ccu-ico ck" aria-hidden="true">${iconSvg('clock')}</span>${c.time}<small>${esc(c.date)}</small></span>`; }
  const n = h.values.length, size = n > 3 ? ` four${n > 4 ? ` many n${n}` : ''}` : h.values.some((x) => x.sub_entity) ? ' subs' : '';   // 4: pe un rând; 5–6: un rând pe card lat, altfel 3 pe rând
  return `<div class="ccu-head${size}" data-id="header"><span class="ccu-ico">${iconSvg(h.icon)}</span><span class="vals">${vals}</span>${clock}</div>${notes(opts.warnings)}`;
}

/** Normalizează meniul jos: items = [{ icon, label, path }] (path = adresă completă ce începe cu '/'). */
/** show_icon / show_label pe un element de meniu: doar boolean; altfel ignorat, cu avertisment. */
function navFlags(o, i, warnings) {
  const out = {};
  for (const [k, key] of [['show_icon', 'showIcon'], ['show_label', 'showLabel']]) {
    if (o[k] === undefined) continue;
    if (typeof o[k] === 'boolean') out[key] = o[k]; else warnings.push(t('Meniu #{n}: „{k}” trebuie să fie true sau false — ignorat.', { n: i + 1, k }));
  }
  return out;
}

export function normalizeNav(cfg) {
  const warnings = [];
  const items = [];
  (Array.isArray(cfg?.items) ? cfg.items : []).forEach((it, i) => {
    const o = it && typeof it === 'object' ? it : null;
    const rawPath = o && (o.path ?? o.navigation_path);
    const po = rawPath && typeof rawPath === 'object' && !Array.isArray(rawPath) ? rawPath : null;   // path: { tablet, phone, default }
    const okPath = (p) => (typeof p === 'string' && p.startsWith('/') ? p : '');
    const path = po ? okPath(po.default) : okPath(rawPath);
    const paths = o ? { tablet: okPath(o.path_tablet ?? (po && po.tablet)), phone: okPath(o.path_phone ?? (po && po.phone)) } : { tablet: '', phone: '' };
    const holds = o ? { tablet: okPath(o.hold_path_tablet), phone: okPath(o.hold_path_phone) } : { tablet: '', phone: '' };   // apăsare lungă: unde duce butonul pe fiecare dispozitiv
    const hold = o ? okPath(o.hold_path) : '';
    const back = !!o && o.back === true;   // `back: true` = „înapoi” (history.back), fără path
    if (!o || (!back && !path && !paths.tablet && !paths.phone)) { warnings.push(t('Meniu #{n}: lipsește „path” (adresă ce începe cu /) sau „back: true”.', { n: i + 1 })); return; }
    const vi = o.visible_if && typeof o.visible_if === 'object' && /^[a-z_]+\.[a-z0-9_]+$/.test(String(o.visible_if.entity)) ? { entity: o.visible_if.entity, state: String(o.visible_if.state) } : null;
    const bl = Array.isArray(o.badge) ? o.badge : (o.badge && Array.isArray(o.badge.entities) ? o.badge.entities : []);
    const mt = (Array.isArray(o.match) ? o.match : o.match ? [o.match] : []).map(okPath).filter(Boolean);
    items.push({ icon: o.icon || (back ? 'back' : 'home'), label: String(o.label ?? o.name ?? ''), path: back ? '' : path, paths: back ? { tablet: '', phone: '' } : paths, hold, holds, match: mt.length ? mt : null, device: o.device === 'tablet' || o.device === 'phone' ? o.device : '', back, visible_if: vi, badge: bl.filter((id) => typeof id === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(id)), badge_style: o.badge_style === 'light' ? 'light' : o.badge_style === 'danger' ? 'danger' : '', ...navFlags(o, i, warnings) });
  });
  return { items, warnings };
}

/** Adresa unui buton pe dispozitivul dat: path_phone / path_tablet, apoi path, apoi oricare dintre ele. */
export function navPath(it, device) {
  const p = it.paths || {};
  return p[device === 'phone' ? 'phone' : 'tablet'] || it.path || p.tablet || p.phone || '';
}

/** Adresa la apăsare lungă pe dispozitivul dat (hold_path_phone / hold_path_tablet, apoi hold_path), sau '' dacă butonul nu are. */
export function holdTarget(it, device) {
  const h = it.holds || {};
  return h[device === 'phone' ? 'phone' : 'tablet'] || it.hold || '';
}

/** Meniul de jos: o pictogramă + etichetă per element; elementul curent (după adresa paginii) e „activ”. `opts.device` = „phone” | „tablet”. */
export function renderNav(config, currentPath, opts = {}) {
  const cur = String(currentPath || '');
  const device = opts.device === 'phone' ? 'phone' : 'tablet';
  const forDevice = (it) => !it.device || it.device === device;   // `device: phone` = butonul se vede doar pe telefon
  const hit = (p) => !!p && (cur === p || cur.startsWith(p.endsWith('/') ? p : p + '/'));
  // fără `match`, butonul se aprinde pe toate paginile lui (tabletă + telefon + implicită): Home e „aprins” pe ambele pagini home
  const isOn = (it) => { if (it.back || !forDevice(it)) return false; return it.match && it.match.length ? it.match.some(hit) : [it.path, (it.paths || {}).tablet, (it.paths || {}).phone].some(hit); };
  let on = config.items.findIndex(isOn);
  const hs = opts.hass && opts.hass.states;
  // insignă: câte entități din `badge` sunt „on” (ex. persoane detectate de camere); > 0 → butonul devine roșu (alertă) ca „Persoane pe n camere”
  // un `sensor.*` numeric (ex. un contor „becuri aprinse”) adaugă valoarea lui; orice alt tip de entitate adaugă 1 când e „on”
  const cnt = (it) => (hs && it.badge ? it.badge.reduce((a, id) => { const s = hs[id]; if (!s) return a; if (id.startsWith('sensor.')) { const n = Math.round(Number(s.state)); return a + (Number.isFinite(n) && n > 0 ? n : 0); } return a + (s.state === 'on' ? 1 : 0); }, 0) : 0);
  // visible_if: { entity, state } — elementul se vede doar când entitatea are acea stare (ex. butonul „Tableta” doar pe tabletă)
  const shown = (it) => forDevice(it) && (!it.visible_if || (hs && hs[it.visible_if.entity] && String(hs[it.visible_if.entity].state) === it.visible_if.state));
  const labels = config.labels !== false;
  const html = config.items.map((it, i) => { if (!shown(it)) return ''; const n = cnt(it); const st = i === on ? 'on' : n > 0 ? (it.badge_style === 'light' ? 'lit' : 'alert') : 'off'; const lv = st === 'alert' && it.badge_style === 'danger' ? ' data-level="danger"' : '';
    const lab = it.showLabel !== undefined ? it.showLabel : labels, ico = it.showIcon !== undefined ? it.showIcon : config.show_icon !== false, wantIcon = ico || !lab;   // fără iconiță și fără text → iconița rămâne
    const badge = n > 0 ? `<b class="ccu-badge${it.badge_style === 'light' ? ' lit' : ''}${wantIcon ? '' : ' in'}">${n}</b>` : '';
    return `<button type="button" class="ccu-nav-item${wantIcon ? '' : ' no-ico'}" data-id="${i}" data-state="${st}"${lv}${st === 'on' ? ' aria-current="page"' : ''}${lab ? '' : ` aria-label="${esc(it.label)}"`}>${wantIcon ? `<span class="ccu-ico">${iconSvg(it.icon)}${wantIcon ? badge : ''}</span>` : ''}${lab ? `<span>${esc(it.label)}</span>` : ''}${wantIcon ? '' : badge}</button>`; }).join('');
  const nav = `<nav class="ccu-nav${config.compact ? ' compact' : ''}${labels ? '' : ' nolabels'}">${html}</nav>`;
  // sticky: bara rămâne fixă jos, pe ecran, cât derulezi pagina; un spațiu gol în pagină (spacer) o împiedică să acopere ultimul card
  if (config.sticky) return `${config.spacer === false ? '' : '<div class="ccu-nav-spacer"></div>'}<div class="ccu-nav-fixed">${nav}</div>${notes(opts.warnings)}`;
  return `${nav}${notes(opts.warnings)}`;
}

// ---------- persoane: avatare suprapuse într-un chip ----------
/** Adresa unei poze e acceptată doar dacă e relativă la HA („/api/image/…”, „/local/…”): fără http(s)/data/javascript, fără „//”. */
export function safePicture(u) {
  const s = typeof u === 'string' ? u.trim() : '';
  return /^\/(?!\/)[^\s"'<>\\]*$/.test(s) ? s : '';
}
const initials = (n) => { const w = String(n || '?').trim().split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); };

/** Normalizează cardul de persoane: persons = [person.x | { entity, name }], label implicit „Persoane”. */
export function normalizePeople(cfg) {
  const src = cfg && typeof cfg === 'object' ? cfg : {};
  const warnings = [], people = [];
  (Array.isArray(src.people) ? src.people : Array.isArray(src.persons) ? src.persons : []).forEach((p, i) => {
    const o = typeof p === 'string' ? { entity: p } : p && typeof p === 'object' ? { ...p } : null;
    if (!o || typeof o.entity !== 'string' || !/^[a-z_]+\.[a-z0-9_]+$/.test(o.entity)) { warnings.push(t('Persoana #{n}: entity_id lipsă sau invalid.', { n: i + 1 })); return; }
    people.push({ entity: o.entity, name: o.name ? String(o.name) : '' });
  });
  if (people.length > 6) { people.length = 6; warnings.push(t('Persoane: maximum 6; restul sunt ignorate.')); }
  return { people, label: src.label === false ? '' : (src.label ? String(src.label) : t('Persoane')), layout: src.layout === 'family' ? 'family' : 'chip', title: str(src.title) || '', summary: src.summary !== false, warnings };
}

const STATE_RO = { home: 'Acasă', not_home: 'Plecat', unknown: '—', unavailable: '—' };   // românește; la afișare trece prin t()
/** Cardul „Familia”: avatare mari cu nume și stare (Acasă / Plecat / zona în care se află). */
function renderFamily(config, hass, opts = {}) {
  const cells = config.entities.map((e, i) => {
    const s = hass && hass.states ? hass.states[e.entity] : null;
    const a = (s && s.attributes) || {};
    const name = e.name || a.friendly_name || e.entity.split('.')[1].replace(/_/g, ' ');
    const home = !!s && s.state === 'home';
    const pic = safePicture(a.entity_picture);
    const st = !s ? '—' : (STATE_RO[s.state] !== undefined ? t(STATE_RO[s.state]) : String(s.state));
    return `<div class="fm" data-id="${i}" data-entity="${esc(e.entity)}" data-home="${home ? 1 : 0}"><span class="av2">${pic ? `<img src="${esc(pic)}" alt="${esc(name)}" loading="lazy">` : esc(initials(name))}<i class="pres"></i></span><b class="nm">${esc(name.split(' ')[0])}</b><small class="stt">${esc(st)}</small></div>`;
  }).join('');
  const title = config.title ? `<div class="ccu-title">${esc(config.title)}</div>` : '';
  const notes = opts.warnings && opts.warnings.length ? `<div class="ccu-note">${opts.warnings.slice(0, 3).map(esc).join('<br>')}</div>` : '';
  const nHome = config.entities.filter((e) => hass && hass.states && hass.states[e.entity] && hass.states[e.entity].state === 'home').length;
  const sum = config.summary !== false && config.entities.length ? `<div class="fm-head" data-n="${nHome}"><i></i>${nHome === 0 ? t('Nimeni acasă') : nHome === config.entities.length ? t('Toți sunt acasă') : t('{a} din {b} acasă', { a: nHome, b: config.entities.length })}</div>` : '';
  return `<div class="ccu-card panel ccu-family">${title}${sum}<div class="fm-row" style="--n:${Math.max(1, config.entities.length)}">${cells}</div>${notes}</div>`;
}

/** Chip cu avatare suprapuse; cercul e verde pentru cine e acasă, gri pentru cine lipsește. */
export function renderPeople(config, hass, opts = {}) {
  if (config.layout === 'family') return renderFamily(config, hass, opts);
  const avs = config.entities.map((e, i) => {
    const s = hass && hass.states ? hass.states[e.entity] : null;
    const a = (s && s.attributes) || {};
    const name = e.name || a.friendly_name || e.entity.split('.')[1].replace(/_/g, ' ');
    const home = !!s && s.state === 'home';
    const pic = safePicture(a.entity_picture);
    return `<span class="av" data-id="${i}" data-entity="${esc(e.entity)}" data-home="${home ? 1 : 0}" title="${esc(name)}">${pic ? `<img src="${esc(pic)}" alt="${esc(name)}" loading="lazy">` : esc(initials(name))}</span>`;
  }).join('');
  const nHome = config.entities.filter((e) => hass && hass.states && hass.states[e.entity] && hass.states[e.entity].state === 'home').length;
  const lbl = config.label ? `<span class="lbl">${esc(config.label)}</span>` : '';
  const notes = opts.warnings && opts.warnings.length ? `<div class="ccu-note">${opts.warnings.slice(0, 3).map(esc).join('<br>')}</div>` : '';
  return `<div class="ccu-chips"><span class="ccu-chip ccu-people" data-state="${nHome ? 'on' : 'off'}" role="group" aria-label="${esc(config.label || t('Persoane'))}"><span class="av-stack">${avs}</span>${lbl}</span></div>${notes}`;
}

/**
 * Actualizează DOM-ul existent după cel nou (text + atribute), fără să-l înlocuiască. Întoarce false dacă structura diferă
 * (noduri adăugate/șterse/alt tip) — atunci apelantul înlocuiește tot. Elementele rămân aceleași: nu clipesc, păstrează animațiile
 * și ascultătorii de gesturi.
 */
export function patchNodes(o, n) {
  const oc = o.childNodes, nc = n.childNodes;
  if (!oc || !nc || oc.length !== nc.length) return false;
  for (let i = 0; i < oc.length; i++) {
    const a = oc[i], b = nc[i];
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
    if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; continue; }
    if (a.nodeType !== 1) return false;
    for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of Array.from(b.attributes)) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
    if (!patchNodes(a, b)) return false;
  }
  return true;
}
