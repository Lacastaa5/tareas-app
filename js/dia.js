// El día entero por horas, en el panel a pantalla completa. Los bloques de estudio se alargan o acortan
// arrastrando su borde de abajo; al soltar se recalcula el resto del plan y se enseña antes de aplicarlo.
// El plan solo dice mañana o tarde: las horas de reloj de los bloques son orientativas y no se guardan.

import * as tareas from './tareas.js';
import * as estudio from './estudio.js';
import { mezclar } from './calendario.js';
import { crearFila, atenderTareas } from './inicio.js';
import { nodosPropuesta, nodosMarcar, textoHoras, FRANJAS, TIPOS } from './plan.js';
import { ordenarBloques, antesDelExamen, diaExamen, redondear, MINIMO } from './reajuste.js';
import { mostrarDialogo } from './dialogo.js';
import { crear, boton, textoDiaLargo, mayuscula } from './formato.js';

const dialogo = document.getElementById('dialogo');
const INICIO = { M: 8, T: 16, N: 20 };
const PRIMERA_HORA = 8;
const MAX_BLOQUE = 12;

let dia = null; // el que se está viendo; null = cerrado
let borrador = null; // { bloques, fijos: Set, diasFijos: Set } con lo que se está cambiando sin aplicar
let abierto = null; // id del bloque con las opciones abiertas, 'nuevo' o null
let alCambiar = () => {};
let turno = 0;

const aHoras = (texto) => { const [h, m] = texto.split(':').map(Number); return h + m / 60; };
const aReloj = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

// --- Colocación en el reloj ---

// Eventos con hora: exámenes del plan, Google Calendar y lo apuntado en la app (una hora si no tiene fin).
function eventosDelDia(cosas) {
  const examenes = estudio.hay() ? estudio.plan().asignaturas.filter((a) => diaExamen(a) === dia) : [];
  const horasExamen = new Set(examenes.map((a) => a.examen_inicio.slice(11)));
  return [
    ...examenes.map((a) => ({
      titulo: `Examen: ${a.nombre}`, detalle: a.aula || '', clase: 'examen',
      desde: aHoras(a.examen_inicio.slice(11)), hasta: aHoras(a.examen_fin.slice(11)),
    })),
    ...cosas
      .filter((t) => t.hora && t.fecha === dia && !(t.origen === 'google' && horasExamen.has(t.hora)))
      .map((t) => {
        const desde = aHoras(t.hora);
        const fin = t.fin ? aHoras(t.fin) : 0;
        return { titulo: t.titulo, detalle: t.lugar || '', clase: t.hecha ? 'hecha' : 'evento', desde, hasta: fin > desde ? fin : Math.min(24, desde + 1) };
      }),
  ];
}

// Sitúa los bloques de estudio en su franja, uno tras otro y esquivando los eventos.
function situar(bloques, eventos) {
  let libre = 0;
  return ordenarBloques(bloques).map((b) => {
    const finExamen = Math.max(0, ...eventos.filter((e) => e.clase === 'examen').map((e) => e.hasta));
    const base = Math.max(libre, b.franja === 'N' && finExamen ? finExamen + 0.5 : INICIO[b.franja]);
    let desde = base;
    for (const e of [...eventos].sort((x, y) => x.desde - y.desde)) {
      if (desde < e.hasta && desde + b.horas > e.desde) desde = e.hasta;
    }
    // Una mañana que acabaría en la tarde, o algo que no cabe en el día, se queda en su sitio.
    if ((b.franja === 'M' && desde >= 14) || desde + b.horas > 24) desde = Math.min(base, 24 - b.horas);
    libre = desde + b.horas;
    return { bloque: b, desde, hasta: libre };
  });
}

// Reparte en columnas lo que coincide a la misma hora.
function repartir(lista) {
  let grupo = [];
  let fin = 0;
  const cerrar = () => { for (const x of grupo) x.columnas = Math.max(...grupo.map((y) => y.columna)) + 1; grupo = []; };
  for (const x of lista.sort((a, b) => a.desde - b.desde)) {
    if (x.desde >= fin) cerrar();
    x.columna = 0;
    while (grupo.some((y) => y.columna === x.columna && y.hasta > x.desde)) x.columna++;
    grupo.push(x);
    fin = Math.max(fin, x.hasta);
  }
  cerrar();
  return lista;
}

function crearTramo(x, clase) {
  const caja = crear('div', `tramo ${clase}`);
  // La CSP no deja usar atributos style; las variables se ponen desde aquí.
  for (const [nombre, valor] of Object.entries({ desde: x.desde, dura: x.hasta - x.desde, columna: x.columna, columnas: x.columnas })) {
    caja.style.setProperty(`--${nombre}`, valor);
  }
  return caja;
}

