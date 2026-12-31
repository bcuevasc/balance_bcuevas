/* ==========================================================================
   ByFINANCE · BÚNKER SCADA — motor.js  V16.0
   Motor único para index.html (PC) y mobile.html (móvil).
   La lógica financiera, Firestore y el dibujado viven aquí; los HTML solo
   ponen el layout. Compatible con Bunker Connector (bunkerengine.gs v14.8)
   y con los documentos históricos: solo agrega campos, no migra nada.
   ========================================================================== */
(function () {
'use strict';

/* 0. CONFIGURACIÓN -------------------------------------------------------- */
const CFG = {
  firebase: { apiKey: "AIzaSyBiYETN_JipXWhMq9gKz-2Pap-Ce4ZJNAI", authDomain: "finanzas-bcuevas.firebaseapp.com", projectId: "finanzas-bcuevas" },
  owner: "bvhcc94@gmail.com",
  connector: "https://script.google.com/macros/s/AKfycbwKlub0qrv8_d24ZuyKKNryqOw1E68xv1_JvPOoEUc6W8TICllFfodNcwkigQE_7AuoNg/exec",
  usdRespaldo: 950,
  diaCorteTC: 20
};

// Semáforos. Editables desde "Reglas"; se guardan en parametros/reglas.
const REGLAS_BASE = { fijaMax: 50, fugaMax: 5, tcMax: 15, ahorroMeta: 10, hormigaMax: 5000, arrastreOn: true, arrastreDesde: '2027_0' };

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MES3 = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

const CATS = [
  ['Infraestructura (Depto)', '🏢', 'Infraestructura (Depto)', 'fijo'],
  ['Gastos Fijos (Búnker)', '🏠', 'Carga Fija (Base)', 'fijo'],
  ['Flota & Movilidad', '🚙', 'Vehículo (costos fijos)', 'fijo'],
  ['Suscripciones', '📱', 'Suscripciones', 'fijo'],
  ['Alimentación & Supermercado', '🛒', 'Supermercado', 'variable'],
  ['Comida Necesaria', '🍲', 'Comida Necesaria', 'variable'],
  ['Transporte & Logística', '🚗', 'Transporte y Combustible', 'variable'],
  ['Mantenimiento Hardware (Salud)', '💊', 'Salud', 'variable'],
  ['Mantenimiento Personal', '🧴', 'Mto. Personal', 'variable'],
  ['Hogar & Búnker', '🛠️', 'Compras Hogar', 'variable'],
  ['Ocio & Experiencias', '🎸', 'Ocio & Experiencias', 'variable'],
  ['Red de Apoyo (Familia)', '🫂', 'Red de Apoyo', 'variable'],
  ['Dopamina & Antojos', '🍔', 'Dopamina (Fugas)', 'variable'],
  ['Pago TC / Línea', '🏦', 'Pago TC / Línea', 'deuda'],
  ['Gasto Tarjeta de Crédito', '💳', 'Compra con TC', 'tc'],
  ['Transferencia Propia / Ahorro', '🐷', 'Ahorro', 'ahorro'],
  ['Cuentas por Cobrar (Activos)', '🤝', 'Por Cobrar', 'cxc'],
  ['Transferencia Recibida', '📲', 'Transf. Recibida', 'ingreso'],
  ['Ingreso Adicional', '💰', 'Ingreso Extra', 'ingreso'],
  ['Ruido de Sistema', '⚙️', 'Ruido de Sistema', 'variable'],
  ['Sin Categoría', '❓', 'Sin Categoría', 'variable']
].map(([id, em, label, grupo]) => ({ id, em, label, grupo }));
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));

const TIPOS = [
  ['Gasto', 'Gasto variable'], ['Gasto Fijo', 'Gasto fijo'], ['Ingreso', 'Ingreso extra'],
  ['Sueldo', 'Sueldo (ya contado)'], ['Ahorro', 'Ahorro'], ['Por Cobrar', 'Préstamo (por cobrar)'],
  ['Traspaso Interno', 'Entre mis cuentas']
];

// Autopiloto de la carga manual (texto ya sin tildes ni mayúsculas).
const AUTOPILOTO = [
  [/\b(comision|mantencion (bancaria|(de )?(la )?cuenta)|mantencion$)/, 'Gastos Fijos (Búnker)', 0],
  [/\b(pedidosya|uber ?eats|rappi|mcdonalds|burger|starbucks|sushi|pizza|helado|cine|concierto|cafe)\b/, 'Dopamina & Antojos', 100],
  [/\bpago (de )?(la )?(tarjeta|linea|tc)\b/, 'Pago TC / Línea', 0],
  [/\b(revision tecnica|seguro (de )?auto|permiso (de )?circulacion|mecanico|lavado auto)\b/, 'Flota & Movilidad', 0],
  [/\b(uber|didi|cabify|pasaje|bus|buses|turbus|metro|copec|shell|aramco|peaje|tag|autopase|estacionamiento|bencina)\b/, 'Transporte & Logística', 0],
  [/\b(dividendo|arriendo|gastos comunes|ggcc|contribuciones|hipotecario|luz|agua|gas|internet|udec|cae|enel)\b/, 'Infraestructura (Depto)', 0],
  [/\b(netflix|spotify|hbo|disney|youtube|prime|icloud|google|vtr|wom|entel|movistar)\b/, 'Suscripciones', 0],
  [/\b(jumbo|lider|unimarc|santa isabel|panaderia|carniceria|feria|minimarket|tottus|supermercado)\b/, 'Alimentación & Supermercado', 0],
  [/\b(casino|colacion|almuerzo|desayuno|comida)\b/, 'Comida Necesaria', 0],
  [/\b(peluqueria|barberia|corte (de )?pelo|skincare|perfume|aseo personal|crema)\b/, 'Mantenimiento Personal', 0],
  [/\b(farmacia|cruz verde|salcobrand|doctor|consulta|integramedica|medico|ahumada|padel|gym|gimnasio)\b/, 'Mantenimiento Hardware (Salud)', 0],
  [/\b(ahorro|inversion|fintual|deposito)\b/, 'Transferencia Propia / Ahorro', 0]
];

// Compromisos del Día Cero. Mantiene las llaves de parametros/gastos_fijos_base.
const PLAN_BASE = [
  { key: 'arriendo', label: 'Arriendo', cat: 'Infraestructura (Depto)', def: 330000, re: /arriendo|\bmarconi\b/ },
  { key: 'udec', label: 'UDEC 2024', cat: 'Infraestructura (Depto)', def: 48000, re: /\budec\b|universidad de concepcion/ },
  { key: 'cae', label: 'CAE', cat: 'Infraestructura (Depto)', def: 38742, re: /\bcae\b|credito con aval|comision ingresa/ },
  { key: 'ggcc', label: 'Gastos Comunes', cat: 'Infraestructura (Depto)', def: 63220, re: /gastos? comunes|\bggcc\b|condominio/ },
  { key: 'luz', label: 'Luz', cat: 'Infraestructura (Depto)', def: 20000, re: /^luz( depto| casa)?$|\b(cuenta|pago)( de)?( la)? luz\b|\benel\b|\bcge\b|chilquinta|frontel|saesa/ },
  { key: 'agua', label: 'Agua', cat: 'Infraestructura (Depto)', def: 8000, re: /^agua( depto| casa)?$|\b(cuenta|pago)( de)?( el)? agua\b|aguas (andinas|del|araucania|antofagasta|magallanes)|essbio|esval|nuevosur/ },
  { key: 'gas', label: 'Gas', cat: 'Infraestructura (Depto)', def: 0, re: /^gas( depto| casa)?$|\b(cuenta|pago)( de)?( el)? gas\b|abastible|lipigas|gasco|metrogas/ },
  { key: 'celu', label: 'Celu Mío', cat: 'Suscripciones', def: 13990, re: /\bwom\b|\bentel\b|\bclaro\b|movistar/ },
  { key: 'madre', label: 'Movistar Madre', cat: 'Suscripciones', def: 19290, re: /movistar/ },
  { key: 'subs', label: 'Pack Subs', cat: 'Suscripciones', def: 20540, re: /netflix|spotify|disney|youtube|\bhbo\b|apple|google|icloud|prime video|patreon/, pool: true },
  { key: 'seguro', label: 'Seguro Auto', cat: 'Flota & Movilidad', def: 38300, re: /seguro (de )?(auto|automotriz|vehic)/ },
  { key: 'comodin', label: 'Extra (Comodín)', cat: 'Sin Categoría', def: 0, re: null, pool: true }
];

const RE = {
  pagoTC: /\bpago (de )?(la )?(tarjeta|tc)\b|cargo por pago tc|\bcmr\b|tarjeta de credito|tarjeta (cencosud|ripley)/,
  pagoLinea: /\bpago (de )?(la )?linea (de )?cred/,
  ruta: /copec|shell|aramco|peaje|\btag\b|autopase|estacionamiento|bencina/,
  yo: /\bbyron\b/
};

/* 1. UTILIDADES ------------------------------------------------------------ */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const clp = n => (Math.round(n) < 0 ? '-' : '') + '$' + Math.abs(Math.round(n || 0)).toLocaleString('es-CL');
const parseCLP = s => typeof s === 'number' ? Math.round(s) : (parseInt(String(s ?? '').replace(/[^\d]/g, ''), 10) || 0);
const miles = n => n ? Number(n).toLocaleString('es-CL') : '';
const suma = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dia0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const diffDias = (a, b) => Math.round((dia0(a) - dia0(b)) / 86400000);
const p2 = n => String(n).padStart(2, '0');
const fCorta = d => `${p2(d.getDate())} ${MES3[d.getMonth()]}`;
const fLocal = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
const hora = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

// US$: acepta 45.50 · 45,50 · 1.500 · 1,500 · 1.500,75 · 1,500.75
function parseUSD(s) {
  const v = String(s ?? '').replace(/[^\d.,]/g, '');
  if (!v) return 0;
  const lp = v.lastIndexOf('.'), lc = v.lastIndexOf(',');
  let dec = -1;
  if (lp >= 0 && lc >= 0) dec = Math.max(lp, lc);
  else {
    const i = Math.max(lp, lc);
    if (i >= 0) {
      const veces = v.split(v[i]).length - 1, despues = v.length - i - 1;
      if (veces === 1 && (despues !== 3 || /^0?$/.test(v.slice(0, i)))) dec = i;
    }
  }
  const ent = (dec >= 0 ? v.slice(0, dec) : v).replace(/[.,]/g, '');
  const frac = dec >= 0 ? v.slice(dec + 1).replace(/[.,]/g, '') : '';
  return parseFloat((ent || '0') + (frac ? '.' + frac : '')) || 0;
}

/* 2. ESTADO ---------------------------------------------------------------- */
const S = {
  movs: [], tc: [], terc: [],
  sueldos: {}, ciclos: {}, reglas: { ...REGLAS_BASE }, plantilla: {}, planEstados: {},
  ok: {}, idx: 0, auto: true, usd: CFG.usdRespaldo, usdOk: false,
  orden: { col: 't', dir: -1 }, busca: '', filtroTerc: 'TODOS', sel: new Set(), selTC: new Set(),
  edit: null, catTocada: false, tercEdit: null, sim: null, abiertos: new Set(), charts: {}, user: null, R: null
};
let db = null, auth = null;

/* 3. CICLOS ---------------------------------------------------------------- */
// Un ciclo se identifica con idx = año*12 + mes (0-11). Llave en Firebase: "año_mes".
const idxDe = (y, m) => y * 12 + m;
const yDe = i => Math.floor(i / 12);
const mDe = i => ((i % 12) + 12) % 12;
const keyOf = i => `${yDe(i)}_${mDe(i)}`;
const idxKey = k => { const [y, m] = String(k).split('_').map(Number); return idxDe(y, m); };
const nombreCiclo = i => `${MESES[mDe(i)].toUpperCase()} ${yDe(i)}`;

function dia30(y, m) {
  const d = new Date(y, m, 30);
  return d.getMonth() === mDe(m) ? d : new Date(y, m + 1, 0);
}
function fechaISOaLocal(str) {
  const [a, b, c] = String(str || '').split('-').map(Number);
  return (a && b && c) ? new Date(a, b - 1, c) : null;
}
function override(i) {
  const o = S.ciclos[keyOf(i)];
  if (!o || !o.desde || !o.hasta) return null;
  const a = fechaISOaLocal(o.desde), b = fechaISOaLocal(o.hasta);
  return (a && b && b >= a) ? { ini: a, fin: addDays(b, 1) } : null;
}
// [ini, fin): por defecto del 30 del mes anterior al 29 del mes (o fin de febrero).
function rango(i) {
  const o = override(i);
  if (o) return { ...o, manual: true };
  const prev = override(i - 1), next = override(i + 1);
  return { ini: prev ? prev.fin : dia30(yDe(i), mDe(i) - 1), fin: next ? next.ini : dia30(yDe(i), mDe(i)), manual: false };
}
function cicloDe(f) {
  const base = idxDe(f.getFullYear(), f.getMonth());
  const cand = [0, 1, -1, 2, -2].map(k => base + k);
  const dentro = i => { const r = rango(i); return f >= r.ini && f < r.fin; };
  return cand.find(i => override(i) && dentro(i)) ?? cand.find(dentro) ?? base;
}

/* 4. CLASIFICACIÓN --------------------------------------------------------- */
// clase: ingreso | sueldo | fijo | variable | deuda | ahorro | cxc | interno | compraTC
function clasificar(x) {
  const n = norm(x.nombre);
  const bot = x.status === 'Bot_Sniper';
  const tipo = x.tipo || '';
  let cat = x.categoria || 'Sin Categoría';
  if (cat === 'RUIDO_SISTEMA_PROMO') cat = 'Sin Categoría';
  else if (cat === 'Costos Fijos Ineludibles') cat = 'Infraestructura (Depto)';
  else if (cat === 'Ahorro / Traspaso') cat = 'Transferencia Propia / Ahorro';
  if (cat === 'Flota & Movilidad' && RE.ruta.test(n)) cat = 'Transporte & Logística';
  const grupo = CAT[cat] ? CAT[cat].grupo : 'variable';
  const esLinea = RE.pagoLinea.test(n), esTC = !esLinea && RE.pagoTC.test(n);

  let clase;
  if (tipo === 'Sueldo') clase = 'sueldo';
  else if (tipo === 'Traspaso Interno') clase = 'interno';
  else if (tipo === 'Ingreso' || tipo === 'Ingreso Extra' || (grupo === 'ingreso' && (!bot || !tipo))) clase = 'ingreso';
  else if (tipo === 'Ahorro' || tipo === 'Ahorro / Neutro' || grupo === 'ahorro') clase = 'ahorro';
  else if (tipo === 'Por Cobrar' || tipo === 'Préstamo (CxC)' || grupo === 'cxc') clase = 'cxc';
  else if (esTC || esLinea || grupo === 'deuda') clase = 'deuda';
  // El Connector solo lee movimientos de la cuenta: si es automático, la plata salió.
  else if (grupo === 'tc') clase = bot ? 'variable' : 'compraTC';
  else if (grupo === 'fijo' || (tipo === 'Gasto Fijo' && !bot)) clase = 'fijo';
  else clase = 'variable';

  const deuda = clase === 'deuda' ? (esLinea ? 'linea' : 'tc') : null;
  if (clase === 'deuda') cat = 'Pago TC / Línea';
  if (clase === 'variable' && (CAT[cat]?.grupo === 'ingreso' || CAT[cat]?.grupo === 'tc')) cat = 'Sin Categoría';

  // El Connector manda innecesarioPct:0 en todo; Dopamina sin revisar cuenta 100%.
  let fuga = 0;
  if (clase === 'variable' || clase === 'fijo') {
    const p = Math.max(0, Math.min(100, Number(x.innecesarioPct) || 0));
    fuga = x.fugaRevisada ? p : (cat === 'Dopamina & Antojos' ? (p || 100) : p);
  }
  return { ...x, cat, clase, deuda, fuga, bot: bot || x.origen === 'Bot_Sniper' };
}

/* 5. CÁLCULO --------------------------------------------------------------- */
const sueldoDe = i => {
  const v = S.sueldos[keyOf(i)];
  return (v === undefined || v === null || v === '') ? null : (Number(v) || 0);
};

