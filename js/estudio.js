// Plan de estudio: datos guardados en el móvil (IndexedDB, almacén "ajustes").
// Claves separadas: estudio-original (no se toca), estudio-plan (el actual), estudio-apuntes (horas reales),
// estudio-historial (para deshacer) y estudio-extra (propuesta rechazada y controles contestados).
// El plan llega una sola vez de datos/plan-estudio.json (tareas-datos); después nada de fuera lo sobrescribe.

import * as db from './db.js';
import * as calculo from './reajuste.js';
import { esFecha } from './formato.js';
import { hoyISO } from './tareas.js';

const PASOS_DESHACER = 20;
const estado = { original: null, plan: null, apuntes: [], historial: [], extra: { rechazada: '', controles: [] } };
const copiar = (x) => JSON.parse(JSON.stringify(x));
const escribir = (nombre) => db.guardar('ajustes', { clave: `estudio-${nombre}`, valor: copiar(estado[nombre]) });

export async function cargar() {
  await Promise.all(Object.keys(estado).map(async (nombre) => {
    const r = await db.obtener('ajustes', `estudio-${nombre}`);
    if (r) estado[nombre] = r.valor;
  }));
}

export const hay = () => !!estado.plan;
export const plan = () => estado.plan;
export const apuntes = () => estado.apuntes;
export const sePuedeDeshacer = () => estado.historial.length > 0;
export const asignatura = (id) => estado.plan.asignaturas.find((a) => a.id === id);
export const apunteDe = (bloque) => estado.apuntes.find((x) => x.bloque === bloque.id);
export const resumen = () => calculo.resumir(estado.plan, estado.apuntes, hoyISO());
// Número de color (1 a 7) de una asignatura, según su orden en el plan.
export const color = (id) => `asig-${(estado.plan.asignaturas.findIndex((a) => a.id === id) % 7) + 1}`;

const FECHA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const FRANJAS = ['M', 'T', 'N'];
const horasValidas = (h) => typeof h === 'number' && h > 0 && h <= 200;
const lista = (x) => (Array.isArray(x) ? x : []);

// Guarda el plan recibido si aún no hay ninguno. Devuelve true si lo ha guardado.
export async function importar(datos) {
  if (hay()) return false;
  const asignaturas = lista(datos?.asignaturas)
    .filter((a) => a?.id && a.nombre && horasValidas(a.objetivo_h) && FECHA_HORA.test(a.examen_inicio) && FECHA_HORA.test(a.examen_fin))
    .map((a) => ({ ...a, corto: a.corto || a.nombre, base_h: a.objetivo_h, llevo: 'previsto' }));
  const ids = new Set(asignaturas.map((a) => a.id));
  const bloques = lista(datos?.bloques)
    .filter((b) => esFecha(b?.fecha) && FRANJAS.includes(b.franja) && ids.has(b.asignatura) && horasValidas(b.horas))
    .map((b, i) => ({ ...b, id: `original-${i}` }));
  if (!asignaturas.length || !bloques.length) return false;
  estado.original = {
    max_horas_dia: horasValidas(datos.max_horas_dia) ? datos.max_horas_dia : 7,
    usar_descansos: false,
    asignaturas,
    bloques,
    descansos: lista(datos.descansos).filter((d) => esFecha(d?.fecha) && Array.isArray(d.franjas)),
    controles: lista(datos.controles).filter((c) => esFecha(c?.fecha) && ids.has(c.asignatura) && Array.isArray(c.pasar)),
  };
  estado.plan = copiar(estado.original);
  await escribir('original');
  await escribir('plan');
  // Pide al navegador que no borre estos datos si el móvil se queda sin espacio.
  navigator.storage?.persist?.();
  return true;
}

// --- Horas reales ---

// marca: 'hecho' | 'parte' | 'no' | null (quitar la marca).
export async function marcar(bloque, marca, horas = 0) {
  estado.apuntes = estado.apuntes.filter((x) => x.bloque !== bloque.id);
  if (marca) {
    const horasHechas = marca === 'hecho' ? bloque.horas : marca === 'parte' ? horas : 0;
    estado.apuntes.push({
      id: `b-${bloque.id}`,
      bloque: bloque.id,
      fecha: bloque.fecha,
      asignatura: bloque.asignatura,
      estado: marca,
      horas: horasHechas,
      // De un bloque con horas extra, primero se cumplen las del plan.
      sumada: Math.min(bloque.extra || 0, Math.max(0, horasHechas - (bloque.horas - (bloque.extra || 0)))),
    });
  }
  await escribir('apuntes');
}

