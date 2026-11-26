/**
 * PokéMath Emerald · Registro de avance por alumno
 * Pegar en: Google Sheets > Extensiones > Apps Script
 *
 * PASOS:
 * 1) Ejecutar  configurarInicial()  (acepta los permisos).
 * 2) Implementar > Nueva implementación > Aplicación web
 *    Ejecutar como: Yo   |   Acceso: Cualquier persona   -> copiar la URL (/exec)
 * 3) Pegar esa URL en index.html (variable ENDPOINT del bloque "registro de avance").
 * 4) En la hoja Config, B1 = URL donde está publicado el juego.
 * 5) Pegar los nombres en la hoja Alumnos (columna B) y curso (columna C),
 *    o importar plantilla_alumnos.csv. Luego menú PokéMath > Preparar alumnos.
 * 6) Cada alumno juega con su link (columna D). El nombre NUNCA viaja al juego: solo un código.
 */

const CLAVE = 'pokemath-2026'; // debe ser igual a KEY en index.html

const H_ALUMNOS = ['ID', 'Nombre', 'Curso', 'Link del juego', 'Preguntas', '% acierto',
  'Tiempo prom. (s)', 'Sesiones', 'Última vez', 'Nivel IA máx.', '% acierto inicio',
  '% acierto reciente', 'Tendencia', 'Tiempo inicio (s)', 'Tiempo reciente (s)', 'Velocidad',
  'Mediana tiempo (s)', 'Días jugados', 'Minutos de sesión', 'Mejor racha', 'Gimnasios superados', 'Combates ganados'];
const H_RESP = ['ID respuesta', 'Fecha y hora', 'ID alumno', 'Nombre', 'Curso (juego)', 'Dificultad',
  'Nivel', 'Nivel IA', 'Operación', 'Pregunta', 'Correcta', 'Respondió', 'Acierto',
  'Tiempo (s)', 'Ayudas usadas', 'Sesión', 'Racha', 'Voz usada', 'Tipo de ejercicio', 'Operando A', 'Operando B', 'Combate n° (1-6)',
  'Partida n°', 'N° sesión', 'Intento del desafío', 'Primer intento / Reintento', 'Intento del ejercicio'];
const H_SES = ['Sesión', 'ID alumno', 'Nombre', 'Inicio', 'Último registro', 'Duración (min)',
  'Preguntas', 'Aciertos', '% acierto', 'Mejor racha', 'Nivel IA', 'Curso (juego)', 'Tiempo prom. (s)', 'N° sesión', 'Combates ganados', 'Gimnasios superados'];
const H_PROG = ['Fecha', 'ID alumno', 'Nombre', 'Preguntas', 'Aciertos', '% acierto', 'Tiempo prom. (s)'];
const H_DES = ['ID evento', 'Fecha y hora', 'ID alumno', 'Nombre', 'Sesión', 'N° sesión', 'Curso (juego)', 'Dificultad',
  'Nivel (gimnasio)', 'Evento', 'Detalle', 'Preguntas del desafío', 'Aciertos', '% acierto', 'Tiempo en el desafío (min)'];
const EVENTOS = { combate_ganado: 'Combate ganado', gimnasio_superado: 'Gimnasio superado (avanzó)',
  derrota: 'Derrota (sin vidas)', abandono: 'Abandono (HUIR)' };
const H_OPS = ['ID alumno', 'Nombre', 'Operación', 'Preguntas', 'Aciertos', '% acierto', 'Tiempo prom. (s)'];
const H_EVO = ['Fecha', 'Preguntas', '% acierto del curso', 'Tiempo prom. (s)'];