function itemsPlan() {
  const t = S.plantilla;
  const base = PLAN_BASE.map(p => ({ ...p, monto: t[p.key] !== undefined ? parseCLP(t[p.key]) : p.def }));
  const extras = (Array.isArray(t.extras) ? t.extras : []).map(e => {
    const n = norm(e.label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return { key: e.key, label: e.label, cat: 'Sin Categoría', monto: parseCLP(e.monto), re: n.length >= 4 ? new RegExp(n) : null, extra: true };
  });
  return base.concat(extras);
}

// Cruza los compromisos del Día Cero con lo que ya está en el libro.
function conciliar(i, items) {
  const estados = S.planEstados[keyOf(i)] || {};
  const plan = itemsPlan().map(p => ({ ...p, estado: estados[p.key] || 'est', detectado: 0, movs: [] }));
  const porKey = Object.fromEntries(plan.map(p => [p.key, p]));
  const pre = `PLAN_${keyOf(i)}_`;
  const gasto = x => x.clase === 'fijo' || x.clase === 'variable';
  const asignar = (p, x) => { p.detectado += x.monto; p.movs.push(x); x.planKey = p.key; x.clase = 'fijo'; x.asignado = true; };
  items.forEach(x => {
    const k = x.id.startsWith(pre) ? x.id.slice(pre.length) : x.planKey;
    if (k && porKey[k] && gasto(x)) asignar(porKey[k], x);
  });
  items.forEach(x => {
    if (x.asignado || !gasto(x) || x.cat === 'Dopamina & Antojos') return;
    const n = norm(x.nombre);
    const cand = plan.filter(p => p.re && p.estado !== 'omit' && p.re.test(n));
    if (!cand.length) return;
    cand.sort((a, b) => ((a.detectado > 0) - (b.detectado > 0)) || (Math.abs(a.monto - x.monto) - Math.abs(b.monto - x.monto)));
    asignar(cand[0], x);
  });
  plan.forEach(p => {
    const cubierto = p.detectado > 0 && (p.pool ? p.detectado >= p.monto : p.detectado >= p.monto * 0.5);
    p.auto = cubierto;
    p.pagado = p.estado === 'pag' || cubierto;
    p.pendiente = (p.estado === 'omit' || p.pagado) ? 0 : Math.max(0, p.monto - p.detectado);
  });
  return plan;
}

function sumar(items) {
  const t = { ingresos: 0, fijo: 0, variable: 0, deuda: 0, pagoTC: 0, pagoLinea: 0, ahorro: 0, cxc: 0, fugas: 0 };
  items.forEach(x => {
    if (x.clase === 'ingreso') t.ingresos += x.monto;
    else if (x.clase === 'fijo' || x.clase === 'variable') { t[x.clase] += x.monto; t.fugas += x.monto * x.fuga / 100; }
    else if (x.clase === 'deuda') { t.deuda += x.monto; t[x.deuda === 'linea' ? 'pagoLinea' : 'pagoTC'] += x.monto; }
    else if (x.clase === 'ahorro') t.ahorro += x.monto;
    else if (x.clase === 'cxc') t.cxc += x.monto;
  });
  t.salidas = t.fijo + t.variable + t.deuda + t.ahorro + t.cxc;
  return t;
}

function datosCiclo(i) {
  const r = rango(i);
  const items = S.movs.filter(x => x.t >= r.ini && x.t < r.fin).map(x => ({ ...x })).sort((a, b) => a.t - b.t);
  const plan = conciliar(i, items);
  return { r, items, plan, t: sumar(items) };
}

// Déficit que se hereda. Solo ciclos cerrados, con sueldo, desde "arrastreDesde".
function arrastreBruto(i, ahora) {
  if (!S.reglas.arrastreOn) return 0;
  const desde = idxKey(S.reglas.arrastreDesde);
  let carry = 0;
  for (let k = Math.max(desde, i - 36); k < i; k++) {
    if (rango(k).fin > ahora) return 0;
    const base = sueldoDe(k);
    const { t } = datosCiclo(k);
    carry = Math.max(0, carry - t.pagoLinea);
    if (!(base > 0)) continue;
    const saldo = base - carry + t.ingresos - t.salidas;
    carry = saldo < 0 ? -saldo : 0;
  }
  return carry;
}

// Deuda TC de un mes. Si hay "base facturada del banco", ella manda (no se suma el detalle).
function tcMes(i, pagos) {
  const docs = S.tc.filter(d => d.idx === i);
  const base = docs.find(d => d.id.startsWith('BASE_BANCO_')) || null;
  const det = docs.filter(d => d !== base);
  const sumDet = suma(det, d => d.monto);
  const total = base ? base.monto : sumDet;
  const marcado = base ? (base.status === 'Pagado' ? base.monto : 0) : suma(det.filter(d => d.status === 'Pagado'), d => d.monto);
  const pagado = Math.min(total, Math.max(marcado, pagos || 0));
  return { i, total, pagado, pendiente: total - pagado, base, det, sumDet, docs };
}
const tcDelCiclo = i => tcMes(i, datosCiclo(i).t.pagoTC);
// El sueldo que llega en los últimos 5 días del ciclo paga el ciclo siguiente.
const cicloDelSueldo = (i, fecha) => diffDias(rango(i).fin, fecha) <= 5 ? i + 1 : i;

function resumen(i) {
  const ahora = new Date();
  const d = datosCiclo(i);
  const { r, items, plan, t } = d;
  const estado = ahora >= r.fin ? 'cerrado' : (ahora < r.ini ? 'futuro' : 'actual');
  const dias = Math.max(1, diffDias(r.fin, r.ini));
  const diaHoy = estado === 'actual' ? diffDias(ahora, r.ini) + 1 : (estado === 'cerrado' ? dias : 0);
  const restan = estado === 'actual' ? dias - diaHoy + 1 : (estado === 'futuro' ? dias : 0);
  const sueldo = sueldoDe(i);
  const arrastre = Math.max(0, arrastreBruto(i, ahora) - t.pagoLinea);

  // Compras TC hechas en este ciclo: no tocan el saldo, pero sí cuentan como fuga.
  const fugaTC = suma(S.tc.filter(c => c.compraTotal && c.fechaCompra && new Date(c.fechaCompra) >= r.ini && new Date(c.fechaCompra) < r.fin),
    c => c.compraTotal * (Number(c.pctFuga) || 0) / 100);
  const fugas = Math.round(t.fugas + fugaTC);

  const saldo = (sueldo || 0) - arrastre + t.ingresos - t.salidas;
  const tc = tcMes(i, t.pagoTC);
  const vivo = estado !== 'cerrado';
  const pendFijo = vivo ? suma(plan, p => p.pendiente) : 0;
  const metaAhorro = sueldo > 0 ? Math.round(sueldo * S.reglas.ahorroMeta / 100) : 0;
  const pendAhorro = vivo ? Math.max(0, metaAhorro - t.ahorro) : 0;
  const pendTC = vivo ? tc.pendiente : 0;
  const disponible = saldo - pendFijo - pendTC - pendAhorro;
  const presupuesto = suma(plan.filter(p => p.estado !== 'omit'), p => p.monto);
  const libre = (sueldo || 0) - arrastre - tc.total - presupuesto - metaAhorro;
  const diarioPlan = Math.floor(Math.max(0, libre) / dias);
  const diario = restan > 0 ? Math.floor(Math.max(0, disponible) / restan) : 0;
  const gastoHoy = suma(items.filter(x => x.clase === 'variable' && diffDias(ahora, x.t) === 0), x => x.monto);

  let luz = 'na';
  if (sueldo !== null) {
    if (estado === 'cerrado') luz = saldo >= 0 ? 'ok' : 'bad';
    else if (disponible <= 0) luz = 'bad';
    else if (!diarioPlan) luz = 'warn';
    else luz = diario >= diarioPlan * 0.8 ? 'ok' : (diario >= diarioPlan * 0.4 ? 'warn' : 'bad');
  }

  const hormiga = items.filter(x => x.clase === 'variable' && x.monto > 0 && x.monto < S.reglas.hormigaMax);
  const R = {
    idx: i, y: yDe(i), m: mDe(i), r, estado, dias, diaHoy, restan, sueldo, arrastre, items, plan, t, fugas, saldo, tc,
    proyectado: saldo - tc.pendiente, pendFijo, pendTC, pendAhorro, metaAhorro, disponible, presupuesto, libre,
    diario, diarioPlan, gastoHoy, luz, hormiga: { n: hormiga.length, total: suma(hormiga, x => x.monto) }
  };
  R.sem = semaforos(R);
  R.revision = revisiones(R);
  return R;
}

function semaforos(R) {
  const g = S.reglas, s = R.sueldo;
  const pct = v => s > 0 ? v / s * 100 : null;
  const uno = (n, v, tope, det, estado) => ({
    n, s: v === null ? 'na' : estado, txt: v === null ? '—' : v.toFixed(v < 10 ? 1 : 0) + '%',
    w: v === null ? 0 : Math.min(100, tope ? v / tope * 100 : 0), d: det, v
  });
  const menor = (v, tope, margen) => v === null ? 'na' : (v <= tope ? 'ok' : (v <= margen ? 'warn' : 'bad'));
  const fija = pct(R.t.fijo + R.pendFijo), fuga = pct(R.fugas), tc = pct(R.tc.total), ah = pct(R.t.ahorro);
  const ahEstado = ah === null ? 'na' : (R.t.ahorro >= R.metaAhorro ? 'ok' : ((R.estado !== 'cerrado' || ah >= g.ahorroMeta / 2) ? 'warn' : 'bad'));
  return [
    uno('Carga fija', fija, g.fijaMax, `tope ${g.fijaMax}%`, menor(fija, g.fijaMax, g.fijaMax + 10)),
    uno('Fugas', fuga, g.fugaMax, `${clp(R.fugas)} · tope ${g.fugaMax}%`, menor(fuga, g.fugaMax, g.fugaMax * 2)),
    uno('Cuota TC', tc, g.tcMax, `${clp(R.tc.total)} · tope ${g.tcMax}%`, menor(tc, g.tcMax, g.tcMax * 2)),
    uno('Ahorro', ah, g.ahorroMeta, `${clp(R.t.ahorro)} de ${clp(R.metaAhorro)}`, ahEstado)
  ];
}

function revisiones(R) {
  const out = [];
  const bots = R.items.filter(x => x.bot);
  R.items.forEach(x => {
    const dup = !x.bot && !x.distinto && !['compraTC', 'sueldo', 'interno'].includes(x.clase)
      && bots.some(b => b.monto === x.monto && Math.abs(b.t - x.t) <= 172800000 && (b.clase === 'ingreso') === (x.clase === 'ingreso'));
    if (dup) { x.flag = 'dup'; out.push(x); return; }
    if (x.revisado) return;
    let f = null;
    const ref = x.clase === 'ingreso' ? (sueldoDe(cicloDelSueldo(R.idx, x.t)) ?? R.sueldo) : null;
    const sueldoProbable = x.clase === 'ingreso' && (ref > 0 ? x.monto >= ref * 0.4 : x.monto >= 400000);
    // Dos avisos del banco por el mismo pago de tarjeta o línea (se avisa una sola vez).
    if (x.bot && x.clase === 'deuda' && bots.some(b => b !== x && !b.revisado && b.monto === x.monto && b.clase !== 'ingreso' && Math.abs(b.t - x.t) <= 172800000 && (b.clase !== 'deuda' || b.id < x.id))) f = 'dupbot';
    else if (sueldoProbable) f = 'sueldo';
    else if (x.bot && x.clase === 'variable' && x.categoria === 'Gasto Tarjeta de Crédito') f = 'tcdebito';
    else if (x.bot && x.clase === 'variable' && CAT[x.categoria]?.grupo === 'ingreso') f = 'contradiccion';
    else if (x.clase === 'ingreso' && RE.yo.test(norm(x.nombre))) f = 'propioIn';
    else if (x.bot && x.clase === 'ahorro') f = 'propio';
    else if (x.bot && x.clase === 'variable' && RE.yo.test(norm(x.nombre))) f = 'propioOut';
    else if ((x.clase === 'variable') && x.cat === 'Sin Categoría' && x.monto > 1000) f = 'sincat';
    if (f) { x.flag = f; out.push(x); }
  });
  return out.reverse();
}

/* 6. ESCRITURA ------------------------------------------------------------- */
function toast(msg, mal) {
  let t = $('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.className = 'on' + (mal ? ' mal' : '');
  clearTimeout(t._h); t._h = setTimeout(() => t.className = '', 3200);
}
function escribir(promesa, ok) {
  return new Promise(res => {
    // Sin señal Firestore no responde: el dato queda en cola y la interfaz no se cuelga.
    const espera = setTimeout(() => { toast('Sin conexión: se enviará al volver la señal. No cierres la app.', true); res(true); }, 6000);
    promesa.then(() => { clearTimeout(espera); if (ok) toast(ok); res(true); })
      .catch(e => { clearTimeout(espera); toast('No se guardó: ' + (e && e.message || e), true); res(false); });
  });
}
const col = n => db.collection(n);
const param = n => col('parametros').doc(n);

/* 7. PINTADO --------------------------------------------------------------- */
let tPintar = 0, presionado = 0;
// No se redibuja entre presionar y soltar: se perdería el clic.
function pintar() { clearTimeout(tPintar); tPintar = setTimeout(() => (presionado && Date.now() - presionado < 1500) ? pintar() : render(), 30); }
const abierto = id => $(id)?.classList.contains('on');
const html = (id, h) => { const el = $(id); if (el) el.innerHTML = h; };

function render() {
  if (!S.user) return;
  // Sin datos completos no se dibuja: evita alarmas falsas durante la carga.
  if (!['movs', 'tc', 'sueldos', 'ciclos', 'reglas', 'plantilla', 'estados'].every(k => S.ok[k])) return;
  const R = S.R = resumen(S.idx);
  pintarNav(R); pintarHero(R); pintarKpis(R); pintarSemaforos(R); pintarRevision(R);
  pintarMovs(R); pintarDesglose(R); pintarTC(R); pintarTerceros(); pintarGraficos(R);
  if (abierto('modal-pv')) pintarDiaCero(R);
  if (abierto('modal-alertas')) pintarAlertas(R);
  const n = R.revision.length + R.sem.filter(s => s.s === 'bad').length;
  document.querySelectorAll('.n-alertas').forEach(e => { e.textContent = n; e.hidden = !n; });
}

function pintarNav(R) {
  const sm = $('sel-mes'), sa = $('sel-anio');
  if (sm) {
    if (!sm.options.length) sm.innerHTML = MESES.map((m, k) => `<option value="${k}">${m}</option>`).join('');
    sm.value = R.m;
  }
  if (sa) {
    const hasta = Math.max(new Date().getFullYear() + 2, R.y + 1), anios = [];
    for (let a = 2025; a <= hasta; a++) anios.push(a);
    if (sa.options.length !== anios.length) sa.innerHTML = anios.map(a => `<option value="${a}">${a}</option>`).join('');
    sa.value = R.y;
  }
  const txt = (id, v) => { const e = $(id); if (e) e.textContent = v; };
  txt('rango', `${fCorta(R.r.ini)} – ${fCorta(addDays(R.r.fin, -1))}`);
  txt('ciclo-estado', (R.r.manual ? 'Ciclo ajustado · ' : '') + (R.estado === 'actual' ? `día ${R.diaHoy} de ${R.dias}` : R.estado));
  const su = $('sueldo');
  if (su && document.activeElement !== su) { su.value = R.sueldo === null ? '' : R.sueldo.toLocaleString('es-CL'); su.dataset.idx = R.idx; }
  const d = $('ciclo-desde'), h = $('ciclo-hasta');
  if (d && h && document.activeElement !== d && document.activeElement !== h) {
    const f = x => `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
    d.value = f(R.r.ini); h.value = f(addDays(R.r.fin, -1));
  }
}

const ETIQ_LUZ = { ok: 'EN RITMO', warn: 'PRECAUCIÓN', bad: 'FRENO', na: 'SIN SUELDO' };
function pintarHero(R) {
  if (!$('hero')) return;
  if (R.sueldo === null) {
    return html('hero', `<div class="hero s-na"><div class="hero-l">Falta el sueldo de ${nombreCiclo(R.idx)}</div>
      <p class="hero-sub">Sin sueldo no se calcula tu disponible. Ingrésalo en Día Cero.</p>
      <button class="btn btn-p" data-act="pv">🚀 Abrir Día Cero</button>
      <div class="hero-eq">Flujo registrado del ciclo: <b>${clp(R.saldo)}</b></div></div>`);
  }
  if (R.estado === 'cerrado') {
    return html('hero', `<div class="hero s-${R.luz}"><div class="hero-l">Resultado de ${nombreCiclo(R.idx)} <span class="chip">CERRADO</span></div>
      <div class="hero-v">${clp(R.saldo)}</div><p class="hero-sub">${R.saldo >= 0 ? 'Sobrante del ciclo.' : 'Déficit del ciclo: se arrastra al siguiente.'}</p></div>`);
  }
  const usado = R.libre > 0 ? Math.max(0, Math.min(100, (1 - R.disponible / R.libre) * 100)) : 100;
  html('hero', `<div class="hero s-${R.luz}">
    <div class="hero-l">${R.estado === 'futuro' ? 'Proyección disponible' : 'Disponible real'} <span class="chip">${ETIQ_LUZ[R.luz]}</span></div>
    <div class="hero-v">${clp(R.disponible)}</div>
    <p class="hero-sub">Máximo <b>${clp(R.diario)}</b> por día · quedan ${R.restan} días${R.estado === 'actual' ? ` · hoy llevas ${clp(R.gastoHoy)}` : ''}</p>
    <div class="bar"><i style="width:${usado}%"></i></div>
    <div class="hero-eq">Saldo ${clp(R.saldo)} − fijos por pagar ${clp(R.pendFijo)} − TC ${clp(R.pendTC)} − ahorro por apartar ${clp(R.pendAhorro)}</div></div>`);
}

const kpi = (t, v, sub, cls) => `<div class="kpi ${cls || ''}"><h4>${t}</h4><div class="v">${v}</div>${sub ? `<small>${sub}</small>` : ''}</div>`;
function pintarKpis(R) {
  if (!$('kpis')) return;
  const t = R.t;
  let h = kpi('Saldo de maniobra', clp(R.saldo), R.estado === 'actual' ? `quedan ${R.restan} días` : R.estado, R.saldo < 0 ? 'rojo' : 'morado')
    + kpi('Saldo − TC del mes', clp(R.proyectado), `TC pendiente ${clp(R.tc.pendiente)}`, R.proyectado < 0 ? 'rojo' : '')
    + kpi('Carga fija', clp(t.fijo + R.pendFijo), `pagado ${clp(t.fijo)} · falta ${clp(R.pendFijo)}`)
    + kpi('Carga variable', clp(t.variable), R.hormiga.n ? `${R.hormiga.n} gastos hormiga: ${clp(R.hormiga.total)}` : 'sin gastos hormiga')
    + kpi('Reserva movida', clp(t.ahorro + t.cxc), `ahorro ${clp(t.ahorro)} · por cobrar ${clp(t.cxc)}`);
  if (t.ingresos) h += kpi('Ingresos extra', clp(t.ingresos), 'además del sueldo', 'verde');
  if (t.deuda) h += kpi('Pago de deuda', clp(t.deuda), `TC ${clp(t.pagoTC)} · línea ${clp(t.pagoLinea)}`);
  if (R.arrastre) h += kpi('Arrastre (M-1)', clp(-R.arrastre), 'déficit del ciclo anterior', 'rojo');
  html('kpis', h);
}

function pintarSemaforos(R) {
  html('semaforos', R.sem.map(s => `<div class="sem s-${s.s}"><div class="sem-t"><span>${s.n}</span><b>${s.txt}</b></div>
    <div class="bar"><i style="width:${s.w}%"></i></div><small>${s.d}</small></div>`).join(''));
}

const PREGUNTA = {
  sueldo: '¿Es tu sueldo? Si no lo marcas, se cuenta dos veces.',
  propio: '¿Es ahorro real o un traspaso entre tus cuentas?',
  propioIn: '¿Plata para gastar (por ejemplo, sacada de tu ahorro) o solo un traspaso entre cuentas?',
  propioOut: 'Salió hacia una cuenta a tu nombre: ¿ahorro o traspaso?',
  sincat: 'Sin categoría. Elígela:',
  tcdebito: 'Marcado como TC, pero salió de tu cuenta. Categoría:',
  contradiccion: 'Etiquetado como ingreso, pero es un cargo. Categoría:',
  dup: 'Posible duplicado de un registro automático.',
  dupbot: 'El banco avisó dos cargos iguales por este pago. ¿Está repetido?'
};
const opcionesCat = (vacio) => (vacio ? `<option value="">${vacio}</option>` : '') + CATS.map(c => `<option value="${esc(c.id)}">${c.em} ${esc(c.label)}</option>`).join('');

function pintarRevision(R) {
  if (!$('revision')) return;
  if ($('revision').contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
  const l = R.revision;
  if (!l.length) return html('revision', `<div class="rev-ok">✓ Nada por revisar en este ciclo</div>`);
  const b = (act, id, txt, p) => `<button class="btn btn-s ${p ? 'btn-p' : ''}" data-act="${act}" data-id="${esc(id)}">${txt}</button>`;
  const filas = l.slice(0, 8).map(x => {
    let acc = '';
    if (x.flag === 'sueldo') acc = b('rev-sueldo', x.id, 'Es mi sueldo', true) + b('rev-ok', x.id, 'Otro ingreso');
    else if (x.flag === 'propio') acc = b('rev-ok', x.id, 'Es ahorro', true) + b('rev-interno', x.id, 'Entre mis cuentas');
    else if (x.flag === 'propioIn') acc = b('rev-ok', x.id, 'Para gastar', true) + b('rev-interno', x.id, 'Entre mis cuentas');
    else if (x.flag === 'propioOut') acc = b('rev-ahorro', x.id, 'Es ahorro', true) + b('rev-interno', x.id, 'Entre mis cuentas');
    else if (x.flag === 'dup' || x.flag === 'dupbot') acc = b('rev-borrar', x.id, x.flag === 'dup' ? 'Borrar el manual' : 'Borrar este', true) + b(x.flag === 'dup' ? 'rev-distinto' : 'rev-ok', x.id, 'Son distintos');
    else acc = `<select class="inp inp-s" data-chg="rev-cat" data-id="${esc(x.id)}">${opcionesCat('Elegir…')}</select>` + b('rev-ok', x.id, 'Dejar así');
    return `<div class="rev"><div class="rev-i"><b>${esc(x.nombre || 'Sin nombre')}</b><span>${fCorta(x.t)} · ${clp(x.monto)}</span><em>${PREGUNTA[x.flag]}</em></div><div class="rev-a">${acc}</div></div>`;
  }).join('');
  html('revision', `<div class="rev-box"><h4>⚠️ Por revisar (${l.length})</h4>${filas}${l.length > 8 ? `<small>…y ${l.length - 8} más.</small>` : ''}</div>`);
}

const signo = x => x.clase === 'ingreso' ? '+' : (['sueldo', 'interno', 'compraTC'].includes(x.clase) ? '=' : '-');
const colorClase = x => x.clase === 'ingreso' ? 'verde' : (signo(x) === '=' || x.clase === 'ahorro' || x.clase === 'cxc' ? 'ambar' : '');
const puntoCat = x => x.fuga > 0 ? 'var(--rojo)' : (x.clase === 'ingreso' ? 'var(--verde)' : (x.clase === 'fijo' ? 'var(--morado)' : (x.clase === 'deuda' ? 'var(--ambar)' : 'var(--mudo)')));
const labelCat = x => x.clase === 'sueldo' ? 'Sueldo' : (x.clase === 'interno' ? 'Entre mis cuentas' : (CAT[x.cat]?.label || x.cat));
const emCat = x => x.clase === 'sueldo' ? '💼' : (x.clase === 'interno' ? '🔁' : (CAT[x.cat]?.em || '❓'));

function filasVisibles(R) {
  let acc = (R.sueldo || 0) - R.arrastre;
  const l = R.items.map(x => {
    if (x.clase === 'ingreso') acc += x.monto;
    else if (signo(x) === '-') acc -= x.monto;
    x.acum = acc; return x;
  }).filter(x => !S.busca || norm(`${x.nombre} ${labelCat(x)}`).includes(S.busca));
  const { col: c, dir } = S.orden;
  const val = x => c === 'nombre' ? norm(x.nombre) : (c === 'cat' ? norm(labelCat(x)) : x[c]);
  return l.sort((a, b) => (val(a) < val(b) ? -1 : (val(a) > val(b) ? 1 : 0)) * dir);
}

function pintarMovs(R) {
  const tb = $('mov-tbody'), cards = $('mov-cards');
  if (!tb && !cards) return;
  const l = filasVisibles(R);
  const marca = x => (x.bot ? '<span title="Ingresado por Bunker Connector">🤖 </span>' : '') + esc(x.nombre || 'Dato no identificado') + (x.flag ? ' <span class="flag" title="Por revisar">⚠️</span>' : '');
  if (tb) {
    const ids = new Set(l.map(x => x.id));
    S.sel.forEach(id => { if (!ids.has(id)) S.sel.delete(id); });
    tb.innerHTML = l.length ? l.map(x => `<tr draggable="true" data-id="${esc(x.id)}">
      <td><input type="checkbox" data-chg="sel" data-id="${esc(x.id)}" ${S.sel.has(x.id) ? 'checked' : ''}></td>
      <td class="f">${p2(x.t.getDate())}/${p2(x.t.getMonth() + 1)} <small>${hora(x.t)}</small></td>
      <td class="d" title="${esc(x.nombre)}">${marca(x)}</td>
      <td class="c"><span class="dot" style="background:${puntoCat(x)}"></span>${esc(labelCat(x))}${x.fuga ? `<div class="fbar"><i style="width:${x.fuga}%"></i></div>` : ''}</td>
      <td class="n ${colorClase(x)}">${signo(x)}${clp(x.monto)}</td>
      <td class="n mudo ${x.acum < 0 ? 'rojo' : ''}">${clp(x.acum)}</td>
      <td><button class="ico" data-act="editar" data-id="${esc(x.id)}" title="Editar">✏️</button></td></tr>`).join('')
      : `<tr><td colspan="7" class="vacio">Sin movimientos en este ciclo</td></tr>`;
    barraSel();
  }
  if (cards) {
    let dia = '';
    cards.innerHTML = l.length ? l.map(x => {
      let cab = '';
      const k = diffDias(new Date(), x.t), et = k === 0 ? 'HOY' : (k === 1 ? 'AYER' : fCorta(x.t));
      if (S.orden.col === 't' && et !== dia) { cab = `<div class="fecha-h">${et}</div>`; dia = et; }
      const cls = x.clase === 'ingreso' ? 'is-in' : (x.fuga ? 'is-fuga' : (signo(x) === '=' ? 'is-neutro' : ''));
      return `${cab}<div class="mc ${cls}" data-act="hoja" data-id="${esc(x.id)}">
        <div class="mc-i">${emCat(x)}</div>
        <div class="mc-b"><div class="mc-t">${marca(x)}</div><div class="mc-s">${hora(x.t)} · ${esc(labelCat(x))}</div></div>
        <div class="mc-a ${colorClase(x)}">${signo(x)}${clp(x.monto)}</div></div>`;
    }).join('') : `<div class="vacio">📡 Sin movimientos en este ciclo</div>`;
  }
}
function barraSel() {
  const b = $('sel-barra'); if (!b) return;
  b.hidden = !S.sel.size;
  const n = $('sel-n'); if (n) n.textContent = `${S.sel.size} seleccionados`;
  const s = $('sel-cat'); if (s && !s.options.length) s.innerHTML = opcionesCat('Recategorizar a…');
}

function pintarDesglose(R) {
  if (!$('desglose')) return;
  const g = {};
  R.items.forEach(x => {
    if (!['fijo', 'variable', 'deuda'].includes(x.clase)) return;
    const k = x.clase === 'fijo' ? 'Carga Fija (Estructural)' : labelCat(x);
    (g[k] = g[k] || { total: 0, items: [] }).total += x.monto; g[k].items.push(x);
  });
  const l = Object.entries(g).sort((a, b) => b[1].total - a[1].total);
  html('desglose', l.length ? l.map(([k, v]) => `<div class="acc ${S.abiertos.has(k) ? 'on' : ''}">
    <div class="acc-h" data-act="acordeon" data-k="${esc(k)}"><div><b>${esc(k)}</b><small>${R.sueldo > 0 ? (v.total / R.sueldo * 100).toFixed(1) + '% del sueldo' : v.items.length + ' mov.'}</small></div><strong>${clp(v.total)}</strong></div>
    <div class="acc-b">${v.items.slice().reverse().map(x => `<div class="acc-i"><span>${p2(x.t.getDate())}/${p2(x.t.getMonth() + 1)}</span><span>${esc(x.nombre || 'N/A')}</span><b>${clp(x.monto)}</b></div>`).join('')}</div></div>`).join('')
    : `<div class="vacio">Sin consumo registrado</div>`);
}

/* 7b. Matriz TC */
const estadoTC = d => d.status === 'Pagado' ? ['PAGADA', 'verde'] : (d.status === 'Facturado' || /FACTURADA/.test(d.nombre || '') ? ['FACT.', 'morado'] : (d.status === 'En Transito' || /\(MANUAL\)/.test(d.nombre || '') ? ['NUEVA', 'ambar'] : ['PROY.', 'mudo']));
function mesesTC() {
  return [...new Set(S.tc.map(d => d.idx).filter(Number.isFinite))].sort((a, b) => a - b).map(tcDelCiclo);
}
function pintarTC(R) {
  const meses = mesesTC(), hoy = cicloDe(new Date());
  const futuro = suma(meses.filter(m => m.i >= hoy), m => m.pendiente);
  const atrasado = suma(meses.filter(m => m.i < hoy), m => m.pendiente);
  const sig = tcDelCiclo(R.idx + 1);
  const posteriores = suma(meses.filter(m => m.i > R.idx + 1), m => m.pendiente);
  document.querySelectorAll('.tc-total').forEach(e => e.textContent = clp(futuro));
  html('tc-resumen', kpi(`Pendiente ${MES3[R.m]}`, clp(R.tc.pendiente), R.tc.pagado ? `pagado ${clp(R.tc.pagado)}` : `total ${clp(R.tc.total)}`, R.tc.pendiente ? 'rojo' : 'verde')
    + kpi(`Mes siguiente ${MES3[mDe(R.idx + 1)]}`, clp(sig.pendiente), R.sueldo > 0 ? `${(sig.total / R.sueldo * 100).toFixed(0)}% del sueldo` : '')
    + kpi('Cuotas posteriores', clp(posteriores), 'compromiso ya tomado')
    + (atrasado ? `<div class="kpi rojo"><h4>Meses anteriores sin marcar</h4><div class="v">${clp(atrasado)}</div><button class="btn btn-s" data-act="tc-atrasadas">Marcar como pagadas</button></div>` : ''));

  const tb = $('tc-tbody'), cards = $('tc-cards');
  if (!tb && !cards) return;
  const vacio = 'Matriz TC vacía. Registra tus compras con la categoría "Compra con TC" o fija el facturado del banco.';
  const ids = new Set(S.tc.map(d => d.id));
  S.selTC.forEach(id => { if (!ids.has(id)) S.selTC.delete(id); });
  const ref = sueldoDe(hoy);
  const cab = m => {
    const s = sueldoDe(m.i) ?? ref;
    return `${m.pendiente ? `falta ${clp(m.pendiente)}` : '✓ pagado'}${s > 0 ? ` · ${(m.total / s * 100).toFixed(0)}% sueldo` : ''}${m.base ? ` · manda la base del banco (detalle ${clp(m.sumDet)})` : ''}`;
  };
  // Los meses ya pagados y anteriores no estorban: solo se listan si quedan pendientes.
  const visibles = meses.filter(m => m.i >= hoy - 1 || m.pendiente);
  if (tb) {
    tb.innerHTML = visibles.length ? visibles.map(m => `<tr class="mes"><td><input type="checkbox" data-chg="tc-mes" data-i="${m.i}" ${m.docs.every(d => S.selTC.has(d.id)) ? 'checked' : ''}></td>
        <td colspan="2"><b>${nombreCiclo(m.i)}</b><small>${cab(m)}</small></td><td class="n">${clp(m.total)}</td></tr>`
      + m.docs.map(d => { const [e, c] = estadoTC(d); return `<tr class="${d.status === 'Pagado' ? 'tenue' : ''}"><td><input type="checkbox" data-chg="tc-sel" data-id="${esc(d.id)}" ${S.selTC.has(d.id) ? 'checked' : ''}></td>
        <td>${esc(d.cuota || '1/1')}</td><td class="d"><span class="tag ${c}">${e}</span> ${esc(d.nombre || 'N/A')}</td><td class="n">${clp(d.monto)}</td></tr>`; }).join('')).join('')
      : `<tr><td colspan="4" class="vacio">${vacio}</td></tr>`;
    barraTC();
  }
  if (cards) {
    cards.innerHTML = visibles.length ? visibles.map(m => `<div class="tc-mes"><div><b>🗓️ ${nombreCiclo(m.i)}</b><small>${cab(m)}</small></div><div class="tc-mes-a"><strong>${clp(m.total)}</strong>
        <span>${m.pendiente ? `<button class="btn btn-s" data-act="tc-mes-pagado" data-i="${m.i}">✓ Pagado</button>` : ''}<button class="btn btn-s btn-d" data-act="tc-mes-purgar" data-i="${m.i}">Purgar</button></span></div></div>`
      + m.docs.map(d => { const [e, c] = estadoTC(d); return `<div class="mc is-fuga ${d.status === 'Pagado' ? 'tenue' : ''}" data-act="hoja-tc" data-id="${esc(d.id)}"><div class="mc-i">💳</div>
        <div class="mc-b"><div class="mc-t">${esc(d.nombre || 'N/A')}</div><div class="mc-s"><span class="tag ${c}">${e}</span> cuota ${esc(d.cuota || '1/1')}</div></div><div class="mc-a">${clp(d.monto)}</div></div>`; }).join('')).join('')
      : `<div class="vacio">📡 ${vacio}</div>`;
  }
}
function barraTC() {
  const b = $('tc-barra'); if (!b) return;
  b.hidden = !S.selTC.size;
  const n = $('tc-sel-n'); if (n) n.textContent = `${S.selTC.size} seleccionadas`;
}

/* 7c. Obligaciones (terceros) */
function pintarTerceros() {
  if (!$('terc-lista')) return;
  const tot = t => suma(S.terc.filter(x => x.tipo === t), x => x.monto);
  const cajas = [['ME DEBEN', 'Me deben', 'verde'], ['YO DEBO', 'Yo debo', 'rojo'], ['PENDIENTE', 'Pendiente', 'mudo']];
  html('terc-kpis', cajas.map(([t, n, c]) => `<div class="terc-k ${c} ${S.filtroTerc !== 'TODOS' && S.filtroTerc !== t ? 'tenue' : ''}" data-act="terc-filtro" data-tipo="${t}"><small>${n}</small><b>${clp(tot(t))}</b></div>`).join(''));
  const peso = { 'YO DEBO': 1, 'PENDIENTE': 2, 'ME DEBEN': 3 };
  const l = S.terc.filter(x => S.filtroTerc === 'TODOS' || x.tipo === S.filtroTerc)
    .sort((a, b) => (peso[a.tipo] - peso[b.tipo]) || String(b.fecha).localeCompare(String(a.fecha)));
  html('terc-lista', l.length ? l.map(x => {
    const c = x.tipo === 'ME DEBEN' ? 'verde' : (x.tipo === 'YO DEBO' ? 'rojo' : 'mudo');
    return `<div class="terc ${c}"><div><b>${esc(x.nombre)}</b><small>${esc(x.tipo)}</small></div><div><strong>${clp(x.monto)}</strong>
      <button class="ico" data-act="terc-editar" data-id="${esc(x.id)}" title="Editar">✏️</button>
      <button class="ico" data-act="terc-saldar" data-id="${esc(x.id)}" title="Saldar">✔️</button></div></div>`;
  }).join('') : `<div class="vacio">📌 Sin obligaciones ${S.filtroTerc === 'TODOS' ? '' : 'en este filtro'}</div>`);
}

/* 8. GRÁFICOS --------------------------------------------------------------- */
const sinSenal = {
  id: 'sinSenal',
  afterDraw(ch) {
    if (ch.data.datasets.some(d => (d.data || []).some(v => v))) return;
    const c = ch.ctx; c.save(); c.textAlign = 'center'; c.fillStyle = 'rgba(139,148,158,.6)'; c.font = 'bold 12px monospace';
    c.fillText('[ SIN SEÑAL ]', ch.width / 2, ch.height / 2); c.restore();
  }
};
function lineaTope(valor, texto, color) {
  return { id: 'tope', afterDraw(ch) {
    const y = ch.scales.y; if (!y || !(valor > 0) || valor > y.max || valor < y.min) return;
    const c = ch.ctx, py = y.getPixelForValue(valor);
    c.save(); c.strokeStyle = color; c.setLineDash([5, 5]); c.beginPath(); c.moveTo(ch.chartArea.left, py); c.lineTo(ch.chartArea.right, py); c.stroke();
    c.fillStyle = color; c.font = 'bold 10px monospace'; c.fillText(texto, ch.chartArea.left + 4, py - 4); c.restore();
  } };
}
function grafico(id, cfg) {
  const c = $(id); if (!c || !window.Chart) return;
  try {
    if (S.charts[id]) S.charts[id].destroy();
    cfg.options = Object.assign({ maintainAspectRatio: false, animation: false }, cfg.options);
    cfg.plugins = (cfg.plugins || []).concat(sinSenal);
    S.charts[id] = new window.Chart(c, cfg);
  } catch (e) { console.error('Gráfico ' + id, e); }
}
function pintarGraficos(R) {
  const css = getComputedStyle(document.body);
  const cT = css.getPropertyValue('--texto').trim() || '#c9d1d9', cG = css.getPropertyValue('--borde').trim() || '#30363d';
  const ejeK = { ticks: { color: cT, callback: v => '$' + Math.round(v / 1000) + 'k' }, grid: { color: cG } };
  const ejeX = { ticks: { color: cT, font: { size: 9 }, maxRotation: 0 }, grid: { display: false } };
  const n = R.dias, hoyD = R.diaHoy;
  const varDia = Array(n + 1).fill(0), ingDia = Array(n + 1).fill(0), fugaDia = Array(n + 1).fill(0);
  R.items.forEach(x => {
    const k = diffDias(x.t, R.r.ini) + 1; if (k < 1 || k > n) return;
    if (x.clase === 'variable') { varDia[k] += x.monto; fugaDia[k] += x.monto * x.fuga / 100; }
    if (x.clase === 'ingreso') ingDia[k] += x.monto;
  });
  const etq = ['INI']; for (let k = 1; k <= n; k++) etq.push(p2(addDays(R.r.ini, k - 1).getDate()));
  const ideal = Array(n + 1).fill(null), real = Array(n + 1).fill(null), proy = Array(n + 1).fill(null);
  if (R.sueldo !== null) {
    for (let k = 0; k <= n; k++) ideal[k] = R.libre * (1 - k / n);
    if (R.estado !== 'futuro') {
      real[hoyD] = R.disponible;
      for (let k = hoyD - 1; k >= 0; k--) real[k] = real[k + 1] + varDia[k + 1] - ingDia[k + 1];
      if (R.estado === 'actual') {
        const prom = suma(varDia.slice(1, hoyD + 1), v => v) / hoyD;
        proy[hoyD] = R.disponible;
        for (let k = hoyD + 1; k <= n; k++) proy[k] = proy[k - 1] - prom;
      }
    }
  }
  const linea = (label, data, color, extra) => Object.assign({ label, data, borderColor: color, borderWidth: 2, pointRadius: 0, tension: .2 }, extra);
  grafico('chartBurnDown', { type: 'line', data: { labels: etq, datasets: [
    linea('Real', real, '#a371f7', { borderWidth: 3, fill: true, backgroundColor: 'rgba(163,113,247,.18)' }),
    linea('Proyección', proy, 'rgba(139,148,158,.9)', { borderDash: [5, 5] }),
    linea('Ideal', ideal, 'rgba(46,160,67,.6)', { borderDash: [5, 5] })] },
    options: { plugins: { legend: { display: false } }, scales: { x: ejeX, y: ejeK } } });

  const fin = Math.max(1, Math.min(hoyD || 1, n)), ini = Math.max(1, fin - 14);
  grafico('chartDiario', { type: 'bar', data: { labels: etq.slice(ini, fin + 1), datasets: [
    { label: 'Base', data: varDia.slice(ini, fin + 1).map((v, k) => v - fugaDia[ini + k]), backgroundColor: 'rgba(163,113,247,.65)' },
    { label: 'Fuga', data: fugaDia.slice(ini, fin + 1), backgroundColor: 'rgba(255,82,82,.9)' }] },
    options: { plugins: { legend: { display: false } }, scales: { x: Object.assign({ stacked: true }, ejeX), y: Object.assign({ stacked: true, beginAtZero: true }, ejeK) } },
    plugins: [lineaTope(R.diarioPlan, 'límite diario', '#d29922')] });

  const cats = {};
  R.items.forEach(x => { if (['fijo', 'variable', 'deuda'].includes(x.clase)) { const k = x.clase === 'fijo' ? 'Carga Fija' : labelCat(x); cats[k] = (cats[k] || 0) + x.monto; } });
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 6);
  grafico('chartPareto', { type: 'polarArea', data: { labels: top.map(c => c[0]), datasets: [{ data: top.map(c => c[1]), borderWidth: 1,
    backgroundColor: ['rgba(163,113,247,.8)', 'rgba(0,188,212,.55)', 'rgba(139,148,158,.45)', 'rgba(248,81,73,.55)', 'rgba(210,153,34,.55)', 'rgba(48,54,61,.9)'] }] },
    options: { plugins: { legend: { position: 'right', labels: { color: cT, boxWidth: 10, font: { size: 10 } } } }, scales: { r: { ticks: { display: false }, grid: { color: cG } } } } });

  const hoy = cicloDe(new Date()), seis = [0, 1, 2, 3, 4, 5].map(k => hoy + k);
  const deuda = seis.map(k => tcDelCiclo(k).pendiente);
  const ds = [linea('Deuda TC', deuda, '#ff5252', { borderWidth: 3, fill: true, backgroundColor: 'rgba(248,81,73,.18)', pointRadius: 4 })];
  if (S.sim !== null) {
    let cap = S.sim;
    ds.push(linea('Con prepago', deuda.map(v => { const q = Math.min(cap, v); cap -= q; return v - q; }), '#2ea043', { borderDash: [5, 5], pointRadius: 4 }));
  }
  const s = sueldoDe(hoy) || 0;
  grafico('chartRadar', { type: 'line', data: { labels: seis.map(k => MES3[mDe(k)]), datasets: ds },
    options: { plugins: { legend: { display: false } }, scales: { x: ejeX, y: Object.assign({ beginAtZero: true }, ejeK) } },
    plugins: [lineaTope(s * S.reglas.tcMax / 100, `TOPE ${S.reglas.tcMax}%`, '#ff5252')] });

  const t = (id, v) => { const e = $(id); if (e) e.textContent = v; };
  t('txtGastoTramo', clp(R.t.variable));
  t('txtPromedioZoom', clp(hoyD ? R.t.variable / hoyD : 0));
}

/* 9. MODALES --------------------------------------------------------------- */
function modal(id, contenido, clase) {
  let m = $(id);
  if (!m) { m = document.createElement('div'); m.id = id; m.className = 'modal ' + (clase || ''); m.innerHTML = `<div class="modal-box">${contenido}</div>`; document.body.appendChild(m); }
  return m;
}
const abrir = id => $(id)?.classList.add('on');
function cerrar(id) {
  $(id)?.classList.remove('on');
  if (id === 'modal-form') limpiarForm();
}
const cabeza = (titulo, id) => `<div class="m-h"><h3>${titulo}</h3><button class="x" data-act="cerrar" data-m="${id}" aria-label="Cerrar">✕</button></div>`;

function crearModales() {
  modal('modal-pv', cabeza('🚀 Día Cero', 'modal-pv') + '<div id="pv-head"></div><div id="pv-body" class="m-b"></div>', 'ancho');
  modal('modal-alertas', cabeza('⚠️ Alarmas e historial', 'modal-alertas') + '<div id="al-body" class="m-b"></div>');
  modal('modal-reglas', cabeza('🎚️ Reglas y semáforos', 'modal-reglas') + '<div id="rg-body" class="m-b"></div>');
  modal('modal-gestor', cabeza('💳 Gestor de facturación TC', 'modal-gestor') + '<div id="gt-body" class="m-b"></div>');
  modal('modal-hoja', '<div id="hoja-body"></div>', 'hoja');
}

/* 9a. Día Cero */
function camposFacturado(pref, i) {
  const b = S.tc.find(d => d.id === `BASE_BANCO_${keyOf(i)}`);
  const nac = b ? (b.montoNac ?? b.monto) : 0, usd = b ? (b.montoUsd || 0) : 0;
  return `<div class="f2"><label>TC nacional facturado ($)<input class="inp" id="${pref}-nac" inputmode="numeric" data-inp="miles-tc" data-p="${pref}" value="${miles(nac)}" placeholder="0"></label>
    <label>TC internacional (US$)<input class="inp" id="${pref}-usd" inputmode="decimal" data-inp="usd" data-p="${pref}" value="${usd ? usd.toLocaleString('es-CL', { maximumFractionDigits: 2 }) : ''}" placeholder="0,00"></label></div>
    <div class="nota" id="${pref}-prev">${previaFacturado(nac, usd)}</div>`;
}
const previaFacturado = (nac, usd) => `US$ ${usd.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} × ${clp(S.usd)}${S.usdOk ? '' : ' (dólar de respaldo)'} = ${clp(usd * S.usd)} · <b>Total ${clp(nac + usd * S.usd)}</b>`;

async function fijarFacturado(pref, i) {
  const nac = parseCLP($(`${pref}-nac`).value), usd = parseUSD($(`${pref}-usd`).value);
  const id = `BASE_BANCO_${keyOf(i)}`;
  if (!nac && !usd) {
    if (!S.tc.some(d => d.id === id)) toast('Escribe el monto facturado', true);
    else if (confirm(`¿Quitar el facturado de ${nombreCiclo(i)}?`)) await escribir(col('deuda_tc').doc(id).delete(), 'Facturado eliminado');
    return;
  }
  const total = Math.round(nac + usd * S.usd), antes = S.tc.find(d => d.id === id);
  await escribir(col('deuda_tc').doc(id).set({
    nombre: '🏦 BASE FACTURADA BANCO', monto: total, cuota: 'BASE', mesCobro: new Date(yDe(i), mDe(i), 15).toISOString(),
    status: antes && antes.status === 'Pagado' && antes.monto === total ? 'Pagado' : 'Facturado', montoNac: nac, montoUsd: usd, usd: S.usd
  }), `Facturado de ${MESES[mDe(i)]} fijado`);
}

function pintarDiaCero(R) {
  const s = R.sueldo || 0;
  const pct = v => s > 0 ? Math.max(0, Math.min(100, v / s * 100)) : 0;
  const activos = R.plan.filter(p => p.estado !== 'omit' && p.monto > 0);
  const cert = activos.length ? Math.round(activos.filter(p => p.estado === 'real' || p.pagado).length / activos.length * 100) : 0;
  html('pv-head', `<div class="pv-top">
    <div class="nota">Ciclo ${nombreCiclo(R.idx)} · ${fCorta(R.r.ini)} – ${fCorta(addDays(R.r.fin, -1))}</div>
    <div class="tanque"><i class="t-arr" style="width:${pct(R.arrastre)}%" title="Arrastre"></i><i class="t-tc" style="width:${pct(R.tc.total)}%" title="TC"></i><i class="t-fijo" style="width:${pct(R.presupuesto)}%" title="Fijos"></i><i class="t-ah" style="width:${pct(R.metaAhorro)}%" title="Ahorro"></i><i class="t-libre" style="width:${pct(R.libre)}%" title="Libre"></i></div>
    <div class="leyenda"><span class="t-tc">TC ${clp(R.tc.total)}</span><span class="t-fijo">Fijos ${clp(R.presupuesto)}</span><span class="t-ah">Ahorro ${clp(R.metaAhorro)}</span><span class="t-libre">Libre</span>${R.arrastre ? `<span class="t-arr">Arrastre ${clp(R.arrastre)}</span>` : ''}</div>
    <div class="pv-nums"><div><small>Libre del ciclo (plan)</small><b class="${R.libre < 0 ? 'rojo' : 'verde'}">${R.sueldo === null ? '—' : clp(R.libre)}</b><small>${clp(R.diarioPlan)} por día</small></div>
      <div><small>Disponible hoy</small><b class="${R.disponible < 0 ? 'rojo' : ''}">${R.sueldo === null ? '—' : clp(R.disponible)}</b><small>certeza ${cert}%</small></div></div></div>`);

  const body = $('pv-body');
  const foco = document.activeElement;
  if (body.contains(foco) && foco.tagName === 'INPUT') { body.dataset.sucio = '1'; return; }
  delete body.dataset.sucio;
  const btn = (act, k, txt, cls) => `<button class="btn btn-s ${cls || ''}" data-act="${act}" data-k="${esc(k)}">${txt}</button>`;
  const filas = R.plan.map(p => {
    let est, acc = '';
    if (p.estado === 'omit') { est = '<span class="mudo">No aplica este ciclo</span>'; acc = btn('pv-reset', p.key, '↺ Incluir'); }
    else if (p.auto) est = `<span class="verde">✓ Pagado ${clp(p.detectado)} (${esc(p.movs[0].nombre)})</span>`;
    else if (p.estado === 'pag') { est = '<span class="verde">✓ Marcado pagado</span>'; acc = btn('pv-reset', p.key, '↺ Deshacer'); }
    else {
      est = p.pendiente ? `<span class="ambar">Falta ${clp(p.pendiente)}${p.detectado ? ` (van ${clp(p.detectado)})` : ''}</span>` : '<span class="mudo">Sin monto</span>';
      if (p.pendiente && p.key !== 'comodin') acc = btn('pv-pagar', p.key, 'Registrar pago', 'btn-p') + btn('pv-marcar', p.key, '✓ Ya está');
      else if (p.pendiente) acc = btn('pv-marcar', p.key, '✓ Usado / liberar');
      acc += btn('pv-omitir', p.key, 'Omitir');
    }
    if (p.extra) acc += btn('pv-quitar', p.key, '✕', 'btn-d');
    return `<div class="pv-row ${p.estado === 'omit' ? 'tenue' : ''}"><label>${esc(p.label)}</label>
      <button class="chip-e ${p.estado === 'real' ? 'real' : ''}" data-act="pv-certeza" data-k="${esc(p.key)}" title="Monto estimado o confirmado">${p.pagado ? 'PAG' : (p.estado === 'real' ? 'REAL' : 'EST')}</button>
      <input class="inp inp-s n" inputmode="numeric" data-inp="miles" data-chg="pv-monto" data-k="${esc(p.key)}" value="${miles(p.monto)}" placeholder="0">
      <div class="pv-est">${est}</div><div class="pv-acc">${acc}</div></div>`;
  }).join('');

  const tc = R.tc, previo = {};
  if (body.dataset.idx === String(R.idx)) ['pv-nac', 'pv-usd', 'pv-n-nombre', 'pv-n-monto'].forEach(id => { const e = $(id); if (e && e.value !== e.defaultValue) previo[id] = e.value; });
  body.dataset.idx = R.idx;
  body.innerHTML = `
    <section><h4>1 · Sueldo del ciclo</h4>
      <input class="inp monto-m" id="pv-sueldo" inputmode="numeric" data-inp="miles" data-chg="sueldo" data-idx="${R.idx}" value="${R.sueldo === null ? '' : R.sueldo.toLocaleString('es-CL')}" placeholder="¿Cuánto te pagaron?"></section>
    <section><h4>2 · Tarjeta de crédito que pagas este ciclo</h4>
      <div class="nota">En la matriz: ${clp(tc.total)} · pagado ${clp(tc.pagado)} · falta ${clp(tc.pendiente)}</div>
      ${camposFacturado('pv', R.idx)}
      <button class="btn" data-act="pv-facturado">Fijar facturado del banco</button></section>
    <section><h4>3 · Compromisos fijos</h4>${filas}
      <div class="pv-nuevo"><input class="inp inp-s" id="pv-n-nombre" placeholder="Nuevo compromiso"><input class="inp inp-s n" id="pv-n-monto" inputmode="numeric" data-inp="miles" placeholder="$ monto"><button class="btn btn-s" data-act="pv-nuevo">+ Agregar</button></div></section>
    <section><h4>4 · Págate primero (${S.reglas.ahorroMeta}%)</h4>
      <div class="nota">Meta ${clp(R.metaAhorro)} · apartado ${clp(R.t.ahorro)} · falta ${clp(R.pendAhorro)}</div>
      ${R.pendAhorro ? `<button class="btn btn-p" data-act="pv-ahorrar">Ya transferí ${clp(R.pendAhorro)} a ahorro</button>` : (R.metaAhorro ? '<span class="verde">✓ Meta cumplida</span>' : '')}</section>`;
  Object.entries(previo).forEach(([id, v]) => { $(id).value = v; });
  if ('pv-nac' in previo || 'pv-usd' in previo) INP.usd($('pv-nac'));
}

const fechaEnCiclo = i => { const r = rango(i), n = new Date(); return (n >= r.ini && n < r.fin) ? n : new Date(r.ini.getFullYear(), r.ini.getMonth(), r.ini.getDate(), 12); };
const setEstadoPlan = (k, v) => {
  const key = keyOf(S.idx);
  S.planEstados[key] = Object.assign({}, S.planEstados[key], { [k]: v });
  pintar();
  return escribir(param('plan_estados').set({ [key]: { [k]: v } }, { merge: true }));
};

/* 9b. Alarmas */
function pintarAlertas(R) {
  const a = [];
  if (R.sueldo === null) a.push(['warn', 'Sueldo sin asignar', 'Abre Día Cero e ingrésalo.']);
  if (R.sueldo !== null && R.estado === 'actual' && R.disponible <= 0) a.push(['bad', 'Sin margen disponible', `Lo comprometido supera tu saldo en ${clp(-R.disponible)}. Frena el gasto variable.`]);
  const msj = { 'Carga fija': 'Tus costos fijos pesan demasiado sobre el sueldo.', 'Fugas': 'El gasto dopamina está sobre el tope.', 'Cuota TC': 'No tomes cuotas nuevas este mes.', 'Ahorro': 'Falta apartar la meta de ahorro.' };
  R.sem.forEach(s => { if (s.s === 'bad' || s.s === 'warn') a.push([s.s, `${s.n}: ${s.txt}`, `${msj[s.n]} (${s.d})`]); });
  if (R.hormiga.n >= 8) a.push(['warn', `${R.hormiga.n} gastos hormiga`, `Suman ${clp(R.hormiga.total)} en montos bajo ${clp(S.reglas.hormigaMax)}.`]);
  if (R.revision.length) a.push(['warn', `${R.revision.length} movimientos por revisar`, 'Resuélvelos en la bandeja del tablero.']);
  const fugas = R.items.filter(x => x.fuga > 0).reverse();
  html('al-body', (a.length ? a.map(([s, t, d]) => `<div class="log s-${s}"><b>${t}</b><span>${d}</span></div>`).join('') : '<div class="vacio">🟢 Sistema estable</div>')
    + `<h4>Fugas del ciclo (${clp(R.fugas)})</h4>`
    + (fugas.length ? fugas.map(x => `<div class="log s-bad fila"><div><small>${fCorta(x.t)} ${hora(x.t)} · ${x.fuga}%</small><b>${esc(x.nombre)}</b></div><strong>${clp(x.monto)}</strong></div>`).join('') : '<div class="vacio">Cero fugas en la cuenta</div>'));
}

/* 9c. Reglas */
function pintarReglas() {
  const g = S.reglas;
  const c = (k, t) => `<label>${t}<input class="inp" id="rg-${k}" type="number" min="0" value="${g[k]}"></label>`;
  html('rg-body', `<div class="f2">${c('fijaMax', 'Tope carga fija (% sueldo)')}${c('fugaMax', 'Tope fugas (%)')}</div>
    <div class="f2">${c('tcMax', 'Tope cuota TC (%)')}${c('ahorroMeta', 'Meta de ahorro (%)')}</div>
    <div class="f2">${c('hormigaMax', 'Gasto hormiga: bajo $')}<label class="chk"><input type="checkbox" id="rg-arrastreOn" ${g.arrastreOn ? 'checked' : ''}> Arrastrar déficit al ciclo siguiente</label></div>
    <div class="nota">El arrastre cuenta desde ${nombreCiclo(idxKey(g.arrastreDesde))}.</div>
    <div class="f-btns"><button class="btn" data-act="rg-reiniciar">Reiniciar arrastre en ${nombreCiclo(S.idx)}</button><button class="btn btn-p" data-act="rg-guardar">Guardar reglas</button></div>`);
}

/* 9d. Gestor TC */
function pintarGestor(i) {
  const hoy = cicloDe(new Date()), ops = [];
  for (let k = hoy - 3; k <= hoy + 12; k++) ops.push(`<option value="${k}" ${k === i ? 'selected' : ''}>${nombreCiclo(k)}</option>`);
  html('gt-body', `<label>Mes de cobro<select class="inp" id="gt-mes" data-chg="gt-mes">${ops.join('')}</select></label>${camposFacturado('gt', i)}
    <div class="f-btns"><button class="btn btn-p" data-act="gt-fijar">Fijar facturado</button></div><hr>
    <div class="f-btns"><button class="btn" data-act="tc-exportar">📥 Exportar matriz</button><button class="btn btn-d" data-act="tc-reset">⚠️ Borrar toda la matriz</button></div>`);
}

/* 9e. Hoja de acciones */
function hojaMov(id) {
  const x = S.R.items.find(m => m.id === id); if (!x) return;
  html('hoja-body', `<h3>${esc(x.nombre)}</h3><div class="hoja-m">${clp(x.monto)}</div>
    <select class="inp" data-chg="hoja-cat" data-id="${esc(id)}">${opcionesCat('Cambiar categoría…')}</select>
    <button class="btn btn-b btn-p" data-act="editar" data-id="${esc(id)}">✏️ Editar</button>
    <button class="btn btn-b btn-d" data-act="borrar" data-id="${esc(id)}">🗑️ Eliminar</button>
    <button class="btn btn-b" data-act="cerrar" data-m="modal-hoja">Cancelar</button>`);
  abrir('modal-hoja');
}
function hojaTC(id) {
  const d = S.tc.find(m => m.id === id); if (!d) return;
  const b = (act, t, c) => `<button class="btn btn-b ${c || ''}" data-act="${act}" data-id="${esc(id)}">${t}</button>`;
  html('hoja-body', `<h3>${esc(d.nombre)}</h3><div class="hoja-m">${clp(d.monto)} · cuota ${esc(d.cuota || '1/1')}</div>
    ${d.status === 'Pagado' ? b('tc1-despagar', '↺ Volver a pendiente') : b('tc1-pagar', '✓ Marcar pagada', 'btn-p')}
    ${b('tc1-facturar', '🔒 Facturada por el banco')}${b('tc1-borrar', '🗑️ Eliminar', 'btn-d')}
    <button class="btn btn-b" data-act="cerrar" data-m="modal-hoja">Cancelar</button>`);
  abrir('modal-hoja');
}

/* 10. FORMULARIO ----------------------------------------------------------- */
const esMovil = () => document.body.dataset.vista === 'movil';
function construirForm() {
  html('form-host', `<div class="form">
    <div class="m-h"><h3 id="f-titulo">Nueva operación</h3>${esMovil() ? '' : '<button class="x" data-act="cerrar" data-m="modal-form">✕</button>'}</div>
    <input id="f-monto" class="inp monto" inputmode="numeric" placeholder="$0" data-inp="miles-f" autocomplete="off">
    <input id="f-nombre" class="inp" placeholder="Descripción (autopiloto)" data-inp="auto" autocomplete="off" maxlength="120">
    <div class="f2"><label>Flujo<select id="f-tipo" class="inp">${TIPOS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
      <label>Categoría<select id="f-cat" class="inp" data-chg="f-cat">${opcionesCat()}</select></label></div>
    <div class="f2"><label>Fecha<input id="f-fecha" type="datetime-local" class="inp" data-chg="f-tc"></label>
      <label>% Fuga<select id="f-fuga" class="inp"><option value="0">0%</option><option value="50">50%</option><option value="100">100%</option></select></label></div>
    <div id="f-tc" hidden><div class="f2"><label>Cuotas<select id="f-cuotas" class="inp" data-chg="f-tc">${[1, 2, 3, 4, 6, 9, 12, 18, 24].map(n => `<option>${n}</option>`).join('')}</select></label>
      <label>Primer cobro<select id="f-primer" class="inp" data-chg="f-primer"></select></label></div><div id="f-prev"></div></div>
    <div class="f-btns"><button class="btn" data-act="f-cancelar">Cancelar</button><button class="btn btn-p" id="f-guardar" data-act="f-guardar">Registrar</button></div></div>`);
}
function limpiarForm() {
  if (!$('f-monto')) return;
  S.edit = null; S.catTocada = false;
  $('f-titulo').textContent = 'Nueva operación';
  $('f-monto').value = ''; $('f-nombre').value = '';
  $('f-tipo').value = 'Gasto'; $('f-cat').value = 'Sin Categoría'; $('f-fuga').value = '0'; $('f-cuotas').value = '1';
  $('f-fecha').value = fLocal(new Date());
  $('f-tc').hidden = true; delete $('f-primer').dataset.manual;
  $('f-guardar').textContent = 'Registrar'; $('f-guardar').disabled = false;
}
function mostrarForm() {
  if (esMovil()) ver('tab', 'add'); else abrir('modal-form');
  setTimeout(() => $('f-monto')?.focus(), 60);
}
function nuevoMov() { limpiarForm(); mostrarForm(); }
const tipoDeClase = c => ({ ingreso: 'Ingreso', sueldo: 'Sueldo', fijo: 'Gasto Fijo', deuda: 'Gasto Fijo', ahorro: 'Ahorro', cxc: 'Por Cobrar', interno: 'Traspaso Interno' }[c] || 'Gasto');
function editar(id) {
  const x = S.R.items.find(m => m.id === id) || S.movs.find(m => m.id === id);
  if (!x) return toast('Registro no encontrado', true);
  cerrar('modal-hoja'); limpiarForm();
  S.edit = { id, orig: x, fecha: fLocal(x.t) }; S.catTocada = true;
  $('f-titulo').textContent = 'Editar operación';
  $('f-monto').value = miles(x.monto); $('f-nombre').value = x.nombre || '';
  $('f-tipo').value = tipoDeClase(x.clase);
  $('f-cat').value = x.clase === 'compraTC' ? 'Gasto Tarjeta de Crédito' : (CAT[x.cat] ? x.cat : 'Sin Categoría');
  const sf = $('f-fuga');
  if (![...sf.options].some(o => Number(o.value) === x.fuga)) sf.add(new Option(x.fuga + '%', x.fuga));
  sf.value = x.fuga;
  $('f-fecha').value = S.edit.fecha;
  $('f-guardar').textContent = 'Actualizar';
  mostrarForm();
}
function tcEnForm() {
  const activo = !S.edit && $('f-cat').value === 'Gasto Tarjeta de Crédito';
  $('f-tc').hidden = !activo;
  if (!activo) return;
  const f = new Date($('f-fecha').value || Date.now()), n = Number($('f-cuotas').value);
  const base = idxDe(f.getFullYear(), f.getMonth()), sp = $('f-primer');
  let def = base + ((f.getDate() > CFG.diaCorteTC || n > 1) ? 2 : 1);
  while (S.tc.some(d => d.id === `BASE_BANCO_${keyOf(def)}`)) def++;
  const sel = sp.dataset.manual ? Number(sp.value) : def;
  const ops = [1, 2, 3, 4].map(k => base + k);
  if (!ops.includes(sel)) ops.push(sel);
  sp.innerHTML = ops.sort((a, b) => a - b).map(k => `<option value="${k}" ${k === sel ? 'selected' : ''}>${nombreCiclo(k)}</option>`).join('');
  // Previa del impacto: el freno contra el desorden de cuotas.
  const monto = parseCLP($('f-monto').value);
  if (!monto) return html('f-prev', '<div class="nota">Escribe el monto para ver el impacto por mes.</div>');
  const cuota = Math.round(monto / n), ref = sueldoDe(cicloDe(new Date()));
  let sobre = false;
  const filas = Array.from({ length: n }, (_, k) => {
    const i = sel + k, despues = tcMes(i, 0).total + cuota, s = sueldoDe(i) ?? ref;
    const p = s > 0 ? despues / s * 100 : null, mal = p !== null && p > S.reglas.tcMax;
    sobre = sobre || mal;
    return `<div class="prev ${mal ? 'rojo' : ''}"><span>${nombreCiclo(i)}</span><span>${clp(despues)}${p === null ? '' : ` · ${p.toFixed(0)}%`}</span></div>`;
  });
  html('f-prev', `<div class="nota">${n} cuota(s) de ${clp(cuota)}. Así queda cada mes:</div>${filas.slice(0, 6).join('')}${n > 6 ? `<div class="nota">…y ${n - 6} meses más.</div>` : ''}${sobre ? `<div class="alerta">⚠️ Supera tu tope de ${S.reglas.tcMax}% del sueldo.</div>` : ''}`);
  $('f-guardar').textContent = sobre ? 'Registrar igual' : 'Registrar';
}
function autopiloto() {
  if (S.edit || S.catTocada) return;
  const n = norm($('f-nombre').value);
  const r = AUTOPILOTO.find(a => a[0].test(n));
  if (!r) return;
  $('f-cat').value = r[1]; $('f-fuga').value = r[2];
  const g = CAT[r[1]].grupo;
  $('f-tipo').value = g === 'fijo' || g === 'deuda' ? 'Gasto Fijo' : (g === 'ahorro' ? 'Ahorro' : 'Gasto');
}
async function guardarForm() {
  const monto = parseCLP($('f-monto').value), nombre = $('f-nombre').value.trim(), fs = $('f-fecha').value;
  const categoria = $('f-cat').value, tipo = $('f-tipo').value, pct = Number($('f-fuga').value) || 0;
  if (!monto || !nombre || !fs) return toast('Faltan monto, descripción o fecha', true);
  const fecha = new Date(fs);
  const btn = $('f-guardar'); btn.disabled = true;
  let ok;
  if (categoria === 'Gasto Tarjeta de Crédito' && !S.edit) {
    const n = Number($('f-cuotas').value), primero = Number($('f-primer').value), cuota = Math.round(monto / n);
    const batch = db.batch(), compraId = 'C' + Date.now();
    for (let k = 0; k < n; k++) {
      const i = primero + k;
      const doc = { nombre: `${nombre.toUpperCase()} (MANUAL)`, monto: k === n - 1 ? monto - cuota * (n - 1) : cuota, cuota: `${k + 1}/${n}`,
        mesCobro: new Date(yDe(i), mDe(i), 15).toISOString(), status: 'En Transito', compraId };
      if (k === 0) Object.assign(doc, { fechaCompra: fecha.toISOString(), compraTotal: monto, pctFuga: pct });
      batch.set(col('deuda_tc').doc(), doc);
    }
    ok = await escribir(batch.commit(), `Compra TC en ${n} cuota(s)`);
  } else {
    const datos = { nombre, monto, categoria, tipo, status: 'Manual', innecesarioPct: pct, fugaRevisada: true, revisado: true };
    if (S.edit) {
      if (fs !== S.edit.fecha) datos.fecha = fecha;
      if (S.edit.orig.bot) datos.origen = 'Bot_Sniper';
      ok = await escribir(col('movimientos').doc(S.edit.id).update(datos), 'Registro actualizado');
    } else {
      ok = await escribir(col('movimientos').add(Object.assign(datos, { fecha, cuotas: 1 })), 'Registro confirmado');
    }
  }
  btn.disabled = false;
  if (!ok) return;
  if (S.edit && categoria === 'Gasto Tarjeta de Crédito') toast('Quedó como compra TC: no mueve tu saldo ni crea cuotas');
  cerrar('modal-form'); limpiarForm();
  if (esMovil()) ver('tab', 'dash');
}

// Cambio de categoría coherente: nunca convierte un abono en gasto.
function cambioCategoria(x, cat) {
  const g = CAT[cat].grupo;
  let tipo = g === 'ingreso' ? 'Ingreso' : g === 'ahorro' ? 'Ahorro' : g === 'cxc' ? 'Por Cobrar'
    : x.clase === 'ingreso' ? 'Ingreso' : (g === 'fijo' || g === 'deuda') ? 'Gasto Fijo' : 'Gasto';
  const u = { categoria: cat, tipo, status: 'Manual', revisado: true, fugaRevisada: false, innecesarioPct: cat === 'Dopamina & Antojos' && tipo !== 'Ingreso' ? 100 : 0 };
  if (x.bot) u.origen = 'Bot_Sniper';
  return u;
}
const movPorId = id => (S.R && S.R.items.find(m => m.id === id)) || S.movs.find(m => m.id === id);
const actualizarMov = (id, datos, msg) => escribir(col('movimientos').doc(id).update(datos), msg);

/* 11. EXPORTACIONES Y ENLACES ---------------------------------------------- */
const celda = v => { let s = String(v ?? '').replace(/[\r\n]+/g, ' '); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
function descargar(nombre, texto) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + texto], { type: 'text/csv;charset=utf-8;' }));
  a.download = `${nombre}_${fLocal(new Date()).slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
}
function exportarMovs() {
  const l = S.R ? S.R.items : [];
  if (!l.length) return toast('No hay movimientos en este ciclo', true);
  let t = 'ISO_DATE,YEAR,MONTH,DAY,CATEGORY,TYPE,AMOUNT_CLP,DETAIL,ML_FLAG\n';
  l.forEach(x => {
    const flag = x.fuga ? 'DOPAMINA_LEAK' : (x.clase === 'fijo' ? 'STRUCTURAL' : 'STANDARD');
    t += `${x.t.toISOString()},${x.t.getFullYear()},${x.t.getMonth() + 1},${x.t.getDate()},${celda(x.cat)},${celda(x.tipo || '')},${x.monto},${celda(x.nombre)},${flag}\n`;
  });
  descargar('Bunker_DataLink', t); toast('Data-Link exportado');
}
function exportarTC() {
  if (!S.tc.length) return toast('Matriz TC vacía', true);
  let t = 'ID_FIREBASE,MES_COBRO,COMERCIO,CUOTA,MONTO_CLP,ESTADO\n';
  S.tc.forEach(x => t += `${x.id},${String(x.mesCobro || '').slice(0, 10)},${celda(x.nombre)},${celda(x.cuota || '1/1')},${x.monto},${celda(x.status || 'Proyectado')}\n`);
  descargar('Bunker_Respaldo_TC', t); toast('Respaldo TC exportado');
}
// Sin token en el código: se comparte el texto y tú eliges el chat de Telegram.
async function enviarReporte() {
  const R = S.R; if (!R) return;
  const t = [`ByFINANCE · ${nombreCiclo(R.idx)}`,
    R.sueldo === null ? 'Sueldo sin asignar' : `Disponible real: ${clp(R.disponible)} (${ETIQ_LUZ[R.luz]})`,
    `Máximo diario: ${clp(R.diario)} · quedan ${R.restan} días`,
    `Saldo de maniobra: ${clp(R.saldo)}`, `TC pendiente del mes: ${clp(R.tc.pendiente)}`,
    `Fugas: ${clp(R.fugas)} · Ahorro: ${clp(R.t.ahorro)}`, `Por revisar: ${R.revision.length}`].join('\n');
  try {
    if (navigator.share) await navigator.share({ text: t });
    else { await navigator.clipboard.writeText(t); toast('Reporte copiado: pégalo en Telegram'); }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    prompt('Copia el reporte:', t);
  }
}
function sincronizar() {
  toast('Barriendo Gmail…');
  fetch(CFG.connector, { mode: 'no-cors' })
    .then(() => toast('Barrido solicitado. Los datos entran solos.'))
    .catch(() => toast('No se pudo contactar al Connector', true));
}

/* 12. ACCIONES ------------------------------------------------------------- */
function ver(g, v) {
  document.querySelectorAll(`.vista[data-g="${g}"]`).forEach(e => e.classList.toggle('on', e.dataset.v === v));
  document.querySelectorAll(`[data-act="ver"][data-g="${g}"]`).forEach(e => e.classList.toggle('on', e.dataset.v === v));
  if (g === 'tab' && v === 'add' && !S.edit) { limpiarForm(); }
  setTimeout(() => Object.values(S.charts).forEach(c => c.resize()), 20);
}
function irACiclo(i, auto) {
  S.idx = i; S.auto = !!auto; S.sel.clear(); S.selTC.clear(); S.sim = null;
  pintar();
}
const borrarMov = async id => {
  const x = movPorId(id);
  if (!x || !confirm(`¿Eliminar "${x.nombre}" (${clp(x.monto)})? No se puede deshacer.`)) return;
  cerrar('modal-hoja');
  await escribir(col('movimientos').doc(id).delete(), 'Registro eliminado');
};
async function loteTC(ids, datos, msg) {
  if (!ids.length) return;
  const b = db.batch();
  ids.forEach(id => datos ? b.update(col('deuda_tc').doc(id), datos) : b.delete(col('deuda_tc').doc(id)));
  if (await escribir(b.commit(), msg)) { S.selTC.clear(); pintar(); }
}
const idsMes = i => S.tc.filter(d => d.idx === i).map(d => d.id);

const ACT = {
  login: () => auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e => {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/cancelled-popup-request') auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider());
  }),
  logout: () => auth.signOut().then(() => location.reload()),
  ver: el => ver(el.dataset.g, el.dataset.v),
  nuevo: () => nuevoMov(),
  cerrar: el => cerrar(el.dataset.m),
  pv: () => { abrir('modal-pv'); if (S.R) pintarDiaCero(S.R); },
  alertas: () => { abrir('modal-alertas'); if (S.R) pintarAlertas(S.R); },
  reglas: () => { abrir('modal-reglas'); pintarReglas(); },
  gestor: () => { abrir('modal-gestor'); pintarGestor(S.idx); },
  sync: () => sincronizar(),
  reporte: () => enviarReporte(),
  exportar: () => exportarMovs(),
  tema: () => { document.body.classList.toggle('light'); try { localStorage.setItem('bunker_tema', document.body.classList.contains('light') ? 'light' : ''); } catch (e) {} pintar(); },
  idioma: () => {
    const en = document.body.dataset.idioma !== 'en'; document.body.dataset.idioma = en ? 'en' : 'es';
    document.querySelectorAll('[data-en]').forEach(e => { if (!e.dataset.es) e.dataset.es = e.textContent; e.textContent = en ? e.dataset.en : e.dataset.es; });
  },
  hoy: () => irACiclo(cicloDe(new Date()), true),
  'ciclo-ajustar': () => { const c = $('ciclo-caja'); if (c) c.hidden = !c.hidden; },
  'ciclo-reset': () => {
    const k = keyOf(S.idx);
    if (!S.ciclos[k]) return toast('Este ciclo ya usa el rango automático');
    delete S.ciclos[k]; pintar();
    escribir(param('ciclos').update({ [k]: firebase.firestore.FieldValue.delete() }), 'Ciclo restaurado');
  },
  editar: el => editar(el.dataset.id),
  borrar: el => borrarMov(el.dataset.id),
  hoja: el => hojaMov(el.dataset.id),
  'hoja-tc': el => hojaTC(el.dataset.id),
  orden: el => { const c = el.dataset.col; S.orden = { col: c, dir: S.orden.col === c ? -S.orden.dir : (c === 't' || c === 'monto' ? -1 : 1) }; pintar(); },
  acordeon: el => { const k = el.dataset.k; S.abiertos.has(k) ? S.abiertos.delete(k) : S.abiertos.add(k); el.parentElement.classList.toggle('on'); },
  'f-guardar': () => guardarForm(),
  'f-cancelar': () => { cerrar('modal-form'); limpiarForm(); if (esMovil()) ver('tab', 'dash'); },
  'sel-categorizar': async () => {
    const cat = $('sel-cat').value, ids = [...S.sel];
    if (!cat || !ids.length || !confirm(`¿Categorizar ${ids.length} registro(s) como "${CAT[cat].label}"?`)) return;
    const b = db.batch(); ids.forEach(id => { const x = movPorId(id); if (x) b.update(col('movimientos').doc(id), cambioCategoria(x, cat)); });
    if (await escribir(b.commit(), 'Categorías actualizadas')) { S.sel.clear(); pintar(); }
  },
  'sel-borrar': async () => {
    const ids = [...S.sel];
    if (!ids.length || !confirm(`¿Eliminar ${ids.length} registro(s)? No se puede deshacer.`)) return;
    const b = db.batch(); ids.forEach(id => b.delete(col('movimientos').doc(id)));
    if (await escribir(b.commit(), 'Registros eliminados')) { S.sel.clear(); pintar(); }
  },
  'rev-ok': el => actualizarMov(el.dataset.id, { revisado: true }, 'Revisado'),
  'rev-distinto': el => actualizarMov(el.dataset.id, { distinto: true }, 'Son registros distintos'),
  'rev-interno': el => actualizarMov(el.dataset.id, { tipo: 'Traspaso Interno', revisado: true }, 'Marcado como traspaso interno'),
  'rev-ahorro': el => { const x = movPorId(el.dataset.id); if (x) actualizarMov(x.id, cambioCategoria(x, 'Transferencia Propia / Ahorro'), 'Guardado como ahorro'); },
  'rev-borrar': el => borrarMov(el.dataset.id),
  'rev-sueldo': async el => {
    const x = movPorId(el.dataset.id); if (!x) return;
    const i = cicloDelSueldo(S.idx, x.t), actual = sueldoDe(i);
    if (actual !== x.monto && (actual === null || confirm(`El sueldo de ${nombreCiclo(i)} dice ${clp(actual)} y llegaron ${clp(x.monto)}. ¿Actualizarlo al monto recibido?`))) {
      S.sueldos[keyOf(i)] = x.monto;
      await escribir(param('sueldos').set({ [keyOf(i)]: x.monto }, { merge: true }));
    }
    await actualizarMov(x.id, { tipo: 'Sueldo', revisado: true }, 'Sueldo identificado');
  },
  'pv-certeza': el => { const p = S.R.plan.find(x => x.key === el.dataset.k); if (p && !p.pagado && p.estado !== 'omit') setEstadoPlan(p.key, p.estado === 'real' ? 'est' : 'real'); },
  'pv-marcar': el => setEstadoPlan(el.dataset.k, 'pag'),
  'pv-omitir': el => setEstadoPlan(el.dataset.k, 'omit'),
  'pv-reset': el => setEstadoPlan(el.dataset.k, 'est'),
  'pv-pagar': el => {
    const p = S.R.plan.find(x => x.key === el.dataset.k); if (!p || !p.pendiente) return;
    if (!confirm(`¿Registrar en el libro el pago de ${p.label} por ${clp(p.pendiente)}?\n\nSi el Connector ya lo va a detectar, usa "Ya está" para no duplicarlo.`)) return;
    escribir(col('movimientos').doc(`PLAN_${keyOf(S.idx)}_${p.key}`).set({
      nombre: p.label, monto: p.pendiente, categoria: p.cat, tipo: 'Gasto Fijo', fecha: fechaEnCiclo(S.idx), status: 'Manual',
      innecesarioPct: 0, fugaRevisada: true, revisado: true, cuotas: 1, planKey: p.key
    }), 'Pago registrado');
  },
  'pv-ahorrar': () => {
    const m = S.R.pendAhorro;
    if (!m || !confirm(`¿Registrar ${clp(m)} como ahorro ya transferido?`)) return;
    escribir(col('movimientos').add({ nombre: `AHORRO ${nombreCiclo(S.idx)}`, monto: m, categoria: 'Transferencia Propia / Ahorro', tipo: 'Ahorro',
      fecha: fechaEnCiclo(S.idx), status: 'Manual', innecesarioPct: 0, fugaRevisada: true, revisado: true, cuotas: 1 }), 'Ahorro apartado');
  },
  'pv-nuevo': () => {
    const label = $('pv-n-nombre').value.trim(), monto = parseCLP($('pv-n-monto').value);
    if (!label || !monto) return toast('Falta nombre o monto', true);
    const extras = (S.plantilla.extras || []).concat({ key: 'x' + Date.now(), label, monto });
    S.plantilla.extras = extras; $('pv-n-nombre').value = ''; $('pv-n-monto').value = ''; document.activeElement.blur(); pintar();
    escribir(param('gastos_fijos_base').set({ extras }, { merge: true }), 'Compromiso agregado');
  },
  'pv-quitar': el => {
    if (!confirm('¿Quitar este compromiso de todos los ciclos?')) return;
    const extras = (S.plantilla.extras || []).filter(e => e.key !== el.dataset.k);
    S.plantilla.extras = extras; pintar();
    escribir(param('gastos_fijos_base').set({ extras }, { merge: true }));
  },
  'pv-facturado': () => fijarFacturado('pv', S.idx),
  'gt-fijar': async () => { const i = Number($('gt-mes').value); await fijarFacturado('gt', i); cerrar('modal-gestor'); },
  'rg-guardar': () => {
    const n = k => { const v = Number($('rg-' + k).value); return Number.isFinite(v) && v >= 0 ? v : REGLAS_BASE[k]; };
    const g = { fijaMax: n('fijaMax'), fugaMax: n('fugaMax'), tcMax: n('tcMax'), ahorroMeta: n('ahorroMeta'), hormigaMax: n('hormigaMax'), arrastreOn: $('rg-arrastreOn').checked };
    Object.assign(S.reglas, g); cerrar('modal-reglas'); pintar();
    escribir(param('reglas').set(g, { merge: true }), 'Reglas guardadas');
  },
  'rg-reiniciar': () => {
    if (!confirm(`¿Ignorar todo déficit anterior a ${nombreCiclo(S.idx)}?`)) return;
    S.reglas.arrastreDesde = keyOf(S.idx); pintarReglas(); pintar();
    escribir(param('reglas').set({ arrastreDesde: keyOf(S.idx) }, { merge: true }), 'Arrastre reiniciado');
  },
  'tc-facturar': () => confirm(`¿Marcar ${S.selTC.size} cuota(s) como facturadas por el banco?`) && loteTC([...S.selTC], { status: 'Facturado' }, 'Cuotas facturadas'),
  'tc-pagar': () => loteTC([...S.selTC], { status: 'Pagado' }, 'Cuotas pagadas'),
  'tc-purgar': () => confirm(`¿Borrar ${S.selTC.size} registro(s) de la matriz? No se puede deshacer.`) && loteTC([...S.selTC], null, 'Purga completada'),
  'tc-mes-pagado': el => loteTC(idsMes(Number(el.dataset.i)), { status: 'Pagado' }, 'Mes pagado'),
  'tc-mes-purgar': el => { const ids = idsMes(Number(el.dataset.i)); if (confirm(`¿Borrar las ${ids.length} cuotas de ${nombreCiclo(Number(el.dataset.i))}? No se puede deshacer.`)) loteTC(ids, null, 'Mes purgado'); },
  'tc-atrasadas': () => {
    const hoy = cicloDe(new Date()), ids = S.tc.filter(d => d.idx < hoy && d.status !== 'Pagado').map(d => d.id);
    if (confirm(`¿Marcar como pagadas ${ids.length} cuota(s) de meses anteriores a ${nombreCiclo(hoy)}?`)) loteTC(ids, { status: 'Pagado' }, 'Matriz al día');
  },
  'tc1-pagar': el => { cerrar('modal-hoja'); loteTC([el.dataset.id], { status: 'Pagado' }, 'Cuota pagada'); },
  'tc1-despagar': el => { cerrar('modal-hoja'); loteTC([el.dataset.id], { status: 'Proyectado' }, 'Cuota pendiente'); },
  'tc1-facturar': el => { cerrar('modal-hoja'); loteTC([el.dataset.id], { status: 'Facturado' }, 'Cuota facturada'); },
  'tc1-borrar': el => { if (!confirm('¿Eliminar este registro de la matriz?')) return; cerrar('modal-hoja'); loteTC([el.dataset.id], null, 'Eliminado'); },
  'tc-exportar': () => exportarTC(),
  'tc-reset': async () => {
    if (prompt(`Esto borra las ${S.tc.length} filas de la matriz TC. Escribe BORRAR para confirmar:`) !== 'BORRAR') return;
    await loteTC(S.tc.map(d => d.id), null, 'Matriz TC en blanco'); cerrar('modal-gestor');
  },
  sim: () => { const v = parseCLP($('sim-monto').value); if (!v) return toast('Ingresa el monto del prepago', true); S.sim = v; pintar(); toast('Simulación aplicada'); },
  'sim-reset': () => { S.sim = null; $('sim-monto').value = ''; pintar(); },
  'terc-add': async el => {
    const n = $('terc-nombre'), m = $('terc-monto');
    const nombre = n.value.trim().toUpperCase(), monto = parseCLP(m.value), tipo = el.dataset.tipo;
    if (!nombre || !monto) return toast('Falta nombre o monto', true);
    const id = S.tercEdit;
    const ok = id ? await escribir(col('terceros').doc(id).update({ nombre, monto, tipo }), 'Obligación actualizada')
      : await escribir(col('terceros').add({ nombre, monto, tipo, fecha: new Date().toISOString(), usuario: S.user.email }), 'Obligación registrada');
    if (ok) { n.value = ''; m.value = ''; S.tercEdit = null; }
  },
  'terc-editar': el => {
    const x = S.terc.find(t => t.id === el.dataset.id); if (!x) return;
    S.tercEdit = x.id; $('terc-nombre').value = x.nombre; $('terc-monto').value = miles(x.monto); $('terc-monto').focus();
    toast('Edita y toca DEBEN, DEBO o PENDIENTE');
  },
  'terc-saldar': el => { if (confirm('¿Dar por saldada esta cuenta?')) escribir(col('terceros').doc(el.dataset.id).delete(), 'Cuenta saldada'); },
  'terc-filtro': el => { S.filtroTerc = S.filtroTerc === el.dataset.tipo ? 'TODOS' : el.dataset.tipo; pintarTerceros(); }
};

const CHG = {
  'sel-mes': () => irACiclo(idxDe(Number($('sel-anio').value), Number($('sel-mes').value))),
  'sel-anio': () => irACiclo(idxDe(Number($('sel-anio').value), Number($('sel-mes').value))),
  sueldo: el => {
    if (el.value.trim() === '') return;               // vacío = no cambiar; "0" sí se guarda
    const v = parseCLP(el.value), k = keyOf(Number(el.dataset.idx));
    S.sueldos[k] = v; pintar();
    escribir(param('sueldos').set({ [k]: v }, { merge: true }), 'Sueldo actualizado');
  },
  ciclo: () => {
    const desde = $('ciclo-desde').value, hasta = $('ciclo-hasta').value;
    if (!desde || !hasta) return;
    if (hasta < desde) return toast('La fecha final es anterior a la inicial', true);
    const k = keyOf(S.idx); S.ciclos[k] = { desde, hasta }; pintar();
    escribir(param('ciclos').set({ [k]: { desde, hasta } }, { merge: true }), 'Ciclo guardado');
  },
  sel: el => { el.checked ? S.sel.add(el.dataset.id) : S.sel.delete(el.dataset.id); barraSel(); },
  'sel-todo': el => { document.querySelectorAll('[data-chg="sel"]').forEach(c => { c.checked = el.checked; el.checked ? S.sel.add(c.dataset.id) : S.sel.delete(c.dataset.id); }); barraSel(); },
  'tc-sel': el => { el.checked ? S.selTC.add(el.dataset.id) : S.selTC.delete(el.dataset.id); barraTC(); },
  'tc-mes': el => { idsMes(Number(el.dataset.i)).forEach(id => el.checked ? S.selTC.add(id) : S.selTC.delete(id)); pintarTC(S.R); },
  'tc-todo': el => { document.querySelectorAll('[data-chg="tc-sel"]').forEach(c => el.checked ? S.selTC.add(c.dataset.id) : S.selTC.delete(c.dataset.id)); pintarTC(S.R); },
  'rev-cat': el => { const x = movPorId(el.dataset.id); if (x && el.value) { el.blur(); actualizarMov(x.id, cambioCategoria(x, el.value), 'Categorizado'); } },
  'hoja-cat': el => { const x = movPorId(el.dataset.id); if (x && el.value) { cerrar('modal-hoja'); actualizarMov(x.id, cambioCategoria(x, el.value), 'Categorizado'); } },
  'f-cat': () => {
    S.catTocada = true;
    const c = $('f-cat').value, g = CAT[c].grupo;
    $('f-fuga').value = c === 'Dopamina & Antojos' ? '100' : '0';
    $('f-tipo').value = g === 'ingreso' ? 'Ingreso' : g === 'ahorro' ? 'Ahorro' : g === 'cxc' ? 'Por Cobrar' : (g === 'fijo' || g === 'deuda') ? 'Gasto Fijo' : 'Gasto';
    tcEnForm();
  },
  'f-tc': () => tcEnForm(),
  'f-primer': () => { $('f-primer').dataset.manual = '1'; tcEnForm(); },
  'pv-monto': el => {
    const k = el.dataset.k, v = parseCLP(el.value);
    if (k.startsWith('x')) {
      const extras = (S.plantilla.extras || []).map(e => e.key === k ? { ...e, monto: v } : e);
      S.plantilla.extras = extras; pintar();
      return escribir(param('gastos_fijos_base').set({ extras }, { merge: true }), 'Monto guardado');
    }
    const txt = v.toLocaleString('es-CL'); S.plantilla[k] = txt; pintar();
    escribir(param('gastos_fijos_base').set({ [k]: txt }, { merge: true }), 'Monto guardado');
  },
  'gt-mes': el => pintarGestor(Number(el.value))
};

const INP = {
  miles: el => el.value = el.value.replace(/\D/g, '') ? parseCLP(el.value).toLocaleString('es-CL') : '',
  'miles-f': el => { INP.miles(el); tcEnForm(); },
  'miles-tc': el => { INP.miles(el); INP.usd(el); },
  usd: el => { const p = el.dataset.p; html(`${p}-prev`, previaFacturado(parseCLP($(`${p}-nac`).value), parseUSD($(`${p}-usd`).value))); },
  auto: () => autopiloto(),
  busca: el => { S.busca = norm(el.value); if (S.R) pintarMovs(S.R); }
};

function enlazar() {
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el, e);
  });
  document.addEventListener('change', e => { const k = e.target.dataset?.chg; if (k && CHG[k]) CHG[k](e.target); });
  document.addEventListener('input', e => { const k = e.target.dataset?.inp; if (k && INP[k]) INP[k](e.target); });
  document.addEventListener('pointerdown', () => presionado = Date.now(), true);
  ['pointerup', 'pointercancel', 'dragend'].forEach(ev => document.addEventListener(ev, () => presionado = 0, true));
  window.addEventListener('blur', () => presionado = 0);
  // Cerrar modales: clic fuera (presionar y soltar en el fondo) o Escape.
  let presion = null;
  document.addEventListener('mousedown', e => presion = e.target);
  document.addEventListener('click', e => { if (e.target.classList?.contains('modal') && presion === e.target) cerrar(e.target.id); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const l = [...document.querySelectorAll('.modal.on')];
      if (l.length) cerrar(l[l.length - 1].id);
      else if (S.edit) { limpiarForm(); if (esMovil()) ver('tab', 'dash'); }
      return;
    }
    if (e.key === 'Enter') {
      const t = e.target;
      if (t.id === 'sueldo' || t.id === 'pv-sueldo' || t.dataset?.chg === 'pv-monto') t.blur();
      else if (t.id === 'f-monto' || t.id === 'f-nombre') {
        e.preventDefault();
        if (!$('f-monto').value) $('f-monto').focus(); else if (!$('f-nombre').value) $('f-nombre').focus(); else guardarForm();
      }
    }
  });
  document.addEventListener('focusout', e => { if ($('pv-body')?.contains(e.target) && $('pv-body').dataset.sucio) setTimeout(() => { if (abierto('modal-pv')) pintarDiaCero(S.R); }, 120); });
  // PC: arrastrar una fila cambia su fecha (con confirmación).
  let arrastrada = null;
  document.addEventListener('dragstart', e => { arrastrada = e.target.closest?.('tr[data-id]')?.dataset.id || null; });
  document.addEventListener('dragover', e => { if (arrastrada && e.target.closest?.('tr[data-id]')) e.preventDefault(); });
  document.addEventListener('drop', e => {
    const tr = e.target.closest?.('tr[data-id]'); if (!tr || !arrastrada) return;
    e.preventDefault();
    const a = movPorId(arrastrada), b = movPorId(tr.dataset.id); arrastrada = null;
    if (!a || !b || a.id === b.id) return;
    if (confirm(`¿Cambiar la fecha de "${a.nombre}" al ${fCorta(b.t)} ${hora(b.t)}?`)) actualizarMov(a.id, { fecha: new Date(b.t.getTime() + 1000) }, 'Fecha actualizada');
  });
  // Móvil: deslizar hacia abajo para sincronizar.
  const ptr = $('ptr');
  if (ptr) {
    let y0 = null, h = 0;
    document.addEventListener('touchstart', e => { y0 = (window.scrollY === 0 && !document.querySelector('.modal.on')) ? e.touches[0].clientY : null; h = 0; }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (y0 === null || window.scrollY > 0) return;
      h = Math.max(0, Math.min((e.touches[0].clientY - y0) / 2, 70));
      ptr.style.height = h + 'px'; ptr.textContent = h >= 60 ? '⚡ Suelta para sincronizar' : '↓ Desliza para sincronizar';
    }, { passive: true });
    document.addEventListener('touchend', () => { if (y0 !== null && h >= 60) sincronizar(); y0 = null; ptr.style.height = '0px'; });
  }
}

