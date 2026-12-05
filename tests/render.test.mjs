// tests/render.test.mjs — render.mjs (șabloane + patchNodes). Rulare: node tests/render.test.mjs
import { setLang } from '../src/i18n.mjs'; setLang('ro');   // testele verifică textele în română (limba sursă)
import { waveModel, esc, formatClock, defaultTap, entityModel, renderButton, renderButtons, renderChips, normalizeHeader, renderHeader, patchNodes, sparkPath, normalizeNav, renderNav, safePicture, normalizePeople, renderPeople, visibleChips, normalizeWaste, wasteModel } from '../src/render.mjs';
import { PICTURE_NAMES, PICTURE_STYLES, pictureSvg } from '../src/pictures.mjs';
import { normalizeConfig } from '../src/config.mjs';

let pass = 0, fail = 0;
const t = (n, f) => { try { const r = f(); if (r === true) { pass++; console.log('✔ ' + n); } else { fail++; console.log('✖ ' + n + ': ' + r); } } catch (e) { fail++; console.log('✖ ' + n + ': ' + e.message); } };
const has = (s, x) => s.includes(x) || `lipsește ${JSON.stringify(x)} în ${s.slice(0, 300)}`;
const not = (s, x) => !s.includes(x) || `nu trebuie ${JSON.stringify(x)} în ${s.slice(0, 300)}`;
const st = (state, attributes = {}) => ({ state, attributes });
const hass = { config: { unit_system: { temperature: '°C' } }, states: {
  'light.a': st('on', { friendly_name: 'Bucătărie' }), 'light.b': st('off'), 'lock.u': st('unlocked', { friendly_name: 'Ușă' }),
  'sensor.t': st('24.6', { unit_of_measurement: '°C', friendly_name: 'Temp' }), 'sensor.p': st('1820', { unit_of_measurement: 'W' }), 'sensor.n': st('unavailable'),
  'binary_sensor.d': st('on', { device_class: 'door' }),
} };
const cfg = (o) => normalizeConfig(o).config;

t('esc scapă & < > " \'', () => esc('<a href="x">&\'') === '&lt;a href=&quot;x&quot;&gt;&amp;&#39;' || esc('<a href="x">&\''));
t('esc: null/undefined → ""', () => esc(null) === '' && esc(undefined) === '');
t('formatClock: ora cu zero și data RO', () => { const c = formatClock(new Date(2026, 10, 14, 7, 5)); return (c.time === '07:05' && c.date === 'sâm 14 nov') || JSON.stringify(c); });
t('defaultTap: light → toggle, sensor → more-info', () => defaultTap('light.x') === 'toggle' && defaultTap('sensor.x') === 'more-info' && defaultTap('climate.x') === 'more-info');

t('model: nume din friendly_name când config nu are nume', () => { const c = cfg({ entities: ['light.a'] }); return entityModel(c.entities[0], 0, hass, c).name === 'Bucătărie' || 'nume'; });
t('model: nume din config are prioritate', () => { const c = cfg({ entities: [{ entity: 'light.a', name: 'Lampa mea' }] }); return entityModel(c.entities[0], 0, hass, c).name === 'Lampa mea' || 'nume'; });
t('model: stare on/off din hass', () => { const c = cfg({ entities: ['light.a', 'light.b'] }); return (entityModel(c.entities[0], 0, hass, c).state === 'on' && entityModel(c.entities[1], 1, hass, c).state === 'off') || 'stări'; });
t('model: entitate lipsă → unavailable și „—”', () => { const c = cfg({ entities: ['light.nu_exista'] }); const m = entityModel(c.entities[0], 0, hass, c); return (m.state === 'unavailable' && m.secondary === '—') || JSON.stringify(m); });
t('model: textul secundar e în română (fără entity_id în stare)', () => { const c = cfg({ entities: ['light.a'] }); return entityModel(c.entities[0], 0, hass, c).secondary === 'pornit' || entityModel(c.entities[0], 0, hass, c).secondary; });
t('model: lacăt deblocat = alert', () => { const c = cfg({ entities: ['lock.u'] }); return entityModel(c.entities[0], 0, hass, c).state === 'alert' || 'stare'; });
t('model: device_class din atribute (ușă deschisă → deschis)', () => { const c = cfg({ entities: ['binary_sensor.d'] }); return entityModel(c.entities[0], 0, hass, c).secondary === 'deschis' || entityModel(c.entities[0], 0, hass, c).secondary; });
t('model: praguri din config → alert', () => { const c = cfg({ entities: [{ entity: 'sensor.t', alert_above: 20 }] }); return entityModel(c.entities[0], 0, hass, c).state === 'alert' || 'stare'; });
t('model: size xs → fără text secundar, s → cu valoare', () => { const a = cfg({ density: 'xs', entities: ['sensor.t'] }); const b = cfg({ density: 's', entities: ['sensor.t'] }); return (entityModel(a.entities[0], 0, hass, a).secondary === '' && entityModel(b.entities[0], 0, hass, b).secondary !== '') || 'secundar'; });
t('model: secondary literal', () => { const c = cfg({ entities: [{ entity: 'light.a', secondary: 'Parter' }] }); return entityModel(c.entities[0], 0, hass, c).secondary === 'Parter' || 'secundar'; });
t('model: secondary din atribut', () => { const h = { states: { 'climate.c': st('heat', { current_temperature: 21.5 }) } }; const c = cfg({ entities: [{ entity: 'climate.c', secondary: { attribute: 'current_temperature', unit: '°C' } }] }); return entityModel(c.entities[0], 0, h, c).secondary === '21,5 °C' || entityModel(c.entities[0], 0, h, c).secondary; });
t('model: secondary din altă entitate climate (fără entity_id în stare) → temperatura curentă', () => { const h = { states: { 'light.l': st('on'), 'climate.c': st('heat_cool', { current_temperature: 25.5 }) } }; const c = cfg({ entities: [{ entity: 'light.l', secondary: { entity: 'climate.c' } }] }); const m = entityModel(c.entities[0], 0, h, c); return m.secondary.replace(/\u202f/g, ' ') === '25,5 °C' || m.secondary; });
t('model: secondary: false → gol', () => { const c = cfg({ entities: [{ entity: 'light.a', secondary: false }] }); return entityModel(c.entities[0], 0, hass, c).secondary === '' || 'secundar'; });
t('model: animații oprite → fără clasă a-*', () => { const c = cfg({ animations: false, entities: ['light.a'] }); return entityModel(c.entities[0], 0, hass, c).anim === '' || 'anim'; });
t('model: culori per entitate → doar variabile valide', () => { const c = cfg({ entities: [{ entity: 'light.a', colors: { on: '#ff0000', alert: 'red;x:y' } }] }); const m = entityModel(c.entities[0], 0, hass, c); return (m.style === '--ccu-on:#ff0000') || m.style; });

t('buton: markup standard', () => {
  const c = cfg({ entities: ['light.a'] }); const h = renderButton(entityModel(c.entities[0], 0, hass, c));
  return has(h, 'class="ccu-btn m chamfer"') === true && has(h, 'data-state="on"') === true && has(h, 'data-entity="light.a"') === true && has(h, '<span class="ccu-ico a-glow"><svg') === true && has(h, '<span class="ccu-name">Bucătărie</span>') === true && has(h, '<span class="ccu-sec">pornit</span>') === true || h;
});
t('buton: nume periculos scăpat', () => { const c = cfg({ entities: [{ entity: 'light.a', name: '<img src=x onerror=alert(1)>' }] }); const h = renderButton(entityModel(c.entities[0], 0, hass, c)); return not(h, '<img') === true && has(h, '&lt;img') === true || h; });
t('card: grila cu --cols și --cols-wide', () => { const h = renderButtons(cfg({ columns: 3, columns_wide: 5, entities: ['light.a'] }), hass); return has(h, '--cols:3;--cols-wide:5') === true && has(h, 'class="ccu-card"') === true || h; });
t('card: panel = panou cu chenar, implicit fără', () => has(renderButtons(cfg({ panel: true, entities: ['light.a'] }), hass), 'ccu-card panel') === true && has(renderButtons(cfg({ entities: ['light.a'] }), hass), 'class="ccu-card"') === true || 'panel');
t('card: titlu escapat', () => { const h = renderButtons(cfg({ title: '<b>x</b>', entities: ['light.a'] }), hass); return has(h, '<div class="ccu-title">&lt;b&gt;') === true || h; });
t('card: avertismente afișate (max 3), escapate', () => { const h = renderButtons(cfg({ entities: ['light.a'] }), hass, { warnings: ['a<b', '2', '3', '4'] }); return has(h, 'ccu-note') === true && has(h, 'a&lt;b') === true && not(h, '>4<') === true || h; });
t('card: hass nul nu aruncă (toate „—”)', () => { const h = renderButtons(cfg({ entities: ['light.a'] }), null); return has(h, 'data-state="unavailable"'); });
t('card: nicio entitate → grilă goală, fără excepție', () => has(renderButtons({ entities: [] }, hass), 'ccu-grid'));
t('card: coloane invalide → 2', () => has(renderButtons({ columns: 99, entities: [] }, hass), '--cols:2;'));

t('chips: markup', () => { const h = renderChips(cfg({ entities: ['light.a'] }), hass); return has(h, 'class="ccu-chips"') === true && has(h, 'class="ccu-chip"') === true && has(h, 'role="button"') === true || h; });
t('chips: show_state adaugă starea', () => { const h = renderChips(cfg({ entities: [{ entity: 'light.a', show_state: true }] }), hass); return has(h, '<b>pornit</b>'); });

