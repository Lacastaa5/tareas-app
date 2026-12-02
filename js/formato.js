// Ayudas comunes para pintar: fechas en español (zona Madrid) y creación de elementos.
// Todo texto se pone con textContent: los datos de fuera nunca se interpretan como HTML.

const madrid = { timeZone: 'Europe/Madrid' };

export const esFecha = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f);

export const textoDia = (f) => new Date(`${f}T12:00:00`)
  .toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', ...madrid });

export const textoDiaLargo = (f) => new Date(`${f}T12:00:00`)
  .toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', ...madrid });

export const textoMomento = (iso) => new Date(iso)
  .toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...madrid });

export const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Línea "Actualizado: … · copia del … · aviso" de cada lista de datos de GitHub.
export function textoNota(datos, copia, aviso = '') {
  const partes = [];
  if (datos?.actualizado) partes.push(`Actualizado: ${textoMomento(datos.actualizado)}`);
  if (copia) partes.push(`copia del ${textoMomento(copia)}`);
  if (aviso) partes.push(aviso);
  return partes.join(' · ');
}

// Solo enlaces https: lo que llega de fuera no puede colar otro tipo de dirección.
export function enlaceSeguro(texto) {
  try {
    const url = new URL(texto);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

export function crear(etiqueta, clase = '', texto = '') {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
}

export function boton(clase, texto, nombre) {
  const b = crear('button', clase, texto);
  b.type = 'button';
  if (nombre) b.setAttribute('aria-label', nombre);
  return b;
}