/* 13. ARRANQUE ------------------------------------------------------------- */
function escuchar(ref, clave, aplicar) {
  ref.onSnapshot(snap => { aplicar(snap); S.ok[clave] = true; pintar(); },
    err => {
      console.error(clave, err); toast(`Sin acceso a ${clave}: ${err.message}`, true);
      if (['reglas', 'plantilla', 'estados', 'terceros'].includes(clave)) { S.ok[clave] = true; pintar(); }
      else html('hero', `<div class="hero s-bad"><div class="hero-l">Sin acceso a los datos</div><p class="hero-sub">Firebase rechazó la lectura de “${esc(clave)}”. Recarga; si sigue, revisa las reglas de Firestore.</p></div>`);
    });
}
const listaDe = snap => { const l = []; snap.forEach(d => l.push(Object.assign({}, d.data(), { id: d.id }))); return l; };
const docDe = snap => snap.exists ? snap.data() : {};

function iniciar(user) {
  if (S.user) return;
  S.user = user;
  $('login-screen')?.classList.add('oculto');
  $('app')?.classList.add('on');
  const u = $('usuario'); if (u) u.textContent = (user.displayName || 'Byron').split(' ')[0];
  const hr = new Date().getHours(), sal = $('saludo');
  if (sal) sal.textContent = `${hr >= 5 && hr < 12 ? 'Buenos días' : hr >= 12 && hr < 20 ? 'Buenas tardes' : 'Buenas noches'}, ${(user.displayName || 'Byron').split(' ')[0]}`;

  S.idx = cicloDe(new Date());
  escuchar(param('sueldos'), 'sueldos', s => S.sueldos = docDe(s));
  escuchar(param('ciclos'), 'ciclos', s => { S.ciclos = docDe(s); if (S.auto) S.idx = cicloDe(new Date()); });
  escuchar(param('reglas'), 'reglas', s => S.reglas = Object.assign({}, REGLAS_BASE, docDe(s)));
  escuchar(param('gastos_fijos_base'), 'plantilla', s => S.plantilla = docDe(s));
  escuchar(param('plan_estados'), 'estados', s => S.planEstados = docDe(s));
  escuchar(col('movimientos'), 'movs', s => {
    S.movs = listaDe(s).map(d => {
      let t = d.fecha && d.fecha.toDate ? d.fecha.toDate() : new Date(d.fecha);
      if (isNaN(t)) t = new Date();
      return clasificar(Object.assign(d, { t, monto: Math.abs(Number(d.monto) || 0), nombre: String(d.nombre || '') }));
    });
  });
  escuchar(col('deuda_tc'), 'tc', s => {
    S.tc = listaDe(s).map(d => {
      const f = new Date(d.mesCobro);
      return Object.assign(d, { monto: Number(d.monto) || 0, idx: isNaN(f) ? NaN : idxDe(f.getFullYear(), f.getMonth()) });
    }).sort((a, b) => (a.idx - b.idx) || String(a.nombre).localeCompare(String(b.nombre)));
  });
  escuchar(col('terceros').where('usuario', '==', user.email), 'terceros', s => S.terc = listaDe(s).map(d => Object.assign(d, { monto: Number(d.monto) || 0 })));

  // Si la app queda abierta y cambia el día o el ciclo, se recalcula sola.
  const revisar = () => { if (S.auto) S.idx = cicloDe(new Date()); pintar(); };
  setInterval(revisar, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisar(); });
}

