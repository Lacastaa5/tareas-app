// Plan de estudio en pantalla: tarjeta de Inicio (hoy, sin marcar, horas de más) y panel de exámenes
// (total, asignaturas, tramos y ajustes), que se abre desde el Calendario. El día por horas está en dia.js.

import * as estudio from './estudio.js';
import { tramos, diaExamen, redondear, ordenarBloques } from './reajuste.js';
import { hoyISO, sumarDias } from './tareas.js';
import { crear, boton, textoDia, mayuscula } from './formato.js';

const $ = (id) => document.getElementById(id);
export const FRANJAS = { M: 'mañana', T: 'tarde', N: 'tras el examen' };
export const TIPOS = { estudio: 'Estudio', teoria: 'Teoría', simulacro: 'Simulacro', repaso: 'Repaso' };
const DIAS_SIN_MARCAR = 3; // los más antiguos se marcan desde el Calendario

export const textoHoras = (h) => `${String(redondear(h)).replace('.', ',')} h`;
const nombre = (id) => estudio.asignatura(id).nombre;
const diasEntre = (a, b) => Math.round((Date.parse(`${b}T12:00Z`) - Date.parse(`${a}T12:00Z`)) / 864e5);
const textoFaltanDias = (n) => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);

let alCambiar = () => {};

// Tras cualquier cambio: guarda, repinta todo (Inicio, mes y esta parte).
const hacer = async (accion) => { await accion; await alCambiar(); };

// --- Propuesta de reajuste ---

const textoGrupo = (g) => (g.length ? g.map((x) => `${estudio.asignatura(x.asignatura).corto} ${textoHoras(x.horas)}`).join(' + ') : 'libre');

export function nodosPropuesta(p) {
  const nodos = [];
  if (p.cambios.length) {
    const ul = crear('ul', 'cambios');
    ul.append(...p.cambios.map((c) => {
      const li = crear('li');
      li.append(
        crear('b', '', `${mayuscula(textoDia(c.fecha))}, ${FRANJAS[c.franja]}: `),
        `de ${textoGrupo(c.antes)} a ${textoGrupo(c.despues)}`,
      );
      return li;
    }));
    nodos.push(ul);
  }
  for (const f of p.faltan) {
    nodos.push(crear('p', 'aviso', `Faltan ${textoHoras(f.horas)} de ${nombre(f.asignatura)} que no caben antes del examen.`));
  }
  if (p.faltan.length) nodos.push(crear('p', 'nota', 'Decide tú: añade horas algún día, permite usar los descansos o baja el objetivo.'));
  for (const s of p.sobran) {
    nodos.push(crear('p', 'nota', `${nombre(s.asignatura)} queda con ${textoHoras(s.horas)} de más: no hay bloques suyos que se puedan quitar.`));
  }
  return nodos;
}

// --- Marcar un bloque: Hecho, Hecho en parte (con horas) y No hecho ---

export function nodosMarcar(b) {
  const ya = estudio.apunteDe(b);
  const acciones = crear('div', 'acciones');
  const marca = (valor, texto) => {
    const x = boton('boton', texto);
    const puesta = ya?.estado === valor;
    x.setAttribute('aria-pressed', String(puesta));
    // Tocar la marca puesta la quita.
    if (valor !== 'parte') x.addEventListener('click', () => hacer(estudio.marcar(b, puesta ? null : valor)));
    return x;
  };
  const parte = marca('parte', ya?.estado === 'parte' ? `En parte: ${textoHoras(ya.horas)}` : 'Hecho en parte');
  const form = crear('form', 'formulario');
  form.hidden = true;
  const horas = crear('input');
  Object.assign(horas, { type: 'number', min: '0.5', max: '16', step: '0.5', required: true });
  horas.value = ya?.estado === 'parte' ? ya.horas : redondear(b.horas / 2);
  const campo = crear('label', 'campo', 'Horas hechas');
  campo.append(horas);
  const ok = crear('button', 'boton', 'Guardar');
  form.append(campo, ok);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    hacer(estudio.marcar(b, 'parte', Number(horas.value)));
  });
  parte.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) horas.focus(); });
  acciones.append(marca('hecho', 'Hecho'), parte, marca('no', 'No hecho'));
  return [acciones, form];
}

