// Vista Calendario: el mes entero y, debajo, lo del día elegido. Añadir usa ese día.

import * as tareas from './tareas.js';
import { mezclar } from './calendario.js';
import { crearFila, atenderTareas } from './inicio.js';
import { crear, boton, textoDiaLargo, mayuscula } from './formato.js';

const $ = (id) => document.getElementById(id);

// null = hoy (así, si la app sigue abierta al día siguiente, avanza sola).
let elegido = null;
let turno = 0; // solo pinta la última llamada, aunque haya varias a la vez

export const diaElegido = () => elegido || tareas.hoyISO();

function diasDelMes(dia) {
  const [a, m] = dia.split('-').map(Number);
  const cuantos = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return Array.from({ length: cuantos }, (_, i) => `${dia.slice(0, 7)}-${String(i + 1).padStart(2, '0')}`);
}

function crearDia(dia, cuantas, hoy, activo) {
  const b = boton('dia-semana', '', `${textoDiaLargo(dia)}: ${cuantas} ${cuantas === 1 ? 'cosa' : 'cosas'}`);
  b.dataset.dia = dia;
  if (dia === hoy) b.classList.add('es-hoy');
  if (dia === activo) b.setAttribute('aria-pressed', 'true');
  b.append(
    crear('span', 'numero', String(Number(dia.slice(8)))),
    crear('span', 'cuantas', cuantas ? String(cuantas) : ''),
  );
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
  // Huecos hasta el día de la semana en que empieza el mes (lunes = 0).
  const huecos = tareas.semanaDe(mes[0]).indexOf(mes[0]);
  $('dias-mes').replaceChildren(
    ...['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((l) => crear('span', 'letra', l)),
    ...Array.from({ length: huecos }, () => crear('span')),
    ...mes.map((d, i) => crearDia(d, dias[i].filter((t) => !t.hecha).length, hoy, activo)),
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
    if (b) elegir(b.dataset.dia);
  });
  $('mes-antes').addEventListener('click', () => otroMes(-1));
  $('mes-despues').addEventListener('click', () => otroMes(1));
  $('mes-hoy').addEventListener('click', () => elegir(tareas.hoyISO()));
  atenderTareas($('vista-calendario'), alCambiar);
  pintarMes();
}