/* ---------- Menú ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('PokéMath')
    .addItem('1) Preparar alumnos (IDs y links)', 'prepararAlumnos')
    .addItem('2) Actualizar resumen y progreso', 'actualizarResumen')
    .addItem('3) Activar actualización automática (cada 10 min)', 'activarActualizacionAutomatica')
    .addToUi();
}

/* ---------- Configuración inicial ---------- */
function configurarInicial() {
  const ss = SpreadsheetApp.getActive();
  let cfg = ss.getSheetByName('Config');
  if (!cfg) {
    cfg = ss.insertSheet('Config');
    cfg.getRange('A1:A2').setValues([['URL del juego (donde está publicado)'], ['Nota']]);
    cfg.getRange('B1').setValue('https://flezcano-code.github.io/Pokemon-matematico/');
    cfg.getRange('B2').setValue('Cambia B1 si el juego está en otra dirección. Los links de los alumnos se arman con esa URL.');
    cfg.setColumnWidth(1, 280); cfg.setColumnWidth(2, 520);
  }
  encabezados_();
  const def = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  ss.setActiveSheet(ss.getSheetByName('Alumnos'));
  SpreadsheetApp.getUi().alert('Listo. Ahora implementa como aplicación web (ver instrucciones al inicio del script).');
}

function encabezados_() {
  [['Alumnos', H_ALUMNOS, true], ['Respuestas', H_RESP], ['Sesiones', H_SES], ['Progreso', H_PROG],
   ['Operaciones', H_OPS], ['Desafíos', H_DES], ['Evolución', H_EVO]].forEach(x => {
    const sh = hoja_(x[0], x[1], x[2]);
    sh.getRange(1, 1, 1, x[1].length).setValues([x[1]]).setFontWeight('bold')
      .setBackground(x[2] ? '#2e3d5b' : '#444444').setFontColor('#ffffff');
  });
}

