// Lógica de tareas. Una tarea: { id, titulo, fecha 'AAAA-MM-DD', hecha, hechaEl, creada, origen }.
// origen: 'yo' (creada en la app) | 'chat' | 'correo' (llegan del buzón de Claude, paso 6).

import * as db from './db.js';

// Fecha de hoy en Madrid como 'AAAA-MM-DD' (formato sueco = ISO).
export function hoyISO() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
}

export async function anadir(titulo, fecha = hoyISO()) {
  const limpio = titulo.trim();
  if (!limpio) return null;
  const tarea = {
    id: crypto.randomUUID(),
    titulo: limpio,
    fecha,
    hecha: false,
    hechaEl: null,
    creada: new Date().toISOString(),
    origen: 'yo',
  };
  await db.guardar('tareas', tarea);
  return tarea;
}

export async function alternar(id) {
  const tarea = await db.obtener('tareas', id);
  if (!tarea) return;
  tarea.hecha = !tarea.hecha;
  tarea.hechaEl = tarea.hecha ? hoyISO() : null;
  await db.guardar('tareas', tarea);
}

export const eliminar = (id) => db.borrar('tareas', id);

// Tareas de hoy: las de fecha hoy, las atrasadas sin hacer y las terminadas hoy.
// Orden: pendientes primero, luego por fecha y por creación.
export async function deHoy() {
  const hoy = hoyISO();
  const lista = (await db.todos('tareas')).filter((t) =>
    t.fecha === hoy || (!t.hecha && t.fecha < hoy) || t.hechaEl === hoy);
  return lista.sort((a, b) =>
    Number(a.hecha) - Number(b.hecha) || a.fecha.localeCompare(b.fecha) || a.creada.localeCompare(b.creada));
}
