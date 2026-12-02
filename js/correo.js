// Vista Correo: correos importantes y, en los que piden respuesta, el borrador redactado por Claude.
// Cada correo de resumen-correo.json: { titulo, detalle?, fecha?, remitente?, enlace?,
//   borrador?: { texto, asunto?, para? } }
// La app nunca envía nada: solo copia el texto o abre un correo nuevo para que lo revise y lo envíe el usuario.

import { mostrarDialogo } from './dialogo.js';
import { crear, boton, esFecha, textoDia, textoNota, enlaceSeguro } from './formato.js';

// Dirección sencilla: sin caracteres que puedan añadir destinatarios o campos al enlace "mailto:".
const DIRECCION = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

function enlaceCorreo(para, asunto, texto) {
  const cuerpo = encodeURIComponent(texto.replace(/\r?\n/g, '\r\n'));
  return `mailto:${para}?subject=${encodeURIComponent(asunto)}&body=${cuerpo}`;
}

function abrirBorrador(item) {
  const { texto, asunto, para } = item.borrador;
  const destino = DIRECCION.test(para) ? para : '';

  const area = crear('textarea', 'area-texto');
  area.value = String(texto);
  area.rows = 10;
  area.setAttribute('aria-label', 'Borrador de respuesta');

  const aviso = crear('p', 'nota');
  aviso.setAttribute('role', 'status');

  const copiar = boton('boton principal', 'Copiar');
  copiar.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(area.value);
      aviso.textContent = 'Copiado.';
    } catch {
      area.select();
      aviso.textContent = 'No se ha podido copiar solo: el texto queda seleccionado, cópialo a mano.';
    }
  });

  const acciones = crear('div', 'acciones');
  acciones.append(copiar);

  if (destino) {
    const a = crear('a', 'boton', 'Abrir en Gmail');
    // El enlace se rehace al tocarlo, con los cambios que se hayan hecho en el texto.
    const actualizar = () => { a.href = enlaceCorreo(destino, String(asunto || `Re: ${item.titulo ?? ''}`), area.value); };
    area.addEventListener('input', actualizar);
    actualizar();
    acciones.append(a);
  }

  const url = enlaceSeguro(item.enlace);
  if (url) {
    const a = crear('a', 'boton', 'Abrir mensaje');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    acciones.append(a);
  }

  const nodos = [crear('h2', 'titulo', String(item.titulo ?? ''))];
  if (destino) nodos.push(crear('p', 'nota', `Para: ${destino}`));
  nodos.push(
    area,
    acciones,
    aviso,
    crear('p', 'nota', 'Revísalo antes de enviarlo: la app no envía nada. Los cambios que hagas aquí no se guardan.'),
  );
  mostrarDialogo(nodos);
}

function crearCorreo(item) {
  const li = crear('li', 'tarjeta');
  if (item.remitente) li.append(crear('p', 'origen', String(item.remitente)));
  li.append(crear('div', 'titulo', String(item.titulo ?? '')));
  if (item.detalle) li.append(crear('p', 'detalle', String(item.detalle)));
  if (esFecha(item.fecha)) li.append(crear('p', 'dia', textoDia(item.fecha)));
  if (typeof item.borrador?.texto === 'string' && item.borrador.texto.trim()) {
    const b = boton('boton suave ver-borrador', 'Ver borrador');
    b.addEventListener('click', () => abrirBorrador(item));
    li.append(b);
  }
  return li;
}

// resultado: el de Promise.allSettled sobre github.leer('resumen-correo').
// Devuelve los correos (o null si no se han podido leer) para pintarlos también en Inicio.
export function pintarCorreo(resultado) {
  const lista = document.getElementById('lista-correo');
  const nota = document.getElementById('act-correo');
  if (resultado.status !== 'fulfilled') {
    lista.replaceChildren();
    nota.textContent = 'Sin datos.';
    return null;
  }
  const { datos, copia } = resultado.value;
  const items = (Array.isArray(datos?.items) ? datos.items : []).filter(Boolean);
  lista.replaceChildren(...items.map(crearCorreo));
  nota.textContent = textoNota(datos, copia, items.length ? '' : 'nada pendiente');
  return items;
}
