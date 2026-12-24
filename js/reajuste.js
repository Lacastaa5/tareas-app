// Cálculos del plan de estudio: cuánto falta de cada asignatura y cómo recolocar las horas.
// Solo cuentas: no guarda nada ni toca la pantalla. Quien llama decide si aplica la propuesta.
//
// Bloque: { id, fecha, franja: 'M'|'T'|'N', asignatura, horas, tipo, nota? }.
// Apunte (horas reales): { id, fecha, asignatura, horas, bloque?, estado? }. Un bloque con apunte está "marcado".

// Horas sumadas al total (estudio voluntario, no cambia el resto del plan): el bloque lleva "extra" y el apunte
// "sumada". Suben el objetivo mientras cuentan; un bloque extra que no se hace deja de contar y no crea deuda.

import { sumarDias } from './tareas.js';

export const ORDEN_FRANJA = { M: 0, T: 1, N: 2 };
export const MINIMO = 1; // horas de un bloque
const TOPE_FRANJA = { M: 5, T: 4 }; // al rellenar huecos, para no juntar mañana y tarde

export const redondear = (h) => Math.round(h * 2) / 2;
const sumar = (lista) => lista.reduce((t, b) => t + b.horas, 0);
const movible = (b) => b.tipo !== 'simulacro' && b.tipo !== 'repaso';
export const diaExamen = (a) => a.examen_inicio.slice(0, 10);

export const ordenarBloques = (lista) => [...lista].sort((a, b) =>
  a.fecha.localeCompare(b.fecha) || ORDEN_FRANJA[a.franja] - ORDEN_FRANJA[b.franja]);

// ¿Esa franja cae antes del examen? El mismo día solo vale la mañana, si el examen no es a primera hora.
export function antesDelExamen(a, fecha, franja) {
  const dia = diaExamen(a);
  return fecha < dia || (fecha === dia && franja === 'M' && a.examen_inicio.slice(11) >= '12:00');
}

export const marcados = (apuntes) => new Set(apuntes.map((a) => a.bloque).filter(Boolean));

// Por asignatura: { objetivo, sumadas, hechas, faltan, planificadas, desfase, cerrada }. objetivo incluye las sumadas. Desfase positivo = voy retrasado.
export function resumir(plan, apuntes, hoy) {
  const ya = marcados(apuntes);
  return new Map(plan.asignaturas.map((a) => {
    const hechas = sumar(apuntes.filter((x) => x.asignatura === a.id));
    const futuros = plan.bloques.filter((b) => b.asignatura === a.id && b.fecha >= hoy
      && !ya.has(b.id) && antesDelExamen(a, b.fecha, b.franja));
    const sumadas = apuntes.reduce((t, x) => t + (x.asignatura === a.id ? x.sumada || 0 : 0), 0)
      + futuros.reduce((t, b) => t + (b.extra || 0), 0);
    const objetivo = a.objetivo_h + sumadas;
    const faltan = Math.max(0, objetivo - hechas);
    const planificadas = sumar(futuros);
    const cerrada = hoy >= diaExamen(a);
    return [a.id, { objetivo, sumadas, hechas, faltan, planificadas, desfase: cerrada ? 0 : faltan - planificadas, cerrada }];
  }));
}

