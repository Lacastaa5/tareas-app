// Vista Inicio: correos importantes, barra de la semana y pizarra de pendientes.

import * as tareas from './tareas.js';
import { crear, boton, esFecha, textoDia, textoDiaLargo, mayuscula } from './formato.js';

const $ = (id) => document.getElementById(id);
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// null = hoy (así, si la app sigue abierta al día siguiente, avanza sola).
let elegido = null;
let turno = 0; // solo pinta la última llamada, aunque haya varias a la vez

function casilla(t) {
  const c = crear('input');
  c.type = 'checkbox';
  c.checked = t.hecha;
  c.setAttribute('aria-label', 'Hecha');
  return c;
}

const atrasada = (t, hoy) => !tareas.esEvento(t) && !t.hecha && t.fecha && t.fecha < hoy;

function etiquetas(t, hoy) {
  const lista = [];
  if (atrasada(t, hoy)) lista.push(crear('span', 'etiqueta atrasada', 'Atrasada'));
  if (t.etiqueta) lista.push(crear('span', 'etiqueta propia', t.etiqueta));
  if (t.origen !== 'yo') lista.push(crear('span', 'etiqueta', 'Claude'));
  return lista;
}

// Fila de la lista del día. Tarea: casilla. Evento: sin casilla, con su hora (o "Evento").
function crearFila(t, hoy) {
  const li = crear('li', t.hecha ? 'hecha' : '');
  li.dataset.id = t.id;
  if (tareas.esEvento(t)) {
    li.append(crear('span', 'hora', t.hora || 'Evento'));
  } else {
    li.append(casilla(t));
    if (t.hora) li.append(crear('span', 'hora', t.hora));
  }
  li.append(crear('span', 'titulo', t.titulo), ...etiquetas(t, hoy), boton('borrar', '✕', 'Borrar'));
  return li;
}

// Nota de la pizarra.
function crearNota(t, hoy) {
  const li = crear('li', atrasada(t, hoy) ? 'urgente' : '');
  li.dataset.id = t.id;
  const arriba = crear('div', 'nota-arriba');
  arriba.append(casilla(t), boton('borrar', '✕', 'Borrar'));
  const cuando = t.fecha ? `${textoDia(t.fecha)}${t.hora ? ` · ${t.hora}` : ''}` : 'Sin día';
  const pie = crear('div', 'nota-pie');
  pie.append(crear('span', 'cuando', cuando), ...etiquetas(t, hoy));
  li.append(arriba, crear('span', 'titulo', t.titulo), pie);
  return li;
}

function crearDia(dia, i, cuantas, hoy, activo) {
  const b = boton('dia-semana', '', `${textoDiaLargo(dia)}: ${cuantas} ${cuantas === 1 ? 'cosa' : 'cosas'}`);
  b.dataset.dia = dia;
  if (dia === hoy) b.classList.add('es-hoy');
  if (dia === activo) b.setAttribute('aria-pressed', 'true');
  b.append(
    crear('span', 'letra', LETRAS[i]),
    crear('span', 'numero', String(Number(dia.slice(8)))),
    crear('span', 'cuantas', cuantas ? String(cuantas) : ''),
  );
  return b;
}

export async function pintarInicio() {
  const mio = ++turno;
  const hoy = tareas.hoyISO();
  const activo = elegido || hoy;
  const semana = tareas.semanaDe(activo);
  const [delDia, pendientes, cuenta] = await Promise.all([
    tareas.delDia(activo), tareas.pendientes(), tareas.cuentaPorDia(semana),
  ]);
  if (mio !== turno) return;

  $('dias-semana').replaceChildren(...semana.map((d, i) => crearDia(d, i, cuenta[d], hoy, activo)));
  $('volver-hoy').hidden = activo === hoy;
  $('titulo-dia').textContent = activo === hoy ? 'Hoy' : mayuscula(textoDiaLargo(activo));
  $('lista-hoy').replaceChildren(...delDia.map((t) => crearFila(t, hoy)));
  $('vacio-hoy').hidden = delDia.length > 0;
  $('pizarra').replaceChildren(...pendientes.map((t) => crearNota(t, hoy)));
  $('vacio-pizarra').hidden = pendientes.length > 0;
}

// items: los de resumen-correo.json; null si no se han podido leer.
export function pintarImportantes(items) {
  const lista = items || [];
  $('lista-importantes').replaceChildren(...lista.map((item) => {
    const li = crear('li');
    const b = boton('importante', '');
    b.append(crear('span', 'titulo', String(item?.titulo ?? '')));
    if (esFecha(item?.fecha)) b.append(crear('span', 'cuando', textoDia(item.fecha)));
    li.append(b);
    return li;
  }));
  $('vacio-importantes').textContent = items ? 'Sin correos importantes.' : 'Sin datos.';
  $('vacio-importantes').hidden = lista.length > 0;
}

function elegir(dia) {
  elegido = dia === tareas.hoyISO() ? null : dia;
  pintarInicio();
}

// irAlCorreo: se llama al tocar un correo importante.
export function iniciarInicio(irAlCorreo) {
  $('lista-importantes').addEventListener('click', (e) => {
    if (e.target.closest('.importante')) irAlCorreo();
  });
  $('dias-semana').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-dia]');
    if (b) elegir(b.dataset.dia);
  });
  $('semana-antes').addEventListener('click', () => elegir(tareas.sumarDias(elegido || tareas.hoyISO(), -7)));
  $('semana-despues').addEventListener('click', () => elegir(tareas.sumarDias(elegido || tareas.hoyISO(), 7)));
  $('volver-hoy').addEventListener('click', () => elegir(tareas.hoyISO()));

  // Marcar y borrar, tanto en la lista del día como en la pizarra.
  $('vista-inicio').addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    if (e.target.matches('input[type="checkbox"]')) {
      await tareas.alternar(li.dataset.id);
      await pintarInicio();
    } else if (e.target.closest('.borrar')) {
      const texto = li.querySelector('.titulo').textContent;
      if (confirm(`¿Borrar "${texto}"?`)) {
        await tareas.eliminar(li.dataset.id);
        await pintarInicio();
      }
    }
  });

  pintarInicio();
}
