/*****************************************************************
 * CRONOGRAMA DE GASES MEDICINALES — servidor (Apps Script)
 * Clínica Reina Catalina · Barranquilla y Baranoa
 *
 * Proyecto independiente en script.google.com con la cuenta
 * cilindrocrc@gmail.com. Lee y escribe en las dos hojas de
 * cronograma que YA existen (no crea hojas nuevas):
 *   - Detalle redes, Detalle inspecciones, Detalle plantas
 *   - Mantenimientos correctivos
 * Encabezados en la fila 6 y datos desde la fila 7.
 * Escribe SIEMPRE por nombre de encabezado y nunca en columnas
 * con fórmula (Estado, Mes, N°, Costo…).
 *
 * Primera vez: elegir la función "configurar" y Ejecutar.
 *****************************************************************/

const SEDES = {
  'Barranquilla': '1zYnsqXvA43tO_gCgOUD6RFs_Hah-ezMeixY7-ThRMNQ',
  'Baranoa': '1KrfMuaWDJD98U-PDhaCWbYfXBIpmk1bmn3JlOUIa6Yo'
};
const ZONA = 'America/Bogota';
const FILA_ENC = 6;
const FILA_DATOS = 7;
const CARPETA_RAIZ = 'Evidencias cronograma gases';
const HOJA_EVID = 'Evidencias (app)';
const HOJA_FREC = 'Frecuentes (app)';
const VERSION_SERVIDOR = 4;

/* Columnas que la app agrega al final de cada pestaña (si no existen) */
const TIPOS = {
  redes: { hoja: 'Detalle redes', extra: ['Técnico', 'Evidencias', 'Registrado el'] },
  inspecciones: { hoja: 'Detalle inspecciones', extra: ['Fechas realizadas', 'Días no hechos', 'Técnico', 'Evidencias', 'Registrado el', 'Formatos por día'] },
  plantas: { hoja: 'Detalle plantas', extra: ['Técnico', 'Evidencias', 'Registrado el'] },
  correctivos: { hoja: 'Mantenimientos correctivos', extra: ['Evidencias', 'Registrado el'], despuesDe: 'Observación' }
};

/* ============================ Entrada ============================ */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.accion === 'ping') return json({ ok: true, hora: ahoraTxt() });
    if (p.accion === 'datos') return json(datos(p.sede));
    return json({ ok: false, error: 'Acción desconocida' });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const b = JSON.parse(e.postData.contents);
    lock.waitLock(30000);
    // Si el mismo registro llega dos veces (reintento sin señal), no se repite
    const cache = CacheService.getScriptCache();
    if (b.id && cache.get('reg:' + b.id)) return json(JSON.parse(cache.get('reg:' + b.id)));
    let r;
    if (b.accion === 'registrar') r = registrar(b);
    else if (b.accion === 'correctivo') r = guardarCorrectivo(b);
    else if (b.accion === 'frecuente') r = agregarFrecuente(b);
    else r = { ok: false, error: 'Acción desconocida' };
    if (b.id && r.ok) { try { cache.put('reg:' + b.id, JSON.stringify(r), 21600); } catch (x) { cache.put('reg:' + b.id, JSON.stringify({ ok: true, repetido: true }), 21600); } }
    return json(r);
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (x) { }
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ============================ Configurar ============================ */

/** Ejecutar una vez: agrega las columnas nuevas y crea la carpeta de evidencias. */
function configurar() {
  Object.keys(SEDES).forEach(function(sede) {
    const ss = SpreadsheetApp.openById(SEDES[sede]);
    Object.keys(TIPOS).forEach(function(t) { mapa(ss, t, true); });
    hojaEvid(ss);
    hojaFrec(ss);
  });
  carpeta([]);
  Logger.log('Listo: columnas agregadas en las dos hojas y carpeta "' + CARPETA_RAIZ + '" creada.');
}

/* ============================ Utilidades ============================ */