function hoja_(nombre, headers, destacada) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(nombre);
  if (!sh) sh = ss.insertSheet(nombre);
  if (sh.getRange(1, 1).getValue() === '') {
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground(destacada ? '#2e3d5b' : '#444444').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ---------- Preparar alumnos: genera ID + link y fórmulas ---------- */
function prepararAlumnos() {
  const ss = SpreadsheetApp.getActive();
  encabezados_();
  const sh = ss.getSheetByName('Alumnos');
  const cfg = ss.getSheetByName('Config');
  let base = cfg ? String(cfg.getRange('B1').getValue()).trim() : '';
  if (!base) { SpreadsheetApp.getUi().alert('Falta la URL del juego en Config!B1'); return; }
  base += base.indexOf('?') >= 0 ? '&id=' : '?id=';

  const last = sh.getLastRow();
  if (last < 2) { SpreadsheetApp.getUi().alert('Pega primero los nombres en la columna B.'); return; }
  const rng = sh.getRange(2, 1, last - 1, 4);
  const vals = rng.getValues();
  const usados = {};
  vals.forEach(r => { if (r[0]) usados[String(r[0])] = true; });
  const alf = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let nuevos = 0;

  vals.forEach((r, i) => {
    if (!String(r[1]).trim()) return;
    if (!r[0]) {
      let id;
      do {
        id = 'A' + ('00' + (i + 1)).slice(-3);
        for (let k = 0; k < 3; k++) id += alf.charAt(Math.floor(Math.random() * alf.length));
      } while (usados[id]);
      usados[id] = true; r[0] = id; nuevos++;
    }
    r[3] = base + r[0];
  });
  rng.setValues(vals);

  // Fórmulas de estadísticas (E:J) en filas con ID
  const f = [];
  vals.forEach((r, i) => {
    const row = i + 2;
    if (!r[0]) { f.push(['', '', '', '', '', '']); return; }
    f.push([
      `=COUNTIFS(Respuestas!C:C,$A${row})`,
      `=IF(E${row}=0,"",COUNTIFS(Respuestas!C:C,$A${row},Respuestas!M:M,"Sí")/E${row})`,
      `=IF(E${row}=0,"",AVERAGEIFS(Respuestas!N:N,Respuestas!C:C,$A${row}))`,
      `=COUNTIFS(Sesiones!B:B,$A${row})`,
      `=IF(E${row}=0,"",MAXIFS(Respuestas!B:B,Respuestas!C:C,$A${row}))`,
      `=IF(E${row}=0,"",MAXIFS(Respuestas!H:H,Respuestas!C:C,$A${row}))`
    ]);
  });
  sh.getRange(2, 5, f.length, 6).setFormulas(f);
  sh.getRange(2, 6, f.length, 1).setNumberFormat('0%');
  sh.getRange(2, 11, f.length, 2).setNumberFormat('0%');
  sh.getRange(2, 7, f.length, 1).setNumberFormat('0.0');
  sh.getRange(2, 9, f.length, 1).setNumberFormat('dd/MM/yyyy HH:mm');
  sh.setColumnWidth(2, 220); sh.setColumnWidth(4, 360);
  SpreadsheetApp.getUi().alert('Alumnos preparados: ' + nuevos + ' nuevos. Copia el link de la columna D para cada niño.');
}

/* ---------- Recepción de datos desde el juego ---------- */
function doGet() { return ContentService.createTextOutput('PokéMath OK'); }

function doPost(e) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  let p;
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'json' }); }
  if (!p || p.k !== CLAVE || !Array.isArray(p.items)) return out({ ok: false, error: 'clave' });

  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const ss = SpreadsheetApp.getActive();
    const shR = hoja_('Respuestas', H_RESP);
    const shS = hoja_('Sesiones', H_SES);
    const shA = hoja_('Alumnos', H_ALUMNOS, true);
    const shD = hoja_('Desafíos', H_DES);

    // nombres por ID (solo en la hoja, nunca en el juego)
    const nombres = {};
    const la = shA.getLastRow();
    if (la > 1) shA.getRange(2, 1, la - 1, 2).getValues().forEach(r => { if (r[0]) nombres[String(r[0])] = r[1]; });
    const nombreDe = it => nombres[it.al] || it.nl || '';

    // deduplicar respuestas (últimas 3000)
    const lr = shR.getLastRow();
    const vistos = {};
    if (lr > 1) {
      const ini = Math.max(2, lr - 2999);
      shR.getRange(ini, 1, lr - ini + 1, 1).getValues().forEach(r => vistos[r[0]] = true);
    }

    const vistosD = {};
    const ld = shD.getLastRow();
    if (ld > 1) {
      const ini = Math.max(2, ld - 2999);
      shD.getRange(ini, 1, ld - ini + 1, 1).getValues().forEach(r => vistosD[r[0]] = true);
    }

    const filasR = [];
    const filasD = [];
    const sesiones = {};
    p.items.forEach(it => {
      if (it.t === 'r') {
        if (vistos[it._k]) return;
        vistos[it._k] = true;
        filasR.push([it._k, new Date(it.ts), it.al, nombreDe(it), it.curso, it.dif, it.nivel, it.nia,
          it.op, it.preg, it.corr, it.dada, it.ok ? 'Sí' : 'No', Math.round((it.ms || 0) / 100) / 10,
          it.ay || 0, it.sid, it.rc || 0, it.vz || 0, it.tipo || '', it.a === undefined ? '' : it.a,
          it.b === undefined ? '' : it.b, it.cmb || '', it.par || '', '', '', '', '']);
      } else if (it.t === 's') {
        sesiones[it.sid] = it; // queda la última
      } else if (it.t === 'e') {
        if (vistosD[it._k]) return;
        vistosD[it._k] = true;
        const sup = it.ev === 'gimnasio_superado' || it.ev === 'derrota' || it.ev === 'abandono';
        filasD.push([it._k, new Date(it.ts), it.al, nombreDe(it), it.sid, '', it.curso, it.dif, it.niv,
          EVENTOS[it.ev] || it.ev, it.det || '', sup ? it.pn : '', sup ? it.pok : '',
          sup && it.pn ? it.pok / it.pn : '', sup ? it.min : '']);
      }
    });
    if (filasD.length) {
      shD.getRange(shD.getLastRow() + 1, 1, filasD.length, H_DES.length).setValues(filasD);
      shD.getRange(2, 14, shD.getLastRow() - 1, 1).setNumberFormat('0%');
    }
    if (filasR.length) shR.getRange(shR.getLastRow() + 1, 1, filasR.length, H_RESP.length).setValues(filasR);

    // upsert de sesiones
    const ids = Object.keys(sesiones);
    if (ids.length) {
      const ls = shS.getLastRow();
      const pos = {};
      if (ls > 1) shS.getRange(2, 1, ls - 1, 1).getValues().forEach((r, i) => pos[r[0]] = i + 2);
      ids.forEach(id => {
        const s = sesiones[id];
        const ini = new Date(s.ini), fin = new Date(s.fin);
        const fila = [id, s.al, nombreDe(s), ini, fin, Math.round((fin - ini) / 600) / 100,
          s.resp, s.aciertos, s.resp ? s.aciertos / s.resp : '', s.racha, s.nia, s.curso,
          s.resp && s.tms ? Math.round(s.tms / s.resp / 100) / 10 : ''];
        if (pos[id]) shS.getRange(pos[id], 1, 1, fila.length).setValues([fila]);
        else shS.getRange(shS.getLastRow() + 1, 1, 1, fila.length).setValues([fila]);
      });
      shS.getRange(2, 9, shS.getLastRow() - 1, 1).setNumberFormat('0%');
    }
    return out({ ok: true, n: filasR.length });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Resumen: inicio vs reciente, tiempos, operaciones, progreso diario, evolución ---------- */
