// Arranque de la app y navegación entre vistas.

import * as tareas from './tareas.js';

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
    await tareas.anadir(texto, dia);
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

function mostrarFecha() {
  const texto = new Date().toLocaleDateString('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid',
  });
  document.getElementById('fecha').textContent = texto.charAt(0).toUpperCase() + texto.slice(1);
}

function cambiarVista(nombre) {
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
registrarServiceWorker();
