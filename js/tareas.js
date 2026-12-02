// Lógica de tareas. Una tarea: { id, titulo, tipo, fecha, hora, etiqueta, hecha, hechaEl, creada, origen }.
// tipo: 'tarea' (con casilla) | 'evento' (sin casilla, siempre con día). Las antiguas no tienen tipo: son tareas.
// fecha: 'AAAA-MM-DD' o null (tarea sin día). hora: 'HH:MM' o null. etiqueta: texto o null.
// origen: 'yo' (creada en la app) | 'chat' | 'correo' (llegan del buzón de Claude).

import * as db from './db.js';

const HORA = /^\d{2}:\d{2}$/;

// Fecha de hoy en Madrid como 'AAAA-MM-DD' (formato sueco = ISO).
export function hoyISO() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
}

export const esEvento = (t) => t.tipo === 'evento';

export async function anadir({ titulo, tipo = 'tarea', fecha = null, hora = null, etiqueta = null }) {
  const limpio = String(titulo ?? '').trim().slice(0, 200);
  const evento = tipo === 'evento';
  const dia = FECHA.test(fecha) ? fecha : null;
  if (!limpio || (evento && !dia)) return null;
  const tarea = {
    id: crypto.randomUUID(),
    titulo: limpio,
    tipo: evento ? 'evento' : 'tarea',
    fecha: dia,
    hora: HORA.test(hora) ? hora : null,
    etiqueta: String(etiqueta ?? '').trim().slice(0, 30) || null,
    hecha: false,
    hechaEl: null,
    creada: new Date().toISOString(),
    origen: 'yo',
  };
  await db.guardar('tareas', tarea);
  return tarea;
}

// Etiquetas ya usadas en alguna tarea (para ofrecer también las propias).
export async function etiquetasUsadas() {
  const usadas = (await db.todos('tareas')).map((t) => t.etiqueta).filter(Boolean);
  return [...new Set(usadas)].sort((a, b) => a.localeCompare(b, 'es'));
}

export async function alternar(id) {
  const tarea = await db.obtener('tareas', id);
  if (!tarea) return;
  tarea.hecha = !tarea.hecha;
  tarea.hechaEl = tarea.hecha ? hoyISO() : null;
  await db.guardar('tareas', tarea);
}

export const eliminar = (id) => db.borrar('tareas', id);

// --- Buzón de Claude (datos/tareas-claude.json) ---
// Se recuerdan en "ajustes" los id ya vistos: una tarea importada y luego borrada en el móvil no vuelve.
// La tarea local usa id "buzon-<id>", así dos importaciones a la vez no pueden duplicarla.

const CLAVE_VISTOS = 'buzon-vistos';
const ID_BUZON = /^\d{4}-\d{2}-\d{2}-[a-z]+-\d+$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const DIAS_RECORDAR = 90; // el buzón limpia a los 30 días; se recuerda de sobra

// Copia las tareas con id nuevo. Devuelve cuántas se han añadido.
export async function importarBuzon(datos) {
  const lista = Array.isArray(datos?.tareas) ? datos.tareas : [];
  const limite = new Date(Date.now() - DIAS_RECORDAR * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const vistos = new Set((await db.obtener('ajustes', CLAVE_VISTOS))?.valor || []);
  let nuevas = 0;

  for (const b of lista) {
    const id = typeof b?.id === 'string' ? b.id : '';
    const titulo = typeof b?.titulo === 'string' ? b.titulo.trim().slice(0, 200) : '';
    // id mal formado, sin título, ya visto o tan viejo que ya se habría olvidado: no se importa.
    if (!ID_BUZON.test(id) || !titulo || vistos.has(id) || id.slice(0, 10) < limite) continue;
    const idLocal = `buzon-${id}`;
    if (!(await db.obtener('tareas', idLocal))) {
      await db.guardar('tareas', {
        id: idLocal,
        titulo,
        fecha: FECHA.test(b.fecha) ? b.fecha : hoyISO(),
        hecha: false,
        hechaEl: null,
        creada: new Date().toISOString(),
        origen: b.origen === 'correo' ? 'correo' : 'chat',
      });
      nuevas++;
    }
    vistos.add(id);
  }

  const recientes = [...vistos].filter((id) => id.slice(0, 10) >= limite);
  await db.guardar('ajustes', { clave: CLAVE_VISTOS, valor: recientes });
  return nuevas;
}

// Orden: pendientes primero, luego por día (sin día al final), hora y creación.
const ordenar = (lista) => lista.sort((a, b) =>
  Number(a.hecha) - Number(b.hecha)
  || (a.fecha || '9999').localeCompare(b.fecha || '9999')
  || (a.hora || '99:99').localeCompare(b.hora || '99:99')
  || a.creada.localeCompare(b.creada));

// Lo de un día. Hoy incluye además las tareas atrasadas sin hacer y las terminadas hoy.
// Las tareas sin día no salen aquí mientras están pendientes: están en la pizarra.
function esDelDia(t, dia, hoy) {
  if (esEvento(t) || dia !== hoy) return t.fecha === dia;
  return t.fecha === dia || (!t.hecha && !!t.fecha && t.fecha < dia) || t.hechaEl === dia;
}

export async function delDia(dia) {
  const hoy = hoyISO();
  return ordenar((await db.todos('tareas')).filter((t) => esDelDia(t, dia, hoy)));
}

// Todas las tareas sin hacer (los eventos no se marcan, así que no entran).
export async function pendientes() {
  return ordenar((await db.todos('tareas')).filter((t) => !esEvento(t) && !t.hecha));
}

// { dia: cuántos eventos y tareas sin hacer tiene } para la barra de la semana.
export async function cuentaPorDia(dias) {
  const hoy = hoyISO();
  const sinHacer = (await db.todos('tareas')).filter((t) => !t.hecha);
  return Object.fromEntries(dias.map((d) => [d, sinHacer.filter((t) => esDelDia(t, d, hoy)).length]));
}

// Cuentas con 'AAAA-MM-DD' a mediodía UTC, para que no afecten los cambios de hora.
export function sumarDias(dia, n) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Los siete días (de lunes a domingo) de la semana que contiene "dia".
export function semanaDe(dia) {
  const lunes = sumarDias(dia, -((new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7));
  return [0, 1, 2, 3, 4, 5, 6].map((n) => sumarDias(lunes, n));
}