function norm(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function ahoraTxt() { return Utilities.formatDate(new Date(), ZONA, "yyyy-MM-dd'T'HH:mm"); }
function hoyISO() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'); }

/** Fecha de celda → 'yyyy-MM-dd' ('' si no hay) */
function iso(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, ZONA, 'yyyy-MM-dd');
  const s = String(v == null ? '' : v).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : '';
}
function aFecha(isoTxt) {
  const m = String(isoTxt || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0) : '';
}
function txt(v) { return v instanceof Date ? iso(v) : String(v == null ? '' : v).trim(); }
function num(v) { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; }
function ddmm(isoTxt) { const p = String(isoTxt).split('-'); return p.length === 3 ? p[2] + '/' + p[1] : isoTxt; }

/** Mapa encabezado → número de columna. Con crear=true agrega las columnas que falten. */
function mapa(ss, tipo, crear) {
  const conf = TIPOS[tipo];
  const sh = ss.getSheetByName(conf.hoja);
  if (!sh) throw new Error('No existe la pestaña "' + conf.hoja + '" en ' + ss.getName());
  const ancho = sh.getMaxColumns();
  const enc = sh.getRange(FILA_ENC, 1, 1, ancho).getValues()[0];
  const m = {};
  let ultima = 0;
  enc.forEach(function(h, i) {
    const k = norm(h);
    if (k && !(k in m)) m[k] = i + 1;
    if (k) ultima = i + 1;
  });
  if (conf.despuesDe && m[norm(conf.despuesDe)]) ultima = m[norm(conf.despuesDe)];
  const faltan = conf.extra.filter(function(h) { return !m[norm(h)]; });
  if (faltan.length && crear) {
    let col = ultima;
    faltan.forEach(function(h) {
      col++;
      while (col <= sh.getMaxColumns() && String(sh.getRange(FILA_ENC, col).getValue()).trim() !== '') col++;
      if (col > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), col - sh.getMaxColumns());
      const celda = sh.getRange(FILA_ENC, col);
      celda.setValue(h);
      // Copia el formato del encabezado vecino para que se vea igual
      try { sh.getRange(FILA_ENC, ultima).copyFormatToRange(sh, col, col, FILA_ENC, FILA_ENC); } catch (x) { }
      if (h === 'Evidencias') sh.setColumnWidth(col, 220);
      m[norm(h)] = col;
    });
  }
  return { sh: sh, m: m };
}

function col(mp, h) {
  const c = mp.m[norm(h)];
  if (!c) throw new Error('No encuentro la columna "' + h + '" en ' + mp.sh.getName());
  return c;
}
function colOpc(mp, h) { return mp.m[norm(h)] || 0; }

function libro(sede) {
  if (!SEDES[sede]) throw new Error('Sede desconocida: ' + sede);
  return SpreadsheetApp.openById(SEDES[sede]);
}

/* ============================ Leer ============================ */

function datos(sede) {
  const ss = libro(sede);
  const pasos = [], idxPaso = {};
  const paso = function(t) {
    t = String(t || '');
    if (!t) return -1;
    if (!(t in idxPaso)) { idxPaso[t] = pasos.length; pasos.push(t); }
    return idxPaso[t];
  };
  const out = { ok: true, version: VERSION_SERVIDOR, sede: sede, hoy: hoyISO(), hora: ahoraTxt(), pasos: pasos };
  ['redes', 'inspecciones', 'plantas', 'correctivos'].forEach(function(t) {
    const mp = mapa(ss, t, true);
    const ult = mp.sh.getLastRow();
    out[t] = [];
    if (ult < FILA_DATOS) return;
    const vals = mp.sh.getRange(FILA_DATOS, 1, ult - FILA_DATOS + 1, mp.sh.getMaxColumns()).getValues();
    vals.forEach(function(fila, i) {
      const o = leerFila(t, mp, fila, FILA_DATOS + i, paso);
      if (o) out[t].push(o);
    });
  });
  out.evid = evidencias(ss);
  out.listas = listas(ss);
  out.frec = frecuentes(ss);
  return out;
}

