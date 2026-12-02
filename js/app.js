// Arranque de la app y navegación entre vistas.

import * as tareas from './tareas.js';
import * as github from './github.js';
import { iniciarAjustes } from './ajustes.js';

const lista = document.getElementById('lista-hoy');

function crearItem(t, hoy) {
  const li = document.createElement('li');
  li.dataset.id = t.id;
  if (t.hecha) li.classList.add('hecha');

  const casilla = document.createElement('input');
  casilla.type = 'checkbox';
  casilla.checked = t.hecha;
  casilla.setAttribute('aria-label', 'Hecha');

  const titulo = document.createElement('span');
  titulo.className = 'titulo';
  titulo.textContent = t.titulo;

  li.append(casilla, titulo);

  if (!t.hecha && t.fecha < hoy) {
    const e = document.createElement('span');
    e.className = 'etiqueta atrasada';
    e.textContent = 'Atrasada';
    li.append(e);
  }
  if (t.origen !== 'yo') {
    const e = document.createElement('span');
    e.className = 'etiqueta';
    e.textContent = 'Claude';
    li.append(e);
  }

  const borrar = document.createElement('button');
  borrar.type = 'button';
  borrar.className = 'borrar';
  borrar.textContent = '✕';
  borrar.setAttribute('aria-label', 'Borrar');
  li.append(borrar);
  return li;
}

async function pintarHoy() {
  const hoy = tareas.hoyISO();
  const items = await tareas.deHoy();
  lista.replaceChildren(...items.map((t) => crearItem(t, hoy)));
  document.getElementById('vacio-hoy').hidden = items.length > 0;
}

function iniciarTareas() {
  const form = document.getElementById('form-tarea');
  const titulo = document.getElementById('titulo-tarea');
  const fecha = document.getElementById('fecha-tarea');
  fecha.value = tareas.hoyISO();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texto = titulo.value;
    const dia = fecha.value || tareas.hoyISO();
    titulo.value = '';
    fecha.value = tareas.hoyISO();
    const nueva = await tareas.anadir(texto, dia);
    document.getElementById('aviso-anadida').textContent = nueva ? `Añadida para el ${textoDia(dia)}.` : '';
    await pintarHoy();
    titulo.focus();
  });

  lista.addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    if (e.target.matches('input[type="checkbox"]')) {
      await tareas.alternar(li.dataset.id);
      await pintarHoy();
    } else if (e.target.closest('.borrar')) {
      const texto = li.querySelector('.titulo').textContent;
      if (confirm(`¿Borrar "${texto}"?`)) {
        await tareas.eliminar(li.dataset.id);
        await pintarHoy();
      }
    }
  });

  pintarHoy();
}

// --- Resúmenes y buzón (datos privados de tareas-datos) ---