function actualizarResumen() {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const shR = ss.getSheetByName('Respuestas');
  const shA = ss.getSheetByName('Alumnos');
  const shS = ss.getSheetByName('Sesiones');
  const shP = hoja_('Progreso', H_PROG);
  const shO = hoja_('Operaciones', H_OPS);
  const shE = hoja_('Evolución', H_EVO);
  const lr = shR.getLastRow();
  if (lr < 2) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
  const raw = shR.getRange(2, 1, lr - 1, H_RESP.length).getValues();
  const data = raw.filter(r => r[1] instanceof Date).sort((a, b) => a[1] - b[1]);
  derivados_(ss, raw);

  const por = {}, dia = {}, cur = {}, ops = {};
  data.forEach(r => {
    const id = r[2], ok = r[12] === 'Sí', t = Number(r[13]) || 0, op = r[8] || '(sin dato)';
    const d = Utilities.formatDate(r[1], tz, 'yyyy-MM-dd');
    const a = por[id] = por[id] || { ok: [], t: [], dias: {} };
    a.ok.push(ok ? 1 : 0); a.t.push(t); a.dias[d] = 1;
    const k = d + '|' + id;
    const o = dia[k] = dia[k] || { d, id, nom: r[3], n: 0, ok: 0, t: 0 };
    o.n++; o.ok += ok ? 1 : 0; o.t += t;
    const c = cur[d] = cur[d] || { n: 0, ok: 0, t: 0 };
    c.n++; c.ok += ok ? 1 : 0; c.t += t;
    const ko = id + '|' + op;
    const q = ops[ko] = ops[ko] || { id, nom: r[3], op, n: 0, ok: 0, t: 0 };
    q.n++; q.ok += ok ? 1 : 0; q.t += t;
  });

  // minutos y mejor racha desde Sesiones
  const ses = {};
  const ls = shS.getLastRow();
  if (ls > 1) shS.getRange(2, 1, ls - 1, 12).getValues().forEach(r => {
    const o = ses[r[1]] = ses[r[1]] || { min: 0, racha: 0 };
    o.min += Number(r[5]) || 0; o.racha = Math.max(o.racha, Number(r[9]) || 0);
  });

  const avg = arr => arr.reduce((x, y) => x + y, 0) / arr.length;
  const med = arr => { const q = arr.slice().sort((x, y) => x - y), m = Math.floor(q.length / 2); return q.length % 2 ? q[m] : (q[m - 1] + q[m]) / 2; };
  const r1 = x => Math.round(x * 10) / 10;

  // Alumnos K:T
  const la = shA.getLastRow();
  if (la > 1) {
    const ids = shA.getRange(2, 1, la - 1, 1).getValues();
    const salida = ids.map(([id]) => {
      const a = por[id];
      if (!id || !a) return ['', '', '', '', '', '', '', '', '', ''];
      const se = ses[id] || { min: 0, racha: 0 };
      const dias = Object.keys(a.dias).length;
      const comunes = [r1(med(a.t)), dias, r1(se.min), se.racha];
      if (a.ok.length < 10) return ['', '', 'Pocos datos', '', '', ''].concat(comunes);
      const m = Math.min(20, Math.floor(a.ok.length / 2));
      const p1 = avg(a.ok.slice(0, m)), p2 = avg(a.ok.slice(-m));
      const t1 = avg(a.t.slice(0, m)), t2 = avg(a.t.slice(-m));
      const dif = p2 - p1;
      return [p1, p2, dif >= 0.05 ? '▲ Mejora' : dif <= -0.05 ? '▼ Baja' : '= Estable',
        r1(t1), r1(t2), t2 <= t1 * 0.9 ? '▲ Más rápido' : t2 >= t1 * 1.1 ? '▼ Más lento' : '= Similar'].concat(comunes);
    });
    shA.getRange(2, 11, salida.length, 10).setValues(salida);
    shA.getRange(2, 11, salida.length, 2).setNumberFormat('0%');
    shA.getRange(2, 14, salida.length, 2).setNumberFormat('0.0');
    shA.getRange(2, 17, salida.length, 1).setNumberFormat('0.0');
    shA.getRange(2, 19, salida.length, 1).setNumberFormat('0.0');
  }

  // Progreso diario por alumno
  const filasP = Object.keys(dia).sort().map(k => {
    const o = dia[k];
    return [o.d, o.id, o.nom, o.n, o.ok, o.ok / o.n, r1(o.t / o.n)];
  });
  shP.getRange(2, 1, Math.max(shP.getMaxRows() - 1, 1), H_PROG.length).clearContent();
  if (filasP.length) {
    shP.getRange(2, 1, filasP.length, H_PROG.length).setValues(filasP);
    shP.getRange(2, 6, filasP.length, 1).setNumberFormat('0%');
  }

  // Rendimiento por operación
  const filasO = Object.keys(ops).sort().map(k => {
    const q = ops[k];
    return [q.id, q.nom, q.op, q.n, q.ok, q.ok / q.n, r1(q.t / q.n)];
  });
  shO.getRange(2, 1, Math.max(shO.getMaxRows() - 1, 1), H_OPS.length).clearContent();
  if (filasO.length) {
    shO.getRange(2, 1, filasO.length, H_OPS.length).setValues(filasO);
    shO.getRange(2, 6, filasO.length, 1).setNumberFormat('0%');
  }

  // Evolución del curso + gráficos
  const filasE = Object.keys(cur).sort().map(d => [d, cur[d].n, cur[d].ok / cur[d].n, r1(cur[d].t / cur[d].n)]);
  shE.getRange(2, 1, Math.max(shE.getMaxRows() - 1, 1), 4).clearContent();
  if (filasE.length) {
    shE.getRange(2, 1, filasE.length, 4).setValues(filasE);
    shE.getRange(2, 3, filasE.length, 1).setNumberFormat('0%');
    shE.getCharts().forEach(c => shE.removeChart(c));
    const n = filasE.length + 1;
    shE.insertChart(shE.newChart().setChartType(Charts.ChartType.LINE)
      .addRange(shE.getRange(1, 1, n, 1)).addRange(shE.getRange(1, 3, n, 1))
      .setOption('title', '% de acierto del curso por día')
      .setOption('vAxis', { viewWindow: { min: 0, max: 1 }, format: '0%' })
      .setPosition(2, 6, 0, 0).build());
    shE.insertChart(shE.newChart().setChartType(Charts.ChartType.LINE)
      .addRange(shE.getRange(1, 1, n, 1)).addRange(shE.getRange(1, 4, n, 1))
      .setOption('title', 'Tiempo promedio por pregunta (s)')
      .setPosition(20, 6, 0, 0).build());
  }
  } finally { lock.releaseLock(); }
}