function filaBloque(b, conDia) {
  const li = crear('li', `tarjeta materia ${estudio.color(b.asignatura)}`);
  const pie = crear('div', 'tarjeta-pie');
  if (conDia) pie.append(crear('span', 'etiqueta atrasada', `Sin marcar · ${textoDia(b.fecha)}`));
  pie.append(
    crear('span', 'etiqueta hora', `${mayuscula(FRANJAS[b.franja])} · ${textoHoras(b.horas)}`),
    crear('span', 'etiqueta', TIPOS[b.tipo] || b.tipo),
  );
  if (b.nota) pie.append(crear('span', 'etiqueta propia', b.nota));
  li.append(crear('span', 'titulo', nombre(b.asignatura)), pie, ...nodosMarcar(b));
  return li;
}

// --- Avisos: control de una asignatura y propuesta pendiente (Inicio y panel de exámenes) ---

async function comoLaLlevo(id, valor, controles) {
  const a = estudio.asignatura(id);
  const { base_h: base } = a;
  if (controles) {
    await estudio.contestarControl(controles);
    const pasar = estudio.bloquesDelControl(controles);
    if (valor === 'peor' && pasar.length) {
      const horas = pasar.reduce((t, b) => t + b.horas, 0);
      const cuales = pasar.map((b) => `${textoDia(b.fecha)}, ${FRANJAS[b.franja]} (${nombre(b.asignatura)}, ${textoHoras(b.horas)})`).join('\n');
      if (confirm(`¿Pasar a ${a.nombre} estos bloques y subir su objetivo ${textoHoras(horas)}?\n\n${cuales}`)) {
        const ids = new Set(pasar.map((b) => b.id));
        await estudio.aplicar({
          bloques: estudio.plan().bloques.map((b) => (ids.has(b.id) ? { ...b, asignatura: id, tipo: 'estudio', nota: undefined } : b)),
          asignaturas: estudio.plan().asignaturas.map((x) => (x.id === id
            ? { ...x, llevo: valor, objetivo_h: x.objetivo_h + horas, base_h: x.objetivo_h + horas } : x)),
        });
      }
      return;
    }
  }
  const objetivo = redondear(base * { peor: 1.15, previsto: 1, mejor: 0.85 }[valor]);
  const cambia = objetivo !== a.objetivo_h
    && confirm(`¿Cambiar el objetivo de ${a.nombre} de ${textoHoras(a.objetivo_h)} a ${textoHoras(objetivo)}?`);
  await estudio.cambiarAsignatura(id, { llevo: valor, ...(cambia ? { objetivo_h: objetivo } : {}) });
}

const LLEVO = { peor: 'Peor de lo esperado', previsto: 'Según lo previsto', mejor: 'Mejor de lo esperado' };

function tarjetaControl(c) {
  const t = crear('div', 'tarjeta');
  const acciones = crear('div', 'acciones');
  acciones.append(...Object.entries(LLEVO).map(([valor, texto]) => {
    const b = boton('boton', texto);
    b.addEventListener('click', () => hacer(comoLaLlevo(c.asignatura, valor, c)));
    return b;
  }));
  t.append(crear('span', 'titulo', `¿Cómo llevas ${nombre(c.asignatura)}?`), acciones);
  return t;
}