function leerFila(t, mp, f, nFila, paso) {
  const g = function(h) { const c = colOpc(mp, h); return c ? f[c - 1] : ''; };
  if (t === 'correctivos') {
    if (txt(g('N° de ticket')) === '' && txt(g('Fecha del ticket')) === '') return null;
    const mats = [];
    for (let i = 1; i <= 6; i++) { const mt = txt(g('Material ' + i)); if (mt) mats.push([mt, num(g('Cant. ' + i))]); }
    return {
      f: nFila, ticket: txt(g('N° de ticket')), fecha: iso(g('Fecha del ticket')), solic: txt(g('Solicitado por')),
      piso: txt(g('Piso')), serv: txt(g('Servicio')), hab: txt(g('Habitación / cubículo')), falla: txt(g('Descripción de la falla')),
      trabajo: txt(g('Trabajo realizado')), mats: mats, costo: num(g('Costo de materiales')), tec: txt(g('Técnico')),
      fCierre: iso(g('Fecha de cierre')), estado: txt(g('Estado')), obs: txt(g('Observación')), reg: txt(g('Registrado el'))
    };
  }
  const n = txt(g('N°'));
  if (!n) return null;
  const comun = { f: nFila, n: n, hizo: txt(g('¿Se hizo?')), obs: txt(g('Justificación / observación')), estado: txt(g('Estado')), tec: txt(g('Técnico')), reg: txt(g('Registrado el')) };
  if (t === 'redes') {
    return Object.assign(comun, {
      fecha: iso(g('Fecha programada')), dur: num(g('Duración (h)')), piso: txt(g('Piso')), area: txt(g('Área')), serv: txt(g('Servicio')),
      hab: txt(g('Habitación / cubículo')), o2: num(g('Tomas O2')), aire: num(g('Tomas aire')), vac: num(g('Tomas vacío')),
      cambio: txt(g('¿Cambio de toma?')), act: txt(g('Actividad')), paso: paso(g('Paso a paso para el técnico')),
      mat: [num(g('Manguera verde 8 mm (m)')), num(g('Manguera amarilla 8 mm (m)')), num(g('Manguera transparente 8 mm (m)')),
        num(g('Racor rápido 1/4" × 8 mm (O2 y aire)')), num(g('Racor rápido 1/2" × 8 mm (vacío)')), num(g('Unión de bronce 1/4" H × 9/16" H NPT')), num(g('T rápida 8 mm'))],
      fEjec: iso(g('Fecha de ejecución')), fNueva: iso(g('Nueva fecha (reprogramada)')), motivo: txt(g('Motivo de reprogramación'))
    });
  }
  if (t === 'plantas') {
    return Object.assign(comun, {
      fecha: iso(g('Fecha programada')), horario: txt(g('Horario')), dur: num(g('Duración (h)')), planta: txt(g('Planta')), equipo: txt(g('Equipo')),
      marca: txt(g('Marca / serie')), act: txt(g('Tareas')), paso: paso(g('Paso a paso para el técnico')), frec: txt(g('Frecuencia')),
      fEjec: iso(g('Fecha de ejecución')), fNueva: iso(g('Nueva fecha (reprogramada)')), motivo: txt(g('Motivo de reprogramación')), cod: txt(g('Código'))
    });
  }
  // inspecciones
  return Object.assign(comun, {
    sem: txt(g('Semana')), mes: txt(g('Mes')), desde: iso(g('Desde')), hasta: iso(g('Hasta')), act: txt(g('Actividad')), area: txt(g('Área / alcance')),
    paso: paso(g('Paso a paso para el técnico')), frec: txt(g('Frecuencia')), diasProg: num(g('Días programados')), min: num(g('Tiempo por vez (min)')),
    diasReal: num(g('Días realizados')), hechos: lista(g('Fechas realizadas')), noHechos: lista(g('Días no hechos')), formatos: leerFormatos(g('Formatos por día'))
  });
}

