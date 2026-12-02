// Panel a pantalla completa (detalle de una práctica o borrador de un correo).
// Es un <dialog> modal: en Android, el gesto "atrás" lo cierra.

const dialogo = document.getElementById('dialogo');
const cuerpo = document.getElementById('dialogo-cuerpo');

document.getElementById('cerrar-dialogo').addEventListener('click', () => dialogo.close());

export function mostrarDialogo(nodos) {
  cuerpo.replaceChildren(...nodos);
  if (!dialogo.open) dialogo.showModal();
  dialogo.scrollTop = 0;
}