// alTotal: las horas suben el objetivo y el plan no cambia; si no, cuentan como hechas del plan.
export async function apuntarExtra(idAsignatura, horas, fecha, alTotal) {
  estado.apuntes.push({ id: crypto.randomUUID(), asignatura: idAsignatura, horas, fecha, sumada: alTotal ? horas : 0 });
  await escribir('apuntes');
}

// Horas apuntadas de más que aún no están sumadas al total: [{ apunte, horas }]. Solo de asignaturas adelantadas.
function sobrantes() {
  const adelanto = new Map([...resumen()].map(([id, r]) => [id, Math.max(0, -r.desfase)]));
  return estado.apuntes.map((x) => {
    const bloque = estado.plan.bloques.find((b) => b.id === x.bloque);
    const demas = x.horas - (x.sumada || 0) - (x.bloque ? (bloque ? bloque.horas - (bloque.extra || 0) : x.horas) : 0);
    const horas = Math.min(Math.max(0, demas), adelanto.get(x.asignatura));
    adelanto.set(x.asignatura, adelanto.get(x.asignatura) - horas);
    return { apunte: x, horas };
  }).filter((s) => s.horas > 0);
}

export const haySobrantes = () => sobrantes().length > 0;

export async function sumarSobrantes() {
  for (const { apunte, horas } of sobrantes()) apunte.sumada = (apunte.sumada || 0) + horas;
  await escribir('apuntes');
}

export const esDescanso = (fecha, franja) => estado.plan.descansos
  .some((d) => d.fecha === fecha && (!franja || d.franjas.includes(franja)));

export async function borrarApunte(id) {
  estado.apuntes = estado.apuntes.filter((x) => x.id !== id);
  await escribir('apuntes');
}

// --- Cambios del plan (todos se pueden deshacer) ---

export async function aplicar(cambios) {
  estado.historial = [...estado.historial, estado.plan].slice(-PASOS_DESHACER);
  estado.plan = { ...estado.plan, ...copiar(cambios) };
  await escribir('historial');
  await escribir('plan');
}

export async function deshacer() {
  if (!sePuedeDeshacer()) return;
  estado.plan = estado.historial.pop();
  await escribir('historial');
  await escribir('plan');
  // Lo que se acaba de deshacer no se vuelve a proponer hasta que cambie algo.
  await rechazar();
}

export const volverAlOriginal = () => aplicar(estado.original);

export const cambiarAsignatura = (id, campos) => aplicar({
  asignaturas: estado.plan.asignaturas.map((a) => (a.id === id ? { ...a, ...campos } : a)),
});

// --- Propuestas ---

// Los bloques de un borrador con sus horas de más sumadas al total, o null si no añade ninguna.
export const sumarAlTotal = (bloques) => calculo.sumarAlTotal(estado.plan, bloques, estado.apuntes, hoyISO());

// Resultado de reajustar un plan (el actual o un borrador): añade "cambios" y el plan completo.
export function reajustar(borrador = estado.plan, fijos, diasFijos) {
  const r = calculo.proponer(borrador, estado.apuntes, hoyISO(), fijos, diasFijos);
  return { ...r, cambios: calculo.diferencias(estado.plan.bloques, r.bloques) };
}

const firma = (p) => JSON.stringify([
  p.cambios.map((c) => [c.fecha, c.franja, c.despues]), p.faltan,
]);

// Propuesta pendiente de contestar, o null si no hay nada que cambiar o ya se rechazó esa misma.
export function propuesta() {
  if (!hay()) return null;
  const p = reajustar();
  if (!p.cambios.length && !p.faltan.length) return null;
  return firma(p) === estado.extra.rechazada ? null : p;
}

export async function rechazar() {
  estado.extra.rechazada = firma(reajustar());
  await escribir('extra');
}

// --- Controles: preguntar cómo va una asignatura un día concreto, al acabar la tarde ---

const HORA_CONTROL = 19;

export function controlPendiente() {
  if (!hay()) return null;
  const hoy = hoyISO();
  const hora = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Madrid' }));
  return estado.plan.controles.find((c) => (hoy > c.fecha || (hoy === c.fecha && hora >= HORA_CONTROL))
    && hoy < calculo.diaExamen(asignatura(c.asignatura))
    && !estado.extra.controles.includes(c.fecha + c.asignatura)) || null;
}

export async function contestarControl(c) {
  estado.extra.controles.push(c.fecha + c.asignatura);
  await escribir('extra');
}

// Bloques que el control pasaría a su asignatura (los que sigan siendo de otra y no estén marcados ni pasados).
export function bloquesDelControl(c) {
  const hoy = hoyISO();
  return estado.plan.bloques.filter((b) => b.asignatura !== c.asignatura && b.fecha > hoy && !apunteDe(b)
    && ['estudio', 'teoria'].includes(b.tipo) && c.pasar.some((p) => p.fecha === b.fecha && p.franja === b.franja));
}