// Propone los bloques nuevos. fijos: ids que el usuario acaba de tocar; ni ellos ni sus días se mueven.
// Devuelve { bloques, faltan: [{ asignatura, horas }], sobran: [igual] }: lo que no se ha podido cuadrar.
export function proponer(plan, apuntes, hoy, fijos = new Set(), diasFijos = new Set()) {
  let bloques = plan.bloques.map((b) => ({ ...b }));
  const asignatura = new Map(plan.asignaturas.map((a) => [a.id, a]));
  const estado = resumir(plan, apuntes, hoy);
  const ya = marcados(apuntes);
  const manana = sumarDias(hoy, 1);
  const examenes = new Set(plan.asignaturas.map(diaExamen));
  const descansos = new Set(plan.usar_descansos ? []
    : plan.descansos.flatMap((d) => d.franjas.map((f) => d.fecha + f)));
  const primero = plan.bloques.reduce((min, b) => (b.fecha < min ? b.fecha : min), '9999');
  const desde = primero > manana && primero !== '9999' ? primero : manana;

  const tocable = (b) => movible(b) && !b.extra && b.fecha >= manana && !ya.has(b.id) && !fijos.has(b.id);
  const quitar = (b, horas) => {
    b.horas -= horas;
    if (b.horas <= 0) bloques = bloques.filter((x) => x !== b);
  };
  // De un bloque se quitan todas sus horas o se deja al menos el mínimo.
  const quitables = (b, horas) => (horas >= b.horas ? b.horas : Math.min(horas, b.horas - MINIMO));

  // Mete horas en los huecos libres, por orden de día (solo: únicamente en esas franjas). Devuelve las que no caben.
  function colocar(a, horas, inicio, tipo, solo = null) {
    let quedan = horas;
    for (let dia = inicio; dia < diaExamen(a) && quedan > 0; dia = sumarDias(dia, 1)) {
      if (examenes.has(dia) || diasFijos.has(dia)) continue;
      for (const franja of ['M', 'T']) {
        if (descansos.has(dia + franja) || (solo && !solo.has(dia + franja))) continue;
        const delDia = bloques.filter((b) => b.fecha === dia);
        const hueco = Math.min(plan.max_horas_dia - sumar(delDia),
          TOPE_FRANJA[franja] - sumar(delDia.filter((b) => b.franja === franja)));
        const n = Math.floor(Math.min(quedan, hueco) * 2) / 2;
        if (n <= 0) continue;
        const suyo = delDia.find((b) => b.franja === franja && b.asignatura === a.id && tocable(b));
        if (suyo) suyo.horas += n;
        else if (n >= MINIMO) {
          bloques.push({ id: crypto.randomUUID(), fecha: dia, franja, asignatura: a.id, horas: n, tipo });
        } else continue;
        quedan -= n;
      }
    }
    return quedan;
  }

  // 1. Adelantadas: se liberan sus últimos bloques de estudio.
  const sobran = [];
  const adelantadas = new Set();
  const liberadas = new Set();
  for (const [id, e] of estado) {
    if (e.cerrada || e.desfase >= 0) continue;
    adelantadas.add(id);
    let quedan = -e.desfase;
    for (const b of ordenarBloques(bloques).reverse()) {
      if (quedan <= 0) break;
      if (b.asignatura !== id || b.tipo !== 'estudio' || !tocable(b)) continue;
      const n = quitables(b, quedan);
      if (n <= 0) continue;
      quitar(b, n);
      liberadas.add(b.fecha + b.franja);
      quedan -= n;
    }
    if (quedan > 0) sobran.push({ asignatura: id, horas: quedan });
  }

  // 2. Lo liberado se ofrece primero a la más retrasada.
  const retrasadas = [...estado].filter(([, e]) => !e.cerrada && e.desfase > 0)
    .map(([id, e]) => ({ a: asignatura.get(id), horas: e.desfase }))
    .sort((x, y) => y.horas - x.horas);
  if (liberadas.size) for (const r of retrasadas) r.horas = colocar(r.a, r.horas, desde, 'estudio', liberadas);

  // 3. Los demás huecos, empezando por la que antes se examina (es la que menos sitios tiene) y,
  // si no bastan, bloques de otras que quepan después.
  const faltan = [];
  retrasadas.sort((x, y) => x.a.examen_inicio.localeCompare(y.a.examen_inicio));
  for (const { a, horas } of retrasadas) {
    const { id } = a;
    let quedan = colocar(a, horas, desde, 'estudio');
    const candidatos = bloques
      .filter((b) => b.asignatura !== id && tocable(b) && b.fecha < diaExamen(a) && !examenes.has(b.fecha)
        && !diasFijos.has(b.fecha)
        && (adelantadas.has(b.asignatura) || diaExamen(asignatura.get(b.asignatura)) > diaExamen(a)))
      .sort((x, y) => Number(adelantadas.has(y.asignatura)) - Number(adelantadas.has(x.asignatura))
        || diaExamen(asignatura.get(y.asignatura)).localeCompare(diaExamen(asignatura.get(x.asignatura)))
        || x.fecha.localeCompare(y.fecha));
    for (const { id: idBloque } of candidatos) {
      for (let n = null; quedan >= MINIMO;) {
        const b = bloques.find((x) => x.id === idBloque);
        if (!b) break;
        n = n === null ? quitables(b, quedan) : n - 0.5;
        if (n < MINIMO) break;
        if (b.horas - n > 0 && b.horas - n < MINIMO) continue;
        const antes = bloques.map((x) => ({ ...x }));
        // El sitio se ocupa antes de recolocar, para que nadie lo dé por libre.
        quitar(b, n);
        bloques.push({ id: crypto.randomUUID(), fecha: b.fecha, franja: b.franja, asignatura: id, horas: n, tipo: 'estudio' });
        if (colocar(asignatura.get(b.asignatura), n, sumarDias(b.fecha, 1), b.tipo) > 0) {
          bloques = antes;
          continue;
        }
        quedan -= n;
        break;
      }
    }
    if (quedan > 0) faltan.push({ asignatura: id, horas: quedan });
  }
  return { bloques: ordenarBloques(bloques), faltan, sobran };
}