/** "2026-12-16: A | B; 2026-12-17: A" → { '2026-12-16': ['A','B'], '2026-12-17': ['A'] } */
function leerFormatos(v) {
  const o = {};
  String(v || '').split(';').forEach(function(p) {
    const i = p.indexOf(':'); if (i < 0) return;
    const f = iso(p.slice(0, i).trim()); if (!f) return;
    o[f] = p.slice(i + 1).split('|').map(function(x) { return x.trim(); }).filter(String);
  });
  return o;
}
function lista(v) {
  if (v instanceof Date) return [iso(v)];
  return String(v || '').split(/[;\n]+/).map(function(s) { s = s.trim(); var m = s.match(/^(\S+)(\s*\(.*\))?$/); var f = m ? iso(m[1]) : ''; return f ? f + (m[2] || '') : s; }).filter(String);
}

function listas(ss) {
  const r = { servicios: [], materiales: [] };
  try {
    const sh = ss.getSheetByName('Mantenimientos correctivos');
    const mp = mapa(ss, 'correctivos', false);
    // La lista de servicios está a la derecha (AO:AP), fuera de la tabla
    const ancho = sh.getMaxColumns();
    const blq = sh.getRange(1, 1, 27, ancho).getValues();
    const cServ = 41; // AO
    if (ancho >= cServ + 1) blq.forEach(function(f) { if (String(f[cServ - 1]).trim()) r.servicios.push([String(f[cServ - 1]).trim(), String(f[cServ]).trim()]); });
    void mp;
  } catch (e) { }
  try {
    const pm = ss.getSheetByName('Precios de materiales');
    if (pm) pm.getRange('B6:B80').getValues().forEach(function(f) { if (String(f[0]).trim()) r.materiales.push(String(f[0]).trim()); });
  } catch (e) { }
  return r;
}

/* ============================ Evidencias ============================ */

function hojaEvid(ss) {
  let sh = ss.getSheetByName(HOJA_EVID);
  if (!sh) {
    sh = ss.insertSheet(HOJA_EVID);
    sh.getRange(1, 1, 1, 6).setValues([['Clave', 'Fecha', 'Nombre', 'Enlace', 'Id', 'Técnico']]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.hideSheet();
  }
  return sh;
}

function evidencias(ss) {
  const sh = hojaEvid(ss);
  const out = {};
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(function(f) {
    const k = String(f[0]); if (!k) return;
    (out[k] = out[k] || []).push({ n: String(f[2]), u: String(f[3]), id: String(f[4]) });
  });
  return out;
}

function carpeta(partes) {
  let padre;
  const raiz = DriveApp.getRootFolder();
  const it = raiz.getFoldersByName(CARPETA_RAIZ);
  padre = it.hasNext() ? it.next() : raiz.createFolder(CARPETA_RAIZ);
  partes.forEach(function(p) {
    const s = padre.getFoldersByName(p);
    padre = s.hasNext() ? s.next() : padre.createFolder(p);
  });
  return padre;
}

function limpiaNombre(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 _.-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60);
}

/** Guarda las fotos en Drive, las anota en la hoja oculta y pone los chips en la celda Evidencias. */
function guardarFotos(ss, sede, mp, nFila, clave, desc, fotos, tec) {
  if (!fotos || !fotos.length) return;
  const hoy = hoyISO();
  const dir = carpeta([sede, hoy.slice(0, 7)]);
  const sh = hojaEvid(ss);
  const previas = evidencias(ss)[clave] || [];
  let k = previas.length;
  fotos.forEach(function(ft) {
    k++;
    const ext = /png/.test(ft.mime) ? 'png' : (/pdf/.test(ft.mime) ? 'pdf' : 'jpg');
    const nombre = 'Evidencia_' + sede + '_' + hoy + '_' + limpiaNombre(desc) + '_' + k + '.' + ext;
    const blob = Utilities.newBlob(Utilities.base64Decode(ft.datos), ft.mime || 'image/jpeg', nombre);
    const file = dir.createFile(blob);
    sh.appendRow([clave, new Date(), nombre, file.getUrl(), file.getId(), tec || '']);
  });
  SpreadsheetApp.flush();
  const urls = (evidencias(ss)[clave] || []).map(function(e) { return e.u; });
  ponerChips(ss, mp.sh, nFila, col(mp, 'Evidencias'), urls);
}