async function dolar() {
  try {
    const j = await (await fetch('https://mindicador.cl/api/dolar')).json();
    const v = Number(j?.serie?.[0]?.valor);
    if (v > 0) { S.usd = v; S.usdOk = true; pintar(); }
  } catch (e) { /* queda el dólar de respaldo, y se avisa en pantalla */ }
}

const CSS = `
.btn{background:var(--sub);color:var(--texto);border:1px solid var(--borde);border-radius:8px;padding:8px 14px;font-weight:800;font-size:.78rem;cursor:pointer;font-family:inherit}
.btn:hover{border-color:var(--morado)}.btn:disabled{opacity:.5}
.btn-p{background:linear-gradient(135deg,var(--morado),#8a4af3);color:#fff;border:none}
.btn-d{color:var(--rojo);border-color:rgba(248,81,73,.4)}.btn-s{padding:5px 9px;font-size:.68rem}.btn-b{display:block;width:100%;padding:15px;margin-top:10px}
.ico{background:none;border:none;cursor:pointer;font-size:.95rem;padding:4px}
.inp{width:100%;background:var(--campo);color:var(--texto);border:1px solid var(--borde);border-radius:8px;padding:9px 10px;font-size:.9rem;outline:none;font-family:inherit}
.inp:focus{border-color:var(--morado)}.inp-s{padding:5px 8px;font-size:.78rem}
.inp.n{text-align:right;font-family:ui-monospace,monospace;font-weight:700}
.verde{color:var(--verde)!important}.rojo{color:var(--rojo)!important}.ambar{color:var(--ambar)!important}.morado{color:var(--morado)!important}.mudo{color:var(--mudo)!important}
.tenue{opacity:.45}.vacio{text-align:center;color:var(--mudo);padding:24px 12px;font-size:.8rem}
.nota{color:var(--mudo);font-size:.75rem;margin:6px 0}
.s-ok{--luz:var(--verde)}.s-warn{--luz:var(--ambar)}.s-bad{--luz:var(--rojo)}.s-na{--luz:var(--mudo)}
.bar{height:6px;border-radius:4px;background:rgba(127,127,127,.18);overflow:hidden}.bar i{display:block;height:100%;background:var(--luz,var(--morado))}
.hero{background:var(--panel);border:1px solid var(--borde);border-top:4px solid var(--luz);border-radius:14px;padding:16px 20px;height:100%}
.hero-l{font-size:.72rem;font-weight:900;letter-spacing:2px;text-transform:uppercase;color:var(--mudo);display:flex;justify-content:space-between;gap:8px;align-items:center}
.chip{color:var(--luz,var(--mudo));border:1px solid var(--luz,var(--borde));border-radius:20px;padding:2px 10px;font-size:.65rem;letter-spacing:1px}
.hero-v{font-family:ui-monospace,monospace;font-size:clamp(2rem,6vw,3rem);font-weight:900;color:var(--luz);line-height:1.15;margin:4px 0}
.hero-sub{margin:0 0 10px;font-size:.85rem}.hero-eq{font-size:.7rem;color:var(--mudo);margin-top:8px}
.kpi{background:var(--panel);border:1px solid var(--borde);border-top:3px solid var(--borde);border-radius:10px;padding:10px 12px;min-width:0}
.kpi h4{margin:0;font-size:.6rem;text-transform:uppercase;letter-spacing:.5px;color:var(--mudo)}
.kpi .v{font-family:ui-monospace,monospace;font-size:1.15rem;font-weight:900;margin:2px 0}.kpi small{color:var(--mudo);font-size:.65rem}
.kpi.rojo{border-top-color:var(--rojo)}.kpi.rojo .v{color:var(--rojo)}.kpi.morado{border-top-color:var(--morado)}.kpi.verde{border-top-color:var(--verde)}.kpi.rojo h4,.kpi.morado h4,.kpi.verde h4{color:var(--mudo)}
.sem{background:var(--panel);border:1px solid var(--borde);border-radius:10px;padding:9px 12px}
.sem-t{display:flex;justify-content:space-between;font-size:.7rem;font-weight:800;text-transform:uppercase;margin-bottom:6px}.sem-t b{color:var(--luz);font-family:ui-monospace,monospace;font-size:.95rem}
.sem small{color:var(--mudo);font-size:.65rem}
.rev-box{background:var(--panel);border:1px solid rgba(210,153,34,.5);border-radius:12px;padding:10px 14px}.rev-box h4{margin:0 0 6px;font-size:.75rem;color:var(--ambar);text-transform:uppercase}
.rev{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--borde)}
.rev-i{min-width:0;flex:1 1 220px;font-size:.8rem}.rev-i b{margin-right:8px;overflow-wrap:anywhere}.rev-i span{color:var(--mudo);font-family:ui-monospace,monospace}.rev-i em{display:block;font-style:normal;color:var(--mudo);font-size:.72rem}
.rev-a{display:flex;gap:6px;align-items:center}.rev-a select{width:150px}
.rev-ok{color:var(--verde);font-size:.75rem;font-weight:700;padding:2px 4px}
.tag{font-size:.58rem;font-weight:900;border:1px solid currentColor;border-radius:4px;padding:1px 4px}
.flag{font-size:.75rem}
.acc{border:1px solid var(--borde);border-left:4px solid var(--morado);border-radius:8px;margin-bottom:6px;overflow:hidden}
.acc-h{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;cursor:pointer;gap:8px}
.acc-h b{display:block;font-size:.76rem;text-transform:uppercase}.acc-h small{color:var(--mudo);font-size:.65rem}.acc-h strong{font-family:ui-monospace,monospace}
.acc-b{display:none;max-height:300px;overflow:auto;border-top:1px dashed var(--borde)}.acc.on .acc-b{display:block}
.acc-i{display:flex;gap:10px;padding:7px 12px;font-size:.73rem;color:var(--mudo)}.acc-i span:nth-child(2){flex:1;color:var(--texto);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fecha-h{font-size:.65rem;font-weight:900;color:var(--morado);letter-spacing:1px;margin:14px 4px 6px}
.mc{display:flex;align-items:center;gap:12px;background:var(--panel);border:1px solid var(--borde);border-left:4px solid var(--borde);border-radius:14px;padding:12px;margin-bottom:8px;cursor:pointer}
.mc.is-in{border-left-color:var(--verde)}.mc.is-fuga{border-left-color:var(--rojo)}.mc.is-neutro{border-left-color:var(--ambar)}
.mc-i{width:38px;height:38px;border-radius:10px;background:var(--campo);display:flex;align-items:center;justify-content:center;flex-shrink:0}
.mc-b{flex:1;min-width:0}.mc-t{font-weight:800;font-size:.88rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mc-s{font-size:.66rem;color:var(--mudo);text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-a{font-family:ui-monospace,monospace;font-weight:900;flex-shrink:0}
.tc-mes{display:flex;justify-content:space-between;gap:8px;background:rgba(248,81,73,.09);border-left:3px solid var(--rojo);border-radius:8px;padding:10px 12px;margin:14px 0 8px}
.tc-mes b{display:block;font-size:.8rem;color:var(--rojo)}.tc-mes small{font-size:.66rem;color:var(--mudo)}.tc-mes-a{text-align:right}.tc-mes-a strong{display:block;font-family:ui-monospace,monospace;margin-bottom:6px}.tc-mes-a span{display:flex;gap:4px;justify-content:flex-end}
.terc-ks{display:flex;gap:6px}.terc-k{flex:1;border:1px solid var(--borde);border-radius:10px;padding:6px 8px;cursor:pointer;text-align:center}.terc-k small{display:block;font-size:.55rem;text-transform:uppercase;font-weight:800}.terc-k b{font-family:ui-monospace,monospace;font-size:.85rem}
.terc{display:flex;justify-content:space-between;gap:8px;align-items:center;border:1px solid var(--borde);border-left:3px solid currentColor;border-radius:8px;padding:8px 10px;margin-bottom:6px}
.terc b{display:block;color:var(--texto);font-size:.78rem;overflow-wrap:anywhere}.terc small{font-size:.6rem}.terc strong{font-family:ui-monospace,monospace;font-size:.85rem}.terc>div:last-child{white-space:nowrap}
.modal{position:fixed;inset:0;background:rgba(3,5,8,.86);z-index:200000;display:none;align-items:center;justify-content:center;padding:14px}.modal.on{display:flex}
.modal-box{background:var(--panel);border:1px solid var(--borde);border-top:4px solid var(--morado);border-radius:16px;width:100%;max-width:560px;max-height:92vh;max-height:92dvh;display:flex;flex-direction:column;overflow:auto;padding:0 18px 18px}
.modal.ancho .modal-box{max-width:920px}
.modal.hoja{align-items:flex-end;padding:0}.modal.hoja .modal-box{border-radius:24px 24px 0 0;padding:20px}.modal.hoja h3{text-align:center;margin:0;overflow-wrap:anywhere}.hoja-m{text-align:center;font-family:ui-monospace,monospace;color:var(--mudo);margin:6px 0 16px}
.m-h{display:flex;justify-content:space-between;align-items:center;gap:10px;position:sticky;top:0;background:var(--panel);z-index:3;padding:12px 0 8px}.m-h h3{margin:0;font-size:1rem}
.x{background:none;border:1px solid var(--borde);color:var(--mudo);border-radius:50%;width:34px;height:34px;cursor:pointer;flex-shrink:0}
.m-b section{border-top:1px solid var(--borde);padding:10px 0}.m-b h4{margin:6px 0 8px;font-size:.72rem;text-transform:uppercase;letter-spacing:1px;color:var(--mudo)}
.m-b hr{border:0;border-top:1px dashed var(--borde);margin:16px 0}
.f2{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:8px}.f2 label,.m-b>label,.form label{font-size:.66rem;font-weight:800;text-transform:uppercase;color:var(--mudo);min-width:0}.f2 .inp,.m-b>label .inp{margin-top:4px}
label.chk{display:flex;align-items:center;gap:8px}
.f-btns{display:flex;gap:10px;margin-top:12px}.f-btns .btn{flex:1;padding:12px}.f-btns .btn-p{flex:2}
.form>.inp{margin-bottom:10px}.inp.monto{font-size:2.4rem;font-weight:900;text-align:right;color:var(--morado);font-family:ui-monospace,monospace}.inp.monto-m{font-size:1.5rem;font-weight:900;font-family:ui-monospace,monospace}
.prev{display:flex;justify-content:space-between;font-size:.75rem;font-family:ui-monospace,monospace;padding:2px 0}.alerta{color:var(--rojo);font-weight:800;font-size:.78rem;margin-top:6px}
.tanque{display:flex;height:16px;border-radius:10px;overflow:hidden;background:rgba(127,127,127,.18)}.tanque i{display:block;height:100%}
i.t-tc{background:var(--rojo)}i.t-fijo{background:var(--morado)}i.t-ah{background:#00bcd4}i.t-libre{background:var(--verde)}i.t-arr{background:var(--ambar)}
.leyenda{display:flex;flex-wrap:wrap;gap:12px;font-size:.66rem;font-weight:800;margin:6px 0}span.t-tc{color:var(--rojo)}span.t-fijo{color:var(--morado)}span.t-ah{color:#00bcd4}span.t-libre{color:var(--verde)}span.t-arr{color:var(--ambar)}
.pv-nums{display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:center;margin-bottom:10px}.pv-nums small{display:block;color:var(--mudo);font-size:.65rem;text-transform:uppercase}.pv-nums b{font-family:ui-monospace,monospace;font-size:1.7rem}
.pv-row{display:grid;grid-template-columns:minmax(90px,1.1fr) 50px 105px minmax(110px,1.3fr) auto;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--borde);font-size:.76rem}
.pv-row label{font-weight:800;overflow-wrap:anywhere}.pv-acc{display:flex;gap:4px;justify-content:flex-end;flex-wrap:wrap}.pv-est{overflow-wrap:anywhere}
.chip-e{background:rgba(127,127,127,.12);border:1px solid var(--borde);color:var(--mudo);border-radius:6px;font-size:.6rem;font-weight:900;padding:5px 0;cursor:pointer}.chip-e.real{color:var(--morado);border-color:var(--morado)}
.pv-nuevo{display:grid;grid-template-columns:1fr 120px auto;gap:8px;margin-top:8px}
@media(max-width:700px){.pv-row{grid-template-columns:1fr 50px 100px}.pv-est{grid-column:1/-1}.pv-acc{grid-column:1/-1;justify-content:flex-start}.modal{padding:8px}}
.log{border:1px solid var(--borde);border-left:4px solid var(--luz);border-radius:10px;padding:10px 12px;margin-bottom:8px;font-size:.8rem}.log b{display:block}.log span,.log small{color:var(--mudo)}
.log.fila{display:flex;justify-content:space-between;align-items:center;gap:10px}.log.fila strong{font-family:ui-monospace,monospace;color:var(--rojo)}
#toast{position:fixed;bottom:110px;left:50%;transform:translateX(-50%);background:#238636;color:#fff;padding:11px 22px;border-radius:30px;font-weight:800;font-size:.8rem;z-index:300000;opacity:0;pointer-events:none;transition:opacity .3s;max-width:90vw;text-align:center}
#toast.on{opacity:1}#toast.mal{background:#b62324}
.n-alertas{background:var(--rojo);color:#fff;border-radius:10px;padding:0 6px;font-size:.65rem;margin-left:4px}
[hidden]{display:none!important}
`;

function arrancar() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  try { if (localStorage.getItem('bunker_tema') === 'light') document.body.classList.add('light'); } catch (e) {}
  crearModales(); construirForm(); limpiarForm(); enlazar();
  setInterval(() => { const c = $('cronos'); if (c) c.textContent = new Date().toLocaleString('es-CL').toUpperCase(); }, 1000);
  firebase.initializeApp(CFG.firebase);
  db = firebase.firestore(); auth = firebase.auth();
  auth.onAuthStateChanged(user => {
    if (!user) return;
    if (user.email.toLowerCase() !== CFG.owner.toLowerCase()) { alert('Esta cuenta no está autorizada.'); auth.signOut(); return; }
    iniciar(user);
  });
  dolar();
}

window.Bunker = { S, resumen, rango, cicloDe, clasificar, parseUSD, parseCLP, keyOf, idxDe };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();
