// Desplegable «Añadir» del Calendario: nueva tarea o evento, con día, hora y etiqueta.

import * as tareas from './tareas.js';
import { enlaceGoogle } from './calendario.js';

const FIJAS = ['Universidad', 'Examen', 'Entrega', 'Prácticas', 'Personal'];
const OTRA = '__otra';

const textoDia = (f) => new Date(`${f}T12:00:00`).toLocaleDateString('es-ES', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid',
});

// Opciones: sin etiqueta, las fijas, las propias ya usadas y "Otra…" (escribir una nueva).
async function pintarEtiquetas(select) {
  const propias = (await tareas.etiquetasUsadas()).filter((e) => !FIJAS.includes(e));
  const opciones = [['', 'Sin etiqueta'], ...[...FIJAS, ...propias].map((e) => [e, e]), [OTRA, 'Otra…']];
  select.replaceChildren(...opciones.map(([valor, texto]) => new Option(texto, valor)));
}

// alAnadir: se llama tras guardar (para repintar). diaPorDefecto: devuelve el día con el que empieza el formulario.
export function iniciarAnadir(alAnadir, diaPorDefecto = tareas.hoyISO) {
  const form = document.getElementById('form-tarea');
  const titulo = document.getElementById('titulo-tarea');
  const fecha = document.getElementById('fecha-tarea');
  const hora = document.getElementById('hora-tarea');
  const etiqueta = document.getElementById('etiqueta-tarea');
  const otra = document.getElementById('etiqueta-otra');
  const ayuda = document.getElementById('ayuda-anadir');
  const aviso = document.getElementById('aviso-anadida');
  const aGoogle = document.getElementById('a-google');
  const tipo = () => form.elements.tipo.value;

  function ajustarTipo() {
    const evento = tipo() === 'evento';
    fecha.required = evento;
    titulo.placeholder = evento ? 'Nuevo evento…' : 'Nueva tarea…';
    ayuda.textContent = evento
      ? 'Los eventos necesitan día. No tienen casilla: se ven el día que tocan.'
      : 'Si borras el día, la tarea queda en la pizarra hasta que la marques.';
  }

  function mostrarOtra(ver) {
    otra.hidden = !ver;
    otra.required = ver;
    if (!ver) otra.value = '';
  }

  form.addEventListener('change', (e) => {
    if (e.target.name === 'tipo') ajustarTipo();
    if (e.target === etiqueta) {
      mostrarOtra(etiqueta.value === OTRA);
      if (!otra.hidden) otra.focus();
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nueva = await tareas.anadir({
      tipo: tipo(),
      titulo: titulo.value,
      fecha: fecha.value || null,
      hora: hora.value || null,
      etiqueta: etiqueta.value === OTRA ? otra.value : etiqueta.value,
    });
    if (!nueva) return;
    const que = nueva.tipo === 'evento' ? 'Evento añadido' : 'Tarea añadida';
    const cuando = nueva.fecha ? `para el ${textoDia(nueva.fecha)}` : 'sin día';
    aviso.textContent = `${que} ${cuando}${nueva.hora ? ` a las ${nueva.hora}` : ''}.`;
    aGoogle.hidden = !nueva.fecha;
    if (nueva.fecha) aGoogle.href = enlaceGoogle(nueva);
    titulo.value = '';
    fecha.value = diaPorDefecto();
    hora.value = '';
    mostrarOtra(false);
    await pintarEtiquetas(etiqueta);
    await alAnadir();
    titulo.focus();
  });

  fecha.value = diaPorDefecto();
  ajustarTipo();
  pintarEtiquetas(etiqueta);
}