function tarjetaPropuesta(p) {
  const t = crear('div', 'tarjeta');
  const acciones = crear('div', 'acciones');
  if (p.cambios.length) {
    const si = boton('boton principal', 'Aplicar');
    si.addEventListener('click', () => hacer(estudio.aplicar({ bloques: p.bloques })));
    acciones.append(si);
  }
  // Horas apuntadas de más: también se pueden sumar al total y dejar el plan como está.
  if (estudio.haySobrantes()) {
    const total = boton('boton', 'Sumar al total');
    total.addEventListener('click', () => hacer(estudio.sumarSobrantes()));
    acciones.append(total);
  }
  const no = boton('boton', p.cambios.length ? 'Rechazar' : 'Entendido');
  no.addEventListener('click', () => hacer(estudio.rechazar()));
  acciones.append(no);
  t.append(crear('h3', '', 'Propuesta de reajuste'), ...nodosPropuesta(p), acciones);
  return t;
}

function pintarAvisos() {
  const c = estudio.controlPendiente();
  const p = estudio.propuesta();
  for (const caja of [$('avisos-estudio'), $('avisos-plan')]) {
    caja.replaceChildren(...(c ? [tarjetaControl(c)] : []), ...(p ? [tarjetaPropuesta(p)] : []));
  }
}

// --- Inicio ---

function proponerDestino() {
  $('form-extra').elements['destino-extra'].value = estudio.esDescanso($('fecha-extra').value) ? 'total' : 'plan';
}

function pintarHoy(hoy) {
  const plan = estudio.plan();
  const ahora = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).replace(' ', 'T').slice(0, 16);
  const siguiente = [...plan.asignaturas].sort((a, b) => a.examen_inicio.localeCompare(b.examen_inicio))
    .find((a) => a.examen_inicio > ahora);
  $('cuenta-examen').textContent = siguiente
    ? `Próximo examen: ${siguiente.nombre}, ${textoFaltanDias(diasEntre(hoy, diaExamen(siguiente)))} (${textoDia(diaExamen(siguiente))}, ${siguiente.examen_inicio.slice(11)}).`
    : 'No quedan exámenes.';
  const orden = ordenarBloques(plan.bloques);
  const limite = sumarDias(hoy, -DIAS_SIN_MARCAR);
  const pasados = orden.filter((b) => b.fecha < hoy && b.fecha >= limite && !estudio.apunteDe(b));
  const deHoy = orden.filter((b) => b.fecha === hoy);
  $('bloques-hoy').replaceChildren(...pasados.map((b) => filaBloque(b, true)), ...deHoy.map((b) => filaBloque(b, false)));
  $('vacio-estudio').hidden = deHoy.length > 0;

  const select = $('asignatura-extra');
  if (!select.options.length) select.replaceChildren(...plan.asignaturas.map((a) => new Option(a.nombre, a.id)));
  if (!$('fecha-extra').value) {
    $('fecha-extra').value = hoy;
    proponerDestino();
  }
  const extras = estudio.apuntes().filter((x) => !x.bloque);
  $('lista-extra').replaceChildren(...extras.map((x) => {
    const li = crear('li', 'tarjeta fila');
    const cuerpo = crear('div', 'tarjeta-cuerpo');
    cuerpo.append(crear('span', 'titulo', nombre(x.asignatura)), crear('span', 'cuando', `${textoDia(x.fecha)} · ${textoHoras(x.horas)}${x.sumada ? ' · sumadas al total' : ''}`));
    const quitar = boton('boton-icono', '✕', 'Borrar');
    quitar.addEventListener('click', () => {
      if (confirm(`¿Borrar ${textoHoras(x.horas)} de ${nombre(x.asignatura)}?`)) hacer(estudio.borrarApunte(x.id));
    });
    li.append(cuerpo, quitar);
    return li;
  }));
}

// --- Panel de exámenes: total, asignaturas, tramos y ajustes ---

const suma = (lista, f) => lista.reduce((t, x) => t + f(x), 0);

