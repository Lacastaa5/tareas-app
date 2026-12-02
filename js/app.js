// Arranque de la app, navegación entre vistas y lectura de los datos de GitHub.

import * as tareas from './tareas.js';
import * as github from './github.js';
import { iniciarAjustes } from './ajustes.js';
import { iniciarAnadir } from './anadir.js';
import { iniciarInicio, pintarInicio, pintarImportantes } from './inicio.js';
import { crear, esFecha, textoDia, textoMomento, mayuscula } from './formato.js';

const madrid = { timeZone: 'Europe/Madrid' };

// --- Resúmenes y buzón (datos privados de tareas-datos) ---

function crearResumen(item) {
  const li = crear('li');
  const titulo = crear('div', 'titulo', String(item?.titulo ?? ''));
  if (item?.nueva === true) titulo.append(crear('span', 'etiqueta nueva', 'Nueva'));
  li.append(titulo);
  if (item?.detalle) li.append(crear('p', 'detalle', String(item.detalle)));
  if (esFecha(item?.fecha)) li.append(crear('p', 'dia', textoDia(item.fecha)));
  return li;
}

// resultado: el de Promise.allSettled sobre github.leer().
function pintarResumen(nombre, resultado) {
  const lista = document.getElementById(`lista-${nombre}`);
  const nota = document.getElementById(`act-${nombre}`);
  if (resultado.status !== 'fulfilled') {
    lista.replaceChildren();
    nota.textContent = 'Sin datos.';
    if (nombre === 'correo') pintarImportantes(null);
    return;
  }
  const { datos, copia } = resultado.value;
  let items = Array.isArray(datos?.items) ? datos.items : [];
  if (nombre === 'correo') pintarImportantes(items);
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
      if (await tareas.importarBuzon(buzon.value.datos)) await pintarInicio();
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
  // Al volver a la app (queda abierta en el móvil): fecha e Inicio al día y, cada 30 min, datos nuevos.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    mostrarFecha();
    pintarInicio();
    if (Date.now() - ultimaSync > 30 * 60 * 1000) sincronizar();
  });
  sincronizar();
}

function mostrarFecha() {
  const texto = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', ...madrid });
  document.getElementById('fecha').textContent = mayuscula(texto);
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
iniciarInicio(() => cambiarVista('correo'));
iniciarAnadir(pintarInicio);
iniciarAjustes(sincronizar);
iniciarSincronizacion();
registrarServiceWorker();