/* Columnas calculadas: N° sesión, intento del desafío, reintento, intento del ejercicio,
   y conteos de combates / gimnasios por sesión y alumno. */
function derivados_(ss, raw) {
  const shR = ss.getSheetByName('Respuestas');
  const shS = ss.getSheetByName('Sesiones');
  const shD = ss.getSheetByName('Desafíos');
  const shA = ss.getSheetByName('Alumnos');

  // N° de sesión por alumno (orden por inicio)
  const numSes = {};
  const ls = shS.getLastRow();
  let sesVals = [];
  if (ls > 1) {
    sesVals = shS.getRange(2, 1, ls - 1, H_SES.length).getValues();
    const porAl = {};
    sesVals.forEach(r => { (porAl[r[1]] = porAl[r[1]] || []).push({ sid: r[0], ini: r[3] instanceof Date ? r[3].getTime() : 0 }); });
    Object.keys(porAl).forEach(id => {
      porAl[id].sort((x, y) => x.ini - y.ini).forEach((o, i) => numSes[o.sid] = i + 1);
    });
  }

  // Eventos de desafío
  const ses = {}, alu = {};
  const ld = shD.getLastRow();
  let desVals = [];
  if (ld > 1) {
    desVals = shD.getRange(2, 1, ld - 1, H_DES.length).getValues();
    desVals.forEach(r => {
      const ev = r[9], sid = r[4], id = r[2];
      const s = ses[sid] = ses[sid] || { c: 0, g: 0 }, a = alu[id] = alu[id] || { c: 0, g: 0 };
      if (ev === EVENTOS.combate_ganado) { s.c++; a.c++; }
      if (ev === EVENTOS.gimnasio_superado) { s.g++; a.g++; }
    });
    shD.getRange(2, 6, desVals.length, 1).setValues(desVals.map(r => [numSes[r[4]] || '']));
  }
  if (sesVals.length) {
    shS.getRange(2, 14, sesVals.length, 3).setValues(sesVals.map(r => [numSes[r[0]] || '', (ses[r[0]] || {}).c || 0, (ses[r[0]] || {}).g || 0]));
  }

  // Intentos en Respuestas (orden cronológico)
  const idx = raw.map((r, i) => i).filter(i => raw[i][1] instanceof Date).sort((x, y) => raw[x][1] - raw[y][1]);
  const visitas = {}, ejercicios = {};
  const out = raw.map(() => ['', '', '', '', '']);
  idx.forEach(i => {
    const r = raw[i];
    const kd = [r[2], r[4], r[5], r[6]].join('|');
    const tok = r[15] + '#' + r[22];
    const v = visitas[kd] = visitas[kd] || {};
    if (!(tok in v)) v[tok] = Object.keys(v).length + 1;
    const intento = v[tok];
    const ke = r[19] !== '' && r[20] !== '' ? [r[2], r[8], r[19], r[20], r[10]].join('|') : r[2] + '|' + r[9];
    ejercicios[ke] = (ejercicios[ke] || 0) + 1;
    out[i] = [numSes[r[15]] || '', intento, intento > 1 ? 'Reintento' : 'Primer intento', ejercicios[ke]];
  });
  // columnas X (N° sesión), Y (intento), Z (primer/reintento), AA (intento del ejercicio)
  shR.getRange(2, 24, out.length, 4).setValues(out.map(o => [o[0], o[1], o[2], o[3]]));

  // Alumnos U:V
  const la = shA.getLastRow();
  if (la > 1) {
    const ids = shA.getRange(2, 1, la - 1, 1).getValues();
    shA.getRange(2, 21, ids.length, 2).setValues(ids.map(([id]) => id && alu[id] ? [alu[id].g, alu[id].c] : (id ? [0, 0] : ['', ''])));
  }
}

function activarActualizacionAutomatica() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'actualizarResumen')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('actualizarResumen').timeBased().everyMinutes(10).create();
  SpreadsheetApp.getUi().alert('Actualización automática activada (cada 10 minutos).');
}