function pintarTotal(resumen) {
  const { asignaturas } = estudio.plan();
  const r = [...resumen.values()];
  const objetivo = suma(r, (x) => x.objetivo);
  const sumadas = suma(r, (x) => x.sumadas);
  const hechas = suma(r, (x) => x.hechas);
  $('total-horas').textContent = `${textoHoras(hechas)} hechas de ${textoHoras(objetivo)}`;
  $('total-progreso').max = objetivo;
  $('total-progreso').value = Math.min(hechas, objetivo);
  $('total-detalle').textContent = `Faltan ${textoHoras(suma(r, (x) => (x.cerrada ? 0 : x.faltan)))} · ${textoHoras(suma(r, (x) => x.planificadas))} puestas en el plan${sumadas ? ` · ${textoHoras(sumadas)} sumadas por tu cuenta` : ''}`;
  // El periodo se llama como el mes del último examen: «Enero 2027».
  const ultimo = asignaturas.map(diaExamen).sort().at(-1);
  const [mes, ano] = [{ month: 'long' }, { year: 'numeric' }].map((o) => new Date(`${ultimo}T12:00:00`).toLocaleDateString('es-ES', o));
  $('abrir-examenes').textContent = $('titulo-examenes').textContent = `${mayuscula(mes)} ${ano}`;
}

function tarjetaAsignatura(a, r, hoy) {
  const li = crear('li', `tarjeta materia ${estudio.color(a.id)}`);
  const barra = crear('progress', 'progreso');
  barra.max = r.objetivo;
  barra.value = Math.min(r.hechas, r.objetivo);
  barra.setAttribute('aria-label', 'Horas hechas');
  const pie = crear('div', 'tarjeta-pie');
  const dias = diasEntre(hoy, diaExamen(a));
  pie.append(
    crear('span', 'etiqueta hora', `${textoHoras(r.hechas)} de ${textoHoras(r.objetivo)}`),
    crear('span', 'etiqueta propia', `Faltan ${textoHoras(r.faltan)}`),
    crear('span', 'etiqueta', dias < 0 ? 'Examen hecho' : `Examen ${textoFaltanDias(dias)}`),
  );
  if (r.sumadas) pie.append(crear('span', 'etiqueta nueva', `${textoHoras(r.sumadas)} sumadas`));
  if (r.desfase > 0) pie.append(crear('span', 'etiqueta atrasada', `${textoHoras(r.desfase)} sin sitio en el plan`));
  if (r.desfase < 0) pie.append(crear('span', 'etiqueta nueva', `${textoHoras(-r.desfase)} de más en el plan`));
  li.append(crear('span', 'titulo', a.nombre), barra, pie);
  if (r.cerrada) return li;

  const form = crear('form', 'formulario');
  const objetivo = crear('input');
  Object.assign(objetivo, { type: 'number', min: '0.5', max: '200', step: '0.5', required: true, value: a.objetivo_h });
  const ponerObjetivo = (h) => hacer(estudio.cambiarAsignatura(a.id, { objetivo_h: h, base_h: h, llevo: 'previsto' }));
  const contador = crear('div', 'contador');
  const paso = (n, signo, texto) => {
    const b = boton('boton-icono', signo, `${texto} una hora a ${a.nombre}`);
    b.addEventListener('click', () => ponerObjetivo(Math.max(1, a.objetivo_h + n)));
    return b;
  };
  contador.append(paso(-1, '−', 'Quitar'), objetivo, paso(1, '+', 'Sumar'));
  objetivo.setAttribute('aria-label', `Horas objetivo de ${a.nombre}`);
  const campo = crear('div', 'campo', 'Horas objetivo');
  campo.append(contador);
  const llevo = crear('select');
  llevo.append(...Object.entries(LLEVO).map(([v, t]) => new Option(t, v)));
  llevo.value = a.llevo;
  const campoLlevo = crear('label', 'campo', 'Cómo la llevo');
  campoLlevo.append(llevo);
  form.append(campo, campoLlevo);
  form.addEventListener('submit', (e) => e.preventDefault());
  objetivo.addEventListener('change', () => {
    if (objetivo.reportValidity()) ponerObjetivo(Number(objetivo.value));
  });
  llevo.addEventListener('change', () => hacer(comoLaLlevo(a.id, llevo.value)));
  li.append(form);
  return li;
}