t('header: normalizare — max 6 valori, culori valide', () => {
  const r = normalizeHeader({ values: ['sensor.p', { entity: 'sensor.t', color: 'roz' }, 'sensor.n', 'light.a', 'sensor.p', 'sensor.t', 'sensor.n'] });
  return (r.header.values.length === 6 && r.header.values[1].color === undefined && r.warnings.length === 2) || JSON.stringify(r);
});
t('header: clasa după numărul de valori (3, 4, 5, 6)', () => {
  const cls = (n) => /class="(ccu-head[^"]*)"/.exec(renderHeader({ header: normalizeHeader({ values: Array(n).fill('sensor.p') }).header }, hass, null))[1];
  const got = [3, 4, 5, 6].map(cls).join('|');
  return got === 'ccu-head|ccu-head four|ccu-head four many n5|ccu-head four many n6' || got;
});
// ---- header: 4 valori și al doilea rând din alt senzor (`sub_entity`) ----
const hs = { states: { 'sensor.w': { state: '542', attributes: { unit_of_measurement: 'W' } }, 'sensor.kwh': { state: '7.4', attributes: { unit_of_measurement: 'kWh' } }, 'sensor.big': { state: '1830', attributes: { unit_of_measurement: 'W' } } } };
const rs = (v, subs) => renderHeader({ header: normalizeHeader({ values: [].concat(v) }).header }, hs, null, subs ? { subs } : {});
t('header: clasa „four” doar la 4 valori', () => has(rs(['sensor.w', 'sensor.w', 'sensor.w', 'sensor.w']), 'class="ccu-head four"') === true && not(rs(['sensor.w', 'sensor.w', 'sensor.w']), 'four') === true);
t('header sub_entity: al doilea rând din alt senzor, cu text opțional', () => { const h = rs({ entity: 'sensor.w', sub_entity: 'sensor.kwh', sub_label: 'azi' }); return (/<small class="sub">7,40 kWh<i> azi<\/i><\/small>/.test(h) && h.includes('tx has-sub')) || h; });
t('header sub_entity: fără sub_label doar valoarea', () => has(rs({ entity: 'sensor.w', sub_entity: 'sensor.kwh' }), '<small class="sub">7,40 kWh</small>'));
t('header sub_entity: W ≥ 1000 → kW și pe rândul de jos', () => has(rs({ entity: 'sensor.w', sub_entity: 'sensor.big' }), '<small class="sub">1,83 kW</small>'));
t('header sub_entity: ține locul etichetei', () => not(rs({ entity: 'sensor.w', label: 'Rețea', sub_entity: 'sensor.kwh' }), 'Rețea'));
t('header sub_entity: autonomia are prioritate', () => { const h = rs({ entity: 'sensor.w', sub_entity: 'sensor.kwh' }, ['~19 h']); return (h.includes('~19 h') && !h.includes('7,40')) || h; });
t('header sub_entity: autonomia de lângă stă și ea sub valoare', () => { const h = rs([{ entity: 'sensor.w', sub_entity: 'sensor.kwh' }, 'sensor.w'], ['', '~19 h']); return (h.match(/tx has-sub/g) || []).length === 2 || h; });
t('header fără sub_entity: autonomia rămâne ca înainte', () => not(rs(['sensor.w'], ['~19 h']), 'has-sub'));
t('header sub_entity: senzor lipsă → „—”', () => has(rs({ entity: 'sensor.w', sub_entity: 'sensor.lipsa' }), '<small class="sub">—</small>'));
t('header sub_entity: invalid → avertisment, rămâne eticheta', () => { const r = normalizeHeader({ values: [{ entity: 'sensor.w', sub_entity: '<img>', label: 'x' }] }); return (r.warnings.length === 1 && r.header.values[0].sub_entity === undefined) || JSON.stringify(r); });
t('header sub_label: escapat', () => has(rs({ entity: 'sensor.w', sub_entity: 'sensor.kwh', sub_label: '<img src=x>' }), '&lt;img src=x&gt;'));
// ---- header: imagine în loc de iconiță ----
const hp = { states: { 'sensor.a': { state: '5', attributes: { entity_picture: '/api/image/serve/abc/512x512' } }, 'sensor.b': { state: '6', attributes: {} }, 'sensor.x': { state: '7', attributes: { entity_picture: 'https://exemplu.ro/x.png' } } } };
const rp = (v) => renderHeader({ header: normalizeHeader({ values: [v] }).header }, hp, null);
t('header imagine: show_picture → imaginea entității', () => has(rp({ entity: 'sensor.a', icon: 'bolt', show_picture: true }), '<span class="ccu-ico pic"><img src="/api/image/serve/abc/512x512" alt="" loading="lazy"></span>'));
t('header imagine: picture_square → clasa „sq”, implicit rotundă', () => (rp({ entity: 'sensor.a', show_picture: true, picture_square: true }).includes('class="ccu-ico pic sq"') && !rp({ entity: 'sensor.a', show_picture: true }).includes('pic sq')) || 'clasă greșită');
t('header imagine: implicit rămâne iconița', () => not(rp({ entity: 'sensor.a', icon: 'bolt' }), '<img'));
t('header imagine: adresa scrisă are prioritate și pornește singură', () => has(rp({ entity: 'sensor.a', picture: '/local/solar.png' }), 'src="/local/solar.png"'));
t('header imagine: show_picture false o oprește', () => not(rp({ entity: 'sensor.a', picture: '/local/solar.png', show_picture: false }), '<img'));
t('header imagine: fără imagine rămâne iconița', () => { const h = rp({ entity: 'sensor.b', icon: 'bolt', color: 'ok', show_picture: true }); return (!h.includes('<img') && h.includes('<span class="ccu-ico c-ok"><svg')) || h; });
t('header imagine: adresă externă a entității ignorată', () => not(rp({ entity: 'sensor.x', icon: 'bolt', show_picture: true }), '<img'));
t('header imagine: adresă scrisă invalidă → avertisment', () => { const bad = ['https://a.ro/x.png', '//a.ro/x.png', 'javascript:alert(1)', '/x" onerror="a']; const r = bad.map((p) => normalizeHeader({ values: [{ entity: 'sensor.a', picture: p }] })); return r.every((n) => n.warnings.length === 1 && n.header.values[0].picture === undefined && !n.header.values[0].usePicture) || JSON.stringify(r); });
t('header imagine: merge cu al doilea rând', () => { const h = rp({ entity: 'sensor.a', show_picture: true, sub_entity: 'sensor.b' }); return (h.includes('ccu-ico pic') && h.includes('<small class="sub">')) || h; });
// ---- header: pozele incluse în card și animația lor ----
const ha = { states: { 'sensor.w': { state: '410', attributes: { unit_of_measurement: 'W' } }, 'sensor.idle': { state: '3', attributes: { unit_of_measurement: 'W' } }, 'sensor.kw': { state: '-1.4', attributes: { unit_of_measurement: 'kW' } }, 'sensor.days': { state: '3', attributes: { unit_of_measurement: 'days' } }, 'switch.s': { state: 'on', attributes: {} }, 'cover.g': { state: 'closed', attributes: {} }, 'sensor.soc': { state: '50', attributes: { unit_of_measurement: '%' } }, 'sensor.p': { state: '-900', attributes: { unit_of_measurement: 'W' } } } };
const ra = (v) => renderHeader({ header: normalizeHeader({ values: [].concat(v) }).header }, ha, null);
const runs = (v) => ra(v).includes('data-run="1"');
t('header poză: ccu:nume desenează SVG-ul, fără <img>', () => { const h = ra({ entity: 'sensor.w', picture: 'ccu:washer' }); return (h.includes('<svg class="ccup flat s-duo p-washer"') && !h.includes('<img') && h.includes('ccu-ico pic')) || h.slice(0, 200); });
t('header poză: nume necunoscut → avertisment și iconița rămâne', () => { const r = normalizeHeader({ values: [{ entity: 'sensor.w', icon: 'bolt', picture: 'ccu:nimic' }] }); return (r.warnings.length === 1 && !r.header.values[0].usePicture) || JSON.stringify(r); });
t('header poză: toate cele 18 se desenează în toate stilurile', () => { const bad = []; for (const n of PICTURE_NAMES) for (const st of PICTURE_STYLES) { const s = pictureSvg(n, 1, st); if (!s.startsWith('<svg') || !s.includes('s-' + st) || /undefined|NaN|\[object/.test(s) || (s.match(/<[^>]+>/g) || []).some((tag) => (tag.match(/\sstyle=/g) || []).length > 1)) bad.push(n + ' ' + st); } return (PICTURE_NAMES.length === 18 && !bad.length) || bad.slice(0, 5).join(); });
t('header poză: fără casetă (clasa flat, fără dreptunghi de fond)', () => { const h = ra({ entity: 'sensor.w', picture: 'ccu:washer', picture_square: true }); return (h.includes('ccu-ico pic flat') && !h.includes(' sq') && !h.includes('<rect width="100"')) || h.slice(0, 200); });
t('header poză: stil implicit duoton, apoi cel al antetului, apoi al valorii', () => { const one = (head, v) => renderHeader({ header: normalizeHeader({ ...head, values: [{ entity: 'sensor.w', picture: 'ccu:washer', ...v }] }).header }, ha, null); return (one({}, {}).includes('s-duo') && one({ picture_style: 'line' }, {}).includes('s-line') && one({ picture_style: 'line' }, { picture_style: 'graphite' }).includes('s-graphite')) || 'stil greșit'; });
t('header poză: stil necunoscut → avertisment', () => { const n = normalizeHeader({ picture_style: 'neon', values: [{ entity: 'sensor.w', picture: 'ccu:washer', picture_style: 'x' }] }); return (n.warnings.length === 2 && n.header.picture_style === 'duo') || JSON.stringify(n.warnings); });
t('header poză: culoarea coșului (nume, cod, implicit verde)', () => { const w = (c) => ra({ entity: 'sensor.days', picture: 'ccu:waste', ...(c ? { picture_color: c } : {}) }); return (w('yellow').includes('#f2c230') && w('#8e44ad').includes('#8e44ad') && w().includes('#2fa86e')) || 'culoare greșită'; });
t('header poză: culoare invalidă nu ajunge în pagină', () => { const n = normalizeHeader({ values: [{ entity: 'sensor.days', picture: 'ccu:waste', picture_color: 'red"><img' }] }); return (n.warnings.length === 1 && n.header.values[0].picture_color === undefined) || JSON.stringify(n); });
t('header poză: degradeuri cu id diferit pe același card', () => { const ids = [...ra([{ entity: 'sensor.w', picture: 'ccu:washer' }, { entity: 'sensor.w', picture: 'ccu:washer' }]).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); return (ids.length > 0 && new Set(ids).size === ids.length) || ids.join(); });
t('header poză: se mișcă peste 10 W și peste 0,01 kW (și negativ)', () => runs({ entity: 'sensor.w', picture: 'ccu:washer' }) && runs({ entity: 'sensor.kw', picture: 'ccu:grid' }) || 'nu se mișcă');
t('header poză: stă sub prag, la zile și la „closed”', () => (!runs({ entity: 'sensor.idle', picture: 'ccu:washer' }) && !runs({ entity: 'sensor.days', picture: 'ccu:waste' }) && !runs({ entity: 'cover.g', picture: 'ccu:garage' })) || 'se mișcă degeaba');
t('header poză: active_entity decide', () => runs({ entity: 'sensor.idle', picture: 'ccu:washer', active_entity: 'switch.s' }) && runs({ entity: 'sensor.idle', picture: 'ccu:waste', active_entity: 'sensor.days' }) && !runs({ entity: 'sensor.w', picture: 'ccu:garage', active_entity: 'cover.g' }) || 'active_entity ignorat');
t('header poză: picture_static și animate_always', () => (!runs({ entity: 'sensor.w', picture: 'ccu:washer', picture_static: true }) && runs({ entity: 'sensor.idle', picture: 'ccu:washer', animate_always: true })) || 'opțiuni ignorate');
t('header poză: bateria se mișcă doar cât se încarcă', () => { const v = { entity: 'sensor.soc', picture: 'ccu:battery', runtime_load: 'sensor.w', runtime_capacity_kwh: 10, runtime_power: 'sensor.p' }; return (runs(v) && !runs({ ...v, runtime_power_invert: true }) && !runs({ entity: 'sensor.soc', picture: 'ccu:battery' })) || 'greșit'; });
t('header: valoare invalidă eliminată', () => { const r = normalizeHeader({ values: ['fara_punct'] }); return (r.header.values.length === 0 && r.warnings.length === 1) || JSON.stringify(r); });
t('header: W ≥ 1000 → kW', () => has(renderHeader({ header: normalizeHeader({ values: ['sensor.p'] }).header }, hass, new Date(2026, 10, 14, 19, 17)), '1,82 kW'));
t('header: ceas și dată', () => { const h = renderHeader({ header: normalizeHeader({ values: [] }).header }, hass, new Date(2026, 10, 14, 19, 17)); return has(h, '19:17<small>sâm 14 nov</small>'); });
t('header: clock:false → fără ceas', () => not(renderHeader({ header: normalizeHeader({ clock: false, values: [] }).header }, hass, new Date()), 'class="clock"'));
t('header: senzor indisponibil → „—”', () => has(renderHeader({ header: normalizeHeader({ values: ['sensor.n'] }).header }, hass, null), '<span>—</span>'));
t('header: clasă de culoare cu token', () => has(renderHeader({ header: normalizeHeader({ values: [{ entity: 'sensor.p', color: 'accent' }] }).header }, hass, null), 'class="c-accent"'));

// ---- header: valoare în dreapta (temperatura exterioară) în locul ceasului ----
const hx = { config: { unit_system: { temperature: '°C' } }, states: { 'sensor.ext': st('7.14', { unit_of_measurement: '°C' }), 'weather.acasa': st('cloudy', { temperature: 6.5 }), 'sensor.bad': st('unknown') } };
const rh = (right, now = new Date(2026, 10, 14, 19, 17)) => renderHeader({ header: normalizeHeader({ values: [], right }).header }, hx, now);
t('header dreapta: temperatura în loc de ceas', () => { const h = rh({ entity: 'sensor.ext', label: 'afară' }); return has(h, 'class="clock right">7,1 °C<small>afară</small>') === true && not(h, '19:17') === true || h; });
t('header dreapta: formă scurtă (șir)', () => has(rh('sensor.ext'), '7,1 °C'));
t('header dreapta: din atribut (weather.temperature)', () => has(rh({ entity: 'weather.acasa', attribute: 'temperature' }), '6,5 °C'));
t('header dreapta: decimals 0', () => has(rh({ entity: 'sensor.ext', decimals: 0 }), '>7 °C'));
t('header dreapta: stare necunoscută → „—”', () => has(rh({ entity: 'sensor.bad' }), '>—'));
t('header dreapta: entitate lipsă → „—”', () => has(rh({ entity: 'sensor.nu_exista' }), '>—'));
t('header dreapta: label escapat', () => has(rh({ entity: 'sensor.ext', label: '<i>' }), '&lt;i&gt;'));
t('header dreapta: entity_id invalid → avertisment + ceas', () => { const r = normalizeHeader({ right: { entity: 'xyz' } }); return (r.header.right === null && r.header.clock === true && r.warnings.length === 1) || JSON.stringify(r); });
t('header dreapta: dezactivează ceasul', () => normalizeHeader({ right: 'sensor.ext' }).header.clock === false || 'ceas activ');

// ---- climate (aer condiționat): culoare după mod + ventilator care se învârte ----
const ac = (state, attrs = {}) => ({ states: { 'climate.ac': st(state, { friendly_name: 'AC', ...attrs }) } });
const acChip = (h, extra = {}) => renderChips(cfg({ entities: [{ entity: 'climate.ac', icon: 'mdi:air-conditioner', ...extra }] }), h);
t('climate: iconița ac are grupul .rot și clasa a-fan', () => { const h = acChip(ac('cool')); return has(h, 'a-fan') === true && has(h, 'class="rot"') === true || h; });
t('climate: răcire → data-mode=cool, data-run=1', () => { const h = acChip(ac('cool')); return has(h, 'data-mode="cool"') === true && has(h, 'data-run="1"') === true || h; });
t('climate: încălzire → data-mode=heat', () => has(acChip(ac('heat')), 'data-mode="heat"'));
t('climate: auto și heat_cool → data-mode=auto', () => has(acChip(ac('auto')), 'data-mode="auto"') === true && has(acChip(ac('heat_cool')), 'data-mode="auto"') === true || 'auto');
t('climate: oprit → data-run=0, stare off', () => { const h = acChip(ac('off')); return has(h, 'data-run="0"') === true && has(h, 'data-state="off"') === true || h; });
t('climate: pornit (chiar și hvac_action=idle) → ventilatorul se învârte (run=1), ca la vechiul badge', () => { const h = acChip(ac('cool', { hvac_action: 'idle' })); return has(h, 'data-run="1"') === true && has(h, 'data-mode="cool"') === true || h; });
t('climate: oprit → run=0', () => has(acChip(ac('off', {})), 'data-run="0"') === true || 'off');
t('climate: hvac_action=cooling → run=1', () => has(acChip(ac('cool', { hvac_action: 'cooling' })), 'data-run="1"'));
t('climate: indisponibil → nu se învârte', () => has(acChip(ac('unavailable')), 'data-run="0"'));
t('climate: animații oprite → fără a-fan', () => not(renderChips(cfg({ animations: false, entities: [{ entity: 'climate.ac', icon: 'mdi:air-conditioner' }] }), ac('cool')), 'a-fan'));
t('climate: și pe butoane', () => has(renderButtons(cfg({ entities: [{ entity: 'climate.ac', icon: 'mdi:air-conditioner' }] }), ac('heat')), 'data-mode="heat"'));
t('non-climate: fără data-mode', () => not(renderChips(cfg({ entities: ['light.a'] }), hass), 'data-mode'));

// ---- icon_color, toggle, erou (xl) cu delta + sparkline, meniu jos ----
t('icon_color valid → data-ic', () => has(renderButtons(cfg({ entities: [{ entity: 'light.a', icon_color: 'yellow' }] }), hass), 'data-ic="yellow"'));
t('icon_color invalid ignorat', () => not(renderButtons(cfg({ entities: [{ entity: 'light.a', icon_color: 'roz;x' }] }), hass), 'data-ic'));
t('toggle: doar pe size l', () => has(renderButtons(cfg({ entities: [{ entity: 'light.a', size: 'l', toggle: true }] }), hass), 'class="ccu-sw"') === true && not(renderButtons(cfg({ entities: [{ entity: 'light.a', size: 'm', toggle: true }] }), hass), 'ccu-sw') === true || 'toggle');
t('erou xl: valoarea mare în <b>, unitatea alături', () => { const h = renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl' }] }), hass); return has(h.replace(/ /g, ' '), '<b>1,82</b> kW'); });
t('erou xl: delta cu săgeată și direcție', () => { const h2 = { states: { ...hass.states, 'sensor.d': st('-0.36', { unit_of_measurement: 'kW' }) } }; const h = renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl', delta: { entity: 'sensor.d' } }] }), h2); return has(h, 'data-dir="down">▼ −0,36 kW') === true || has(h, 'data-dir="down">▼ -0,36 kW') || h; });
t('erou xl: delta text literal', () => has(renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl', delta: { text: '+2 %' } }] }), hass), 'data-dir="up">▲ +2 %'));
t('delta ignorat pe alte mărimi', () => not(renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'm', delta: { text: '+2 %' } }] }), hass), 'ccu-delta'));
t('spark: slot gol fără date, cu date → path', () => { const c = cfg({ entities: [{ entity: 'sensor.p', size: 'xl', spark: { hours: 6 } }] }); return has(renderButtons(c, hass), 'class="ccu-spark"') === true && has(renderButtons(c, hass, { sparks: { 'sensor.p': { line: 'M0 0 L1 1', fill: 'M0 0 Z' } } }), 'd="M0 0 L1 1"') === true || 'spark'; });
t('sparkPath: < 2 puncte → gol', () => sparkPath([1]).line === '' && sparkPath([]).line === '' && sparkPath(['x', 'y']).line === '' || 'gol');
t('sparkPath: coordonate în viewBox, fără NaN', () => { const r = sparkPath([5, 1, 9, 3, 7, 2, 8, 4]); const nums = (r.line.match(/-?\d+\.?\d*/g) || []).map(Number); return (nums.length >= 16 && nums.every((n) => Number.isFinite(n) && n >= 0 && n <= 100) && !/NaN/.test(r.fill)) || r.line; });
t('sparkPath: serie constantă nu dă NaN', () => !/NaN/.test(sparkPath([3, 3, 3, 3]).line) || 'NaN');
t('sparkPath: peste 40 de puncte → exact 40', () => (sparkPath(Array.from({ length: 1000 }, (_, i) => i)).line.match(/[ML]/g) || []).length === 40 || 'puncte');
t('header: valoare cu iconiță colorată', () => has(renderHeader({ header: normalizeHeader({ values: [{ entity: 'sensor.p', icon: 'battery', color: 'ok' }] }).header }, hass, null), '<span class="ccu-ico c-ok"><svg'));
t('nav: normalizare cere path cu /', () => { const r = normalizeNav({ items: [{ icon: 'home', label: 'Home', path: '/d/home' }, { label: 'x', path: 'fara' }, 5] }); return (r.items.length === 1 && r.warnings.length === 2) || JSON.stringify(r); });
t('nav: elementul curent e activ (exact și sub-pagină)', () => { const c = normalizeNav({ items: [{ icon: 'home', label: 'Home', path: '/d/home' }, { icon: 'sun', label: 'Solar', path: '/d/solar' }] }); const h = renderNav(c, '/d/solar/detalii'); return has(h, 'data-id="1" data-state="on"') === true && has(h, 'data-id="0" data-state="off"') === true || h; });
t('nav: /d/home nu activează /d/home2', () => has(renderNav(normalizeNav({ items: [{ icon: 'home', label: 'H', path: '/d/home' }] }), '/d/home2'), 'data-state="off"'));
t('nav: etichetă escapată', () => has(renderNav(normalizeNav({ items: [{ icon: 'home', label: '<b>', path: '/x' }] }), '/'), '&lt;b&gt;'));
t('nav: gol → fără excepție', () => has(renderNav(normalizeNav({}), '/'), 'ccu-nav'));

t('W ≥ 1000 → kW în butoane (auto_kw)', () => { const h = renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'l' }] }), hass).replace(/ /g, ' '); return has(h, '1,82 kW'); });
t('auto_kw: false păstrează W', () => has(renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'l', auto_kw: false }] }), hass).replace(/ /g, ' '), '1 820 W'));
t('active: true → verde chiar la senzor fără praguri', () => has(renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl', active: true }] }), hass), 'data-state="on"'));
t('active: true nu activează o entitate indisponibilă', () => has(renderButtons(cfg({ entities: [{ entity: 'sensor.n', active: true }] }), hass), 'data-state="unavailable"'));
// ---- persoane ----
const ph = { states: { 'person.ana': st('home', { friendly_name: 'Ana Pop', entity_picture: '/api/image/serve/abc/512x512' }), 'person.dan': st('not_home', { friendly_name: 'Dan' }), 'person.eva': st('home', { friendly_name: 'Eva', entity_picture: 'https://evil.example/x.png' }) } };
const pc = (o) => { const n = normalizePeople(o); return { entities: n.people, label: n.label }; };
t('safePicture: doar căi relative', () => safePicture('/api/image/serve/a/b') === '/api/image/serve/a/b' && safePicture('/local/x.png') === '/local/x.png' || 'valid');
t('safePicture: respinge http(s), //, data, javascript, ghilimele', () => ['https://a.b/x.png', '//evil.com/x', 'data:image/png;base64,AA', 'javascript:alert(1)', '/x" onerror="1', ' ', '', null, 5, '/a b'].every((u) => safePicture(u) === '') || 'respins');
t('persoane: normalizare, max 6, invalid eliminat', () => { const n = normalizePeople({ people: ['person.a', 'fara_punct', { entity: 'person.b', name: 'B' }, ...Array.from({ length: 6 }, (_, i) => 'person.x' + i)] }); return (n.people.length === 6 && n.warnings.length === 2) || JSON.stringify(n.warnings); });
t('persoane: eticheta implicită „Persoane”, label:false o scoate', () => normalizePeople({ people: [] }).label === 'Persoane' && normalizePeople({ people: [], label: false }).label === '' || 'label');
t('persoane: acasă = cerc verde, plecat = gri', () => { const h = renderPeople(pc({ people: ['person.ana', 'person.dan'] }), ph); return (h.includes('data-home="1"') && h.includes('data-home="0"') && h.includes('data-state="on"')) || h; });
t('persoane: poza relativă apare, cea externă nu (inițiale)', () => { const h = renderPeople(pc({ people: ['person.ana', 'person.eva'] }), ph); return (h.includes('src="/api/image/serve/abc/512x512"') && !h.includes('evil.example') && h.includes('>E<')) || h; });
t('persoane: inițiale din nume (Ana Pop → AP, Dan → D)', () => { const h = renderPeople(pc({ people: ['person.ana', 'person.dan'] }), { states: { 'person.ana': st('home', { friendly_name: 'Ana Pop' }), 'person.dan': st('home', { friendly_name: 'Dan' }) } }); return (h.includes('>AP<') && h.includes('>D<')) || h; });
t('persoane: nimeni acasă → chip off', () => has(renderPeople(pc({ people: ['person.dan'] }), ph), 'data-state="off"'));
t('persoane: hass nul / entitate lipsă nu aruncă', () => has(renderPeople(pc({ people: ['person.nu_exista'] }), null), 'data-home="0"') === true && has(renderPeople(pc({ people: ['person.nu_exista'] }), ph), 'data-home="0"') === true || 'hass nul');
t('persoane: nume periculos scăpat', () => { const h = renderPeople(pc({ people: [{ entity: 'person.dan', name: '<img src=x onerror=1>' }] }), ph); return (!h.includes('<img src=x') && h.includes('&lt;img')) || h; });
t('persoane: etichetă escapată', () => has(renderPeople(pc({ people: ['person.dan'], label: '<b>' }), ph), '&lt;b&gt;'));

t('YAML: header `color: on` (boolean true) → token „on”, fără avertisment', () => { const r = normalizeHeader({ values: [{ entity: 'sensor.p', color: true }] }); return (r.header.values[0].color === 'on' && r.warnings.length === 0) || JSON.stringify(r); });
// ---- cum era „Tableta”: grupuri (lumini aprinse), alerte, CAMERE (grup de senzori), Familia ----
const gh = { states: { 'group.l': st('on', { entity_id: ['light.a', 'light.b', 'light.c'] }), 'light.a': st('on'), 'light.b': st('on'), 'light.c': st('off'), 'group.w': st('off', { entity_id: ['binary_sensor.w1'] }), 'binary_sensor.w1': st('off'),
  'group.smoke': st('on', { entity_id: ['binary_sensor.s1'] }), 'binary_sensor.s1': st('on'),
  'binary_sensor.c1': st('on'), 'binary_sensor.c2': st('off'), 'binary_sensor.c3': st('on') } };
t('chip count: câte lumini sunt aprinse din group', () => { const c = cfg({ entities: [{ entity: 'group.l', icon: 'mdi:lightbulb', count: true }] }); const h = renderChips(c, gh); return (h.includes('<b>2</b>') && h.includes('data-state="on"')) || h; });
t('chip count: cu nume explicit apare și numele', () => has(renderChips(cfg({ entities: [{ entity: 'group.l', name: 'Lumini', count: true }] }), gh), '<b>2</b> Lumini'));
t('chip count: fără nume explicit nu repetă numele automat', () => !renderChips(cfg({ entities: [{ entity: 'group.l', count: true }] }), gh).includes('>l<') || 'nume');
t('chip hide_off: dispare când grupul nu e on', () => { const c = cfg({ entities: [{ entity: 'group.w', hide_off: true, count: true }, { entity: 'group.l', hide_off: true, count: true }] }); const h = renderChips(c, gh); return ((h.match(/class="ccu-chip"/g) || []).length === 1 && h.includes('data-entity="group.l"') && !h.includes('group.w')) || h; });
t('chip hide_off: data-id rămâne indexul din config', () => { const c = cfg({ entities: [{ entity: 'group.w', hide_off: true }, { entity: 'group.l', hide_off: true }] }); return has(renderChips(c, gh), 'data-id="1"'); });
t('chip on_as: alert → fum/scurgere = alertă, nu „activ”', () => has(renderChips(cfg({ entities: [{ entity: 'group.smoke', on_as: 'alert', icon: 'mdi:fire' }] }), gh), 'data-state="alert"'));
t('buton group: oricare membru on → alertă + text cu {n}', () => { const c = cfg({ entities: [{ entity: 'binary_sensor.c1', name: 'CAMERE', group: ['binary_sensor.c1', 'binary_sensor.c2', 'binary_sensor.c3'], group_text: 'Persoane pe {n} camere', group_idle: 'Fără activitate' }] }); const h = renderButtons(c, gh); return (h.includes('data-state="alert"') && h.includes('Persoane pe 2 camere')) || h; });
t('buton group: niciun membru on → off + text de repaus', () => { const c = cfg({ entities: [{ entity: 'binary_sensor.c2', name: 'CAMERE', group: ['binary_sensor.c2'], group_idle: 'Fără activitate' }] }); const h = renderButtons(c, gh); return (h.includes('data-state="off"') && h.includes('Fără activitate')) || h; });
t('buton group: id-uri invalide ignorate, fără excepție', () => { const c = cfg({ entities: [{ entity: 'binary_sensor.c2', group: ['fara_punct', 5, null] }] }); return renderButtons(c, gh).includes('ccu-btn') || 'excepție'; });
const fh = { states: { 'person.a': st('home', { friendly_name: 'Ana Pop', entity_picture: '/api/image/serve/x/512x512' }), 'person.b': st('not_home', { friendly_name: 'Maria' }), 'person.c': st('Penny', { friendly_name: 'Dan' }) } };
const fc = (o) => { const n = normalizePeople(o); return { entities: n.people, label: n.label, layout: n.layout, title: n.title }; };
t('familia: layout family, titlu, avatare mari cu nume și stare', () => { const h = renderPeople(fc({ layout: 'family', title: 'Familia', people: ['person.a', 'person.b', 'person.c'] }), fh); return (h.includes('ccu-family') && h.includes('class="ccu-title">Familia') && h.includes('>Ana<') && h.includes('>Acasă<') && h.includes('>Plecat<') && h.includes('>Penny<') && h.includes('src="/api/image/serve/x/512x512"')) || h.slice(0, 300); });
t('familia: acasă = data-home 1, altfel 0; --n = numărul de persoane', () => { const h = renderPeople(fc({ layout: 'family', people: ['person.a', 'person.b'] }), fh); return (h.includes('data-home="1"') && h.includes('data-home="0"') && h.includes('--n:2')) || h; });
t('familia: layout necunoscut → chip', () => normalizePeople({ layout: 'zzz', people: [] }).layout === 'chip');
t('familia: fără poză → inițiale; fără hass nu aruncă', () => has(renderPeople(fc({ layout: 'family', people: ['person.b'] }), fh), '>M<') === true && has(renderPeople(fc({ layout: 'family', people: ['person.x'] }), null), 'data-home="0"') === true || 'inițiale');
t('familia: nume periculos scăpat', () => { const h = renderPeople(fc({ layout: 'family', people: [{ entity: 'person.b', name: '<img src=x onerror=1>' }] }), fh); return !h.includes('<img src=x') || 'XSS'; });

t('nav sticky: bara e fixă, cu spațiu rezervat în pagină', () => { const c = normalizeNav({ items: [{ icon: 'home', label: 'H', path: '/d/h' }] }); const h = renderNav({ ...c, sticky: true }, '/d/h'); return (h.includes('class="ccu-nav-spacer"') && h.includes('class="ccu-nav-fixed"') && h.includes('data-state="on"')) || h; });
t('nav fără sticky: doar bara, fără spacer', () => { const c = normalizeNav({ items: [{ icon: 'home', label: 'H', path: '/d/h' }] }); const h = renderNav({ ...c }, '/d/h'); return (!h.includes('ccu-nav-fixed') && !h.includes('spacer') && h.includes('<nav class="ccu-nav">')) || h; });
t('grilă: --min-tile 168 px pentru plăci m, 240 pentru l, 0 pentru s/xs/xl', () => {
  const g = (size) => renderButtons(cfg({ entities: [{ entity: 'light.a', size }] }), hass).match(/--min-tile:(\d+)px/)[1];
  return (g('m') === '168' && g('l') === '240' && g('s') === '0' && g('xs') === '0' && g('xl') === '0') || [g('m'), g('l'), g('s')].join();
});
t('grilă: --min-tile = cea mai mare dintre plăcile din card', () => renderButtons(cfg({ entities: [{ entity: 'light.a', size: 's' }, { entity: 'light.b', size: 'l' }] }), hass).includes('--min-tile:240px'));
// ---- chips ascunse nu ocupă loc ----
const hh = { states: { 'climate.a': st('off'), 'climate.b': st('heat'), 'switch.s': st('unavailable'), 'weather.w': st('rainy', { temperature: 9.4, temperature_unit: '°C' }), 'sensor.fl': st('34', { unit_of_measurement: '°C' }), 'sensor.fl2': st('25', { unit_of_measurement: '°C' }) } };
t('visibleChips: doar cele „on”/alertă când au hide_off', () => visibleChips(cfg({ entities: [{ entity: 'climate.a', hide_off: true }, { entity: 'climate.b', hide_off: true }, { entity: 'switch.s', hide_off: true }] }), hh) === 1 || 'număr');
t('visibleChips: toate ascunse → 0 (cardul se ascunde)', () => visibleChips(cfg({ entities: [{ entity: 'climate.a', hide_off: true }, { entity: 'switch.s', hide_off: true }] }), hh) === 0);
t('visibleChips: fără hide_off se văd toate', () => visibleChips(cfg({ entities: ['climate.a', 'switch.s'] }), hh) === 2);
t('chip cu prag: apare doar peste alert_above (ex. se simte >32°)', () => visibleChips(cfg({ entities: [{ entity: 'sensor.fl', alert_above: 32, hide_off: true }] }), hh) === 1 && visibleChips(cfg({ entities: [{ entity: 'sensor.fl2', alert_above: 32, hide_off: true }] }), hh) === 0 || 'prag');
t('chip weather: icon după condiție și text RO + temperatură', () => { const h = renderChips(cfg({ entities: [{ entity: 'weather.w', show_state: true }] }), hh); const txt = h.replace(/\u202f/g, ' '); return (h.includes('data-state="off"') && txt.includes('<b>Ploaie 9,40°</b>') || txt.includes('Ploaie 9,4°')) && h.includes('<svg') || txt.slice(0, 300); });
t('chip weather: stare neutră (off), nu „activ”', () => has(renderChips(cfg({ entities: [{ entity: 'weather.w' }] }), hh), 'data-state="off"'));

// ---- meniu: insignă pe „Cam” ----
const nh = (on) => ({ states: Object.fromEntries(['binary_sensor.c1', 'binary_sensor.c2', 'binary_sensor.c3'].map((id, i) => [id, st(i < on ? 'on' : 'off')])) });
const navCfg = normalizeNav({ items: [{ icon: 'home', label: 'House', path: '/x/0' }, { icon: 'camera', label: 'Cam', path: '/x/camere', badge: ['binary_sensor.c1', 'binary_sensor.c2', 'binary_sensor.c3', 'nu valid'] }] });
t('nav: badge se normalizează (ids invalide dispar)', () => navCfg.items[1].badge.length === 3 && navCfg.items[0].badge.length === 0 || 'badge');
t('nav: fără persoane → fără insignă, stare off', () => { const h = renderNav(navCfg, '/x/0', { hass: nh(0) }); return !h.includes('ccu-badge') && !h.includes('data-state="alert"') || h; });
const lc = normalizeNav({ items: [{ icon: 'bulb', label: 'Lights', path: '/x/lights', badge: ['sensor.lights_on'], badge_style: 'light' }] });
const lh = (v) => ({ states: { 'sensor.lights_on': st(v) } });
t('nav lumini: un senzor numeric dă numărul din insignă, galben (lit), nu alertă', () => { const h = renderNav(lc, '/x/0', { hass: lh('7') }); return (h.includes('<b class="ccu-badge lit">7</b>') && h.includes('data-state="lit"') && !h.includes('alert')) || h; });
t('nav lumini: 0 becuri aprinse → fără insignă; senzor lipsă / text → fără erori', () => { const a = renderNav(lc, '/x/0', { hass: lh('0') }); const b = renderNav(lc, '/x/0', { hass: lh('unavailable') }); const c = renderNav(lc, '/x/0', { hass: { states: {} } }); return !a.includes('ccu-badge') && !b.includes('ccu-badge') && !c.includes('ccu-badge') && !/NaN|undefined/.test(a + b + c) || 'fără insignă'; });
t('nav lumini: o listă de entități + un senzor se adună', () => { const c2 = normalizeNav({ items: [{ icon: 'bulb', label: 'L', path: '/x/l', badge: ['sensor.lights_on', 'light.a', 'switch.b'], badge_style: 'light' }] }); const h = renderNav(c2, '/x/0', { hass: { states: { 'sensor.lights_on': st('2'), 'light.a': st('on'), 'switch.b': st('off') } } }); return h.includes('>3</b>') || h; });
t('nav: 2 persoane → insignă „2” + alertă', () => { const h = renderNav(navCfg, '/x/0', { hass: nh(2) }); return h.includes('<b class="ccu-badge">2</b>') && h.includes('data-state="alert"') || h; });
t('nav: pagina curentă rămâne „on” dar are insigna', () => { const h = renderNav(navCfg, '/x/camere', { hass: nh(1) }); return h.includes('data-state="on"') && h.includes('ccu-badge') || h; });
t('chip ventilator pornit → data-run=1; oprit → fără', () => { const c = (s) => renderChips(cfg({ entities: [{ entity: 'switch.f', icon: 'mdi:fan' }] }), { states: { 'switch.f': st(s) } }); return c('on').includes('data-run="1"') && !c('off').includes('data-run') || 'run'; });

// ---- chips noi: show_if, on_states, text_map, gunoi ----
const mh = { states: { 'sensor.g1': st('Ultima zi', { days_left: 1 }), 'sensor.g2': st('unavailable', { days_left: -1 }), 'sensor.g3': st('Mai ai 5 zile', { days_left: 5 }),
  'sensor.wash': st('spinning'), 'sensor.wash2': st('power_off'), 'sensor.rem': st(new Date(Date.now() + 38 * 60000 + 20000).toISOString()), 'switch.fan': st('on') } };
t('show_if: se vede când days_left ≥ 0; ascuns la -1/unavailable', () => visibleChips(cfg({ entities: [{ entity: 'sensor.g1', show_if: { attribute: 'days_left', min: 0 } }, { entity: 'sensor.g2', show_if: { attribute: 'days_left', min: 0 } }, { entity: 'sensor.g3', show_if: { attribute: 'days_left', min: 0 } }] }), mh) === 2 || 'număr');
t('show_if: alert când days_left ≤ alert_at', () => { const h = renderChips(cfg({ entities: [{ entity: 'sensor.g1', show_if: { attribute: 'days_left', min: 0, alert_at: 1 } }, { entity: 'sensor.g3', show_if: { attribute: 'days_left', min: 0, alert_at: 1 } }] }), mh); return has(h, 'data-state="alert"') && has(h, 'data-state="on"') || h; });
t('on_states: starea text „spinning” = on, „power_off” = off (hide_off)', () => visibleChips(cfg({ entities: [{ entity: 'sensor.wash', on_states: ['spinning'], hide_off: true }, { entity: 'sensor.wash2', on_states: ['spinning'], hide_off: true }] }), mh) === 1 || 'nr');
t('text_map + secondary entity: „Centrifugă · 38 min”', () => { const h = renderChips(cfg({ entities: [{ entity: 'sensor.wash', on_states: ['spinning'], show_state: true, text_map: { spinning: 'Centrifugă' }, secondary: { entity: 'sensor.rem' } }] }), mh); return /<b>Centrifugă · 3[789] min<\/b>/.test(h) || h; });
t('ventilator (switch on) → data-run=1 și clasa a-fan', () => { const h = renderChips(cfg({ entities: [{ entity: 'switch.fan', icon: 'mdi:fan' }] }), mh); return has(h, 'data-run="1"') && has(h, 'a-fan') || h; });
const W = normalizeWaste({ calendar: 'calendar.g', next_days: 1, hide_today_after: '11:00', patterns: [{ match: 'Gunoi: Menajer', label: 'Menajer', icon: 'mdi:trash-can', exact: true }, { match: 'Gunoi: Plastic', label: 'Plastic', icon: 'mdi:recycle', exact: true }] });
const d = (n) => { const x = new Date(2026, 10, 14 + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const evs = [{ summary: 'Gunoi: Menajer', start: d(0) }, { summary: 'Gunoi: Plastic', start: d(1) }, { summary: 'Gunoi: Carton', start: d(1) }, { summary: 'Gunoi: Plastic', start: d(3) }, { summary: 'Gunoi: Menajer', start: d(-1) }];
t('gunoi: azi + mâine, doar patternurile; nu D+3, nu ieri', () => { const m = wasteModel(W, evs, new Date(2026, 10, 14, 8, 0)); return m.length === 2 && m[0].diff === 0 && m[1].diff === 1 || JSON.stringify(m); });
t('gunoi: azi dispare după 11:00', () => { const m = wasteModel(W, evs, new Date(2026, 10, 14, 11, 30)); return m.length === 1 && m[0].label === 'Plastic' || JSON.stringify(m); });
t('gunoi: se desenează chips azi=alert, mâine=on', () => { const h = renderChips({ entities: [], waste: W }, {}, { events: evs, now: new Date(2026, 10, 14, 8, 0) }); return has(h, 'Menajer <b>azi</b>') && has(h, 'Plastic <b>mâine</b>') && has(h, 'data-state="alert"') || h; });
t('gunoi: calendar invalid → null; fără evenimente → nimic', () => normalizeWaste({ calendar: 'x' }) === null && wasteModel(W, undefined) .length === 0 || 'invalid');

// ---- meniu: back, visible_if, labels, compact ----
const bn = normalizeNav({ items: [{ back: true, label: 'Înapoi' }, { icon: 'tablet', label: 'Tableta', path: '/d/calm', visible_if: { entity: 'sensor.bm', state: 'Tableta' } }, { icon: 'home', label: 'Home', path: '/d/0' }, { label: 'x' }] });
t('nav: back fără path e valid; element fără path/back avertizat', () => bn.items.length === 3 && bn.items[0].back === true && bn.items[0].icon === 'back' && bn.warnings.length === 1 || JSON.stringify(bn));
t('nav: visible_if — ascuns când starea nu se potrivește, vizibil când da', () => { const off = renderNav(bn, '/d/0', { hass: { states: { 'sensor.bm': st('Telefon') } } }); const on = renderNav(bn, '/d/0', { hass: { states: { 'sensor.bm': st('Tableta') } } }); return !off.includes('Tableta') && on.includes('Tableta') && off.includes('Înapoi') && off.includes('Home') || 'vis'; });
t('nav: data-id păstrează indexul din config chiar dacă un element e ascuns', () => { const off = renderNav(bn, '/d/0', { hass: { states: {} } }); return off.includes('data-id="2"') && !off.includes('data-id="1"') || off; });
t('nav: labels:false → fără etichete; compact → clasa compact; spacer:false → fără spacer', () => { const h = renderNav({ ...bn, labels: false, compact: true, sticky: true, spacer: false }, '/d/0', { hass: { states: {} } }); return h.includes('nolabels') && h.includes('compact') && !h.includes('<span>Home</span>') && !h.includes('ccu-nav-spacer') || h; });
t('nav: back nu e niciodată „activ”', () => !renderNav(bn, '/', { hass: { states: {} } }).includes('data-id="0" data-state="on"') || 'on');

// ---- patchNodes cu un DOM fals minimal ----
function el(name, attrs = {}, kids = []) {
  const n = { nodeType: 1, nodeName: name, childNodes: kids, _a: { ...attrs },
    get attributes() { return Object.entries(this._a).map(([name, value]) => ({ name, value })); },
    hasAttribute(k) { return k in this._a; }, getAttribute(k) { return this._a[k]; }, setAttribute(k, v) { this._a[k] = v; }, removeAttribute(k) { delete this._a[k]; } };
  return n;
}
const tx = (v) => ({ nodeType: 3, nodeName: '#text', nodeValue: v, childNodes: [] });
t('patchNodes: text și atribute actualizate pe același nod', () => {
  const span = el('SPAN', { class: 'a' }, [tx('1')]); const o = el('DIV', {}, [span]);
  const n = el('DIV', {}, [el('SPAN', { class: 'b', 'data-x': '1' }, [tx('2')])]);
  const ok = patchNodes(o, n);
  return (ok === true && o.childNodes[0] === span && span._a.class === 'b' && span._a['data-x'] === '1' && span.childNodes[0].nodeValue === '2') || 'nu s-a actualizat pe loc';
});
t('patchNodes: atribut dispărut e scos', () => { const s = el('SPAN', { a: '1', b: '2' }); const o = el('DIV', {}, [s]); patchNodes(o, el('DIV', {}, [el('SPAN', { a: '1' })])); return !('b' in s._a) || 'a rămas'; });
t('patchNodes: număr de copii diferit → false', () => patchNodes(el('DIV', {}, [el('A')]), el('DIV', {}, [el('A'), el('A')])) === false);
t('patchNodes: alt tip de nod → false', () => patchNodes(el('DIV', {}, [el('A')]), el('DIV', {}, [el('B')])) === false);
t('patchNodes: două randări cu valori diferite păstrează nodurile', () => {
  const dummy = (txt) => el('DIV', {}, [el('BUTTON', { 'data-state': txt }, [tx(txt)])]);
  const o = dummy('off'); const btn = o.childNodes[0]; const r = patchNodes(o, dummy('on'));
  return (r === true && o.childNodes[0] === btn && btn._a['data-state'] === 'on' && btn.childNodes[0].nodeValue === 'on') || 'noduri înlocuite';
});

// ---- ce se vede pe buton: show_icon / show_name / show_value / show_state / state_style / state_labels ----
const html = (c, i = 0) => renderButton(entityModel(c.entities[i], i, hass, c));
t('conținut: implicit = ca până acum (iconiță, nume, valoare; fără stare, fără aria-label, aceeași clasă)', () => {
  const h = html(cfg({ entities: ['light.a'] }));
  return (h.includes('class="ccu-ico') && h.includes('class="ccu-name"') && h.includes('class="ccu-sec"') && !h.includes('ccu-st') && !h.includes('aria-label') && h.includes('class="ccu-btn m chamfer"')) || h;
});
t('conținut: show_state → linia de stare cu punct + text, clasa has-st', () => {
  const h = html(cfg({ show_state: true, entities: ['light.a'] }));
  return (h.includes('class="ccu-st" data-style="dot"><i></i><span class="t">Pornit</span>') && h.includes('has-st')) || h;
});
t('conținut: state_style: text → fără punct', () => { const h = html(cfg({ show_state: true, state_style: 'text', entities: ['light.a'] })); return (h.includes('data-style="text"') && !h.includes('<i></i>')) || h; });
t('conținut: textul stării după stare: oprit → „Oprit”, lacăt deblocat (alert) → „Atenție”', () => {
  const c = cfg({ show_state: true, entities: ['light.b', 'lock.u'] });
  return (html(c, 0).includes('>Oprit<') && html(c, 1).includes('>Atenție<')) || [html(c, 0), html(c, 1)];
});
t('conținut: senzor numeric nu e „pornit/oprit” (fără linie de stare); la alertă apare „Atenție”', () => {
  const c = cfg({ show_state: true, entities: ['sensor.t', { entity: 'sensor.t', alert_above: 20 }] });
  return (!html(c, 0).includes('ccu-st') && html(c, 1).includes('>Atenție<')) || [html(c, 0), html(c, 1)];
});
t('conținut: entitate indisponibilă → „Indisponibil”', () => html(cfg({ show_state: true, entities: ['light.nu_exista'] })).includes('>Indisponibil<') || 'lipsește');
t('conținut: show_icon false → fără iconiță, clasa no-ico', () => { const h = html(cfg({ show_icon: false, entities: ['light.a'] })); return (!h.includes('ccu-ico') && h.includes('no-ico') && h.includes('ccu-name')) || h; });
t('conținut: show_name false → fără nume, aria-label cu numele, starea și valoarea', () => {
  const h = html(cfg({ show_name: false, show_state: true, entities: ['sensor.t'] }));
  return (!h.includes('class="ccu-name"') && h.includes('no-name') && h.includes('aria-label="Temp, 24,6 °C"')) || h;
});
t('conținut: show_value false → fără valoare; aria-label păstrează valoarea', () => {
  const h = html(cfg({ show_value: false, entities: ['sensor.t'] }));
  return (!h.includes('class="ccu-sec"') && h.includes('aria-label="Temp, 24,6 °C"')) || h;
});
t('conținut: pe buton suprascrie cardul (card: fără nume, buton: cu nume)', () => {
  const c = cfg({ show_name: false, entities: ['light.a', { entity: 'light.b', show_name: true }] });
  return (!html(c, 0).includes('class="ccu-name"') && html(c, 1).includes('class="ccu-name"')) || 'prioritate';
});
t('conținut: state_labels pe card și pe buton (butonul câștigă)', () => {
  const c = cfg({ show_state: true, state_labels: { on: 'Aprins', off: 'Stins' }, entities: ['light.a', { entity: 'light.b', state_labels: { off: 'Închis' } }, 'light.b'] });
  return (html(c, 0).includes('>Aprins<') && html(c, 1).includes('>Închis<') && html(c, 2).includes('>Stins<')) || [html(c, 0), html(c, 1), html(c, 2)];
});
t('conținut: textele de stare sunt scăpate (fără injecție HTML)', () => {
  const h = html(cfg({ show_state: true, state_labels: { on: '<img src=x onerror=alert(1)>' }, entities: ['light.a'] }));
  return (!h.includes('<img') && h.includes('&lt;img')) || h;
});
t('conținut: toate mărimile desenează linia de stare când e cerută', () => ['xs', 's', 'm', 'l', 'xl'].every((s) => html(cfg({ show_state: true, entities: [{ entity: 'light.a', size: s }] })).includes('ccu-st')) || 'o mărime nu are linia');
t('conținut: cu show_value false valoarea nu mai e în model.secondary dar rămâne în valueText', () => { const c = cfg({ show_value: false, entities: ['sensor.t'] }); const m = entityModel(c.entities[0], 0, hass, c); return (m.secondary === '' && m.valueText === '24,6 °C') || JSON.stringify([m.secondary, m.valueText]); });
t('conținut: renderButtons păstrează opțiunile de card în toate butoanele', () => { const o = renderButtons(cfg({ show_state: true, entities: ['light.a', 'light.b'] }), hass); return ((o.match(/ccu-st"/g) || []).length === 2) || 'număr'; });

// ---- etapa 4: val luminos (wave) ----
t('wave: nu apare implicit', () => !renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl' }] }), hass).includes('ccu-wave'));
t('wave: pe xl cu wave: true apare SVG-ul și clasa has-wave', () => { const h = renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl', wave: true }] }), hass); return (h.includes('class="ccu-wave"') && h.includes('has-wave')) || h; });
t('wave: pe butoane mici (m) nu apare, chiar dacă e cerut', () => !renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'm', wave: true }] }), hass).includes('ccu-wave'));
t('wave: setat pe card se aplică cardurilor xl; entitatea îl poate opri', () => { const a = renderButtons(cfg({ wave: true, entities: [{ entity: 'sensor.p', size: 'xl' }] }), hass), b = renderButtons(cfg({ wave: true, entities: [{ entity: 'sensor.p', size: 'xl', wave: false }] }), hass); return (a.includes('ccu-wave') && !b.includes('ccu-wave')) || 'card/entitate'; });
t('wave: SVG-ul e decorativ (aria-hidden) și fără filtre', () => { const h = renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl', wave: true }] }), hass); return (h.includes('class="ccu-wave"') && h.includes('aria-hidden="true"') && !h.includes('<filter')) || 'svg'; });

// ---- etapa 6: starea „selectat” ----
t('nav: elementul curent are aria-current="page", celelalte nu', () => { const h = renderNav(normalizeNav({ items: [{ icon: 'home', label: 'A', path: '/d/a' }, { icon: 'sun', label: 'B', path: '/d/b' }] }), '/d/a'); return ((h.match(/aria-current="page"/g) || []).length === 1 && h.indexOf('aria-current') < h.indexOf('>B<')) || h; });
t('nav: fără pagină curentă, niciun aria-current', () => !renderNav(normalizeNav({ items: [{ icon: 'home', label: 'A', path: '/d/a' }] }), '/x').includes('aria-current'));
// ---- etapa 7: pericol (danger) separat de atenție ----
const dh = (extra, state) => { const h2 = { states: { ...hass.states, 'sensor.t': st(state, { unit_of_measurement: '°C' }) } }; return renderButtons(cfg({ entities: [{ entity: 'sensor.t', ...extra }] }), h2); };
t('danger: implicit nicio alertă nu are data-level', () => !dh({ alert_above: 20 }, '25').includes('data-level'));
t('danger: danger: true face din alertă pericol (data-state alert + data-level danger)', () => { const h = dh({ alert_above: 20, danger: true }, '25'); return (h.includes('data-state="alert"') && h.includes('data-level="danger"')) || h; });
t('danger: danger: true fără alertă nu schimbă nimic', () => !dh({ alert_above: 20, danger: true }, '10').includes('data-level'));
t('danger: danger_above trece peste alert_above (alertă de pericol)', () => { const a = dh({ alert_above: 20, danger_above: 30 }, '25'), b = dh({ alert_above: 20, danger_above: 30 }, '35'); return (!a.includes('data-level') && b.includes('data-level="danger"') && b.includes('data-state="alert"')) || [a, b]; });
t('danger: danger_below funcționează și cu 0 (zero e prag valid)', () => dh({ danger_below: 0 }, '-5').includes('data-level="danger"') && !dh({ danger_below: 0 }, '5').includes('data-level') || 'zero');
t('danger: prag nenumeric sau boolean e ignorat', () => !dh({ danger_above: 'mare', danger_below: true }, '99').includes('data-level'));
t('danger: și chips-urile primesc data-level', () => renderChips(cfg({ entities: [{ entity: 'sensor.t', alert_above: 1, danger: true }] }), { states: { ...hass.states, 'sensor.t': st('5', {}) } }).includes('data-level="danger"') || 'chip');
t('nav: badge_style danger → data-level pe element; fără badge nu', () => { const c = normalizeNav({ items: [{ icon: 'home', label: 'A', path: '/a', badge: ['binary_sensor.x'], badge_style: 'danger' }] }); const on = renderNav(c, '/z', { hass: { states: { 'binary_sensor.x': { state: 'on' } } } }), off = renderNav(c, '/z', { hass: { states: { 'binary_sensor.x': { state: 'off' } } } }); return (on.includes('data-level="danger"') && !off.includes('data-level')) || [on, off]; });
// ---- etapa 8: show_* pe chips și meniu ----
const chipH = (extra, card) => renderChips(cfg({ ...(card || {}), entities: [{ entity: 'light.a', name: 'Lampa', ...extra }] }), hass);
t('chip: implicit iconiță + nume (neschimbat)', () => { const h = chipH({}); return (h.includes('ccu-ico') && h.includes('Lampa') && !h.includes('aria-label')) || h; });
t('chip: show_name false → fără nume, cu aria-label, iconița rămâne', () => { const h = chipH({ show_name: false }); return (h.includes('ccu-ico') && !h.includes('>Lampa') && h.includes('aria-label="Lampa"')) || h; });
t('chip: show_icon false → fără iconiță, numele rămâne', () => { const h = chipH({ show_icon: false }); return (!h.includes('ccu-ico') && h.includes('Lampa')) || h; });
t('chip: fără icon și fără nume și fără valoare → iconița rămâne (chip nu rămâne gol)', () => chipH({ show_icon: false, show_name: false }).includes('ccu-ico') || 'gol');
t('chip: setarea de pe card se aplică, entitatea o poate suprascrie', () => { const a = chipH({}, { show_name: false }), b = chipH({ show_name: true }, { show_name: false }); return (!a.includes('>Lampa') && b.includes('Lampa')) || [a, b]; });
t('chip: fără nume dar cu valoare (show_state) arată doar valoarea', () => { const h = chipH({ show_name: false, show_state: true }); return (!h.includes('>Lampa') && h.includes('<b>')) || h; });
const navH = (cfgN, items) => renderNav({ ...normalizeNav({ items }), ...cfgN }, '/a');
const NI = [{ icon: 'home', label: 'Acasă', path: '/a' }, { icon: 'sun', label: 'Solar', path: '/b' }];
t('nav: implicit iconiță + text (neschimbat)', () => { const h = navH({}, NI); return (h.includes('ccu-ico') && h.includes('>Solar<') && !h.includes('aria-label') && !h.includes('no-ico')) || h; });
t('nav: show_icon false pe card → doar text, fără iconițe', () => { const h = navH({ show_icon: false }, NI); return (!h.includes('ccu-ico') && h.includes('>Solar<') && h.includes('no-ico')) || h; });
t('nav: show_label false pe un element → iconiță + aria-label, fără text', () => { const h = navH({}, [{ ...NI[0], show_label: false }, NI[1]]); return (h.includes('aria-label="Acasă"') && !h.includes('>Acasă<') && h.includes('>Solar<')) || h; });
t('nav: fără iconiță și fără text → iconița rămâne', () => navH({}, [{ ...NI[0], show_icon: false, show_label: false }]).includes('ccu-ico') || 'gol');
t('nav: show_icon nebooleană → ignorat, cu avertisment', () => { const n = normalizeNav({ items: [{ ...NI[0], show_icon: 'nu' }] }); return (n.items[0].showIcon === undefined && n.warnings.length === 1) || JSON.stringify(n); });
t('nav: insigna rămâne vizibilă și fără iconiță', () => { const n = normalizeNav({ items: [{ ...NI[0], show_icon: false, badge: ['binary_sensor.x'] }] }); const h = renderNav({ ...n }, '/z', { hass: { states: { 'binary_sensor.x': { state: 'on' } } } }); return (h.includes('ccu-badge') && !h.includes('ccu-ico')) || h; });
// ---- revizuire finală ----
t('wave: două carduri xl au id-uri de gradient diferite (fără dubluri în același DOM)', () => { const h = renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl', wave: true }, { entity: 'sensor.d', size: 'xl', wave: true }] }), hass); const ids = [...h.matchAll(/ id="(ccu-wv-[^"]+)"/g)].map((m) => m[1]); return (ids.length === 4 && new Set(ids).size === 4) || ids.join(); });
t('opțiuni noi cu valori nesănătoase nu aruncă (butoane, chips, meniu)', () => {
  const junk = [null, undefined, 0, -1, '', 'x', NaN, Infinity, [], {}, true, false, () => 1];
  for (const j of junk) {
    const e = { entity: 'sensor.p', size: 'xl', wave: j, danger: j, danger_above: j, danger_below: j, show_icon: j, show_name: j, show_value: j, show_state: j, state_style: j, state_labels: j };
    renderButtons(cfg({ ...e, entities: [e] }), hass); renderChips(cfg({ ...e, entities: [e] }), hass);
    renderNav(normalizeNav({ show_icon: j, items: [{ icon: j, label: j, path: '/a', show_icon: j, show_label: j, badge: j, badge_style: j }] }), '/a', { hass });
  }
  return true;
});
// ---- cyberpunk: selectat, pericol, element decorativ, val ----
t('selected: entitatea cu selected: true primește data-sel; implicit nu', () => renderButtons(cfg({ entities: [{ entity: 'light.a', selected: true }] }), hass).includes('data-sel="1"') && !renderButtons(cfg({ entities: ['light.a'] }), hass).includes('data-sel') || 'sel');
t('buton: are elementul decorativ ccu-cut (ascuns de CSS fără efecte), aria-hidden', () => { const h = renderButtons(cfg({ entities: ['light.a'] }), hass); return h.includes('<i class="ccu-cut" aria-hidden="true"></i>') || h; });
t('wave: diamantul ccu-wd apare doar cu wave', () => renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl', wave: true }] }), hass).includes('ccu-wd') && !renderButtons(cfg({ entities: [{ entity: 'sensor.p', size: 'xl' }] }), hass).includes('ccu-wd') || 'wd');
t('danger: textul stării e „Alertă”, nu „Atenție”; state_labels îl poate schimba', () => { const a = dh({ alert_above: 20, danger: true, show_state: true }, '25'), b = dh({ alert_above: 20, show_state: true }, '25'), c = dh({ alert_above: 20, danger: true, show_state: true, state_labels: { alert: 'Pericol' } }, '25'); return (a.includes('Alertă') && b.includes('Atenție') && c.includes('Pericol')) || [a, b, c]; });
// ---- val luminos din datele zilei ----
const H = 3600e3, DAY0 = new Date(2026, 10, 24).getTime();
const bell = (h) => (h < 6 || h > 19 ? 0 : Math.round(3200 * Math.sin(((h - 6) / 13) * Math.PI)));
const rowsTo = (hEnd) => { const r = []; for (let h = 0; h <= hEnd; h += 0.25) r.push([DAY0 + h * H, bell(h)]); return r; };
t('waveModel: fără date → null (se folosește forma decorativă)', () => waveModel([], DAY0) === null && waveModel(null, DAY0) === null && waveModel([[NaN, 1], 'x', null], DAY0) === null);
t('waveModel: nicio producție azi → linie plată, idle, fără vârf', () => { const m = waveModel([[DAY0, 0], [DAY0 + 6 * H, 0]], DAY0 + 7 * H); return (m.idle === true && m.peak === null && m.fill === '' && m.k === 0) || JSON.stringify(m); });
t('waveModel: la 15:00 vârful (13:00) e în dreapta, curba are valori valide, k = producția de acum / maximul zilei', () => { const m = waveModel(rowsTo(15), DAY0 + 15 * H); return (!m.idle && m.peak.x > 68 && m.peak.x < 88 && !/NaN|Infinity/.test(m.d + m.fill) && Math.abs(m.k - bell(15) / 3200) < 0.05) || JSON.stringify(m); });
t('waveModel: la 09:00 (dimineața) vârful e la marginea dreaptă, adică chiar „acum”', () => { const m = waveModel(rowsTo(9), DAY0 + 9 * H); return (m.peak.x > 85 && m.k > 0.9) || JSON.stringify(m); });
t('waveModel: după apus (producție 0 acum) curba zilei rămâne, dar stinsă (k mic), cu vârf la ~13:00', () => { const m = waveModel(rowsTo(22), DAY0 + 22 * H); return (!m.idle && m.k <= 0.13 && m.peak.x > 35 && m.peak.x < 65) || JSON.stringify(m); });
t('waveModel: o singură valoare pozitivă și date prea puține nu aruncă', () => { for (const r of [[[DAY0, 5]], [[DAY0, 5], [DAY0 + 1, 5]], [[DAY0 + 10 * H, 1], [DAY0 + 10 * H, 1]]]) { const m = waveModel(r, DAY0 + 11 * H); if (!m || /NaN|Infinity/.test(m.d)) return JSON.stringify(m); } return true; });
t('renderButton: wave cu istoric → --wk și vârful (ccu-wd) pozitionat din date; fără istoric → forma decorativă (fără stil inline)', () => {
  const c = cfg({ entities: [{ entity: 'sensor.p', size: 'xl', wave: true }] });
  const a = renderButtons(c, hass, { sparks: { 'wave:sensor.p': rowsTo(15) }, now: DAY0 + 15 * H }), b = renderButtons(c, hass, {});
  return (/--wk:\d\.\d\d/.test(a) && /class="ccu-wd" aria-hidden="true" style="left:[\d.]+%;top:[\d.]+%"/.test(a) && b.includes('class="ccu-wd" aria-hidden="true"></i>') && !/--wk/.test(b)) || [a.slice(0, 200), b.slice(0, 100)];
});
t('renderButton: wave fără producție azi → clasa idle și niciun vârf', () => { const c = cfg({ entities: [{ entity: 'sensor.p', size: 'xl', wave: true }] }); const a = renderButtons(c, hass, { sparks: { 'wave:sensor.p': [[DAY0, 0], [DAY0 + H, 0]] }, now: DAY0 + 2 * H }); return (a.includes('ccu-wave idle') && !a.includes('ccu-wd')) || a.slice(0, 200); });
console.log(`\n${pass} / ${pass + fail} teste OK`);
process.exit(fail ? 1 : 0);
