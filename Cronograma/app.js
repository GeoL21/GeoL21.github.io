/*****************************************************************
 * CRONOGRAMA DE MANTENIMIENTO · GASES MEDICINALES
 * Clínica Reina Catalina · Barranquilla y Baranoa
 * App para PC (monitor vertical u horizontal). Lee y escribe en
 * las hojas de cronograma de cada sede por medio del Apps Script.
 *****************************************************************/
'use strict';

/* ======================= Constantes ======================= */
const PREF = 'cronograma:';
/* El seguimiento empieza aquí: lo programado antes no cuenta como atrasado ni entra al informe */
const INICIO = '2026-12-14';
const TZ = 'America/Bogota';
const SEDES = ['Barranquilla', 'Baranoa'];
const TECNICOS = ['Jorge Ortiz', 'Kensy Díaz'];
const MOTIVOS = ['Habitación ocupada / no la desocuparon', 'Paciente aislado', 'Falta de material', 'El servicio no autorizó',
  'Correctivo o urgencia prioritaria', 'Personal insuficiente', 'Otro'];
const MATERIALES = [
  { n: 'Manguera verde 8 mm', u: 'm', c: '#1E6B34' },
  { n: 'Manguera amarilla 8 mm', u: 'm', c: '#F2C230' },
  { n: 'Manguera transparente 8 mm', u: 'm', c: '#ECEFF1' },
  { n: 'Racor rápido 1/4" × 8 mm (O2 y aire)', u: 'und' },
  { n: 'Racor rápido 1/2" × 8 mm (vacío)', u: 'und' },
  { n: 'Unión de bronce 1/4" H × 9/16" H NPT', u: 'und' },
  { n: 'T rápida 8 mm', u: 'und' }
];
const EST_CORR = ['Abierto', 'En proceso', 'En espera de material', 'Cerrado'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_C = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const NOMBRE_TIPO = { redes: 'Redes', insp: 'Inspecciones', plantas: 'Plantas', corr: 'Correctivo' };
const HOJA_TIPO = { redes: 'redes', insp: 'inspecciones', plantas: 'plantas' };
const ICONO_TIPO = { redes: 'plumbing', insp: 'fact_check', plantas: 'build', corr: 'handyman' };

/* ======================= Utilidades ======================= */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const ls = {
  get(k, d) { try { const v = localStorage.getItem(PREF + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(PREF + k, JSON.stringify(v)); } catch (e) { } }
};
function ic(n, cls) {
  const d = ICONOS[n] || ICONOS[n.replace('-fill', '')] || '';
  return `<svg class="ic ${cls || ''}" viewBox="0 -960 960 960" aria-hidden="true"><path d="${d}"/></svg>`;
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };
const compara = s => norm(s).replace(/[^a-z0-9]/g, '');
function parecido(a, b) {
  a = compara(a); b = compara(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const bi = t => { const m = {}; for (let i = 0; i < t.length - 1; i++) { const k = t.substr(i, 2); m[k] = (m[k] || 0) + 1; } return m; };
  const A = bi(a), B = bi(b); let c = 0;
  for (const k in A) if (B[k]) c += Math.min(A[k], B[k]);
  return 2 * c / Math.max(1, a.length + b.length - 2);
}
const fmtN = n => (Math.round(n * 10) / 10).toLocaleString('es-CO');

/* Fechas (siempre hora de Colombia) */
function hoy() { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function sumar(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function dow(iso) { return new Date(iso + 'T12:00:00Z').getUTCDay(); }
function lunesDe(iso) { const w = dow(iso); return sumar(iso, w === 0 ? -6 : 1 - w); }
function difDias(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5); }
function fCorta(iso) { if (!iso) return ''; const p = iso.split('-'); return +p[2] + ' ' + MESES_C[+p[1] - 1]; }
function fDia(iso) { if (!iso) return ''; return DIAS_C[dow(iso)] + ' ' + fCorta(iso); }
function fLarga(iso) { const p = iso.split('-'); const d = DIAS[dow(iso)]; return d.charAt(0).toUpperCase() + d.slice(1) + ' ' + (+p[2]) + ' de ' + MESES[+p[1] - 1]; }
function nomMes(m) { const p = m.split('-'); const t = MESES[+p[1] - 1]; return t.charAt(0).toUpperCase() + t.slice(1) + ' ' + p[0]; }
function horaTxt() {
  return new Date().toLocaleTimeString('es-CO', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true })
    .replace(/a\.?\s?m\.?/i, 'a. m.').replace(/p\.?\s?m\.?/i, 'p. m.');
}
function cuando(isoT) {
  if (!isoT) return '';
  const d = String(isoT).slice(0, 10), h = String(isoT).slice(11, 16);
  let t = d === hoy() ? 'hoy' : d === sumar(hoy(), -1) ? 'ayer' : fCorta(d);
  if (h) { const [H, M] = h.split(':').map(Number); t += ' ' + ((H % 12) || 12) + ':' + String(M).padStart(2, '0') + (H < 12 ? ' a. m.' : ' p. m.'); }
  return t;
}

/* ======================= Almacenamiento local (IndexedDB) ======================= */
const idb = {
  db: null,
  abrir() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((ok, no) => {
      const r = indexedDB.open('cronograma', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { this.db = r.result; ok(this.db); };
      r.onerror = () => no(r.error);
    });
  },
  async get(k) { const db = await this.abrir(); return new Promise(ok => { const t = db.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => ok(t.result); t.onerror = () => ok(undefined); }); },
  async set(k, v) { const db = await this.abrir(); return new Promise(ok => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = () => ok(); }); }
};

/* ======================= Estado ======================= */
const S = {
  sede: ls.get('sede', 'Barranquilla'),
  tec: ls.get('tec', ''),
  vista: 'agenda',
  datos: {},          // por sede
  cola: [],           // registros por subir
  subiendo: false,
  error: '',
  cargando: false,
  sinRed: false,
  sel: null,          // { tipo, n, dia } o { tipo:'corr', f|tmp }
  form: null,
  verAtr: false,
  diaSel: null,
  crono: { tipo: 'redes', mes: '', estado: 'todos', q: '', limite: 150 },
  mat: { periodo: 'semana', atr: false },
  inf: { mes: '' },
  corr: { filtro: 'abiertos' }
};
const D = () => S.datos[S.sede];
const urlOk = () => typeof URL_APPS_SCRIPT === 'string' && /^https:\/\/script\.google\.com\//.test(URL_APPS_SCRIPT);

/* ======================= Lógica del cronograma ======================= */
function estRP(r) {
  const h = norm(r.hizo);
  if (h === 'si') return 'hecho';
  if (h === 'parcial') return 'parcial';
  if (h === 'no') return 'no';
  if (h === 'reprogramado') return 'reprog';
  return 'pend';
}
const abierta = e => e === 'pend' || e === 'reprog';
function efectiva(r) { return estRP(r) === 'reprog' && r.fNueva ? r.fNueva : r.fecha; }

function diasFrec(frec) {
  const f = norm(frec);
  if (f.includes('domingo') || f.includes('diari') || f.includes('todos')) return [0, 1, 2, 3, 4, 5, 6];
  if (f.includes('sabado')) return [1, 2, 3, 4, 5, 6];
  return [1, 2, 3, 4, 5];
}
function diasInsp(r) {
  if (r._dias) return r._dias;
  const ds = diasFrec(r.frec), out = [];
  if (r.desde && r.hasta) for (let d = r.desde, i = 0; d <= r.hasta && i < 40; d = sumar(d, 1), i++) if (ds.includes(dow(d)) && d >= INICIO) out.push(d);
  r._dias = out;
  return out;
}
/* La hoja puede convertir "2026-12-14" en fecha; aquí se vuelve a dejar como texto aaaa-mm-dd */
function fechaTxt(x) {
  x = String(x || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(x)) return x.slice(0, 10);
  const m = x.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  const d = new Date(x);
  return isNaN(d) ? x : new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function limpiarInsp(r) {
  r.hechos = (r.hechos || []).map(fechaTxt).filter(Boolean);
  r.noHechos = (r.noHechos || []).map(x => { const m = String(x).match(/^(.*?)\s*\((.*)\)\s*$/); return m ? fechaTxt(m[1]) + ' (' + m[2] + ')' : fechaTxt(x); });
  return r;
}
/* Llenado de formatos: cada día lleva una lista de formatos (vienen en «Área / alcance» separados por « · ») */
const esFormatos = r => norm(r.act).startsWith('llenado de formatos');
const listaFmt = r => String(r.area || '').split('·').map(x => x.trim()).filter(Boolean);
function estDia(r, d) {
  if ((r.hechos || []).includes(d)) return 'hecho';
  if ((r.noHechos || []).some(x => x.slice(0, 10) === d)) return 'no';
  return 'pend';
}

/* Un "item" es lo que se ve en las listas */
function itemRP(tipo, r) {
  const e = estRP(r);
  const ef = efectiva(r);
  let t, st;
  if (tipo === 'redes') {
    t = (r.serv || r.area) + ' · ' + r.hab;
    const tomas = [r.o2 ? 'O2 ' + r.o2 : '', r.aire ? 'aire ' + r.aire : '', r.vac ? 'vacío ' + r.vac : ''].filter(Boolean).join(', ');
    st = (r.act || '') + (tomas ? ' · ' + tomas : '') + ' · ' + fmtN(r.dur) + ' h';
  } else {
    t = r.equipo + ' · ' + r.planta;
    st = (r.act || '') + ' · ' + fmtN(r.dur) + ' h';
  }
  return { k: tipo + ':' + r.n, tipo, r, est: e, fecha: ef, t, st, dur: r.dur };
}
function itemInsp(r, dia) {
  const dias = diasInsp(r);
  const hechos = dias.filter(d => estDia(r, d) === 'hecho').length;
  return { k: 'insp:' + r.n + (dia ? ':' + dia : ''), tipo: 'insp', r, dia, t: r.act, st: r.area + ' · ' + r.frec.toLowerCase() + ' · ' + fmtN(r.min) + ' min', hechos, total: dias.length, est: dia ? estDia(r, dia) : (r.hizo ? 'cerrada' : 'pend') };
}

function itemsDelDia(dia) {
  const d = D(); if (!d) return [];
  const out = [];
  ['redes', 'plantas'].forEach(tipo => d[tipo].forEach(r => {
    const e = estRP(r), ef = efectiva(r);
    if (ef === dia || (e === 'hecho' && r.fEjec === dia && ef !== dia) || ((e === 'no' || e === 'parcial') && r.fecha === dia)) out.push(itemRP(tipo, r));
  }));
  d.inspecciones.forEach(r => { if (r.desde <= dia && dia <= r.hasta && diasInsp(r).includes(dia)) out.push(itemInsp(r, dia)); });
  const peso = it => it.est === 'pend' || it.est === 'reprog' ? 0 : 1;
  return out.sort((a, b) => peso(a) - peso(b) || (a.tipo === 'insp') - (b.tipo === 'insp'));
}
function atrasados() {
  const d = D(); if (!d) return [];
  const h = hoy(), out = [];
  ['redes', 'plantas'].forEach(tipo => d[tipo].forEach(r => { const e = estRP(r); if (abierta(e) && efectiva(r) && efectiva(r) >= INICIO && efectiva(r) < h) out.push(itemRP(tipo, r)); }));
  d.inspecciones.forEach(r => { if (!r.hizo && r.hasta && r.hasta < h && diasInsp(r).length) { const it = itemInsp(r); it.fecha = r.hasta; out.push(it); } });
  return out.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
}
function cargaDia(dia, sinK) {
  const d = D(); if (!d) return 0;
  let h = 0;
  ['redes', 'plantas'].forEach(t => d[t].forEach(r => { if (abierta(estRP(r)) && efectiva(r) === dia && (t + ':' + r.n) !== sinK) h += num(r.dur); }));
  return h;
}
/* Días sugeridos para reprogramar: los próximos días hábiles con menos horas ocupadas */
function sugerencias(k, tec) {
  const sab = norm(tec).includes('kensy');
  const c = [];
  for (let i = 1, d = sumar(hoy(), 1); c.length < 10 && i < 30; i++, d = sumar(d, 1)) {
    const w = dow(d);
    if (w === 0 || (w === 6 && !sab)) continue;
    c.push({ d, h: cargaDia(d, k) });
  }
  return c.slice().sort((a, b) => a.h - b.h || (a.d < b.d ? -1 : 1)).slice(0, 3).sort((a, b) => a.d < b.d ? -1 : 1);
}

function buscarFila(tipo, n) {
  const d = D(); if (!d) return null;
  const arr = d[HOJA_TIPO[tipo]];
  return arr ? arr.find(r => String(r.n) === String(n)) : null;
}
function evidDe(tipo, n) { const d = D(); return (d && d.evid && d.evid[HOJA_TIPO[tipo] + ':' + n]) || []; }
function pasoDe(r) { const d = D(); return (d && r.paso >= 0 && d.pasos[r.paso]) || ''; }

/* ======================= Servidor ======================= */
async function cargar(sede, forzar) {
  sede = sede || S.sede;
  if (!S.datos[sede]) {
    const g = await idb.get('datos:' + sede);
    if (g) { S.datos[sede] = g; reaplicarCola(sede); if (sede === S.sede) render(); }
  }
  if (!urlOk()) return;
  // Cada sede se lee por su lado: antes, si Barranquilla estaba leyendo, Baranoa nunca arrancaba
  S.leyendo = S.leyendo || {};
  if (S.leyendo[sede] && !forzar) return;
  S.leyendo[sede] = true;
  S.cargando = true; pintarEstado();
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const tope = setTimeout(() => ctl && ctl.abort(), 90000);
  try {
    const r = await fetch(URL_APPS_SCRIPT + '?accion=datos&sede=' + encodeURIComponent(sede), { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'El servidor no respondió bien');
    j.recibido = new Date().toISOString();
    (j.inspecciones || []).forEach(limpiarInsp);
    S.datos[sede] = j;
    reaplicarCola(sede);
    await idb.set('datos:' + sede, j);
    S.sinRed = false;
    if (S.error && /servidor|leer/i.test(S.error)) S.error = '';
  } catch (e) {
    if (e && e.name === 'AbortError') S.error = 'La hoja de ' + sede + ' tardó demasiado en responder. Toca Reintentar.';
    else if (e instanceof TypeError) S.sinRed = true;
    else S.error = 'No se pudo leer la hoja de ' + sede + ': ' + e.message;
    if (!S.datos[sede]) S.datos[sede] = null;
  } finally {
    clearTimeout(tope);
    S.leyendo[sede] = false;
    S.cargando = Object.keys(S.leyendo).some(k => S.leyendo[k]);
    if (sede === S.sede) render();
  }
}

/* Cambios que aún no subieron se vuelven a aplicar sobre los datos recién leídos */
function reaplicarCola(sede) { S.cola.filter(c => c.sede === sede).forEach(c => aplicarLocal(c)); }

function aplicarLocal(c) {
  const d = S.datos[c.sede]; if (!d) return;
  const b = c.body;
  if (b.accion === 'frecuente') {
    d.frec = d.frec || [];
    if (!d.frec.some(x => x[0] === b.campo && x[1] === (b.clave || '') && compara(x[2]) === compara(b.texto))) d.frec.push([b.campo, b.clave || '', b.texto]);
    return;
  }
  if (b.accion === 'correctivo') {
    let r = b.f ? d.correctivos.find(x => x.f === b.f) : d.correctivos.find(x => x.tmp === c.id);
    if (!r) { r = { f: 0, tmp: c.id }; d.correctivos.push(r); }
    Object.assign(r, b.datos, { ticket: b.datos.ticket || r.ticket || 'Nuevo', _pend: true });
    return;
  }
  const r = (d[b.tipo] || []).find(x => String(x.n) === String(b.n));
  if (!r) return;
  r._pend = true;
  if (b.tec) r.tec = b.tec;
  if (b.tipo === 'inspecciones') {
    r.hechos = b.hechos.slice(); r.noHechos = b.noHechos.map(x => x.fecha + ' (' + x.motivo + ')');
    if (b.formatos) r.formatos = JSON.parse(JSON.stringify(b.formatos));
    r.diasReal = r.hechos.length;
    if (r.hechos.length >= (b.prog || r.diasProg)) r.hizo = 'Sí';
    else if (r.hasta < hoy()) r.hizo = r.hechos.length ? 'Parcial' : 'No';
    else r.hizo = '';
  } else if (b.resultado === 'si') { r.hizo = 'Sí'; r.fEjec = b.fecha; }
  else if (b.resultado === 'parcial') { r.hizo = 'Parcial'; r.fEjec = b.fecha; if (b.motivo) r.motivo = b.motivo; if (b.nueva) r.fNueva = b.nueva; }
  else if (b.resultado === 'no') { r.hizo = b.nueva ? 'Reprogramado' : 'No'; if (b.nueva) r.fNueva = b.nueva; r.motivo = b.motivo; }
  else if (b.resultado === 'limpiar') { r.hizo = ''; r.fEjec = ''; r.fNueva = ''; r.motivo = ''; }
  if (b.obs) r.obs = (r.obs ? r.obs + ' | ' : '') + b.obs;
  if (b.fotos && b.fotos.length) r._fotosPend = (r._fotosPend || 0) + b.fotos.length;
}

async function encolar(sede, body) {
  const c = { id: uid(), sede, body: Object.assign({ id: '' }, body), creado: new Date().toISOString() };
  c.body.id = c.id;
  c.body.sede = sede;
  S.cola.push(c);
  aplicarLocal(c);
  await idb.set('cola', S.cola);
  if (S.datos[sede]) idb.set('datos:' + sede, S.datos[sede]);
  procesarCola();
  return c;
}

let reintento = null;
async function procesarCola() {
  if (S.subiendo || !S.cola.length || !urlOk()) { pintarEstado(); return; }
  S.subiendo = true; S.error = ''; pintarEstado();
  try {
    while (S.cola.length) {
      const c = S.cola[0];
      c.body.sede = c.sede; // la sede va siempre (los pendientes guardados antes no la llevaban)
      let j;
      try {
        const r = await fetch(URL_APPS_SCRIPT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(c.body) });
        j = await r.json();
      } catch (e) {
        S.sinRed = true;
        clearTimeout(reintento); reintento = setTimeout(procesarCola, 30000);
        break;
      }
      S.sinRed = false;
      if (!j.ok) { S.error = 'No se pudo subir un registro: ' + (j.error || 'error del servidor'); break; }
      aplicarResultado(c, j);
      S.cola.shift();
      await idb.set('cola', S.cola);
    }
  } finally {
    S.subiendo = false;
    render();
  }
}

function aplicarResultado(c, j) {
  const d = S.datos[c.sede];
  if (d && j.tipo === 'frec') { d.frec = j.frec || d.frec; S.cola.slice(1).filter(x => x.sede === c.sede).forEach(aplicarLocal); idb.set('datos:' + c.sede, d); return; }
  if (!d || !j.fila) return;
  const arr = d[j.tipo];
  let r;
  if (j.tipo === 'correctivos') {
    r = arr.find(x => x.tmp === c.id) || arr.find(x => x.f === j.fila.f);
    const clave = 'correctivos:' + j.fila.ticket;
    if (r) { for (const k in r) delete r[k]; Object.assign(r, j.fila); } else arr.push(j.fila);
    d.evid[clave] = j.evid || [];
    if (S.sel && S.sel.tipo === 'corr' && S.sel.tmp === c.id) S.sel = { tipo: 'corr', f: j.fila.f };
  } else {
    r = arr.find(x => String(x.n) === String(j.fila.n));
    if (j.tipo === 'inspecciones') limpiarInsp(j.fila);
    if (r) { const paso = r.paso, dias = r._dias; for (const k in r) delete r[k]; Object.assign(r, j.fila, { paso, _dias: dias }); }
    d.evid[j.tipo + ':' + j.fila.n] = j.evid || [];
  }
  // Si quedan otros registros del mismo elemento por subir, se vuelven a pintar encima
  S.cola.slice(1).filter(x => x.sede === c.sede).forEach(aplicarLocal);
  idb.set('datos:' + c.sede, d);
}

/* ======================= Fotos ======================= */
function leerArchivo(file) {
  return new Promise((ok, no) => {
    if (/pdf$/i.test(file.type)) {
      if (file.size > 8e6) return no(new Error('El PDF pesa más de 8 MB'));
      const fr = new FileReader();
      fr.onload = () => ok({ mime: 'application/pdf', datos: String(fr.result).split(',')[1], vista: '', nombre: file.name });
      fr.onerror = () => no(fr.error); fr.readAsDataURL(file); return;
    }
    if (!/^image\//.test(file.type)) return no(new Error('Solo fotos o PDF'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1600, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const u = cv.toDataURL('image/jpeg', 0.82);
      URL.revokeObjectURL(url);
      ok({ mime: 'image/jpeg', datos: u.split(',')[1], vista: u, nombre: file.name });
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('No se pudo abrir la foto')); };
    img.src = url;
  });
}
async function agregarArchivos(files) {
  if (!S.form) return;
  for (const f of Array.from(files || [])) {
    try { S.form.fotos.push(await leerArchivo(f)); } catch (e) { aviso(e.message); }
  }
  pintarPanel();
}

/* ======================= Avisos ======================= */
let tAviso = null;
function aviso(msg, boton, fn, ms) {
  let a = $('#aviso');
  if (a) a.remove();
  a = document.createElement('div'); a.id = 'aviso'; a.className = 'aviso'; a.setAttribute('role', 'status');
  a.innerHTML = `<span>${esc(msg)}</span>` + (boton ? `<button type="button">${esc(boton)}</button>` : '');
  document.body.appendChild(a);
  if (boton) a.querySelector('button').onclick = () => { a.remove(); fn && fn(); };
  clearTimeout(tAviso); tAviso = setTimeout(() => a.remove(), ms || (boton ? 7000 : 3500));
}
function falta(msg, sel) {
  aviso('Falta: ' + msg, 'Ir', () => {
    const el = $(sel); if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('parpadea'); void el.offsetWidth; el.classList.add('parpadea');
    const inp = el.matches('input,textarea') ? el : el.querySelector('input,textarea');
    if (inp) setTimeout(() => inp.focus(), 300);
  });
}

/* ======================= Pintar ======================= */
function render() {
  const app = $('#app');
  if (!urlOk()) { app.innerHTML = pantallaConfig(); return; }
  if (!$('.marco', app)) {
    app.innerHTML = `<nav class="nav" aria-label="Secciones"></nav><div class="marco"><main class="princ"></main><aside class="lado" aria-label="Registro"><div class="panel"><div class="panel-in"></div></div></aside></div>`;
  }
  pintarNav();
  pintarPrincipal();
  pintarPanel();
}

function pintarNav() {
  const it = [['agenda', 'today', 'Agenda'], ['crono', 'table_view', 'Cronogramas'], ['corr', 'handyman', 'Correctivos'], ['mat', 'package_2', 'Material'], ['inf', 'checklist', 'Informe']];
  $('.nav').innerHTML = `<img class="logo-riel" src="logo.jpg" alt="Clínica Reina Catalina">` + it.map(([v, i, t]) =>
    `<button type="button" data-a="vista" data-v="${v}" ${S.vista === v ? 'aria-current="page"' : ''}><span class="pastilla">${ic(S.vista === v ? i + '-fill' : i)}</span>${t}</button>`).join('');
}

function cabecera(titulo, extra) {
  const pend = S.cola.length;
  const icEstado = S.subiendo || S.cargando ? 'sync' : (S.sinRed ? 'cloud_off' : 'cloud_done');
  return `<header class="cab"><div class="cab-fila"><img class="logo" src="logo.jpg" alt="Clínica Reina Catalina"><span class="esp"></span>
    <button type="button" class="btn-ic ${S.subiendo || S.cargando ? 'gira' : ''}" id="bEstado" data-a="actualizar" aria-label="Actualizar datos" title="Actualizar datos">${ic(icEstado)}${pend ? `<span class="punto">${pend}</span>` : ''}</button>
    <button type="button" class="btn-ic" data-a="vista" data-v="ajustes" aria-label="Ajustes" title="Ajustes">${ic(S.vista === 'ajustes' ? 'settings-fill' : 'settings')}</button>
    <a class="btn-ic" href="https://geol21.github.io/" aria-label="Abrir el portal de apps" title="Portal de apps">${ic('apps')}</a></div>
    <h1>${esc(titulo)}</h1><p class="ctx" id="ctx">${ctxTxt()}</p>${extra || ''}${franja()}</header>`;
}
function ctxTxt() { return esc(fLarga(hoy()) + ' · ' + S.sede + ' · ' + horaTxt()); }
function franja() {
  if (S.error) return `<div class="franja error">${ic('error')}<span>${esc(S.error)}</span><button type="button" data-a="reintentar">Reintentar</button></div>`;
  if (S.cola.length && S.sinRed) return `<div class="franja espera">${ic('cloud_off')}<span>Sin internet: ${S.cola.length} registro${S.cola.length > 1 ? 's' : ''} guardado${S.cola.length > 1 ? 's' : ''} en este equipo. Se suben solos cuando vuelva la conexión.</span></div>`;
  if (S.cola.length) return `<div class="franja info">${ic('sync')}<span>Subiendo ${S.cola.length} registro${S.cola.length > 1 ? 's' : ''} a la hoja…</span></div>`;
  if (S.sinRed && D()) return `<div class="franja espera">${ic('cloud_off')}<span>Sin internet. Ves los datos guardados ${D().recibido ? 'el ' + cuando(D().recibido.slice(0, 16)) : ''}.</span></div>`;
  return '';
}
function fichasSede() {
  return `<div class="filtros" role="group" aria-label="Sede">` + SEDES.map(s => `<button type="button" class="ficha" data-a="sede" data-s="${s}" aria-pressed="${S.sede === s}">${S.sede === s ? ic('check', 's') : ''}${s}</button>`).join('') + `</div>`;
}
function pintarEstado() {
  const b = $('#bEstado'); if (!b) return;
  const icEstado = S.subiendo || S.cargando ? 'sync' : (S.sinRed ? 'cloud_off' : 'cloud_done');
  b.classList.toggle('gira', S.subiendo || S.cargando);
  b.innerHTML = ic(icEstado) + (S.cola.length ? `<span class="punto">${S.cola.length}</span>` : '');
}

function pintarPrincipal() {
  const m = $('.princ');
  const y = scrollY;
  let html;
  if (S.vista === 'ajustes') html = vistaAjustes();
  else if (!D()) html = cabecera(titulos[S.vista], fichasSede()) + `<div class="cuerpo">${S.datos[S.sede] === null ? `<div class="vacio" style="margin-top:24px">No se pudieron leer los datos de ${esc(S.sede)}. Revisa el internet y toca ${ic('sync', 's')} arriba.</div>` : `<div class="carga"><div class="rueda"></div><span>Leyendo el cronograma de ${esc(S.sede)}…</span></div>`}</div>`;
  else html = ({ agenda: vistaAgenda, crono: vistaCrono, corr: vistaCorr, mat: vistaMat, inf: vistaInf })[S.vista]();
  m.innerHTML = html;
  scrollTo(0, y);
}
const titulos = { agenda: 'Mi agenda', crono: 'Cronogramas', corr: 'Correctivos', mat: 'Material', inf: 'Informe', ajustes: 'Ajustes' };

/* ---------- Filas ---------- */
function filaItem(it, modo) {
  const h = hoy();
  let cls = '', dato = '', btn = '';
  const r = it.r;
  const sel = S.sel && selKey() === it.k ? ' sel' : '';
  if (it.tipo === 'insp') {
    if (modo === 'atr') { cls = 'rojo'; dato = `<span class="dato rojo">${it.hechos} de ${it.total} días</span>`; }
    else if (it.est === 'hecho') { cls = 'verde'; dato = `<span class="dato ok">${ic('verified-fill')}Hecho</span>`; }
    else if (it.est === 'no') { cls = 'gris'; dato = `<span class="dato">No se hizo</span>`; }
    else if (it.dia && esFormatos(r) && ((r.formatos || {})[it.dia] || []).length) { const ok = r.formatos[it.dia], fl = listaFmt(r).filter(x => !ok.includes(x)); cls = 'ambar'; dato = `<span class="dato ambar">${ok.length} de ${listaFmt(r).length} formatos</span>`; it.st = 'Falta: ' + fl.join(', '); }
    else if (it.dia && it.dia < h) { cls = 'ambar'; dato = `<span class="dato ambar">Sin registrar</span>`; }
    else dato = `<span class="dato">${it.hechos} de ${it.total} días</span>`;
  } else {
    const e = it.est;
    if (e === 'hecho') { cls = 'verde'; dato = `<span class="dato ok">${ic('verified-fill')}Realizado</span>`; }
    else if (e === 'no') { cls = 'gris'; dato = `<span class="dato">No realizado</span>`; }
    else if (e === 'parcial') { cls = 'ambar'; dato = `<span class="dato ambar">Parcial</span>`; }
    else if (it.fecha < INICIO) { cls = 'gris'; dato = `<span class="dato">Antes del inicio</span>`; }
    else if (it.fecha < h) { cls = 'rojo'; dato = `<span class="dato rojo">${difDias(it.fecha, h)} d atrasado</span>`; }
    else if (e === 'reprog') { dato = `<span class="dato">Reprogramado</span>`; }
    if (abierta(e)) btn = `<span class="pill">Registrar</span>`;
  }
  if (it.tipo === 'insp' && !it.total) { cls = 'gris'; dato = `<span class="dato">Antes del inicio</span>`; btn = ''; }
  else if (it.tipo === 'insp' && it.est !== 'hecho' && it.est !== 'no') btn = `<span class="pill">Registrar</span>`;
  let st = esc(it.st);
  if (modo === 'atr' || modo === 'lista') st = esc(it.tipo === 'insp' ? 'Semana ' + fCorta(r.desde) + ' – ' + fCorta(r.hasta) + ' · ' + r.area : 'Programado ' + fDia(it.fecha) + (it.est === 'reprog' ? ' (reprogramado)' : '') + ' · ' + it.st);
  if (r._pend) st += ' · <b>sin subir</b>';
  const n = it.tipo === 'insp' ? it.r.n : it.r.n;
  return `<button type="button" class="fila ${cls}${sel}" data-a="abrir" data-t="${it.tipo}" data-n="${esc(n)}" data-d="${it.dia || ''}">
    <span class="mini ${it.tipo}">${ic(ICONO_TIPO[it.tipo])}</span><span class="txt"><span class="t">${esc(it.t)}</span><span class="st">${st}</span></span>${dato}${btn}</button>`;
}
function grupo(items, modo, vacio) {
  if (!items.length) return `<div class="vacio">${esc(vacio || 'Nada programado')}</div>`;
  return `<div class="grupo">${items.map(it => filaItem(it, modo)).join('')}</div>`;
}

/* ---------- Agenda ---------- */
function vistaAgenda() {
  const h = hoy(), m = sumar(h, 1);
  const atr = atrasados();
  const deHoy = itemsDelDia(h), deMan = itemsDelDia(m);
  const hechosHoy = deHoy.filter(it => it.est === 'hecho').length;
  const lun = lunesDe(h);
  const dias = Array.from({ length: 7 }, (_, i) => sumar(lun, i));
  const diaSel = S.diaSel && S.diaSel >= lun && S.diaSel <= dias[6] ? S.diaSel : null;
  const semana = `<div class="semana" role="group" aria-label="Días de esta semana">` + dias.map(d => {
    const its = itemsDelDia(d); const p = its.filter(it => it.est === 'pend' || it.est === 'reprog').length;
    return `<button type="button" data-a="dia" data-d="${d}" class="${d === h ? 'hoy' : ''} ${d < h ? 'pasado' : ''}" aria-pressed="${diaSel === d}"><small>${DIAS_C[dow(d)]} ${+d.slice(8)}</small><b>${its.length}</b><i>${its.length ? (p ? p + ' pend.' : 'listo') : '—'}</i></button>`;
  }).join('') + `</div>`;
  let resto;
  if (diaSel) resto = `<div class="secc" style="font-size:17px;margin-top:16px">${esc(fLarga(diaSel))}<small>${itemsDelDia(diaSel).length} tareas</small></div>` + grupo(itemsDelDia(diaSel), '', 'Nada programado ese día');
  else {
    const sig = dias.filter(d => d > m);
    resto = sig.map(d => { const its = itemsDelDia(d); return `<div class="secc" style="font-size:17px;margin-top:16px">${esc(fLarga(d))}<small>${its.length} tarea${its.length === 1 ? '' : 's'} · ${fmtN(cargaDia(d))} h</small></div>` + grupo(its, '', 'Nada programado'); }).join('') || `<div class="vacio" style="margin-top:12px">La semana termina mañana.</div>`;
  }
  const verAtr = S.verAtr ? atr : atr.slice(0, 5);
  const colA = `${atr.length ? `<div class="secc rojo-t">Atrasados<small>${atr.length}</small></div>${grupo(verAtr, 'atr')}${atr.length > 5 ? `<button type="button" class="mas" data-a="verAtr">${S.verAtr ? 'Ver menos' : 'Ver los ' + atr.length}${ic(S.verAtr ? 'expand_less' : 'expand_more', 's')}</button>` : ''}` : `<div class="secc">Atrasados<small>0</small></div><div class="vacio">${ic('verified', '')} Nada atrasado</div>`}
    <div class="secc">Hoy · ${esc(DIAS[dow(h)])} ${+h.slice(8)}<small>${hechosHoy} de ${deHoy.length} hecho${deHoy.length === 1 ? '' : 's'} · ${fmtN(cargaDia(h))} h pendientes</small></div>${grupo(deHoy, '', 'Hoy no hay nada programado')}`;
  const colB = `<div class="secc">Mañana · ${esc(DIAS[dow(m)])} ${+m.slice(8)}<small>${deMan.length} tarea${deMan.length === 1 ? '' : 's'} · ${fmtN(cargaDia(m))} h</small></div>${grupo(deMan, '', 'Mañana no hay nada programado')}
    <div class="secc">Esta semana<small>${fCorta(lun)} – ${fCorta(dias[6])}</small></div>${semana}${resto}
    ${resumenMaterial('semana')}`;
  return cabecera('Mi agenda', fichasSede()) + `<div class="cuerpo"><div class="agenda"><div class="col">${colA}</div><div class="col">${colB}</div></div></div>`;
}

/* ---------- Material ---------- */
function rangoPeriodo(p) {
  const h = hoy();
  if (p === 'hoy') return [h, h];
  if (p === 'manana') return [sumar(h, 1), sumar(h, 1)];
  if (p === 'semana') { const l = lunesDe(h); return [h, sumar(l, 6)]; }
  if (p === 'proxima') { const l = sumar(lunesDe(h), 7); return [l, sumar(l, 6)]; }
  const ult = sumar(sumar(h.slice(0, 8) + '01', 32).slice(0, 8) + '01', -1);
  return [h, ult];
}
function materialDe(a, b, conAtr) {
  const d = D(); const tot = MATERIALES.map(() => 0); const tareas = [];
  d.redes.forEach(r => {
    if (!abierta(estRP(r))) return;
    const ef = efectiva(r);
    if ((ef >= a && ef <= b) || (conAtr && ef < hoy() && ef >= INICIO)) { (r.mat || []).forEach((v, i) => tot[i] += num(v)); tareas.push(r); }
  });
  return { tot, tareas };
}
function resumenMaterial(p) {
  const [a, b] = rangoPeriodo(p);
  const { tot, tareas } = materialDe(a, b, false);
  if (!tareas.length) return '';
  return `<div class="secc">Material de la semana<small>${tareas.length} cambio${tareas.length > 1 ? 's' : ''} de redes</small></div><div class="grupo">` +
    MATERIALES.map((m, i) => tot[i] ? `<div class="fila" style="min-height:52px"><span class="txt"><span class="t" style="font-size:16px">${m.c ? `<i class="mat" style="background:${m.c}"></i>` : ''}${esc(m.n)}</span></span><span class="dato">${fmtN(tot[i])} ${m.u}</span></div>` : '').join('') + `</div>`;
}
function vistaMat() {
  const p = S.mat.periodo;
  const [a, b] = rangoPeriodo(p);
  const { tot, tareas } = materialDe(a, b, S.mat.atr);
  const per = [['hoy', 'Hoy'], ['manana', 'Mañana'], ['semana', 'Esta semana'], ['proxima', 'Próxima semana'], ['mes', 'Resto del mes']];
  const filtros = `<div class="filtros">${per.map(([k, t]) => `<button type="button" class="ficha" data-a="matP" data-p="${k}" aria-pressed="${p === k}">${t}</button>`).join('')}
    <button type="button" class="ficha" data-a="matAtr" aria-pressed="${S.mat.atr}">${S.mat.atr ? ic('check', 's') : ''}Sumar atrasados</button></div>`;
  const lista = MATERIALES.map((m, i) => `<div class="fila" style="min-height:56px"><span class="txt"><span class="t">${m.c ? `<i class="mat" style="background:${m.c}"></i>` : ''}${esc(m.n)}</span></span><span class="dato" style="font-size:15px">${fmtN(tot[i])} ${m.u}</span></div>`).join('');
  const its = tareas.map(r => itemRP('redes', r)).sort((x, y) => x.fecha < y.fecha ? -1 : 1);
  return cabecera('Material', fichasSede() + filtros) + `<div class="cuerpo">
    <div class="secc">Para sacar del almacén<small>${fCorta(a)}${a !== b ? ' – ' + fCorta(b) : ''}${S.mat.atr ? ' + atrasados' : ''}</small></div><div class="grupo">${lista}</div>
    <div class="botones no-imp"><button type="button" class="accion sec" data-a="copiarMat">${ic('checklist')}Copiar lista</button></div>
    <div class="secc">Cambios de redes incluidos<small>${tareas.length}</small></div>${grupo(its, 'lista', 'No hay cambios de redes pendientes en ese periodo')}
    <p class="sub" style="margin:14px 8px;color:var(--suave);font-size:14px">Solo cuenta los cambios de mangueras que siguen pendientes. Los de plantas e inspecciones no llevan este material.</p></div>`;
}

/* ---------- Cronogramas ---------- */
function vistaCrono() {
  const d = D(), f = S.crono, h = hoy();
  const meses = new Set();
  d.redes.forEach(r => r.fecha && meses.add(r.fecha.slice(0, 7)));
  d.plantas.forEach(r => r.fecha && meses.add(r.fecha.slice(0, 7)));
  const lm = Array.from(meses).sort();
  if (!f.mes) f.mes = h.slice(0, 7);
  let items;
  if (f.tipo === 'insp') items = d.inspecciones.filter(r => f.mes === 'todos' || (r.desde || '').slice(0, 7) === f.mes || (r.hasta || '').slice(0, 7) === f.mes).map(r => { const it = itemInsp(r); it.fecha = r.desde; return it; });
  else items = d[f.tipo].filter(r => f.mes === 'todos' || (r.fecha || '').slice(0, 7) === f.mes || (efectiva(r) || '').slice(0, 7) === f.mes).map(r => itemRP(f.tipo, r));
  const cuenta = { todos: items.length, pend: 0, atr: 0, hecho: 0, no: 0, reprog: 0, antes: 0 };
  const clase = it => {
    if (it.tipo === 'insp') { const r = it.r; if (norm(r.hizo) === 'si') return 'hecho'; if (r.hizo) return 'no'; if (!diasInsp(r).length) return 'antes'; return r.hasta < h ? 'atr' : 'pend'; }
    if (it.est === 'hecho') return 'hecho';
    if (it.est === 'no' || it.est === 'parcial') return 'no';
    if (it.fecha < INICIO) return 'antes';
    if (it.fecha < h) return 'atr';
    return it.est === 'reprog' ? 'reprog' : 'pend';
  };
  items.forEach(it => { it._c = clase(it); cuenta[it._c]++; });
  if (f.q) { const q = norm(f.q); items = items.filter(it => norm(it.t + ' ' + it.st + ' ' + (it.r.obs || '')).includes(q)); }
  if (f.estado !== 'todos') items = items.filter(it => it._c === f.estado || (f.estado === 'pend' && it._c === 'reprog'));
  items.sort((a, b) => (a.fecha || '') < (b.fecha || '') ? -1 : 1);
  const tipos = [['redes', 'Redes', d.redes.length], ['insp', 'Inspecciones', d.inspecciones.length], ['plantas', 'Plantas', d.plantas.length]];
  const est = [['todos', 'Todos'], ['pend', 'Pendientes'], ['atr', 'Atrasados'], ['hecho', 'Realizados'], ['no', 'No realizados'], ['reprog', 'Reprogramados']];
  const filtros = `<div class="filtros">${tipos.map(([k, t, n]) => `<button type="button" class="ficha" data-a="crT" data-k="${k}" aria-pressed="${f.tipo === k}">${t} <span class="n">${n}</span></button>`).join('')}
    <select class="ficha" data-c="crMes" aria-label="Mes" style="padding-right:8px"><option value="todos">Todos los meses</option>${lm.map(x => `<option value="${x}" ${x === f.mes ? 'selected' : ''}>${nomMes(x)}</option>`).join('')}</select></div>
    <div class="filtros">${est.map(([k, t]) => `<button type="button" class="ficha" data-a="crE" data-k="${k}" aria-pressed="${f.estado === k}">${t} <span class="n">${cuenta[k] + (k === 'pend' ? cuenta.reprog : 0)}</span></button>`).join('')}</div>
    <label class="buscar">${ic('search')}<input type="search" data-c="crQ" value="${esc(f.q)}" placeholder="Buscar servicio, habitación, equipo…" aria-label="Buscar"></label>`;
  const vis = items.slice(0, f.limite);
  return cabecera('Cronogramas', fichasSede() + filtros) + `<div class="cuerpo"><div class="secc">${NOMBRE_TIPO[f.tipo]} · ${f.mes === 'todos' ? 'todos los meses' : esc(nomMes(f.mes))}<small>${items.length}</small></div>
    ${grupo(vis, 'lista', 'No hay tareas con ese filtro')}${items.length > vis.length ? `<button type="button" class="mas" data-a="crMas">Mostrar más (${items.length - vis.length})${ic('expand_more', 's')}</button>` : ''}</div>`;
}

/* ---------- Correctivos ---------- */
function vistaCorr() {
  const d = D();
  const todos = d.correctivos.slice().sort((a, b) => (b.fecha || '') < (a.fecha || '') ? -1 : 1);
  const ab = todos.filter(c => c.estado !== 'Cerrado');
  const lista = S.corr.filtro === 'abiertos' ? ab : todos;
  const filtros = `<div class="filtros"><button type="button" class="ficha" data-a="coF" data-k="abiertos" aria-pressed="${S.corr.filtro === 'abiertos'}">Abiertos <span class="n">${ab.length}</span></button><button type="button" class="ficha" data-a="coF" data-k="todos" aria-pressed="${S.corr.filtro === 'todos'}">Todos <span class="n">${todos.length}</span></button></div>`;
  const filas = lista.map(c => {
    const dias = c.fecha ? difDias(c.fecha, c.fCierre || hoy()) : 0;
    const cls = c.estado === 'Cerrado' ? 'verde' : (dias > 3 ? 'ambar' : '');
    const k = c.tmp ? 'tmp:' + c.tmp : 'f:' + c.f;
    const sel = S.sel && S.sel.tipo === 'corr' && (S.sel.tmp ? 'tmp:' + S.sel.tmp : 'f:' + S.sel.f) === k ? ' sel' : '';
    return `<button type="button" class="fila ${cls}${sel}" data-a="abrirCorr" data-k="${esc(k)}"><span class="mini corr">${ic('handyman')}</span><span class="txt"><span class="t">${esc((c.serv || 'Sin servicio') + (c.hab ? ' · ' + c.hab : ''))}</span><span class="st">${esc(c.falla || '')} · ${esc(fDia(c.fecha))} · ${esc(c.ticket || '')}${c._pend ? ' · <b>sin subir</b>' : ''}</span></span><span class="dato ${c.estado === 'Cerrado' ? 'ok' : ''}">${c.estado === 'Cerrado' ? ic('verified-fill') : ''}${esc(c.estado || 'Abierto')}</span></button>`;
  }).join('');
  return cabecera('Correctivos', fichasSede() + filtros) + `<div class="cuerpo"><button type="button" class="accion" data-a="nuevoCorr" style="margin-top:16px">${ic('add')}Nuevo correctivo</button>
    <div class="secc">${S.corr.filtro === 'abiertos' ? 'Abiertos' : 'Todos'}<small>${lista.length}</small></div>${lista.length ? `<div class="grupo">${filas}</div>` : `<div class="vacio">${S.corr.filtro === 'abiertos' ? 'No hay correctivos abiertos' : 'Todavía no hay correctivos registrados'}</div>`}
    <p style="margin:14px 8px;color:var(--suave);font-size:14px">Se guardan en la pestaña «Mantenimientos correctivos» de la hoja de ${esc(S.sede)}.</p></div>`;
}

/* ---------- Informe ---------- */
function calcInforme(mes) {
  const d = D(), h = hoy();
  const res = {};
  ['redes', 'plantas'].forEach(t => {
    const rs = d[t].filter(r => (r.fecha || '').slice(0, 7) === mes && r.fecha >= INICIO);
    const o = { prog: rs.length, hecho: 0, reprog: 0, no: 0, parcial: 0, pend: 0, atr: 0, venc: 0 };
    rs.forEach(r => {
      const e = estRP(r);
      if (e === 'hecho') o.hecho++; else if (e === 'no') o.no++; else if (e === 'parcial') o.parcial++; else if (e === 'reprog') o.reprog++; else o.pend++;
      if (abierta(e) && efectiva(r) < h) o.atr++;
      if (r.fecha <= h || e === 'hecho') o.venc++;
    });
    o.pct = o.venc ? Math.round(o.hecho / o.venc * 100) : null;
    res[t] = o;
  });
  const ins = { prog: 0, hecho: 0, no: 0, pend: 0, venc: 0 };
  d.inspecciones.filter(r => r.mes === mes || (r.desde || '').slice(0, 7) === mes).forEach(r => {
    diasInsp(r).forEach(dd => {
      if (dd.slice(0, 7) !== mes) return;
      ins.prog++; const e = estDia(r, dd);
      if (e === 'hecho') ins.hecho++; else if (e === 'no') ins.no++; else ins.pend++;
      if (dd <= h) ins.venc++;
    });
  });
  ins.pct = ins.venc ? Math.round(ins.hecho / ins.venc * 100) : null;
  res.insp = ins;
  const motivos = {};
  ['redes', 'plantas'].forEach(t => d[t].forEach(r => { if ((r.fecha || '').slice(0, 7) === mes && r.fecha >= INICIO && r.motivo) motivos[r.motivo] = (motivos[r.motivo] || 0) + 1; }));
  d.inspecciones.forEach(r => (r.noHechos || []).forEach(x => { if (x.slice(0, 7) === mes) { const m = (x.match(/\((.*)\)/) || [])[1] || 'Sin motivo'; motivos[m] = (motivos[m] || 0) + 1; } }));
  const cor = d.correctivos.filter(c => (c.fecha || '').slice(0, 7) === mes);
  const cerr = cor.filter(c => c.estado === 'Cerrado' && c.fCierre);
  res.corr = { total: cor.length, cerrados: cerr.length, abiertos: cor.length - cerr.length, prom: cerr.length ? cerr.reduce((s, c) => s + difDias(c.fecha, c.fCierre), 0) / cerr.length : null };
  res.motivos = Object.entries(motivos).sort((a, b) => b[1] - a[1]);
  const porTec = {};
  ['redes', 'plantas'].forEach(t => d[t].forEach(r => { if (estRP(r) === 'hecho' && (r.fEjec || '').slice(0, 7) === mes) { const k = r.tec || 'Sin nombre'; porTec[k] = (porTec[k] || 0) + 1; } }));
  res.porTec = Object.entries(porTec).sort((a, b) => b[1] - a[1]);
  const tH = res.redes.hecho + res.plantas.hecho + ins.hecho, tV = res.redes.venc + res.plantas.venc + ins.venc;
  res.total = tV ? Math.round(tH / tV * 100) : null;
  res.atrList = atrasados().filter(it => (it.tipo === 'insp' ? it.r.desde : it.r.fecha || '').slice(0, 7) === mes);
  return res;
}
function vistaInf() {
  const d = D();
  const meses = Array.from(new Set(d.redes.concat(d.plantas).map(r => (r.fecha || '').slice(0, 7)).filter(Boolean))).sort();
  if (!S.inf.mes) S.inf.mes = hoy().slice(0, 7);
  const mes = S.inf.mes, R = calcInforme(mes);
  const pct = v => v == null ? '—' : v + ' %';
  const fila = (t, o, ins) => `<tr><td>${t}</td><td>${o.prog}</td><td>${o.hecho}</td><td>${ins ? '—' : o.reprog}</td><td>${o.no + (o.parcial || 0)}</td><td>${o.pend}</td><td><b>${pct(o.pct)}</b></td></tr>`;
  const filtros = `<div class="filtros no-imp"><select class="ficha" data-c="infMes" aria-label="Mes">${meses.map(x => `<option value="${x}" ${x === mes ? 'selected' : ''}>${nomMes(x)}</option>`).join('')}</select></div>`;
  return cabecera('Informe', `<div class="no-imp">${fichasSede()}</div>` + filtros) + `<div class="cuerpo">
    <div class="imp-cab"><img src="logo.jpg" alt=""><div><b style="font-size:18px">Informe de cumplimiento del cronograma de mantenimiento</b><br><span style="color:var(--suave)">Departamento de Gases Medicinales · Clínica Reina Catalina · Sede ${esc(S.sede)} · ${esc(nomMes(mes))} · generado ${esc(fCorta(hoy()))} ${esc(horaTxt())}</span></div></div>
    <div class="secc">${esc(nomMes(mes))}<small>con corte a ${esc(fCorta(hoy()))}</small></div>
    <div class="kpis"><div class="kpi dest"><small>Cumplimiento general</small><b>${pct(R.total)}</b><div class="barra-p"><i style="width:${R.total || 0}%"></i></div></div>
      <div class="kpi"><small>Redes</small><b>${pct(R.redes.pct)}</b></div><div class="kpi"><small>Inspecciones (días)</small><b>${pct(R.insp.pct)}</b></div><div class="kpi"><small>Plantas</small><b>${pct(R.plantas.pct)}</b></div></div>
    <div class="secc">Detalle por cronograma</div>
    <table class="tabla"><thead><tr><th>Cronograma</th><th>Programadas</th><th>Realizadas</th><th>Reprogramadas</th><th>No / parcial</th><th>Pendientes</th><th>Cumplimiento</th></tr></thead><tbody>
      ${fila('Redes de gases', R.redes)}${fila('Inspecciones (días)', R.insp, true)}${fila('Plantas', R.plantas)}</tbody></table>
    <p style="margin:8px;color:var(--suave);font-size:13px">Cumplimiento = realizadas ÷ programadas hasta hoy. Cuenta desde el ${esc(fLarga(INICIO).toLowerCase())} de ${INICIO.slice(0, 4)}, cuando empezó el seguimiento con la app.</p>
    <div class="secc">Motivos de lo que no se hizo<small>${R.motivos.reduce((s, m) => s + m[1], 0)}</small></div>
    ${R.motivos.length ? `<div class="grupo">${R.motivos.map(([m, n]) => `<div class="fila" style="min-height:52px"><span class="txt"><span class="t" style="font-size:16px">${esc(m)}</span></span><span class="dato">${n}</span></div>`).join('')}</div>` : '<div class="vacio">Sin motivos registrados este mes</div>'}
    <div class="secc">Correctivos</div>
    <div class="kpis"><div class="kpi"><small>Reportados</small><b>${R.corr.total}</b></div><div class="kpi"><small>Cerrados</small><b>${R.corr.cerrados}</b></div><div class="kpi"><small>Abiertos</small><b>${R.corr.abiertos}</b></div><div class="kpi"><small>Días promedio de respuesta</small><b>${R.corr.prom == null ? '—' : fmtN(R.corr.prom)}</b></div></div>
    ${R.porTec.length ? `<div class="secc">Realizado por técnico</div><div class="grupo">${R.porTec.map(([t, n]) => `<div class="fila" style="min-height:52px"><span class="mini">${ic('person')}</span><span class="txt"><span class="t" style="font-size:16px">${esc(t)}</span></span><span class="dato">${n}</span></div>`).join('')}</div>` : ''}
    <div class="secc rojo-t">Atrasados del mes<small>${R.atrList.length}</small></div>${R.atrList.length ? `<div class="grupo">${R.atrList.slice(0, 40).map(it => `<div class="fila rojo" style="min-height:52px;animation:none"><span class="txt"><span class="t" style="font-size:16px">${esc(it.t)}</span><span class="st">${esc(it.tipo === 'insp' ? 'Semana ' + fCorta(it.r.desde) + ' – ' + fCorta(it.r.hasta) + ' · ' + it.hechos + ' de ' + it.total + ' días' : NOMBRE_TIPO[it.tipo] + ' · programado ' + fDia(it.fecha))}</span></span></div>`).join('')}</div>${R.atrList.length > 40 ? `<p style="margin:8px;color:var(--suave)">y ${R.atrList.length - 40} más</p>` : ''}` : '<div class="vacio">Nada atrasado este mes</div>'}
    <div class="botones no-imp"><button type="button" class="accion" data-a="imprimir">${ic('picture_as_pdf')}Descargar PDF</button></div></div>`;
}

/* ---------- Ajustes ---------- */
function vistaAjustes() {
  let orient = 'auto'; try { orient = localStorage.getItem('apps:orient') || 'auto'; } catch (e) { }
  const otro = S.tec && !TECNICOS.includes(S.tec);
  const d = D();
  return cabecera('Ajustes') + `<div class="cuerpo" style="max-width:760px">
    <div class="etq">Sede de este computador</div><div class="fichas">${SEDES.map(s => `<button type="button" class="ficha" data-a="sede" data-s="${s}" aria-pressed="${S.sede === s}">${S.sede === s ? ic('check', 's') : ''}${s}</button>`).join('')}</div>
    <div class="etq">Técnico que usa este computador</div><div class="fichas">${TECNICOS.map(t => `<button type="button" class="ficha" data-a="tecDef" data-t="${esc(t)}" aria-pressed="${S.tec === t}">${S.tec === t ? ic('check', 's') : ''}${esc(t)}</button>`).join('')}
      <button type="button" class="ficha" data-a="tecDef" data-t="" aria-pressed="${!S.tec}">Preguntar siempre</button></div>
      ${otro ? `<p style="margin:8px 4px;color:var(--suave)">Ahora: ${esc(S.tec)}</p>` : ''}
    <div class="etq">Pantalla</div><div class="fichas" id="orient">${[['auto', 'Automática'], ['v', 'Vertical'], ['h', 'Horizontal']].map(([k, t]) => `<button type="button" class="ficha" data-a="orient" data-o="${k}" aria-pressed="${orient === k}">${orient === k ? ic('check', 's') : ''}${t}</button>`).join('')}</div>
    <p style="margin:8px 4px;color:var(--suave);font-size:14px">Automática: si el monitor está parado se usa la vista vertical; si está acostado, la horizontal con el panel de registro siempre abierto a la derecha. Se comparte con las demás apps del portal.</p>
    <div class="etq">Inicio del seguimiento</div><div class="info">${esc(fLarga(INICIO))} de ${INICIO.slice(0, 4)}. Lo programado antes de esa fecha no cuenta como atrasado ni entra en el informe (en la hoja queda como estaba).</div>
    <div class="etq">Datos</div><div class="info">
      <div class="par"><span>Última lectura de ${esc(S.sede)}</span><span>${d && d.recibido ? esc(cuando(new Date(d.recibido).toLocaleString('sv-SE', { timeZone: TZ }).replace(' ', 'T').slice(0, 16))) : '—'}</span></div>
      <div class="par"><span>Registros por subir</span><span>${S.cola.length}</span></div>
      ${d ? `<div class="par"><span>Tareas en la hoja</span><span>${d.redes.length} redes · ${d.inspecciones.length} inspecciones · ${d.plantas.length} plantas</span></div>` : ''}</div>
    <div class="botones"><button type="button" class="accion sec" data-a="actualizar">${ic('sync')}Actualizar ahora</button></div>
    <p style="margin:18px 4px;color:var(--suave);font-size:14px">Las fotos quedan en Drive (cuenta cilindrocrc), carpeta «Evidencias cronograma gases / sede / mes», y en la hoja como chip en la columna Evidencias.</p></div>`;
}

function pantallaConfig() {
  return `<div class="carga" style="max-width:560px;margin:0 auto;padding:24px;text-align:center"><img src="logo.jpg" alt="" style="width:80px;height:80px;border-radius:50%">
    <h1 style="font-size:28px;font-weight:860;color:var(--tinta)">Falta conectar la hoja</h1>
    <p>Pega la dirección del Apps Script (la que termina en <b>/exec</b>) en el archivo <b>config.js</b> de la app. Las instrucciones están en el archivo LEEME.md.</p></div>`;
}

/* ======================= Textos frecuentes (siempre escritos igual) ======================= */
function claveObs(tipo, r) {
  if (tipo === 'redes') return 'Redes · ' + r.act;
  if (tipo === 'plantas') return 'Plantas · ' + r.equipo + ' · ' + r.act;
  return 'Inspecciones · ' + r.act;
}
function servidorNuevo() { const d = D(); return d && (d.version || 1) >= 2; }
function opciones(campo, clave) {
  const d = D(); const f = S.form;
  const lista = ((d && d.frec) || []).filter(x => x[0] === campo && x[1] === (clave || '')).map(x => x[2]);
  // Lo ya elegido (aunque no esté en la lista, p. ej. correctivos viejos) también se muestra
  (f.sel[campo] || []).forEach(t => { if (!lista.some(x => compara(x) === compara(t))) lista.unshift(t); });
  if (campo !== 'obs' && d) {
    const uso = {};
    const k = { solic: 'solic', falla: 'falla', trabajo: 'trabajo' }[campo];
    d.correctivos.forEach(c => String(c[k] || '').split('. ').forEach(t => { const n = compara(t); if (n) uso[n] = (uso[n] || 0) + 1; }));
    lista.sort((a, b) => (uso[compara(b)] || 0) - (uso[compara(a)] || 0));
  }
  return lista;
}
function bloqueLista(campo, clave, titulo, multi, ayuda, opcional) {
  const f = S.form;
  const sel = f.sel[campo] || [];
  let ops = opciones(campo, clave);
  const q = (f.busq && f.busq[campo]) || '';
  const conBusca = ops.length > 8;
  if (q) ops = ops.filter(t => norm(t).includes(norm(q)));
  const lim = conBusca && !q ? ops.filter(t => sel.includes(t)).concat(ops.filter(t => !sel.includes(t)).slice(0, 8 - Math.min(8, sel.length))) : ops;
  const id = 'pL-' + campo;
  let h = `<div class="etq" id="${id}">${esc(titulo)} ${opcional ? `<small style="color:var(--suave);font-weight:560;font-size:14px">opcional</small>` : listo(sel.length > 0)}</div>`;
  if (ayuda) h += `<p style="margin:-4px 4px 10px;color:var(--suave);font-size:14px">${esc(ayuda)}</p>`;
  if (conBusca) h += `<label class="buscar" style="margin:0 0 8px">${ic('search')}<input type="search" data-c="frBusca" data-campo="${campo}" value="${esc(q)}" placeholder="Buscar en la lista" aria-label="Buscar en ${esc(titulo)}"></label>`;
  if (lim.length) h += `<div class="grupo">` + lim.map(t => { const on = sel.includes(t); return `<button type="button" class="fila op ${on ? 'on' : ''}" style="min-height:52px;animation:none" data-a="frSel" data-campo="${campo}" data-v="${esc(t)}" aria-pressed="${on}"><span class="caja ${multi ? '' : 'radio'}">${on ? ic('check', 's') : ''}</span><span class="txt" style="font-size:15px;line-height:1.35">${esc(t)}</span></button>`; }).join('') + `</div>`;
  else if (!f.add || f.add.campo !== campo) h += `<div class="vacio" style="padding:14px">${q ? 'Nada coincide con «' + esc(q) + '»' : 'Todavía no hay textos en la lista. Agrega el primero.'}</div>`;
  if (conBusca && !q && ops.length > lim.length) h += `<p style="margin:6px 8px;color:var(--suave);font-size:14px">Hay ${ops.length - lim.length} más: búscalos arriba.</p>`;
  if (f.add && f.add.campo === campo) {
    h += `<div style="margin-top:8px"><textarea class="entrada" id="frNuevo" data-c="frNuevo" placeholder="Escríbelo una sola vez, como debe quedar siempre">${esc(f.add.txt)}</textarea>
      ${f.add.sim ? `<div class="franja espera" style="margin-top:8px"><span>Se parece a «${esc(f.add.sim)}», que ya está en la lista.</span><button type="button" data-a="frUsar">Usar esa</button><button type="button" data-a="frIgual">Agregar la mía</button></div>` : ''}
      <div class="botones" style="margin-top:8px"><button type="button" class="pill" data-a="frGuardar">${ic('add', 's')}Agregar a la lista</button><button type="button" class="pill sec" data-a="frCancelar">Cancelar</button></div></div>`;
  } else if (servidorNuevo()) {
    h += `<button type="button" class="mas" style="margin:4px 0 0" data-a="frAdd" data-campo="${campo}" data-q="${esc(q)}">${ic('add', 's')}Agregar a la lista${q ? ' «' + esc(q) + '»' : ''}</button>`;
  } else {
    h += `<p style="margin:8px 4px;color:var(--ambar-t);font-size:14px">Para agregar textos a la lista falta actualizar el servidor (pegar el Code.gs nuevo).</p>`;
  }
  return h;
}
function textoObs(f) { return (f.sel.obs || []).concat(f.obs.trim() ? [f.obs.trim()] : []).map(t => t.replace(/[.\s]+$/, '')).join('. '); }
function bloqueObs(f, ejemplo) {
  return bloqueLista('obs', f.clave, 'Observación', true, 'Marca las que apliquen. Vienen marcadas las de la última vez.', true) +
    `<div class="etq" style="font-size:15px">Algo distinto hoy <small style="color:var(--suave);font-weight:560;font-size:14px">opcional</small></div><textarea class="entrada" data-c="fObs" placeholder="${esc(ejemplo || 'Solo lo que no se repite')}">${esc(f.obs)}</textarea>`;
}
async function guardarFrecuente(forzar) {
  const f = S.form; const a = f.add; if (!a) return;
  const txt = a.txt.replace(/\s+/g, ' ').trim();
  if (!txt) return falta('escribir el texto', '#frNuevo');
  const ops = opciones(a.campo, a.clave);
  const igual = ops.find(t => compara(t) === compara(txt));
  if (igual) { elegir(a.campo, igual, true); f.add = null; aviso('Ya estaba en la lista: quedó marcada'); pintarPanel(); return; }
  if (!forzar) {
    const sim = ops.map(t => [t, parecido(t, txt)]).sort((x, y) => y[1] - x[1])[0];
    if (sim && sim[1] >= 0.75) { a.sim = sim[0]; pintarPanel(); return; }
  }
  await encolar(S.sede, { accion: 'frecuente', campo: a.campo, clave: a.clave || '', texto: txt, tec: f.tec });
  elegir(a.campo, txt, true);
  f.add = null;
  pintarPanel();
}
function elegir(campo, t, forzarOn) {
  const f = S.form, multi = campo === 'obs' || campo === 'trabajo';
  const sel = f.sel[campo] || (f.sel[campo] = []);
  const i = sel.indexOf(t);
  if (i >= 0 && !forzarOn) sel.splice(i, 1);
  else if (i < 0) { if (multi) sel.push(t); else sel.splice(0, sel.length, t); }
}

/* ======================= Panel de registro ======================= */
function selKey() {
  if (!S.sel) return '';
  if (S.sel.tipo === 'insp') return 'insp:' + S.sel.n + (S.sel.dia ? ':' + S.sel.dia : '');
  return S.sel.tipo + ':' + S.sel.n;
}
function lateral() { return document.documentElement.classList.contains('horiz'); }

function abrir(tipo, n, dia) {
  S.sel = { tipo, n, dia: dia || '' };
  const r = buscarFila(tipo, n);
  if (!r) return;
  const tec = S.tec || r.tec || '';
  if (tipo === 'insp') {
    const dias = {}; diasInsp(r).forEach(dd => dias[dd] = estDia(r, dd));
    const clave = claveObs(tipo, r);
    const ds = diasInsp(r), hh = hoy();
    const diaF = dia && ds.includes(dia) ? dia : ds.includes(hh) ? hh : (ds.filter(d => d < hh && dias[d] === 'pend').pop() || ds[0] || '');
    const fmt = {}; Object.keys(r.formatos || {}).forEach(k => fmt[k] = r.formatos[k].slice());
    S.form = { tipo, dias, orig: Object.assign({}, dias), fmt, fmtOrig: JSON.stringify(fmt), diaF, motivo: '', motivoOtro: '', tec, obs: '', fotos: [], clave, sel: { obs: ultimas(clave) }, busq: {} };
  } else {
    const e = estRP(r);
    const clave = claveObs(tipo, r);
    S.form = { tipo, res: abierta(e) ? null : 'ver', fecha: hoy(), motivo: '', motivoOtro: '', nueva: '', nuevaModo: '', tec, obs: '', fotos: [], clave, sel: { obs: ultimas(clave) }, busq: {} };
  }
  mostrarPanel();
}
function ultimas(clave) {
  const d = D(); const hay = ((d && d.frec) || []).filter(x => x[0] === 'obs' && x[1] === clave).map(x => x[2]);
  return ls.get('ult:' + clave, []).filter(t => hay.includes(t));
}
function abrirCorr(k) {
  const d = D();
  let c = null;
  if (k) c = k.startsWith('tmp:') ? d.correctivos.find(x => x.tmp === k.slice(4)) : d.correctivos.find(x => 'f:' + x.f === k);
  S.sel = c ? (c.tmp ? { tipo: 'corr', tmp: c.tmp } : { tipo: 'corr', f: c.f }) : { tipo: 'corr', nuevo: true };
  const b = c || {};
  S.form = {
    tipo: 'corr', ticketPrevio: b.ticket || '', ticket: b.ticket || '', fecha: b.fecha || hoy(), solic: b.solic || '', serv: b.serv || '', hab: b.hab || '',
    sel: { solic: b.solic ? [b.solic] : [], falla: b.falla ? [b.falla] : [], trabajo: b.trabajo ? String(b.trabajo).split('. ').filter(Boolean) : [] }, busq: {},
    falla: b.falla || '', trabajo: b.trabajo || '', mats: (b.mats && b.mats.length ? b.mats : [['', '']]).map(m => m.slice()), tec: b.tec || S.tec || '',
    estado: b.estado || 'Abierto', fCierre: b.fCierre || '', obs: b.obs || '', fotos: []
  };
  mostrarPanel();
}
function cerrarPanel() {
  S.sel = null; S.form = null;
  const v = $('.velo'); if (v) v.remove();
  pintarPanel(); pintarPrincipal();
}
function mostrarPanel() {
  if (lateral()) { pintarPanel(); pintarPrincipal(); const l = $('.lado'); if (l) l.scrollTop = 0; return; }
  let v = $('.velo');
  if (!v) {
    v = document.createElement('div'); v.className = 'velo';
    v.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="Registro"><div class="agarre"></div><div class="panel-in"></div></div>`;
    v.addEventListener('click', e => { if (e.target === v) cerrarPanel(); });
    document.body.appendChild(v);
  }
  pintarPanel();
}
function contPanel() { return lateral() ? $('.lado .panel-in') : $('.velo .panel-in'); }

function pintarPanel() {
  const lado = $('.lado .panel-in');
  if (lado && !lateral()) lado.innerHTML = '';
  if (!lateral() && !$('.velo') && S.sel) { mostrarPanel(); return; }
  if (lateral() && $('.velo')) $('.velo').remove();
  const c = contPanel();
  if (!c) return;
  if (!S.sel || !D()) {
    c.innerHTML = `<div class="placeholder">${ic('event_repeat')}<b style="font-size:18px;color:var(--tinta)">Elige una tarea</b><span>Toca una tarea de la lista para ver el paso a paso, registrar si se hizo y subir las fotos.</span>
      ${S.vista === 'corr' ? '' : `<button type="button" class="accion sec" data-a="nuevoCorr" style="max-width:280px">${ic('add')}Nuevo correctivo</button>`}</div>`;
    return;
  }
  if (S.sel.tipo === 'corr') c.innerHTML = panelCorr();
  else {
    const r = buscarFila(S.sel.tipo, S.sel.n);
    if (!r) { c.innerHTML = `<div class="placeholder">${ic('info')}<span>Esta tarea ya no está en la hoja.</span></div>`; return; }
    c.innerHTML = S.sel.tipo === 'insp' ? panelInsp(r) : panelRP(S.sel.tipo, r);
  }
}

function cabPanel(tipo, titulo, sub) {
  return `<div class="p-cab"><span class="dato">${ic(ICONO_TIPO[tipo], 's')}</span><span class="dato">${NOMBRE_TIPO[tipo]}</span><span class="esp"></span><button type="button" class="btn-ic" data-a="cerrar" aria-label="Cerrar">${ic('close')}</button></div>
    <h2>${esc(titulo)}</h2><p class="sub">${sub}</p>`;
}
function listo(on) { return `<span class="listo ${on ? 'on' : ''}">${ic('verified-fill')}Listo</span>`; }
function bloqueTec(f) {
  const otro = f.tec && !TECNICOS.includes(f.tec);
  return `<div class="etq" id="pTec">Técnico ${listo(!!f.tec)}</div><div class="fichas">${TECNICOS.map(t => `<button type="button" class="ficha" data-a="fTec" data-t="${esc(t)}" aria-pressed="${f.tec === t}">${f.tec === t ? ic('check', 's') : ''}${esc(t)}</button>`).join('')}
    <button type="button" class="ficha" data-a="fTecOtro" aria-pressed="${otro}">${otro ? ic('check', 's') : ''}Otro</button></div>
    ${otro || f._tecOtro ? `<input class="entrada" style="margin-top:8px" data-c="fTecTxt" value="${esc(otro ? f.tec : '')}" placeholder="Nombre del técnico" aria-label="Nombre del técnico">` : ''}`;
}
function bloqueFotos(previas) {
  const f = S.form;
  return `<div class="etq" id="pFotos">Evidencias <small style="color:var(--suave);font-weight:560;font-size:14px">fotos o PDF</small></div>
    ${previas && previas.length ? `<div class="enlaces" style="margin-bottom:8px">${previas.map((e, i) => `<a href="${esc(e.u)}" target="_blank" rel="noopener">${ic('photo')}Foto ${i + 1}</a>`).join('')}</div>` : ''}
    <label class="zona" id="zona">${ic('upload', 'l')}<span><b>Arrastra las fotos aquí</b>, pégalas con Ctrl+V o toca para buscarlas</span><input type="file" id="archivo" accept="image/*,application/pdf" multiple hidden></label>
    ${f.fotos.length ? `<div class="fotos">${f.fotos.map((p, i) => `<div class="foto">${p.vista ? `<img src="${p.vista}" alt="Foto ${i + 1}">` : `<div style="display:grid;place-items:center;height:100%">${ic('picture_as_pdf', 'l')}</div>`}<button type="button" data-a="quitarFoto" data-i="${i}" aria-label="Quitar">${ic('close')}</button></div>`).join('')}</div>` : ''}`;
}
function bloquePaso(r) {
  const p = pasoDe(r);
  if (!p) return '';
  const pasos = p.split(/\n+/).map(x => x.replace(/^\d+\.\s*/, '').trim()).filter(Boolean);
  return `<details class="paso"><summary>${ic('menu_book')}Paso a paso para el técnico<span style="flex:1"></span>${ic('expand_more', 'flecha')}</summary><ol>${pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>`;
}

function panelRP(tipo, r) {
  const f = S.form, e = estRP(r), ef = efectiva(r), h = hoy();
  const it = itemRP(tipo, r);
  let sub = 'Programado ' + esc(fLarga(r.fecha));
  if (e === 'reprog' && r.fNueva) sub += ' · reprogramado para ' + esc(fDia(r.fNueva));
  if (abierta(e) && ef < h) sub += ` · <b style="color:var(--rojo-t)">${difDias(ef, h)} días de atraso</b>`;
  let info = '';
  if (tipo === 'redes') {
    const mats = MATERIALES.map((m, i) => num((r.mat || [])[i]) ? `${fmtN(r.mat[i])} ${m.u} ${m.n.toLowerCase()}` : '').filter(Boolean);
    info = `<div class="info"><div class="par"><span>Piso</span><span>${esc(r.piso)}</span></div><div class="par"><span>Actividad</span><span>${esc(r.act)}</span></div>
      <div class="par"><span>Tomas</span><span>O2 ${r.o2} · aire ${r.aire} · vacío ${r.vac}${norm(r.cambio) === 'si' ? ' · con cambio de toma' : ''}</span></div><div class="par"><span>Duración</span><span>${fmtN(r.dur)} h</span></div>
      ${mats.length ? `<div class="par"><span>Material</span><span>${esc(mats.join(' · '))}</span></div>` : ''}</div>`;
  } else {
    info = `<div class="info"><div class="par"><span>Equipo</span><span>${esc(r.equipo)}${r.marca ? ' · ' + esc(r.marca) : ''}</span></div><div class="par"><span>Tareas</span><span>${esc(r.act)}</span></div>
      <div class="par"><span>Frecuencia</span><span>${esc(r.frec)}</span></div><div class="par"><span>Duración</span><span>${fmtN(r.dur)} h${r.horario ? ' · ' + esc(r.horario) : ''}</span></div>${r.cod ? `<div class="par"><span>Código</span><span>${esc(r.cod)}</span></div>` : ''}</div>`;
  }
  const previas = evidDe(tipo, r.n);
  const histo = (r.hizo || r.obs) ? `<div class="etq">Lo registrado</div><div class="info">
      ${r.hizo ? `<div class="par"><span>¿Se hizo?</span><span>${esc(r.hizo)}${r.fEjec ? ' · ' + esc(fDia(r.fEjec)) : ''}</span></div>` : ''}
      ${r.motivo ? `<div class="par"><span>Motivo</span><span>${esc(r.motivo)}</span></div>` : ''}${r.fNueva ? `<div class="par"><span>Nueva fecha</span><span>${esc(fDia(r.fNueva))}</span></div>` : ''}
      ${r.tec ? `<div class="par"><span>Técnico</span><span>${esc(r.tec)}</span></div>` : ''}${r.reg ? `<div class="par"><span>Registrado</span><span>${esc(cuando(r.reg))}</span></div>` : ''}
      ${r.obs ? `<div style="margin-top:6px;color:var(--suave)">${esc(r.obs)}</div>` : ''}${r._pend ? `<div style="margin-top:6px;color:var(--ambar-t);font-weight:660">Guardado en este equipo, falta subirlo a la hoja.</div>` : ''}</div>` : '';
  let form;
  if (f.res === 'ver') {
    form = `<div class="botones"><button type="button" class="accion sec" data-a="soloEvid">${ic('add_a_photo' in ICONOS ? 'add_a_photo' : 'photo')}Agregar fotos</button><button type="button" class="accion sec" data-a="cambiarReg">${ic('edit' in ICONOS ? 'edit' : 'history')}Cambiar registro</button></div>`;
  } else if (f.res === 'evid') {
    form = bloqueFotos(previas) + bloqueObs(f) + `
      <button type="button" class="accion" data-a="guardar">${ic('upload')}Subir evidencias</button>`;
  } else {
    const opc = [['si', 'Sí, se hizo'], ['no', 'No se hizo']].concat(tipo === 'plantas' ? [['parcial', 'Parcial']] : []);
    form = `<div class="etq" id="pRes">¿Se hizo? ${listo(!!f.res)}</div><div class="fichas">${opc.map(([k, t]) => `<button type="button" class="ficha" data-a="fRes" data-k="${k}" aria-pressed="${f.res === k}">${f.res === k ? ic('check', 's') : ''}${t}</button>`).join('')}</div>`;
    if (f.res === 'si' || f.res === 'parcial') {
      form += `<div class="etq">Fecha en que se hizo</div><div class="fichas"><button type="button" class="ficha" data-a="fFecha" data-d="${h}" aria-pressed="${f.fecha === h}">Hoy</button><button type="button" class="ficha" data-a="fFecha" data-d="${sumar(h, -1)}" aria-pressed="${f.fecha === sumar(h, -1)}">Ayer</button>
        <input type="date" class="entrada" style="width:auto;min-height:44px" data-c="fFechaTxt" value="${f.fecha}" max="${h}" aria-label="Fecha en que se hizo"></div>`;
    }
    if (f.res === 'no' || f.res === 'parcial') {
      form += `<div class="etq" id="pMotivo">${f.res === 'parcial' ? 'Por qué quedó a medias' : 'Motivo'} ${listo(!!f.motivo && (f.motivo !== 'Otro' || !!f.motivoOtro))}</div><div class="fichas">${MOTIVOS.map(m => `<button type="button" class="ficha" data-a="fMot" data-m="${esc(m)}" aria-pressed="${f.motivo === m}">${f.motivo === m ? ic('check', 's') : ''}${esc(m)}</button>`).join('')}</div>
        ${f.motivo === 'Otro' ? `<input class="entrada" style="margin-top:8px" id="pMotOtro" data-c="fMotOtro" value="${esc(f.motivoOtro)}" placeholder="Escribe el motivo">` : ''}`;
      const sug = sugerencias(tipo + ':' + r.n, f.tec);
      form += `<div class="etq" id="pNueva">Nueva fecha ${listo(f.nuevaModo === 'sin' || !!f.nueva)}</div><div class="fichas">${sug.map(s => `<button type="button" class="ficha dia" data-a="fNueva" data-d="${s.d}" aria-pressed="${f.nueva === s.d}"><span>${esc(fDia(s.d))}</span><small>${s.h ? fmtN(s.h) + ' h ocupadas' : 'libre'}</small></button>`).join('')}
        <button type="button" class="ficha dia" data-a="fNueva" data-d="otra" aria-pressed="${f.nuevaModo === 'otra'}"><span>Otra fecha</span><small>elegir</small></button>
        <button type="button" class="ficha dia" data-a="fNueva" data-d="sin" aria-pressed="${f.nuevaModo === 'sin'}"><span>Sin fecha</span><small>queda como no realizado</small></button></div>
        ${f.nuevaModo === 'otra' ? `<input type="date" class="entrada" style="margin-top:8px;width:auto" data-c="fNuevaTxt" value="${esc(f.nueva)}" min="${sumar(h, 1)}" aria-label="Nueva fecha">${f.nueva ? `<p style="margin:6px 4px;color:var(--suave);font-size:14px">${esc(fLarga(f.nueva))}: ${fmtN(cargaDia(f.nueva))} h ya programadas</p>` : ''}` : ''}
        <p style="margin:8px 4px;color:var(--suave);font-size:14px">Los días sugeridos son los próximos días hábiles con menos trabajo programado.</p>`;
    }
    if (f.res) {
      form += bloqueTec(f) + bloqueFotos(previas) + bloqueObs(f, 'Ej.: el jefe del servicio pidió hacerlo después de las 6 p. m.') + `
        <button type="button" class="accion" data-a="guardar">${ic('upload')}Guardar registro</button>`;
    }
    if (!abierta(e)) form += `<button type="button" class="accion sec" data-a="verReg">${ic('close')}Cancelar cambio</button>`;
  }
  return cabPanel(tipo, it.t, sub) + info + bloquePaso(r) + histo + form;
}

function panelInsp(r) {
  const f = S.form, h = hoy();
  const dias = diasInsp(r);
  const nuevosNo = dias.filter(d => f.dias[d] === 'no' && f.orig[d] !== 'no');
  const hechos = dias.filter(d => f.dias[d] === 'hecho').length;
  const sub = 'Semana ' + esc(fCorta(r.desde)) + ' – ' + esc(fCorta(r.hasta)) + ' · ' + esc(r.frec.toLowerCase()) + ' · ' + fmtN(r.min) + ' min cada vez';
  const previas = evidDe('insp', r.n);
  const cambio = dias.some(d => f.dias[d] !== f.orig[d]) || JSON.stringify(f.fmt) !== f.fmtOrig;
  let html = cabPanel('insp', r.act, sub) + `<div class="info"><div class="par"><span>Alcance</span><span>${esc(r.area)}</span></div><div class="par"><span>Días programados</span><span>${r.diasProg || dias.length}</span></div>
    <div class="par"><span>Hechos</span><span>${hechos} de ${dias.length}</span></div>${r.hizo ? `<div class="par"><span>¿Se hizo? (hoja)</span><span>${esc(r.hizo)}</span></div>` : ''}${r.tec ? `<div class="par"><span>Último técnico</span><span>${esc(r.tec)}</span></div>` : ''}
    ${r.obs ? `<div style="margin-top:6px;color:var(--suave)">${esc(r.obs)}</div>` : ''}${r._pend ? `<div style="margin-top:6px;color:var(--ambar-t);font-weight:660">Guardado en este equipo, falta subirlo a la hoja.</div>` : ''}</div>` + bloquePaso(r);
  if (esFormatos(r)) html += bloqueFormatos(r);
  else html += `<div class="etq" id="pDias">Días de la semana</div><p style="margin:-4px 4px 10px;color:var(--suave);font-size:14px">Toca un día para marcarlo: hecho → no se hizo → sin registrar.</p>
    <div class="fichas">${dias.map(d => { const e = f.dias[d]; const fut = d > h; const esHoy = d === h; return `<button type="button" class="ficha dia ${e === 'hecho' ? 'hecho' : e === 'no' ? 'no' : ''} ${esHoy && e === 'pend' ? 'toca-hoy' : ''}" ${esHoy ? 'id="dHoy"' : ''} data-a="fDia" data-d="${d}" ${fut ? 'disabled' : ''} aria-pressed="${e !== 'pend'}"><span>${esHoy ? 'Hoy · ' : ''}${DIAS_C[dow(d)]} ${+d.slice(8)}</span><small>${e === 'hecho' ? 'hecho' : e === 'no' ? 'no se hizo' : fut ? 'próximo' : esHoy ? 'toca para marcar' : 'sin registrar'}</small></button>`; }).join('')}</div>`;
  if (nuevosNo.length) {
    html += `<div class="etq" id="pMotivo">Motivo de los días que no se hizo ${listo(!!f.motivo && (f.motivo !== 'Otro' || !!f.motivoOtro))}</div><div class="fichas">${MOTIVOS.map(m => `<button type="button" class="ficha" data-a="fMot" data-m="${esc(m)}" aria-pressed="${f.motivo === m}">${f.motivo === m ? ic('check', 's') : ''}${esc(m)}</button>`).join('')}</div>
      ${f.motivo === 'Otro' ? `<input class="entrada" style="margin-top:8px" id="pMotOtro" data-c="fMotOtro" value="${esc(f.motivoOtro)}" placeholder="Escribe el motivo">` : ''}`;
  }
  html += bloqueTec(f) + bloqueFotos(previas) + bloqueObs(f, 'Ej.: generador B con alarma de presión baja') + `
    <button type="button" class="accion" data-a="guardar">${ic('upload')}${cambio ? 'Guardar registro' : 'Guardar'}</button>`;
  return html;
}

function bloqueFormatos(r) {
  const f = S.form, h = hoy(), dias = diasInsp(r), lst = listaFmt(r);
  const d = f.diaF;
  let html = `<div class="etq" id="pDias">Día</div><div class="fichas">${dias.map(x => {
    const e = f.dias[x], n = (f.fmt[x] || []).length, fut = x > h, esHoy = x === h;
    const cls = e === 'hecho' ? 'hecho' : e === 'no' ? 'no' : n ? 'parcial' : '';
    return `<button type="button" class="ficha dia ${cls}" data-a="fDiaF" data-d="${x}" ${fut ? 'disabled' : ''} aria-pressed="${x === d}" style="${x === d ? 'outline:3px solid var(--prin);outline-offset:1px' : ''}"><span>${esHoy ? 'Hoy · ' : ''}${DIAS_C[dow(x)]} ${+x.slice(8)}</span><small>${e === 'hecho' ? 'completo' : e === 'no' ? 'no se llenó' : fut ? 'próximo' : n ? n + ' de ' + lst.length : 'sin registrar'}</small></button>`;
  }).join('')}</div>`;
  if (!d) return html;
  const sel = f.fmt[d] || [];
  html += `<div class="etq" id="pFmt">Formatos del ${esc(fLarga(d).toLowerCase())} ${listo(f.dias[d] === 'hecho')}</div><div class="grupo">` +
    lst.map(t => { const on = sel.includes(t); return `<button type="button" class="fila op ${on ? 'on' : ''}" style="min-height:56px;animation:none" data-a="fFmt" data-v="${esc(t)}" aria-pressed="${on}"><span class="caja">${on ? ic('check', 's') : ''}</span><span class="txt" style="font-size:16px">${esc(t)}</span></button>`; }).join('') + `</div>
    <button type="button" class="mas" style="margin:6px 0 0" data-a="fFmtNo">${f.dias[d] === 'no' ? ic('close', 's') + 'Quitar «no se llenó»' : ic('block', 's') + 'Ese día no se llenó ningún formato'}</button>`;
  return html;
}
function recalcFmt(r, d) {
  const f = S.form, n = (f.fmt[d] || []).length, tot = listaFmt(r).length;
  if (n && n >= tot) f.dias[d] = 'hecho';
  else if (f.dias[d] !== 'no' || n) f.dias[d] = 'pend';
}

function panelCorr() {
  const f = S.form, d = D();
  const serv = d.listas && d.listas.servicios || [];
  const mats = d.listas && d.listas.materiales || [];
  const titulo = S.sel.nuevo ? 'Nuevo correctivo' : 'Ticket ' + (f.ticketPrevio || '');
  const previas = !S.sel.nuevo && f.ticketPrevio ? (d.evid['correctivos:' + f.ticketPrevio] || []) : [];
  return `<div class="p-cab"><span class="dato">${ic('handyman', 's')}</span><span class="dato">Correctivo</span><span class="esp"></span><button type="button" class="btn-ic" data-a="cerrar" aria-label="Cerrar">${ic('close')}</button></div>
    <h2>${esc(titulo)}</h2><p class="sub">Se guarda en «Mantenimientos correctivos» de ${esc(S.sede)}</p>
    <div class="dos" style="margin-top:16px"><div><label class="lab" for="cTicket">N° de ticket</label><input class="entrada" id="cTicket" data-c="cTicket" value="${esc(f.ticket)}" placeholder="Si lo dejas vacío se numera solo"></div>
      <div><label class="lab" for="cFecha">Fecha del ticket</label><input class="entrada" type="date" id="cFecha" data-c="cFecha" value="${esc(f.fecha)}" max="${hoy()}"></div></div>
    <div class="dos" style="margin-top:10px"><div id="pServ"><label class="lab" for="cServ">Servicio</label><input class="entrada" id="cServ" data-c="cServ" list="lServ" value="${esc(f.serv)}" placeholder="Busca el servicio"><datalist id="lServ">${serv.map(s => `<option value="${esc(s[0])}">${esc(s[1])}</option>`).join('')}</datalist></div>
      <div><label class="lab" for="cHab">Habitación / cubículo</label><input class="entrada" id="cHab" data-c="cHab" value="${esc(f.hab)}" placeholder="Ej.: Cubículo 4"></div></div>
    ${bloqueLista('solic', '', 'Solicitado por', false, '', true)}
    ${bloqueLista('falla', '', 'Descripción de la falla', false)}
    ${bloqueLista('trabajo', '', 'Trabajo realizado', true, 'Marca todo lo que se hizo.', true)}
    <div class="etq">Material usado</div><datalist id="lMat">${mats.map(m => `<option value="${esc(m)}">`).join('')}</datalist>
    ${f.mats.map((m, i) => `<div class="mat-fila"><input class="entrada" list="lMat" data-c="cMat" data-i="${i}" value="${esc(m[0])}" placeholder="Material" aria-label="Material ${i + 1}"><input class="entrada" type="number" min="0" step="any" data-c="cCant" data-i="${i}" value="${esc(m[1])}" placeholder="Cant." aria-label="Cantidad ${i + 1}"><button type="button" data-a="quitarMat" data-i="${i}" aria-label="Quitar">${ic('remove')}</button></div>`).join('')}
    ${f.mats.length < 6 ? `<button type="button" class="mas" data-a="agregarMat" style="margin:0">${ic('add', 's')}Agregar material</button>` : ''}
    <div class="etq">Estado</div><div class="fichas">${EST_CORR.map(e => `<button type="button" class="ficha" data-a="cEst" data-e="${e}" aria-pressed="${f.estado === e}">${f.estado === e ? ic('check', 's') : ''}${e}</button>`).join('')}</div>
    ${f.estado === 'Cerrado' ? `<div style="margin-top:10px;max-width:260px"><label class="lab" for="cCierre">Fecha de cierre</label><input class="entrada" type="date" id="cCierre" data-c="cCierre" value="${esc(f.fCierre || hoy())}" max="${hoy()}"></div>` : ''}
    ${bloqueTec(f)}${bloqueFotos(previas)}
    <div class="etq">Observación</div><textarea class="entrada" data-c="cObs" placeholder="Opcional">${esc(f.obs)}</textarea>
    <button type="button" class="accion" data-a="guardarCorr">${ic('upload')}Guardar correctivo</button>`;
}

/* ======================= Guardar ======================= */
function descTarea(tipo, r) {
  return tipo === 'redes' ? (r.serv || r.area) + ' ' + r.hab : tipo === 'plantas' ? r.equipo : r.act;
}
async function guardar() {
  const f = S.form, sel = S.sel;
  if (!f || !sel) return;
  const r = buscarFila(sel.tipo, sel.n); if (!r) return;
  const tipoHoja = HOJA_TIPO[sel.tipo];
  const fotos = f.fotos.map(p => ({ mime: p.mime, datos: p.datos }));
  const base = { accion: 'registrar', tipo: tipoHoja, f: r.f, n: r.n, desc: descTarea(sel.tipo, r), tec: f.tec, obs: textoObs(f), fotos };
  if (f.add) return falta('terminar de agregar el texto a la lista (o Cancelar)', '#frNuevo');
  if (f.res === 'evid') {
    if (!fotos.length && !base.obs) return falta('agregar al menos una foto', '#zona');
    base.resultado = 'solo-evidencia';
  } else if (sel.tipo === 'insp') {
    const dias = diasInsp(r);
    const nuevosNo = dias.filter(d => f.dias[d] === 'no' && f.orig[d] !== 'no');
    const h = hoy();
    if (esFormatos(r) && JSON.stringify(f.fmt) === f.fmtOrig && !dias.some(d => f.dias[d] !== f.orig[d])) return falta('marcar los formatos que llenaste', '#pFmt');
    if (!esFormatos(r) && !dias.some(d => f.dias[d] !== f.orig[d]) && dias.includes(h) && f.dias[h] === 'pend') return falta('marcar el día de hoy: toca «' + DIAS_C[dow(h)] + ' ' + (+h.slice(8)) + '» hasta que quede verde (hecho) o roja (no se hizo)', '#dHoy');
    if (nuevosNo.length && !f.motivo) return falta('el motivo de los días que no se hizo', '#pMotivo');
    if (f.motivo === 'Otro' && !f.motivoOtro.trim()) return falta('escribir el motivo', '#pMotOtro');
    if (!f.tec) return falta('elegir el técnico', '#pTec');
    const mot = f.motivo === 'Otro' ? f.motivoOtro.trim() : f.motivo;
    const prevNo = {}; (r.noHechos || []).forEach(x => prevNo[x.slice(0, 10)] = (x.match(/\((.*)\)/) || [])[1] || '');
    base.prog = dias.length;
    if (esFormatos(r)) base.formatos = f.fmt;
    base.hechos = dias.filter(d => f.dias[d] === 'hecho');
    base.noHechos = dias.filter(d => f.dias[d] === 'no').map(d => ({ fecha: d, motivo: prevNo[d] || mot }));
    base.nuevosNo = nuevosNo.map(d => ({ fecha: d, motivo: mot }));
  } else {
    if (!f.res) return falta('decir si se hizo', '#pRes');
    if ((f.res === 'no' || f.res === 'parcial') && !f.motivo) return falta('el motivo', '#pMotivo');
    if (f.motivo === 'Otro' && !f.motivoOtro.trim()) return falta('escribir el motivo', '#pMotOtro');
    if (f.res === 'no' && !f.nueva && f.nuevaModo !== 'sin') return falta('la nueva fecha (o «Sin fecha»)', '#pNueva');
    if (!f.tec) return falta('elegir el técnico', '#pTec');
    base.resultado = f.res;
    base.fecha = f.fecha;
    base.motivo = f.motivo === 'Otro' ? 'Otro' : f.motivo;
    if (f.motivo === 'Otro') base.obs = ('Motivo: ' + f.motivoOtro.trim() + (base.obs ? '. ' + base.obs : ''));
    base.nueva = f.nuevaModo === 'sin' ? '' : f.nueva;
  }
  ls.set('ult:' + f.clave, f.sel.obs || []);
  if (f.tec && !S.tec) { /* recuerda el técnico de este computador la primera vez */ S.tec = f.tec; ls.set('tec', f.tec); }
  await encolar(S.sede, base);
  aviso(S.sinRed ? 'Guardado en este equipo. Se sube cuando vuelva el internet.' : 'Registro guardado');
  if (lateral()) { abrir(sel.tipo, sel.n, sel.dia); pintarPrincipal(); }
  else cerrarPanel();
}
async function guardarCorr() {
  const f = S.form;
  if (f.add) return falta('terminar de agregar el texto a la lista (o Cancelar)', '#frNuevo');
  if (!f.serv.trim()) return falta('el servicio', '#pServ');
  if (!(f.sel.falla || []).length) return falta('la descripción de la falla', '#pL-falla');
  if (!f.tec) return falta('elegir el técnico', '#pTec');
  const datos = {
    ticket: f.ticket.trim(), fecha: f.fecha || hoy(), solic: (f.sel.solic || [])[0] || '', serv: f.serv.trim(), hab: f.hab.trim(), falla: (f.sel.falla || [])[0] || '', trabajo: (f.sel.trabajo || []).join('. '),
    mats: f.mats.filter(m => String(m[0]).trim()).map(m => [String(m[0]).trim(), num(m[1])]), tec: f.tec, estado: f.estado,
    fCierre: f.estado === 'Cerrado' ? (f.fCierre || hoy()) : '', obs: f.obs.trim()
  };
  const body = { accion: 'correctivo', f: S.sel.f || 0, ticketPrevio: f.ticketPrevio, datos, fotos: f.fotos.map(p => ({ mime: p.mime, datos: p.datos })) };
  if (S.sel.tmp) { // todavía no había subido: se reemplaza el pendiente
    const c = S.cola.find(x => x.id === S.sel.tmp);
    if (c) { c.body.datos = datos; c.body.fotos = c.body.fotos.concat(body.fotos); await idb.set('cola', S.cola); aplicarLocal(c); aviso('Correctivo actualizado'); cerrarPanel(); return; }
  }
  const c = await encolar(S.sede, body);
  aviso('Correctivo guardado');
  if (lateral() && S.sel.nuevo) S.sel = { tipo: 'corr', tmp: c.id };
  cerrarPanel();
}

/* ======================= Eventos ======================= */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a, f = S.form;
  switch (a) {
    case 'vista': S.vista = b.dataset.v; if (!lateral()) { S.sel = null; S.form = null; } scrollTo(0, 0); render(); break;
    case 'sede': if (S.sede !== b.dataset.s) { S.sede = b.dataset.s; ls.set('sede', S.sede); S.sel = null; S.form = null; render(); cargar(S.sede); } break;
    case 'actualizar': S.error = ''; cargar(S.sede, true); procesarCola(); break;
    case 'reintentar': S.error = ''; procesarCola(); cargar(S.sede, true); break;
    case 'verAtr': S.verAtr = !S.verAtr; pintarPrincipal(); break;
    case 'dia': S.diaSel = S.diaSel === b.dataset.d ? null : b.dataset.d; pintarPrincipal(); break;
    case 'abrir': abrir(b.dataset.t, b.dataset.n, b.dataset.d); break;
    case 'abrirCorr': abrirCorr(b.dataset.k); break;
    case 'nuevoCorr': abrirCorr(''); break;
    case 'cerrar': cerrarPanel(); break;
    case 'fRes': f.res = b.dataset.k; if (f.res === 'si') { f.motivo = ''; f.nueva = ''; f.nuevaModo = ''; } pintarPanel(); break;
    case 'fFecha': f.fecha = b.dataset.d; pintarPanel(); break;
    case 'fMot': f.motivo = b.dataset.m; pintarPanel(); break;
    case 'fNueva': if (b.dataset.d === 'sin' || b.dataset.d === 'otra') { f.nuevaModo = b.dataset.d; f.nueva = ''; } else { f.nuevaModo = 'sug'; f.nueva = b.dataset.d; } pintarPanel(); break;
    case 'fTec': f.tec = b.dataset.t; f._tecOtro = false; pintarPanel(); break;
    case 'fTecOtro': f._tecOtro = true; if (TECNICOS.includes(f.tec)) f.tec = ''; pintarPanel(); setTimeout(() => { const i = $('[data-c="fTecTxt"]'); i && i.focus(); }, 50); break;
    case 'fDiaF': f.diaF = b.dataset.d; pintarPanel(); break;
    case 'fFmt': { const r = buscarFila('insp', S.sel.n); const d = f.diaF; const arr = f.fmt[d] || (f.fmt[d] = []); const i = arr.indexOf(b.dataset.v); if (i >= 0) arr.splice(i, 1); else arr.push(b.dataset.v); if (!arr.length) delete f.fmt[d]; if (f.dias[d] === 'no') f.dias[d] = 'pend'; recalcFmt(r, d); pintarPanel(); break; }
    case 'fFmtNo': { const d = f.diaF; if (f.dias[d] === 'no') f.dias[d] = 'pend'; else { f.dias[d] = 'no'; delete f.fmt[d]; } pintarPanel(); break; }
    case 'fDia': { const d = b.dataset.d; f.dias[d] = f.dias[d] === 'pend' ? 'hecho' : f.dias[d] === 'hecho' ? 'no' : 'pend'; pintarPanel(); break; }
    case 'quitarFoto': f.fotos.splice(+b.dataset.i, 1); pintarPanel(); break;
    case 'soloEvid': f.res = 'evid'; pintarPanel(); break;
    case 'cambiarReg': f.res = null; pintarPanel(); break;
    case 'verReg': f.res = 'ver'; pintarPanel(); break;
    case 'guardar': guardar(); break;
    case 'frSel': elegir(b.dataset.campo, b.dataset.v); pintarPanel(); break;
    case 'frAdd': f.add = { campo: b.dataset.campo, clave: b.dataset.campo === 'obs' ? f.clave : '', txt: b.dataset.q || '', sim: '' }; pintarPanel(); setTimeout(() => { const i = $('#frNuevo'); if (i) { i.focus(); i.scrollIntoView({ block: 'center' }); } }, 50); break;
    case 'frCancelar': f.add = null; pintarPanel(); break;
    case 'frGuardar': guardarFrecuente(false); break;
    case 'frIgual': guardarFrecuente(true); break;
    case 'frUsar': elegir(f.add.campo, f.add.sim, true); f.add = null; pintarPanel(); break;
    case 'guardarCorr': guardarCorr(); break;
    case 'agregarMat': f.mats.push(['', '']); pintarPanel(); break;
    case 'quitarMat': f.mats.splice(+b.dataset.i, 1); if (!f.mats.length) f.mats.push(['', '']); pintarPanel(); break;
    case 'cEst': f.estado = b.dataset.e; if (f.estado === 'Cerrado' && !f.fCierre) f.fCierre = hoy(); pintarPanel(); break;
    case 'crT': S.crono.tipo = b.dataset.k; S.crono.limite = 150; pintarPrincipal(); break;
    case 'crE': S.crono.estado = b.dataset.k; S.crono.limite = 150; pintarPrincipal(); break;
    case 'crMas': S.crono.limite += 150; pintarPrincipal(); break;
    case 'coF': S.corr.filtro = b.dataset.k; pintarPrincipal(); break;
    case 'matP': S.mat.periodo = b.dataset.p; pintarPrincipal(); break;
    case 'matAtr': S.mat.atr = !S.mat.atr; pintarPrincipal(); break;
    case 'copiarMat': copiarMaterial(); break;
    case 'imprimir': window.print(); break;
    case 'tecDef': S.tec = b.dataset.t; ls.set('tec', S.tec); pintarPrincipal(); break;
    case 'orient': try { localStorage.setItem('apps:orient', b.dataset.o); } catch (x) { } if (window.aplicarOrientApps) aplicarOrientApps(); render(); break;
  }
});

document.addEventListener('input', e => {
  const t = e.target, c = t.dataset && t.dataset.c, f = S.form;
  if (!c) return;
  if (c === 'crQ') { S.crono.q = t.value; clearTimeout(t._t); t._t = setTimeout(() => { pintarPrincipal(); const i = $('[data-c="crQ"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); return; }
  if (!f) return;
  const map = { fObs: 'obs', fMotOtro: 'motivoOtro', cTicket: 'ticket', cSolic: 'solic', cServ: 'serv', cHab: 'hab', cFalla: 'falla', cTrab: 'trabajo', cObs: 'obs' };
  if (map[c]) { f[map[c]] = t.value; if (c === 'fMotOtro') { const l = $('#pMotivo .listo'); if (l) l.classList.toggle('on', !!t.value.trim()); } return; }
  if (c === 'frNuevo') { f.add.txt = t.value; if (f.add.sim) { f.add.sim = ''; } return; }
  if (c === 'frBusca') { f.busq[t.dataset.campo] = t.value; clearTimeout(t._t); const campo = t.dataset.campo; t._t = setTimeout(() => { pintarPanel(); const i = $('[data-c="frBusca"][data-campo="' + campo + '"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); return; }
  if (c === 'fTecTxt') { f.tec = t.value.trim(); const l = $('#pTec .listo'); if (l) l.classList.toggle('on', !!f.tec); return; }
  if (c === 'cMat') { f.mats[+t.dataset.i][0] = t.value; return; }
  if (c === 'cCant') { f.mats[+t.dataset.i][1] = t.value; return; }
});
document.addEventListener('change', e => {
  const t = e.target, c = t.dataset && t.dataset.c, f = S.form;
  if (t.id === 'archivo') { agregarArchivos(t.files); t.value = ''; return; }
  if (!c) return;
  if (c === 'crMes') { S.crono.mes = t.value; S.crono.limite = 150; pintarPrincipal(); return; }
  if (c === 'infMes') { S.inf.mes = t.value; pintarPrincipal(); return; }
  if (!f) return;
  if (c === 'fFechaTxt' && t.value) { f.fecha = t.value; pintarPanel(); }
  if (c === 'fNuevaTxt') { f.nueva = t.value; pintarPanel(); }
  if (c === 'cFecha') f.fecha = t.value;
  if (c === 'cCierre') f.fCierre = t.value;
});
/* Arrastrar y pegar fotos */
document.addEventListener('dragover', e => { if (!S.form) return; const z = e.target.closest && e.target.closest('.panel'); if (z) { e.preventDefault(); const zo = $('#zona'); zo && zo.classList.add('sobre'); } });
document.addEventListener('dragleave', e => { if (e.target.id === 'zona') e.target.classList.remove('sobre'); });
document.addEventListener('drop', e => { if (!S.form) return; const z = e.target.closest && e.target.closest('.panel'); if (!z) return; e.preventDefault(); const zo = $('#zona'); zo && zo.classList.remove('sobre'); agregarArchivos(e.dataTransfer.files); });
document.addEventListener('paste', e => {
  if (!S.form || !$('#zona')) return;
  const fs = Array.from(e.clipboardData && e.clipboardData.files || []).filter(f => /^image\/|pdf$/.test(f.type));
  if (fs.length) { e.preventDefault(); agregarArchivos(fs); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('.velo')) cerrarPanel(); });
addEventListener('orientcambio', () => { if (urlOk()) { const v = $('.velo'); if (v && lateral()) v.remove(); render(); } });

function copiarMaterial() {
  const [a, b] = rangoPeriodo(S.mat.periodo);
  const { tot, tareas } = materialDe(a, b, S.mat.atr);
  const txt = `Material para cambio de redes – ${S.sede} – ${fCorta(a)}${a !== b ? ' a ' + fCorta(b) : ''} (${tareas.length} cambios)\n` +
    MATERIALES.map((m, i) => tot[i] ? `- ${m.n}: ${fmtN(tot[i])} ${m.u}` : '').filter(Boolean).join('\n');
  (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => aviso('Lista copiada')).catch(() => aviso('No se pudo copiar'));
}

/* ======================= Arranque ======================= */
async function iniciar() {
  S.cola = (await idb.get('cola')) || [];
  render();
  if (!urlOk()) return;
  await cargar(S.sede);
  procesarCola();
  // Reloj y lectura periódica
  setInterval(() => { const c = $('#ctx'); if (c) c.innerHTML = ctxTxt(); }, 20000);
  setInterval(() => { if (document.visibilityState === 'visible' && !S.cola.length && !S.form) cargar(S.sede); }, 10 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { procesarCola(); if (!S.form) cargar(S.sede); } });
  addEventListener('online', () => { S.sinRed = false; procesarCola(); });
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
  }).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia) aviso('Hay una versión nueva de la app', 'Actualizar', () => location.reload(), 60000); });
}
iniciar();