// Etiqueta de color de un bloque o examen (la misma del mes).
export const ficha = (texto, clase) => crear('span', `ficha-dia ${clase}`, texto);

function pintarTramos(abrirDia) {
  $('lista-tramos').replaceChildren(...tramos(estudio.plan(), estudio.apuntes()).flatMap((t, i) => {
    const a = t.asignatura;
    const dias = new Map();
    for (const b of t.bloques) dias.set(b.fecha, [...(dias.get(b.fecha) || []), b]);
    if (!dias.has(diaExamen(a))) dias.set(diaExamen(a), []);
    const filas = [...dias].map(([dia, bloques]) => {
      const fila = boton('fila-dia', '');
      fila.append(crear('span', 'cuando', textoDia(dia)), ...bloques.map((b) => {
        const marca = estudio.apunteDe(b);
        const signo = marca ? { hecho: '✓ ', parte: '½ ', no: '✕ ' }[marca.estado] : '';
        return ficha(`${signo}${estudio.asignatura(b.asignatura).corto} ${textoHoras(b.horas)}`, estudio.color(b.asignatura));
      }));
      if (dia === diaExamen(a)) fila.append(ficha(`Examen ${a.corto} ${a.examen_inicio.slice(11)}`, 'examen'));
      fila.addEventListener('click', () => abrirDia(dia));
      return fila;
    });
    return [
      crear('h3', '', `${i + 1}. Hasta ${a.nombre}`),
      crear('p', 'nota', `${textoHoras(t.hechas)} hechas de ${textoHoras(t.previstas)} previstas`),
      ...filas,
    ];
  }));
}

let abrirDia = () => {};

export function pintarEstudio() {
  const hay = estudio.hay();
  $('estudio-inicio').hidden = !hay;
  $('abrir-examenes').hidden = !hay;
  if (!hay) return;
  const hoy = hoyISO();
  pintarAvisos();
  pintarHoy(hoy);
  const resumen = estudio.resumen();
  $('lista-asignaturas').replaceChildren(...estudio.plan().asignaturas.map((a) => tarjetaAsignatura(a, resumen.get(a.id), hoy)));
  pintarTotal(resumen);
  pintarTramos(abrirDia);
  $('max-horas').value = estudio.plan().max_horas_dia;
  $('usar-descansos').checked = estudio.plan().usar_descansos;
  $('deshacer-plan').disabled = !estudio.sePuedeDeshacer();
}

// repintar: se llama tras cada cambio. verDia: abre el día por horas.
export function iniciarEstudio(repintar, verDia) {
  alCambiar = repintar;
  abrirDia = verDia;
  $('form-extra').addEventListener('submit', (e) => {
    e.preventDefault();
    hacer(estudio.apuntarExtra($('asignatura-extra').value, Number($('horas-extra').value), $('fecha-extra').value, $('form-extra').elements['destino-extra'].value === 'total'));
    $('horas-extra').value = '';
  });
  // En un descanso se propone sumar al total; el resto de días, contarlas en el plan.
  $('fecha-extra').addEventListener('change', proponerDestino);
  $('abrir-examenes').addEventListener('click', () => $('panel-examenes').showModal());
  $('cerrar-examenes').addEventListener('click', () => $('panel-examenes').close());
  $('form-plan').addEventListener('submit', (e) => e.preventDefault());
  $('max-horas').addEventListener('change', (e) => {
    if (e.target.reportValidity()) hacer(estudio.aplicar({ max_horas_dia: Number(e.target.value) }));
  });
  $('usar-descansos').addEventListener('change', (e) => hacer(estudio.aplicar({ usar_descansos: e.target.checked })));
  $('deshacer-plan').addEventListener('click', () => hacer(estudio.deshacer()));
  $('plan-original').addEventListener('click', () => {
    if (confirm('¿Volver al plan original? Las horas apuntadas se quedan y se puede deshacer.')) hacer(estudio.volverAlOriginal());
  });
}