// --- Cambios en borrador ---

const propuesta = () => borrador
  && estudio.reajustar({ ...estudio.plan(), bloques: borrador.bloques }, borrador.fijos, borrador.diasFijos);

// Anota un cambio (bloque con sus campos nuevos; horas 0 = quitarlo) y vuelve a calcular.
function cambiar(bloque, campos) {
  borrador ??= { bloques: estudio.plan().bloques, fijos: new Set(), diasFijos: new Set() };
  const nuevo = { ...bloque, ...campos };
  borrador.bloques = [...borrador.bloques.filter((b) => b.id !== bloque.id), ...(nuevo.horas > 0 ? [nuevo] : [])];
  borrador.fijos.add(bloque.id);
  borrador.diasFijos.add(nuevo.fecha);
  if (bloque.fecha) borrador.diasFijos.add(bloque.fecha);
  abierto = null;
  pintar();
}

function hojaPropuesta(p) {
  const hoja = crear('div', 'hoja');
  const max = estudio.plan().max_horas_dia;
  const avisos = [...borrador.diasFijos]
    .map((d) => [d, p.bloques.filter((b) => b.fecha === d).reduce((t, b) => t + b.horas, 0)])
    .filter(([, horas]) => horas > max)
    .map(([d, horas]) => crear('p', 'aviso', `${mayuscula(textoDiaLargo(d))} quedaría con ${textoHoras(horas)} (máximo ${textoHoras(max)}).`));
  const total = (lista) => lista.reduce((t, b) => t + b.horas, 0);
  const diferencia = total(p.bloques) - total(estudio.plan().bloques);
  const nota = diferencia === 0 ? 'El total de horas de estudio no cambia.'
    : `El plan queda con ${textoHoras(Math.abs(diferencia))} ${diferencia > 0 ? 'más' : 'menos'} en total.`;
  const acciones = crear('div', 'acciones');
  const si = boton('boton principal', 'Aplicar');
  si.disabled = !p.cambios.length;
  si.addEventListener('click', aplicarBorrador);
  const no = boton('boton', 'Descartar');
  no.addEventListener('click', () => { borrador = null; pintar(); });
  acciones.append(si, no);
  const lista = crear('div', 'hoja-cuerpo');
  lista.append(...avisos, ...nodosPropuesta(p), crear('p', 'nota', nota));
  hoja.append(crear('h3', '', 'Así quedaría el plan'), lista, acciones);
  return hoja;
}

async function aplicarBorrador() {
  const p = propuesta();
  borrador = null;
  if (p) await estudio.aplicar({ bloques: p.bloques });
  await alCambiar();
}

// Opciones de un bloque: marcarlo, moverlo, cambiarle horas o asignatura y borrarlo. También sirve para uno nuevo.
function hojaBloque(b) {
  const hoja = crear('div', 'hoja');
  const nuevo = !b.id;
  const cuerpo = crear('div', 'hoja-cuerpo');
  const hoy = tareas.hoyISO();
  if (!nuevo && b.fecha <= hoy) cuerpo.append(...nodosMarcar(b));
  if (nuevo || !estudio.apunteDe(b)) {
    const form = crear('form', 'formulario');
    const campo = (texto, control) => { const l = crear('label', 'campo', texto); l.append(control); form.append(l); return control; };
    const lista = (opciones, valor) => {
      const s = crear('select');
      s.append(...opciones.map(([v, t]) => new Option(t, v)));
      s.value = valor;
      return s;
    };
    const asignatura = campo('Asignatura', lista(estudio.plan().asignaturas.map((a) => [a.id, a.nombre]), b.asignatura));
    const horas = campo('Horas', Object.assign(crear('input'), { type: 'number', min: MINIMO, max: MAX_BLOQUE, step: 0.5, required: true, value: b.horas }));
    const fecha = campo('Día', Object.assign(crear('input'), { type: 'date', min: hoy, required: true, value: b.fecha < hoy ? hoy : b.fecha }));
    const franja = campo('Franja', lista(Object.entries(FRANJAS).map(([v, t]) => [v, mayuscula(t)]), b.franja));
    const error = crear('p', 'aviso');
    error.setAttribute('role', 'alert');
    const guardar = crear('button', 'boton principal', nuevo ? 'Añadir' : 'Cambiar');
    form.append(error, guardar);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!antesDelExamen(estudio.asignatura(asignatura.value), fecha.value, franja.value)) {
        error.textContent = 'Ese momento es después del examen de esa asignatura.';
        return;
      }
      cambiar(nuevo ? { ...b, id: crypto.randomUUID() } : b,
        { asignatura: asignatura.value, horas: redondear(Number(horas.value)), fecha: fecha.value, franja: franja.value });
    });
    if (!nuevo) {
      const borrar = boton('boton', 'Quitar bloque');
      borrar.addEventListener('click', () => cambiar(b, { horas: 0 }));
      form.append(borrar);
    }
    cuerpo.append(form);
  }
  const arriba = crear('div', 'fila-titulo');
  const cerrar = boton('boton-icono', '✕', 'Cerrar opciones');
  cerrar.addEventListener('click', () => { abierto = null; pintar(); });
  arriba.append(crear('h3', '', nuevo ? 'Añadir estudio' : estudio.asignatura(b.asignatura).nombre), cerrar);
  hoja.append(arriba, cuerpo);
  return hoja;
}

