// Vista Ajustes: guardar o borrar el token de GitHub.
// El token se guarda solo en IndexedDB de este dispositivo; nunca se muestra ni se escribe en el registro.

import * as db from './db.js';

const CLAVE = 'token';
const DIAS_VALIDEZ = 90;
const COPIAS = ['copia-resumen-correo', 'copia-practicas', 'copia-tareas-claude', 'copia-calendario'];

export async function obtenerToken() {
  return (await db.obtener('ajustes', CLAVE))?.valor || '';
}

// Solo tokens fine-grained (empiezan por "github_pat_"); los clásicos dan acceso a demasiado.
function errorDeToken(texto) {
  if (!texto.startsWith('github_pat_')) return 'No es un token fine-grained (debe empezar por "github_pat_"). No uses tokens clásicos.';
  if (!/^github_pat_[A-Za-z0-9_]{20,}$/.test(texto)) return 'El token tiene caracteres raros o está incompleto. Cópialo otra vez.';
  return '';
}

const fechaCorta = (d) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });

async function pintarEstado() {
  const estado = document.getElementById('estado-token');
  const guardado = await db.obtener('ajustes', CLAVE);
  estado.classList.remove('aviso');
  if (!guardado) {
    estado.textContent = 'No hay token guardado.';
    return;
  }
  const desde = new Date(guardado.guardado);
  const caduca = new Date(desde.getTime() + DIAS_VALIDEZ * 864e5);
  const quedan = Math.ceil((caduca - Date.now()) / 864e5);
  estado.textContent = `Token guardado el ${fechaCorta(desde)}. Caduca hacia el ${fechaCorta(caduca)}`
    + (quedan <= 0 ? ': probablemente ya ha caducado.' : ` (quedan ${quedan} días).`);
  if (quedan <= 7) estado.classList.add('aviso');
}

// alCambiar: se llama tras guardar un token nuevo (para leer los datos al momento).
export function iniciarAjustes(alCambiar) {
  const form = document.getElementById('form-token');
  const campo = document.getElementById('campo-token');
  const error = document.getElementById('error-token');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texto = campo.value.trim();
    const fallo = errorDeToken(texto);
    error.textContent = fallo;
    error.hidden = !fallo;
    if (fallo) return;
    campo.value = '';
    await db.guardar('ajustes', { clave: CLAVE, valor: texto, guardado: new Date().toISOString() });
    await pintarEstado();
    alCambiar();
  });

  document.getElementById('borrar-token').addEventListener('click', async () => {
    if (!confirm('¿Borrar el token y las copias guardadas de los resúmenes?')) return;
    await db.borrar('ajustes', CLAVE);
    for (const c of COPIAS) await db.borrar('ajustes', c);
    error.hidden = true;
    await pintarEstado();
    alCambiar();
  });

  pintarEstado();
}