/** Pone en una celda uno o varios chips de Drive; si falla, un enlace corto "Foto 1 · Foto 2". */
function ponerChips(ss, sh, fila, c, urls) {
  if (!urls.length) return;
  try {
    Sheets.Spreadsheets.batchUpdate({ requests: [{
      updateCells: {
        rows: [{ values: [{
          userEnteredValue: { stringValue: urls.map(function() { return '@'; }).join(' ') },
          chipRuns: urls.map(function(u, i) { return { startIndex: i * 2, chip: { richLinkProperties: { uri: u } } }; })
        }] }],
        fields: 'userEnteredValue,chipRuns',
        start: { sheetId: sh.getSheetId(), rowIndex: fila - 1, columnIndex: c - 1 }
      }
    }] }, ss.getId());
  } catch (e) {
    const b = SpreadsheetApp.newRichTextValue();
    const partes = urls.map(function(u, i) { return 'Foto ' + (i + 1); });
    const texto = partes.join(' · ');
    b.setText(texto);
    let pos = 0;
    partes.forEach(function(p, i) { b.setLinkUrl(pos, pos + p.length, urls[i]); pos += p.length + 3; });
    sh.getRange(fila, c).setRichTextValue(b.build());
  }
}

/* ============================ Registrar ============================ */

/** Busca la fila del N° (por si alguien insertó filas). */
function ubicar(mp, f, n) {
  const cN = col(mp, 'N°');
  if (f >= FILA_DATOS && f <= mp.sh.getLastRow() && txt(mp.sh.getRange(f, cN).getValue()) === String(n)) return f;
  const ult = mp.sh.getLastRow();
  if (ult < FILA_DATOS) throw new Error('No encontré el registro N° ' + n);
  const vals = mp.sh.getRange(FILA_DATOS, cN, ult - FILA_DATOS + 1, 1).getValues();
  for (let i = 0; i < vals.length; i++) if (txt(vals[i][0]) === String(n)) return FILA_DATOS + i;
  throw new Error('No encontré el registro N° ' + n + ' en ' + mp.sh.getName());
}

function anexarObs(previa, nueva) {
  nueva = String(nueva || '').trim();
  if (!nueva) return previa;
  return previa ? previa + ' | ' + nueva : nueva;
}

