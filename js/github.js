// Lectura de los JSON privados de tareas-datos con el token del usuario.
// Cada lectura buena se guarda como copia en IndexedDB para verla sin conexión.
// El service worker no toca estas peticiones (son de otro origen).

import * as db from './db.js';
import { obtenerToken } from './ajustes.js';

const REPO = 'Lacastaa5/tareas-datos';

// En el PC (localhost) y sin token se leen los JSON ficticios de datos-ejemplo/.
const ES_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

function mensajeError(estado) {
  if (estado === 401) return 'El token no vale o ha caducado: pega uno nuevo en Ajustes.';
  if (estado === 403) return 'GitHub ha denegado la lectura (permisos del token o límite de uso).';
  if (estado === 404) return 'No se encuentra el archivo o el token no tiene acceso a tareas-datos.';
  return `GitHub ha respondido con el error ${estado}.`;
}

async function descargar(nombre, token) {
  const url = token
    ? `https://api.github.com/repos/${REPO}/contents/datos/${nombre}.json`
    : `./datos-ejemplo/${nombre}.json`;
  const opciones = { cache: 'no-store', referrerPolicy: 'no-referrer' };
  if (token) opciones.headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw' };
  let res;
  try {
    res = await fetch(url, opciones);
  } catch {
    throw new Error('Sin conexión.');
  }
  if (!res.ok) throw new Error(mensajeError(res.status));
  try {
    return await res.json();
  } catch {
    throw new Error(`${nombre}.json no es un JSON válido.`);
  }
}

// Lee datos/<nombre>.json. Devuelve { datos, copia, aviso, ejemplo }:
// copia = fecha ISO de la copia guardada si no se pudo leer de GitHub (aviso = motivo).
export async function leer(nombre) {
  const token = await obtenerToken();
  if (!token && !ES_LOCAL) throw new Error('Falta el token: pégalo en Ajustes.');
  const clave = `copia-${nombre}`;
  try {
    const datos = await descargar(nombre, token);
    if (token) await db.guardar('ajustes', { clave, valor: datos, leido: new Date().toISOString() });
    return { datos, copia: null, aviso: '', ejemplo: !token };
  } catch (err) {
    const guardada = token ? await db.obtener('ajustes', clave) : null;
    if (guardada) return { datos: guardada.valor, copia: guardada.leido, aviso: err.message, ejemplo: false };
    throw err;
  }
}
