// Vista Inicio: correos importantes, barra de la semana y pizarra de pendientes.

import * as tareas from './tareas.js';
import { mezclar } from './calendario.js';
import { crear, boton, esFecha, textoDia, textoDiaLargo, mayuscula } from './formato.js';

const $ = (id) => document.getElementById(id);
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// null = hoy (así, si la app sigue abierta al día siguiente, avanza sola).
let elegido = null;
let turno = 0; // solo pinta la última llamada, aunque haya varias a la vez

function casilla(t) {
  const c = crear('input');
  c.type = 'checkbox';
  c.className = 'casilla';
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

// Fila de la lista del día. Tarea: casilla. Evento: un punto en su lugar. Hora y etiquetas, debajo.
// Los eventos de Google Calendar son de solo lectura: sin id ni botón de borrar.
export function crearFila(t, hoy) {
  const li = crear('li', t.hecha ? 'tarjeta fila hecha' : 'tarjeta fila');
  const google = t.origen === 'google';
  const evento = tareas.esEvento(t);
  const pie = crear('div', 'tarjeta-pie');
  if (t.hora) pie.append(crear('span', 'etiqueta hora', t.fin ? `${t.hora}–${t.fin}` : t.hora));
  if (google) {
    if (t.lugar) pie.append(crear('span', 'etiqueta propia', t.lugar));
    pie.append(crear('span', 'etiqueta', 'Google'));
  } else {
    if (evento) pie.append(crear('span', 'etiqueta', 'Evento'));
    pie.append(...etiquetas(t, hoy));
  }
  const cuerpo = crear('div', 'tarjeta-cuerpo');
  cuerpo.append(crear('span', 'titulo', t.titulo), pie);
  li.append(evento ? crear('span', 'punto') : casilla(t), cuerpo);
  if (!google) {
    li.dataset.id = t.id;
    li.append(boton('boton-icono borrar', '✕', 'Borrar'));
  }
  return li;
}

// Nota de la pizarra.
function crearNota(t, hoy) {
  const li = crear('li', atrasada(t, hoy) ? 'tarjeta apunte urgente' : 'tarjeta apunte');
  li.dataset.id = t.id;
  const arriba = crear('div', 'tarjeta-arriba');
  arriba.append(casilla(t), boton('boton-icono borrar', '✕', 'Borrar'));
  const cuando = t.fecha ? `${textoDia(t.fecha)}${t.hora ? ` · ${t.hora}` : ''}` : 'Sin día';
  const pie = crear('div', 'tarjeta-pie');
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
  const [pendientes, ...locales] = await Promise.all([tareas.pendientes(), ...semana.map(tareas.delDia)]);
  if (mio !== turno) return;
  // Cada día de la semana, con los eventos de Google Calendar añadidos.
  const dias = semana.map((d, i) => mezclar(d, locales[i]));
  const delDia = dias[semana.indexOf(activo)];

  $('dias-semana').replaceChildren(...semana.map((d, i) =>
    crearDia(d, i, dias[i].filter((t) => !t.hecha).length, hoy, activo)));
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
    const li = crear('li', 'tarjeta fila hueca');
    const b = boton('tarjeta-boton fila', '');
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

// Marcar y borrar dentro de "contenedor". alCambiar: se llama después, para repintar.
export function atenderTareas(contenedor, alCambiar) {
  contenedor.addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    if (e.target.matches('input[type="checkbox"]')) {
      // Primero la animación corta (si el móvil no pide reducir movimiento) y después se guarda.
      e.target.disabled = true;
      li.classList.add('marcando');
      await Promise.allSettled(li.getAnimations().map((anim) => anim.finished));
      await tareas.alternar(li.dataset.id);
      await alCambiar();
    } else if (e.target.closest('.borrar')) {
      const texto = li.querySelector('.titulo').textContent;
      if (confirm(`¿Borrar "${texto}"?`)) {
        await tareas.eliminar(li.dataset.id);
        await alCambiar();
      }
    }
  });
}

// irAlCorreo: se llama al tocar un correo importante. alCambiar: tras marcar o borrar algo.
export function iniciarInicio(irAlCorreo, alCambiar) {
  $('lista-importantes').addEventListener('click', (e) => {
    if (e.target.closest('.tarjeta-boton')) irAlCorreo();
  });
  $('dias-semana').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-dia]');
    if (b) elegir(b.dataset.dia);
  });
  $('semana-antes').addEventListener('click', () => elegir(tareas.sumarDias(elegido || tareas.hoyISO(), -7)));
  $('semana-despues').addEventListener('click', () => elegir(tareas.sumarDias(elegido || tareas.hoyISO(), 7)));
  $('volver-hoy').addEventListener('click', () => elegir(tareas.hoyISO()));

  // Marcar y borrar, tanto en la lista del día como en la pizarra.
  atenderTareas($('vista-inicio'), alCambiar);

  pintarInicio();
}
