// Eventos de Google Calendar (datos/calendario.json, de solo lectura) y enlace para crear uno allí.
// La app no tiene acceso a la cuenta de Google: el archivo lo escribe Claude en tareas-datos.
// Formato: { actualizado, items: [{ titulo, fecha: 'AAAA-MM-DD', hora?: 'HH:MM', fin?: 'HH:MM', lugar? }] }

import { esFecha } from './formato.js';
import { sumarDias } from './tareas.js';

const HORA = /^\d{2}:\d{2}$/;
const texto = (valor, max) => (typeof valor === 'string' ? valor.trim().slice(0, max) : '');

let eventos = [];

// resultado: el de Promise.allSettled sobre github.leer('calendario'). Si ha fallado, no se muestra ninguno.
export function ponerCalendario(resultado) {
  const items = resultado.status === 'fulfilled' ? resultado.value.datos?.items : null;
  eventos = (Array.isArray(items) ? items : [])
    .map((e) => ({
      titulo: texto(e?.titulo, 200),
      fecha: texto(e?.fecha, 10),
      hora: HORA.test(e?.hora) ? e.hora : null,
      fin: HORA.test(e?.fin) ? e.fin : null,
      lugar: texto(e?.lugar, 40),
      tipo: 'evento',
      origen: 'google',
      hecha: false,
    }))
    .filter((e) => e.titulo && esFecha(e.fecha));
}

const clave = (t) => `${t.fecha}|${t.titulo.trim().toLowerCase()}`;

// Lo de un día: las tareas y eventos del móvil más los de Google (sin repetir los que ya están en el móvil).
export function mezclar(dia, locales) {
  const repetidos = new Set(locales.map(clave));
  const deGoogle = eventos.filter((e) => e.fecha === dia && !repetidos.has(clave(e)));
  return [...locales, ...deGoogle].sort((a, b) =>
    Number(a.hecha) - Number(b.hecha)
    || (a.fecha || '9999').localeCompare(b.fecha || '9999')
    || (a.hora || '99:99').localeCompare(b.hora || '99:99'));
}

// Dirección que abre Google Calendar con el evento relleno; el usuario es quien lo guarda.
// Con hora dura una hora; sin hora es de día completo.
export function enlaceGoogle({ titulo, fecha, hora }) {
  const junto = (f) => f.replaceAll('-', '');
  let fechas = `${junto(fecha)}/${junto(sumarDias(fecha, 1))}`;
  if (hora) {
    const [h, m] = hora.split(':').map(Number);
    const fin = (h + 1) % 24;
    const diaFin = h === 23 ? sumarDias(fecha, 1) : fecha;
    const dos = (n) => String(n).padStart(2, '0');
    fechas = `${junto(fecha)}T${dos(h)}${dos(m)}00/${junto(diaFin)}T${dos(fin)}${dos(m)}00`;
  }
  const parametros = new URLSearchParams({ action: 'TEMPLATE', text: titulo, dates: fechas, ctz: 'Europe/Madrid' });
  return `https://calendar.google.com/calendar/render?${parametros}`;
}
