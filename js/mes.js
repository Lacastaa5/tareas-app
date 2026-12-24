// Vista Calendario: el mes entero, con lo de cada día en su casilla, y debajo lo del día elegido.
// Tocar un día abre su cronograma (dia.js). Añadir usa el día elegido.

import * as tareas from './tareas.js';
import { mezclar } from './calendario.js';
import { crearFila, atenderTareas } from './inicio.js';
import { crear, boton, textoDiaLargo, mayuscula } from './formato.js';
import * as estudio from './estudio.js';
import { diaExamen, ordenarBloques } from './reajuste.js';
import { ficha, textoHoras } from './plan.js';
import { abrirDia } from './dia.js';

const $ = (id) => document.getElementById(id);

// null = hoy (así, si la app sigue abierta al día siguiente, avanza sola).
let elegido = null;
let turno = 0; // solo pinta la última llamada, aunque haya varias a la vez

export const diaElegido = () => elegido || tareas.hoyISO();

const MAX_FICHAS = 3;

// Semanas completas (de lunes a domingo) que cubren el mes de "dia".
function diasDelMes(dia) {
  const [a, m] = dia.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  const lista = [];
  for (let d = tareas.semanaDe(`${dia.slice(0, 7)}-01`)[0]; d <= ultimo; d = tareas.sumarDias(d, 7)) lista.push(...tareas.semanaDe(d));
  return lista;
}

// Fichas de color de un día: exámenes, estudio y después eventos y tareas.
function fichasDe(dia, cosas) {
  const plan = estudio.plan();
  const examenes = plan ? plan.asignaturas.filter((a) => diaExamen(a) === dia) : [];
  const horas = new Set(examenes.map((a) => a.examen_inicio.slice(11)));
  const bloques = plan ? ordenarBloques(plan.bloques.filter((b) => b.fecha === dia)) : [];
  return [
    ...examenes.map((a) => [a.corto, 'examen', `examen de ${a.nombre}`]),
    ...bloques.map((b) => {
      const a = estudio.asignatura(b.asignatura);
      return [a.corto, `${estudio.color(a.id)}${estudio.apunteDe(b) ? ' marcado' : ''}`, `${a.nombre} ${textoHoras(b.horas)}`];
    }),
    // El examen que ya sale por el plan no se repite aunque también esté en Google Calendar.
    ...cosas.filter((t) => !(t.origen === 'google' && horas.has(t.hora)))
      .map((t) => [t.titulo, t.hecha ? 'marcado' : 'evento', t.titulo]),
  ];
}

function crearDia(dia, cosas, hoy, activo) {
  const fichas = fichasDe(dia, cosas);
  const b = boton('dia-mes', '', [textoDiaLargo(dia), ...fichas.map((f) => f[2])].join(', '));
  b.dataset.dia = dia;
  if (dia === hoy) b.classList.add('es-hoy');
  if (dia.slice(0, 7) !== activo.slice(0, 7)) b.classList.add('otro-mes');
  if (dia === activo) b.setAttribute('aria-pressed', 'true');
  const ver = fichas.length > MAX_FICHAS + 1 ? fichas.slice(0, MAX_FICHAS) : fichas;
  b.append(crear('span', 'numero', String(Number(dia.slice(8)))), ...ver.map(([texto, clase]) => ficha(texto, clase)));
  if (ver.length < fichas.length) b.append(crear('span', 'cuantas', `+${fichas.length - ver.length}`));
  return b;
}

export async function pintarMes() {
  const mio = ++turno;
  const hoy = tareas.hoyISO();
  const activo = diaElegido();
  const mes = diasDelMes(activo);
  const locales = await Promise.all(mes.map(tareas.delDia));
  if (mio !== turno) return;
  const dias = mes.map((d, i) => mezclar(d, locales[i]));
  const delDia = dias[mes.indexOf(activo)];

  const titulo = new Date(`${activo}T12:00:00`)
    .toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
  $('titulo-mes').textContent = mayuscula(titulo);
  $('dias-mes').replaceChildren(
    ...['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((l) => crear('span', 'letra', l)),
    ...mes.map((d, i) => crearDia(d, dias[i], hoy, activo)),
  );
  $('mes-hoy').hidden = activo === hoy;
  $('titulo-dia-mes').textContent = activo === hoy ? 'Hoy' : mayuscula(textoDiaLargo(activo));
  $('lista-dia-mes').replaceChildren(...delDia.map((t) => crearFila(t, hoy)));
  $('vacio-dia-mes').hidden = delDia.length > 0;
}

function elegir(dia) {
  elegido = dia === tareas.hoyISO() ? null : dia;
  $('fecha-tarea').value = dia;
  pintarMes();
}

// Primer día del mes que está n meses antes o después (o hoy, si es el mes actual).
function otroMes(n) {
  const [a, m] = diaElegido().split('-').map(Number);
  const primero = new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10);
  const hoy = tareas.hoyISO();
  elegir(primero.slice(0, 7) === hoy.slice(0, 7) ? hoy : primero);
}

// alCambiar: se llama tras marcar o borrar algo (para repintar Inicio y el mes).
export function iniciarMes(alCambiar) {
  $('dias-mes').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-dia]');
    if (!b) return;
    elegir(b.dataset.dia);
    abrirDia(b.dataset.dia);
  });
  $('mes-antes').addEventListener('click', () => otroMes(-1));
  $('mes-despues').addEventListener('click', () => otroMes(1));
  $('mes-hoy').addEventListener('click', () => elegir(tareas.hoyISO()));
  atenderTareas($('vista-calendario'), alCambiar);
  pintarMes();
}