// --- Bloque de estudio en el reloj ---

function crearBloque(x, altoHora) {
  const b = x.bloque;
  const marca = estudio.apunteDe(b);
  const caja = crearTramo(x, `materia ${estudio.color(b.asignatura)}${marca ? ' marcado' : ''}`);
  const cuerpo = boton('tramo-boton', '');
  const horas = crear('span', 'tramo-horas', textoHoras(b.horas));
  const signo = marca ? { hecho: '✓ ', parte: '½ ', no: '✕ ' }[marca.estado] : '';
  const detalle = crear('span', 'tramo-detalle', [TIPOS[b.tipo] || b.tipo, b.nota].filter(Boolean).join(' · '));
  cuerpo.append(crear('span', 'titulo', signo + estudio.asignatura(b.asignatura).nombre), horas, detalle);
  cuerpo.addEventListener('click', () => { if (!borrador) { abierto = b.id; pintar(); } });
  caja.append(cuerpo);
  if (marca || b.fecha < tareas.hoyISO()) return caja;

  const tirador = boton('tirador', '', `Horas de ${estudio.asignatura(b.asignatura).nombre}`);
  tirador.setAttribute('role', 'slider');
  tirador.setAttribute('aria-valuemin', '0');
  tirador.setAttribute('aria-valuemax', String(MAX_BLOQUE));
  const max = Math.min(MAX_BLOQUE, 24 - x.desde);
  let valor = b.horas;
  const poner = (h) => {
    valor = h < 0.75 ? 0 : Math.min(max, Math.max(MINIMO, redondear(h)));
    caja.style.setProperty('--dura', Math.max(0.5, valor));
    horas.textContent = valor ? textoHoras(valor) : 'Quitar';
    tirador.setAttribute('aria-valuenow', String(valor));
    tirador.setAttribute('aria-valuetext', horas.textContent);
  };
  poner(b.horas);
  const soltar = () => { if (valor !== b.horas) cambiar(b, { horas: valor }); };

  tirador.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    tirador.setPointerCapture(e.pointerId);
    const alto = altoHora();
    const y0 = e.clientY + dialogo.scrollTop;
    caja.classList.add('arrastrando');
    const mover = (ev) => poner(b.horas + (ev.clientY + dialogo.scrollTop - y0) / alto);
    const fin = (ev) => {
      tirador.removeEventListener('pointermove', mover);
      tirador.removeEventListener('pointerup', fin);
      tirador.removeEventListener('pointercancel', fin);
      caja.classList.remove('arrastrando');
      if (ev.type === 'pointercancel') poner(b.horas);
      else soltar();
    };
    tirador.addEventListener('pointermove', mover);
    tirador.addEventListener('pointerup', fin);
    tirador.addEventListener('pointercancel', fin);
  });
  tirador.addEventListener('keydown', (e) => {
    const paso = { ArrowDown: 0.5, ArrowRight: 0.5, ArrowUp: -0.5, ArrowLeft: -0.5 }[e.key];
    if (!paso) return;
    e.preventDefault();
    // Por debajo del mínimo se quita el bloque.
    poner(valor + paso < MINIMO && paso < 0 ? 0 : valor + paso);
    soltar();
  });
  caja.append(tirador);
  return caja;
}

// --- Pintar ---

