// Vista Noticias: las del día, de datos/noticias.json (lo escribe la tarea programada por la mañana).
// Cada noticia: { titulo, detalle?, tema, fuente?, enlace?, fecha? }

import { crear, textoNota, enlaceSeguro } from './formato.js';

const TEMAS = { deporte: 'Deporte', aragon: 'Aragón', politica: 'Política', economia: 'Economía' };
const $ = (id) => document.getElementById(id);

let items = [];

function crearNoticia(item) {
  const li = crear('li', 'tarjeta');
  const origen = [Object.hasOwn(TEMAS, item.tema) ? TEMAS[item.tema] : '', item.fuente].filter(Boolean).join(' · ');
  if (origen) li.append(crear('p', 'origen', origen));
  li.append(crear('div', 'titulo', String(item.titulo ?? '')));
  if (item.detalle) li.append(crear('p', 'detalle', String(item.detalle)));
  const url = enlaceSeguro(item.enlace);
  if (url) {
    const a = crear('a', 'boton suave', 'Leer noticia');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const acciones = crear('div', 'acciones');
    acciones.append(a);
    li.append(acciones);
  }
  return li;
}

function pintarLista() {
  const tema = document.querySelector('#tema-noticias input:checked').value;
  const visibles = items.filter((i) => !tema || i.tema === tema);
  $('lista-noticias').replaceChildren(...visibles.map(crearNoticia));
  $('vacio-noticias').hidden = visibles.length > 0;
}

// resultado: el de Promise.allSettled sobre github.leer('noticias').
export function pintarNoticias(resultado) {
  if (resultado.status !== 'fulfilled') {
    items = [];
    $('act-noticias').textContent = 'Todavía no hay noticias. Llegan cada mañana sobre las 8:10.';
  } else {
    const { datos, copia } = resultado.value;
    items = (Array.isArray(datos?.items) ? datos.items : []).filter(Boolean);
    $('act-noticias').textContent = textoNota(datos, copia);
  }
  pintarLista();
}

$('tema-noticias').addEventListener('change', pintarLista);
