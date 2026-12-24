// Arranque de la app, navegación entre vistas y lectura de los datos de GitHub.

import * as tareas from './tareas.js';
import * as github from './github.js';
import { iniciarAjustes } from './ajustes.js';
import { iniciarAnadir } from './anadir.js';
import { iniciarInicio, pintarInicio, pintarImportantes } from './inicio.js';
import { pintarPracticas } from './practicas.js';
import { pintarCorreo } from './correo.js';
import { actualizarTiempo } from './tiempo.js';
import { ponerCalendario } from './calendario.js';
import { iniciarMes, pintarMes, diaElegido } from './mes.js';
import { pintarNoticias } from './noticias.js';
import * as estudio from './estudio.js';
import { iniciarEstudio, pintarEstudio } from './plan.js';
import { iniciarDia, abrirDia, repintarDia } from './dia.js';
import { crear, boton, mayuscula } from './formato.js';

const madrid = { timeZone: 'Europe/Madrid' };

// Inicio, Calendario y el día abierto enseñan las mismas tareas y el mismo plan: se repintan juntos.
const pintarTareas = () => Promise.all([pintarInicio(), pintarMes(), pintarEstudio(), repintarDia()]);

// El plan de estudio se lee de GitHub una sola vez; desde entonces manda el del móvil.
// Es opcional: si el archivo no está, la app funciona igual.
async function traerPlan() {
  if (estudio.hay()) return;
  try {
    const { datos, ejemplo } = await github.leer('plan-estudio');
    if (!ejemplo) await estudio.importar(datos);
  } catch (err) {
    console.info('Plan de estudio:', err.message);
  }
}

// --- Resúmenes y buzón (datos privados de tareas-datos) ---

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
    const resultados = await Promise.allSettled(
      ['resumen-correo', 'practicas', 'tareas-claude', 'calendario', 'noticias'].map(github.leer),
    );
    const [correo, practicas, buzon, calendario, noticias] = resultados;
    pintarNoticias(noticias);
    pintarImportantes(pintarCorreo(correo));
    pintarPracticas(practicas);
    ponerCalendario(calendario);
    // Solo se importa del buzón recién leído (la copia ya se importó cuando se leyó).
    if (buzon.status === 'fulfilled' && !buzon.value.copia) await tareas.importarBuzon(buzon.value.datos);
    await traerPlan();
    await pintarTareas();
    // El calendario y las noticias son opcionales: si su archivo falla, no tapa el estado de lo demás.
    estado.textContent = textoEstado(resultados.filter((r) => ![calendario, noticias].includes(r) || r.status === 'fulfilled'));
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
  document.getElementById('actualizar').addEventListener('click', () => {
    sincronizar();
    actualizarTiempo(true);
  });
  // Al volver a la app (queda abierta en el móvil): fecha e Inicio al día y, cada 30 min, datos nuevos.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    mostrarFecha();
    pintarTareas();
    actualizarTiempo();
    if (Date.now() - ultimaSync > 30 * 60 * 1000) sincronizar();
  });
  sincronizar();
}

function mostrarFecha() {
  const texto = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', ...madrid });
  document.getElementById('fecha').textContent = mayuscula(texto);
}

// Pestañas del menú, en orden. Cada una muestra la sección "vista-<vista>" de index.html.
// sincroniza: muestra datos de GitHub y lleva la barra "Actualizar".
// icono: trazado SVG relleno, en una caja de 24x24.
const PESTANAS = [
  { vista: 'inicio', nombre: 'Inicio', sincroniza: true,
    icono: 'M12 3 3 10.5V20a1 1 0 0 0 1 1h5v-6h6v6h5a1 1 0 0 0 1-1v-9.5z' },
  { vista: 'correo', nombre: 'Correo', sincroniza: true,
    icono: 'M4 5h16a2 2 0 0 1 2 2v.3l-10 6.2L2 7.3V7a2 2 0 0 1 2-2zM22 9.65V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9.65l10 6.2z' },
  { vista: 'practicas', nombre: 'Prácticas', sincroniza: true,
    icono: 'M9 3h6a2 2 0 0 1 2 2v2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3V5a2 2 0 0 1 2-2zM9 7h6V5H9z' },
  { vista: 'noticias', nombre: 'Noticias', sincroniza: true,
    icono: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM7 7v4h10V7zM7 13v2h10v-2zM7 17v1.5h6V17z' },
  { vista: 'calendario', nombre: 'Calendario', sincroniza: true,
    icono: 'M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zM5 10v9h14v-9zM7 12h3v3H7z' },
];

function cambiarVista(nombre) {
  document.getElementById('barra-sync').hidden = !PESTANAS.find((p) => p.vista === nombre)?.sincroniza;
  document.getElementById('aviso-anadida').textContent = '';
  document.getElementById('a-google').hidden = true;
  // En Inicio la fecha ya sale en la tarjeta del tiempo.
  document.getElementById('fecha').hidden = nombre === 'inicio';
  window.scrollTo(0, 0);
  document.querySelectorAll('.vista').forEach((v) => {
    v.hidden = v.id !== `vista-${nombre}`;
  });
  document.querySelectorAll('.menu button').forEach((b) => {
    if (b.dataset.vista === nombre) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

function crearIcono(trazado) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const linea = document.createElementNS(NS, 'path');
  linea.setAttribute('d', trazado);
  svg.append(linea);
  const caja = crear('span', 'icono');
  caja.append(svg);
  return caja;
}

function iniciarMenu() {
  const menu = document.querySelector('.menu');
  menu.replaceChildren(...PESTANAS.map((p) => {
    const b = boton('', '');
    b.append(crearIcono(p.icono), crear('span', 'nombre', p.nombre));
    b.dataset.vista = p.vista;
    return b;
  }));
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-vista]');
    if (b) cambiarVista(b.dataset.vista);
  });
  cambiarVista(PESTANAS[0].vista);
}

// Versión instalada, en Ajustes (es el nombre de la caché del service worker).
async function mostrarVersion() {
  const claves = 'caches' in window ? await caches.keys() : [];
  document.getElementById('version').textContent = `Versión de la app: ${claves.map((c) => c.replace('tareas-', '')).join(', ') || 'sin instalar'}`;
}

function registrarServiceWorker() {
  mostrarVersion();
  if (!('serviceWorker' in navigator)) return;
  // Al llegar una versión nueva se recarga sola, salvo que se esté escribiendo o con un panel abierto.
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const ocupado = document.querySelector('dialog[open], :popover-open') || document.activeElement?.matches('input, select, textarea');
    if (habia && !ocupado) location.reload();
    else mostrarVersion();
  });
  navigator.serviceWorker.register('./sw.js').catch((err) => console.error('Service worker:', err));
}

mostrarFecha();
iniciarMenu();
await estudio.cargar();
iniciarEstudio(pintarTareas, abrirDia);
iniciarDia(pintarTareas);
pintarEstudio();
iniciarInicio(() => cambiarVista('correo'), pintarTareas);
iniciarMes(pintarTareas);
iniciarAnadir(pintarTareas, diaElegido);
iniciarAjustes(sincronizar);
iniciarSincronizacion();
actualizarTiempo();
registrarServiceWorker();