function crearCronograma(cosas, bloques) {
  const cronograma = crear('div', 'cronograma');
  const altoHora = () => cronograma.offsetHeight / 24;
  for (let h = 0; h < 24; h++) {
    const linea = crear('div', 'hora-linea', aReloj(h));
    linea.style.setProperty('--desde', h);
    cronograma.append(linea);
  }
  const eventos = eventosDelDia(cosas);
  const situados = situar(bloques, eventos);
  const descanso = estudio.hay() && estudio.plan().descansos.find((d) => d.fecha === dia);
  if (descanso) {
    for (const f of descanso.franjas) {
      if (bloques.some((b) => b.franja === f)) continue;
      const desde = INICIO[f];
      const caja = crearTramo({ desde, hasta: desde + 4, columna: 0, columnas: 1 }, 'descanso');
      caja.append(crear('span', 'titulo', 'Descanso'), crear('span', 'tramo-detalle', descanso.motivo || ''));
      cronograma.append(caja);
    }
  }
  for (const x of repartir([...eventos, ...situados])) {
    if (x.bloque) {
      cronograma.append(crearBloque(x, altoHora));
    } else {
      const caja = crearTramo(x, x.clase);
      caja.append(crear('span', 'titulo', x.titulo),
        crear('span', 'tramo-detalle', [`${aReloj(x.desde)}–${aReloj(x.hasta)}`, x.detalle].filter(Boolean).join(' · ')));
      cronograma.append(caja);
    }
  }
  if (dia === tareas.hoyISO()) {
    const linea = crear('div', 'ahora');
    linea.style.setProperty('--desde', aHoras(new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' })));
    cronograma.append(linea);
  }
  return cronograma;
}

async function pintar(alInicio = false) {
  const mio = ++turno;
  const cosas = mezclar(dia, await tareas.delDia(dia));
  if (mio !== turno || !dia) return;
  const hoy = tareas.hoyISO();
  const p = propuesta();
  const bloques = estudio.hay() ? (p?.bloques || estudio.plan().bloques).filter((b) => b.fecha === dia) : [];
  const horas = bloques.reduce((t, b) => t + b.horas, 0);

  const arriba = crear('div', 'fila-titulo fija');
  const antes = boton('flecha', '‹', 'Día anterior');
  const despues = boton('flecha', '›', 'Día siguiente');
  antes.addEventListener('click', () => ir(-1));
  despues.addEventListener('click', () => ir(1));
  const cerrar = boton('boton-icono', '✕', 'Cerrar');
  cerrar.addEventListener('click', () => dialogo.close());
  arriba.append(antes, crear('h2', '', mayuscula(textoDiaLargo(dia))), despues, cerrar);
  const nodos = [arriba];
  if (horas) nodos.push(crear('p', 'nota', `${textoHoras(horas)} de estudio. Arrastra el borde de abajo de un bloque para cambiar sus horas; tócalo para más opciones. El reloj es orientativo.`));

  // Arriba, lo que no tiene hora (o viene de otro día); lo demás está en el reloj.
  const sinHora = cosas.filter((t) => !t.hora || t.fecha !== dia);
  if (sinHora.length) {
    const ul = crear('ul', 'lista');
    ul.append(...sinHora.map((t) => crearFila(t, hoy)));
    nodos.push(ul);
  }
  if (estudio.hay() && dia >= hoy && !borrador) {
    const nuevo = boton('boton suave', '＋ Añadir estudio');
    nuevo.addEventListener('click', () => { abierto = 'nuevo'; pintar(); });
    nodos.push(nuevo);
  }
  const cronograma = crearCronograma(cosas, bloques);
  nodos.push(cronograma);
  if (p) nodos.push(hojaPropuesta(p));
  else if (abierto === 'nuevo') {
    const libre = estudio.plan().asignaturas.find((a) => antesDelExamen(a, dia, 'M')) || estudio.plan().asignaturas[0];
    nodos.push(hojaBloque({ asignatura: libre.id, horas: 2, fecha: dia, franja: 'M', tipo: 'estudio' }));
  } else if (abierto) {
    const b = bloques.find((x) => x.id === abierto);
    if (b) nodos.push(hojaBloque(b));
  }

  // Lo de encima del reloj puede cambiar de alto: se guarda la posición respecto al reloj.
  const alto = () => dialogo.querySelector('.cronograma')?.offsetTop ?? 0;
  const posicion = dialogo.scrollTop - alto();
  mostrarDialogo(nodos);
  if (alInicio) cronograma.querySelectorAll('.hora-linea')[PRIMERA_HORA].scrollIntoView();
  else dialogo.scrollTop = posicion + alto();
}

function ir(n) {
  dia = tareas.sumarDias(dia, n);
  abierto = null;
  pintar();
}

export function abrirDia(fecha) {
  dia = fecha;
  borrador = null;
  abierto = null;
  return pintar(true);
}

// Si el día está abierto, lo vuelve a pintar (tras marcar algo o recibir datos nuevos).
export const repintarDia = () => (dia ? pintar() : undefined);

export function iniciarDia(repintar) {
  alCambiar = repintar;
  atenderTareas(document.getElementById('dialogo-cuerpo'), repintar);
  dialogo.addEventListener('close', async () => {
    if (!dia || dialogo.open) return; // el panel era de otra cosa, o ya se ha vuelto a abrir
    dia = null;
    abierto = null;
    if (!borrador) return;
    const cambios = propuesta().cambios.length;
    if (cambios && confirm('¿Aplicar los cambios del plan antes de salir?')) await aplicarBorrador();
    borrador = null;
  });
}