// Convierte en "extra" las horas de más que añade un borrador respecto al plan guardado.
// Devuelve los bloques, o null si el borrador no añade horas de más a ninguna asignatura.
export function sumarAlTotal(plan, bloques, apuntes, hoy) {
  const antes = new Map(plan.bloques.map((b) => [b.id, b]));
  const estado = resumir({ ...plan, bloques }, apuntes, hoy);
  const total = (lista, id) => sumar(lista.filter((b) => b.asignatura === id));
  const demas = new Map([...estado].map(([id, e]) =>
    [id, Math.max(0, Math.min(total(bloques, id) - total(plan.bloques, id), -e.desfase))]));
  if (![...demas.values()].some((h) => h > 0)) return null;
  return bloques.map((b) => {
    const viejo = antes.get(b.id);
    const ganadas = b.horas - (viejo?.asignatura === b.asignatura ? viejo.horas : 0);
    const n = Math.min(Math.max(0, ganadas), demas.get(b.asignatura));
    if (n <= 0) return b;
    demas.set(b.asignatura, demas.get(b.asignatura) - n);
    return { ...b, extra: (b.extra || 0) + n };
  });
}

// Franjas que cambian entre dos planes: [{ fecha, franja, antes: [bloques], despues: [bloques] }].
export function diferencias(antes, despues) {
  const agrupar = (lista) => {
    const grupos = new Map();
    for (const b of lista) {
      const clave = `${b.fecha}|${ORDEN_FRANJA[b.franja]}|${b.franja}`;
      if (!grupos.has(clave)) grupos.set(clave, new Map());
      const g = grupos.get(clave);
      g.set(b.asignatura, (g.get(b.asignatura) || 0) + b.horas);
    }
    return grupos;
  };
  const a = agrupar(antes);
  const d = agrupar(despues);
  const lista = (g) => [...(g || [])].map(([asignatura, horas]) => ({ asignatura, horas }))
    .sort((x, y) => x.asignatura.localeCompare(y.asignatura));
  return [...new Set([...a.keys(), ...d.keys()])].sort()
    .map((clave) => {
      const [fecha, , franja] = clave.split('|');
      return { fecha, franja, antes: lista(a.get(clave)), despues: lista(d.get(clave)) };
    })
    .filter((c) => JSON.stringify(c.antes) !== JSON.stringify(c.despues));
}

// Tramos del plan: cada uno termina en un examen e incluye lo que hay desde el anterior.
// [{ asignatura, bloques, previstas, hechas }]
export function tramos(plan, apuntes) {
  const orden = [...plan.asignaturas].sort((x, y) => x.examen_inicio.localeCompare(y.examen_inicio));
  const lista = orden.map((a) => ({ asignatura: a, bloques: [], previstas: 0, hechas: 0 }));
  const de = (fecha, franja) => lista.find((t) => antesDelExamen(t.asignatura, fecha, franja));
  const franjas = new Map(plan.bloques.map((b) => [b.id, b]));
  for (const b of ordenarBloques(plan.bloques)) {
    const t = de(b.fecha, b.franja);
    if (t) { t.bloques.push(b); t.previstas += b.horas; }
  }
  for (const x of apuntes) {
    const b = franjas.get(x.bloque);
    const t = de(b?.fecha || x.fecha, b?.franja || 'M');
    if (t) t.hechas += x.horas;
  }
  return lista;
}