const madrid = { timeZone: 'Europe/Madrid' };
const textoDia = (f) => new Date(`${f}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', ...madrid });
const textoMomento = (iso) => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...madrid });

function crearResumen(item) {
  const li = document.createElement('li');
  const titulo = document.createElement('div');
  titulo.className = 'titulo';
  titulo.textContent = String(item?.titulo ?? '');
  if (item?.nueva === true) {
    const e = document.createElement('span');
    e.className = 'etiqueta nueva';
    e.textContent = 'Nueva';
    titulo.append(e);
  }
  li.append(titulo);
  if (item?.detalle) {
    const p = document.createElement('p');
    p.className = 'detalle';
    p.textContent = String(item.detalle);
    li.append(p);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(item?.fecha)) {
    const p = document.createElement('p');
    p.className = 'dia';
    p.textContent = textoDia(item.fecha);
    li.append(p);
  }
  return li;
}

// resultado: el de Promise.allSettled sobre github.leer().
function pintarResumen(nombre, resultado) {
  const lista = document.getElementById(`lista-${nombre}`);
  const nota = document.getElementById(`act-${nombre}`);
  if (resultado.status !== 'fulfilled') {
    lista.replaceChildren();
    nota.textContent = 'Sin datos.';
    return;
  }
  const { datos, copia } = resultado.value;
  let items = Array.isArray(datos?.items) ? datos.items : [];
  // Prácticas: se guarda el resultado para volver a pintar al cambiar el filtro.
  let filtradas = false;
  if (nombre === 'practicas') {
    ultimoPracticas = resultado;
    if (document.getElementById('solo-nuevas').checked) {
      items = items.filter((i) => i?.nueva === true);
      filtradas = true;
    }
  }
  lista.replaceChildren(...items.map(crearResumen));
  const partes = [];
  if (datos?.actualizado) partes.push(`Actualizado: ${textoMomento(datos.actualizado)}`);
  if (copia) partes.push(`copia del ${textoMomento(copia)}`);
  if (!items.length) partes.push(filtradas ? 'ninguna nueva' : 'nada pendiente');
  nota.textContent = partes.join(' · ');
}

let ultimoPracticas = null;
document.getElementById('solo-nuevas').addEventListener('change', () => {
  if (ultimoPracticas) pintarResumen('practicas', ultimoPracticas);
});

function textoEstado(resultados) {
  const fallo = resultados.find((r) => r.status === 'rejected');
  if (fallo) return fallo.reason.message;
  const conCopia = resultados.find((r) => r.value.copia);
  if (conCopia) return `No se ha podido leer de GitHub: ${conCopia.value.aviso} Se muestra la última copia.`;
  if (resultados.some((r) => r.value.ejemplo)) return 'Datos de ejemplo (en el PC y sin token).';
  return `Leído de GitHub a las ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', ...madrid })}.`;
}

let sincronizando = false;
let ultimaSync = 0;

async function sincronizar() {
  if (sincronizando) return;
  sincronizando = true;
  const boton = document.getElementById('actualizar');
  const estado = document.getElementById('estado-sync');
  boton.disabled = true;
  estado.textContent = 'Actualizando…';
  try {
    const resultados = await Promise.allSettled(['resumen-correo', 'practicas', 'tareas-claude'].map(github.leer));
    const [correo, practicas, buzon] = resultados;
    pintarResumen('correo', correo);
    pintarResumen('practicas', practicas);
    // Solo se importa del buzón recién leído (la copia ya se importó cuando se leyó).
    if (buzon.status === 'fulfilled' && !buzon.value.copia) {
      if (await tareas.importarBuzon(buzon.value.datos)) await pintarHoy();
    }
    estado.textContent = textoEstado(resultados);
    ultimaSync = Date.now();
  } catch (err) {
    console.error('Sincronizar:', err);
    estado.textContent = 'Error al actualizar.';
  } finally {
    sincronizando = false;
    boton.disabled = false;
  }
}

function iniciarSincronizacion() {
  document.getElementById('actualizar').addEventListener('click', sincronizar);
  // Al volver a la app (queda abierta en el móvil): fecha y tareas de hoy al día y, cada 30 min, datos nuevos.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    mostrarFecha();
    pintarHoy();
    if (Date.now() - ultimaSync > 30 * 60 * 1000) sincronizar();
  });
  sincronizar();
}

function mostrarFecha() {
  const texto = new Date().toLocaleDateString('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid',
  });
  document.getElementById('fecha').textContent = texto.charAt(0).toUpperCase() + texto.slice(1);
}

// Vistas que muestran datos de GitHub y llevan la barra "Actualizar".
const CON_SYNC = ['inicio', 'correo', 'practicas'];

function cambiarVista(nombre) {
  document.getElementById('barra-sync').hidden = !CON_SYNC.includes(nombre);
  document.getElementById('aviso-anadida').textContent = '';
  window.scrollTo(0, 0);
  document.querySelectorAll('.vista').forEach((v) => {
    v.hidden = v.id !== `vista-${nombre}`;
  });
  document.querySelectorAll('.menu button').forEach((b) => {
    if (b.dataset.vista === nombre) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

function iniciarMenu() {
  document.querySelector('.menu').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-vista]');
    if (boton) cambiarVista(boton.dataset.vista);
  });
}

function registrarServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.error('Service worker:', err));
  }
}

mostrarFecha();
iniciarMenu();
iniciarTareas();
iniciarAjustes(sincronizar);
iniciarSincronizacion();
registrarServiceWorker();