function registrar(b) {
  const ss = libro(b.sede);
  const t = b.tipo;
  if (!TIPOS[t] || t === 'correctivos') throw new Error('Tipo no válido');
  const mp = mapa(ss, t, true);
  const fila = ubicar(mp, +b.f, b.n);
  const sh = mp.sh;
  const set = function(h, v) { sh.getRange(fila, col(mp, h)).setValue(v); };
  const get = function(h) { return sh.getRange(fila, col(mp, h)).getValue(); };
  const quien = b.tec || '';
  const corto = quien.split(' ')[0];

  if (t === 'inspecciones') {
    const hechos = (b.hechos || []).slice().sort();
    const noH = (b.noHechos || []).slice().sort(function(a, c) { return a.fecha < c.fecha ? -1 : 1; });
    // Días que cuentan (la app no cuenta los anteriores al inicio del seguimiento)
    const prog = b.prog > 0 ? b.prog : num(get('Días programados'));
    const hasta = iso(get('Hasta'));
    let hizo = '';
    if (prog > 0 && hechos.length >= prog) hizo = 'Sí';
    else if (hasta && hasta < hoyISO()) hizo = hechos.length ? 'Parcial' : 'No';
    // Como texto, para que la hoja no las convierta en fecha
    sh.getRange(fila, col(mp, 'Fechas realizadas')).setNumberFormat('@').setValue(hechos.join('; '));
    sh.getRange(fila, col(mp, 'Días no hechos')).setNumberFormat('@');
    set('Días no hechos', noH.map(function(x) { return x.fecha + ' (' + x.motivo + ')'; }).join('; '));
    set('Días realizados', hechos.length);
    if (b.formatos && colOpc(mp, 'Formatos por día')) {
      const txtF = Object.keys(b.formatos).sort().filter(function(k) { return (b.formatos[k] || []).length; })
        .map(function(k) { return k + ': ' + b.formatos[k].join(' | '); }).join('; ');
      sh.getRange(fila, col(mp, 'Formatos por día')).setNumberFormat('@').setValue(txtF);
    }
    set('¿Se hizo?', hizo);
    const nuevosNo = (b.nuevosNo || []).map(function(x) { return ddmm(x.fecha) + ' no se hizo: ' + x.motivo; }).join('; ');
    let o = anexarObs(txt(get('Justificación / observación')), nuevosNo);
    if (b.obs) o = anexarObs(o, ddmm(hoyISO()) + ' ' + corto + ': ' + b.obs);
    set('Justificación / observación', o);
  } else {
    // redes y plantas
    const r = b.resultado;
    if (r === 'si') {
      set('¿Se hizo?', 'Sí');
      set('Fecha de ejecución', aFecha(b.fecha || hoyISO()));
    } else if (r === 'parcial') {
      set('¿Se hizo?', 'Parcial');
      set('Fecha de ejecución', aFecha(b.fecha || hoyISO()));
      if (b.motivo) set('Motivo de reprogramación', b.motivo);
      if (b.nueva) set('Nueva fecha (reprogramada)', aFecha(b.nueva));
    } else if (r === 'no') {
      set('¿Se hizo?', b.nueva ? 'Reprogramado' : 'No');
      if (b.nueva) set('Nueva fecha (reprogramada)', aFecha(b.nueva));
      set('Motivo de reprogramación', b.motivo || 'Otro');
    } else if (r === 'limpiar') {
      // Deshacer: deja la tarea como estaba al principio (se conserva la observación)
      set('¿Se hizo?', ''); set('Fecha de ejecución', ''); set('Nueva fecha (reprogramada)', ''); set('Motivo de reprogramación', '');
    } else if (r !== 'solo-evidencia') {
      throw new Error('Resultado no válido');
    }
    if (b.obs) set('Justificación / observación', anexarObs(txt(get('Justificación / observación')), ddmm(hoyISO()) + ' ' + corto + ': ' + b.obs));
  }
  if (quien) set('Técnico', quien);
  set('Registrado el', new Date());
  guardarFotos(ss, b.sede, mp, fila, t + ':' + b.n, b.desc, b.fotos, quien);
  SpreadsheetApp.flush();
  const vals = sh.getRange(fila, 1, 1, sh.getMaxColumns()).getValues()[0];
  const pasos = [];
  const o = leerFila(t, mp, vals, fila, function() { return -2; });
  void pasos;
  return { ok: true, tipo: t, fila: o, evid: evidencias(ss)[t + ':' + b.n] || [] };
}

/* ============================ Correctivos ============================ */

