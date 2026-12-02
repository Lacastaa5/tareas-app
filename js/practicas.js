// Vista Prácticas: ofertas de los últimos 14 días, filtro "Solo nuevas" y detalle de cada una.
// Cada oferta de practicas.json: { titulo, detalle?, fecha?, nueva?, descripcion?, datos?: { campo: valor }, enlace? }

import { mostrarDialogo } from './dialogo.js';
import { crear, boton, esFecha, textoDia, textoDiaLargo, mayuscula, textoNota, enlaceSeguro } from './formato.js';

const filtro = document.getElementById('solo-nuevas');
let ultimo = null; // se guarda para volver a pintar al cambiar el filtro

const tituloCon = (etiqueta, item) => {
  const t = crear(etiqueta, 'titulo', String(item?.titulo ?? ''));
  if (item?.nueva === true) t.append(crear('span', 'etiqueta nueva', 'Nueva'));
  return t;
};

function abrir(item) {
  const nodos = [tituloCon('h2', item)];
  if (item.detalle) nodos.push(crear('p', '', String(item.detalle)));
  if (item.descripcion) nodos.push(crear('p', 'texto-largo', String(item.descripcion)));

  const campos = Object.entries(item.datos && typeof item.datos === 'object' ? item.datos : {})
    .filter(([, valor]) => valor !== null && valor !== '');
  if (esFecha(item.fecha)) campos.push(['Fecha', mayuscula(textoDiaLargo(item.fecha))]);
  if (campos.length) {
    const dl = crear('dl', 'ficha');
    for (const [campo, valor] of campos) {
      dl.append(crear('dt', '', campo), crear('dd', '', Array.isArray(valor) ? valor.join(', ') : String(valor)));
    }
    nodos.push(dl);
  }

  const url = enlaceSeguro(item.enlace);
  if (url) {
    const a = crear('a', 'boton principal', 'Abrir la oferta');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    nodos.push(a);
  }
  if (!item.descripcion && !item.datos && !url) {
    nodos.push(crear('p', 'nota', 'Todavía no hay más información de esta oferta.'));
  }
  mostrarDialogo(nodos);
}

function crearOferta(item) {
  const li = crear('li', 'tarjeta hueca');
  const b = boton('tarjeta-boton', '');
  b.append(tituloCon('span', item));
  if (item?.detalle) b.append(crear('span', 'detalle', String(item.detalle)));
  if (esFecha(item?.fecha)) b.append(crear('span', 'dia', textoDia(item.fecha)));
  b.append(crear('span', 'mas', 'Ver más ›'));
  b.addEventListener('click', () => abrir(item));
  li.append(b);
  return li;
}

// resultado: el de Promise.allSettled sobre github.leer('practicas').
export function pintarPracticas(resultado) {
  ultimo = resultado;
  const lista = document.getElementById('lista-practicas');
  const nota = document.getElementById('act-practicas');
  if (resultado.status !== 'fulfilled') {
    lista.replaceChildren();
    nota.textContent = 'Sin datos.';
    return;
  }
  const { datos, copia } = resultado.value;
  let items = (Array.isArray(datos?.items) ? datos.items : []).filter(Boolean);
  if (filtro.checked) items = items.filter((i) => i.nueva === true);
  lista.replaceChildren(...items.map(crearOferta));
  nota.textContent = textoNota(datos, copia, items.length ? '' : (filtro.checked ? 'ninguna nueva' : 'nada pendiente'));
}

filtro.addEventListener('change', () => {
  if (ultimo) pintarPracticas(ultimo);
});