function guardarCorrectivo(b) {
  const ss = libro(b.sede);
  const mp = mapa(ss, 'correctivos', true);
  const sh = mp.sh;
  const d = b.datos || {};
  let fila = +b.f || 0;
  const cT = col(mp, 'N° de ticket'), cF = col(mp, 'Fecha del ticket');
  if (fila) {
    // Comprobar que la fila sigue siendo el mismo ticket
    if (txt(sh.getRange(fila, cT).getValue()) !== String(b.ticketPrevio || d.ticket)) {
      const ult = sh.getLastRow(); fila = 0;
      const v = sh.getRange(FILA_DATOS, cT, Math.max(1, ult - FILA_DATOS + 1), 1).getValues();
      for (let i = 0; i < v.length; i++) if (txt(v[i][0]) === String(b.ticketPrevio || d.ticket)) { fila = FILA_DATOS + i; break; }
      if (!fila) throw new Error('No encontré el ticket ' + (b.ticketPrevio || d.ticket));
    }
  } else {
    // Primera fila libre (sin ticket ni fecha)
    const ult = Math.max(sh.getLastRow(), FILA_DATOS);
    const v = sh.getRange(FILA_DATOS, 1, ult - FILA_DATOS + 2, Math.max(cT, cF)).getValues();
    for (let i = 0; i < v.length; i++) { if (txt(v[i][cT - 1]) === '' && txt(v[i][cF - 1]) === '') { fila = FILA_DATOS + i; break; } }
    if (!fila) fila = ult + 1;
    if (!d.ticket) d.ticket = 'T-' + Utilities.formatDate(new Date(), ZONA, 'yyMMdd-HHmm');
  }
  const set = function(h, v) { const c = colOpc(mp, h); if (c) sh.getRange(fila, c).setValue(v); };
  set('N° de ticket', d.ticket);
  set('Fecha del ticket', aFecha(d.fecha || hoyISO()));
  set('Solicitado por', d.solic || '');
  set('Servicio', d.serv || '');
  set('Habitación / cubículo', d.hab || '');
  set('Descripción de la falla', d.falla || '');
  set('Trabajo realizado', d.trabajo || '');
  const mats = d.mats || [];
  for (let i = 1; i <= 6; i++) {
    set('Material ' + i, mats[i - 1] ? mats[i - 1][0] : '');
    set('Cant. ' + i, mats[i - 1] ? (+mats[i - 1][1] || '') : '');
  }
  set('Técnico', d.tec || '');
  set('Fecha de cierre', d.fCierre ? aFecha(d.fCierre) : '');
  set('Estado', d.estado || 'Abierto');
  set('Observación', d.obs || '');
  set('Registrado el', new Date());
  guardarFotos(ss, b.sede, mp, fila, 'correctivos:' + d.ticket, 'Correctivo-' + d.ticket + '-' + (d.serv || ''), b.fotos, d.tec);
  SpreadsheetApp.flush();
  const vals = sh.getRange(fila, 1, 1, sh.getMaxColumns()).getValues()[0];
  return { ok: true, tipo: 'correctivos', fila: leerFila('correctivos', mp, vals, fila, null), evid: evidencias(ss)['correctivos:' + d.ticket] || [] };
}

/* ============================ Llenado de formatos ============================
 * Ejecutar UNA vez: agrega en las dos sedes la actividad semanal
 * "Llenado de formatos de gases medicinales" (lunes a viernes) desde la
 * semana del inicio del seguimiento hasta el final del cronograma.
 * Copia las filas de "Control de temperatura backup de cilindros" (mismas
 * semanas y días) para que las fórmulas queden iguales. Si ya existen, no las repite.
 */
const ACT_FORMATOS = 'Llenado de formatos de gases medicinales';
const LISTA_FORMATOS = ['Ronda de cilindros (cirugía)', 'Ronda diaria de tomas', 'Tanque criogénico (nivel y presión)'];
const PASO_FORMATOS = '1. Llenar el formato de ronda de cilindros de cirugía.\n2. Llenar el formato de ronda diaria de tomas de gases medicinales.\n3. Llenar el registro del tanque criogénico (nivel y presión).\n4. Revisar que estén completos, con fecha y firmas, y archivarlos.';
function agregarFormatos() {
  const inicio = '2026-12-14';
  Object.keys(SEDES).forEach(function(sede) {
    const ss = libro(sede);
    const mp = mapa(ss, 'inspecciones', true);
    const sh = mp.sh;
    const ult = sh.getLastRow();
    const ancho = sh.getMaxColumns();
    const vals = sh.getRange(FILA_DATOS, 1, ult - FILA_DATOS + 1, ancho).getValues();
    const cAct = col(mp, 'Actividad'), cDesde = col(mp, 'Desde'), cHasta = col(mp, 'Hasta'), cN = col(mp, 'N°');
    const ya = {};
    let maxN = 0;
    vals.forEach(function(f) {
      maxN = Math.max(maxN, num(f[cN - 1]));
      if (String(f[cAct - 1]).trim() === ACT_FORMATOS) ya[iso(f[cDesde - 1])] = true;
    });
    const bases = [];
    vals.forEach(function(f, i) {
      if (String(f[cAct - 1]).trim() === 'Control de temperatura backup de cilindros' && iso(f[cHasta - 1]) >= inicio && !ya[iso(f[cDesde - 1])]) bases.push(FILA_DATOS + i);
    });
    if (!bases.length) { Logger.log(sede + ': ya estaban'); return; }
    let dest = ult;
    if (sh.getMaxRows() < ult + bases.length) sh.insertRowsAfter(sh.getMaxRows(), ult + bases.length - sh.getMaxRows());
    const limpiar = ['¿Se hizo?', 'Días realizados', 'Justificación / observación', 'Fechas realizadas', 'Días no hechos', 'Técnico', 'Evidencias', 'Registrado el', 'Formatos por día'];
    bases.forEach(function(b) {
      dest++; maxN++;
      sh.getRange(b, 1, 1, ancho).copyTo(sh.getRange(dest, 1, 1, ancho));
      sh.getRange(dest, cN).setValue(maxN);
      sh.getRange(dest, cAct).setValue(ACT_FORMATOS);
      sh.getRange(dest, col(mp, 'Área / alcance')).setValue(LISTA_FORMATOS.join(' · '));
      sh.getRange(dest, col(mp, 'Paso a paso para el técnico')).setValue(PASO_FORMATOS.replace(/\\n/g, '\n'));
      sh.getRange(dest, col(mp, 'Tiempo por vez (min)')).setValue(30);
      limpiar.forEach(function(h) { const c = colOpc(mp, h); if (c) sh.getRange(dest, c).clearContent(); });
    });
    Logger.log(sede + ': ' + bases.length + ' semanas agregadas');
  });
}

/* ============================ Textos frecuentes ============================
 * Observaciones y textos de correctivos que se eligen de una lista para que
 * siempre queden escritos igual. Pestaña oculta "Frecuentes (app)":
 * Campo (obs, falla, trabajo, solic) | Clave (actividad) | Texto | Creado | Por
 */
function hojaFrec(ss) {
  let sh = ss.getSheetByName(HOJA_FREC);
  if (!sh) {
    sh = ss.insertSheet(HOJA_FREC);
    sh.getRange(1, 1, 1, 5).setValues([['Campo', 'Clave', 'Texto', 'Creado', 'Por']]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.hideSheet();
  }
  return sh;
}
function frecuentes(ss) {
  const sh = hojaFrec(ss);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues()
    .filter(function(f) { return String(f[2]).trim(); })
    .map(function(f) { return [String(f[0]), String(f[1]), String(f[2]).trim()]; });
}
/** Igual sin importar tildes, mayúsculas, espacios ni signos */
function compara(s) { return norm(s).replace(/[^a-z0-9]/g, ''); }
function agregarFrecuente(b) {
  const ss = libro(b.sede);
  const texto = String(b.texto || '').replace(/\s+/g, ' ').trim();
  if (!texto) throw new Error('Texto vacío');
  const lista = frecuentes(ss);
  const ya = lista.filter(function(f) { return f[0] === b.campo && f[1] === (b.clave || '') && compara(f[2]) === compara(texto); })[0];
  if (!ya) hojaFrec(ss).appendRow([b.campo, b.clave || '', texto, new Date(), b.tec || '']);
  return { ok: true, tipo: 'frec', frec: frecuentes(ss), existente: ya ? ya[2] : '' };
}

/* ============================ Prueba rápida ============================ */

/** Para probar desde el editor: muestra cuántos registros lee de cada sede. */
function probar() {
  Object.keys(SEDES).forEach(function(s) {
    const d = datos(s);
    Logger.log(s + ': redes ' + d.redes.length + ', inspecciones ' + d.inspecciones.length + ', plantas ' + d.plantas.length + ', correctivos ' + d.correctivos.length);
  });
}
