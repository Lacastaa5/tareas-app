// Tarjeta "Hoy" de Inicio: la fecha y el tiempo en Madrid (Open-Meteo, sin clave).
// Solo se envían las coordenadas fijas de Madrid; ningún dato del usuario.

import * as db from './db.js';
import { crear, mayuscula, textoDiaLargo, textoMomento } from './formato.js';
import { hoyISO } from './tareas.js';

const URL_TIEMPO = 'https://api.open-meteo.com/v1/forecast?latitude=40.4168&longitude=-3.7038'
  + '&current=temperature_2m,weather_code,is_day'
  + '&hourly=temperature_2m,weather_code,precipitation_probability'
  + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  + '&timezone=Europe%2FMadrid&forecast_days=1';

const COPIA = 'copia-tiempo';
const MINUTOS = 30; // no se vuelve a pedir antes (salvo con "Actualizar")

// Tramos del día: horas que abarca cada uno y la hora cuya temperatura se muestra.
const TRAMOS = [
  { nombre: 'Mañana', desde: 7, hasta: 13, hora: 10 },
  { nombre: 'Tarde', desde: 14, hasta: 20, hora: 17 },
  { nombre: 'Noche', desde: 21, hasta: 23, hora: 22 },
];

// Código WMO -> [texto, icono de día, icono de noche]
function cielo(codigo, esDeDia = true) {
  const tabla = [
    [[0], 'Despejado', '☀️', '🌙'],
    [[1], 'Casi despejado', '🌤️', '🌙'],
    [[2], 'Nubes y claros', '⛅', '☁️'],
    [[3], 'Nublado', '☁️', '☁️'],
    [[45, 48], 'Niebla', '🌫️', '🌫️'],
    [[51, 53, 55, 56, 57], 'Llovizna', '🌦️', '🌧️'],
    [[61, 63, 65, 66, 67, 80, 81, 82], 'Lluvia', '🌧️', '🌧️'],
    [[71, 73, 75, 77, 85, 86], 'Nieve', '❄️', '❄️'],
    [[95, 96, 99], 'Tormenta', '⛈️', '⛈️'],
  ];
  const fila = tabla.find(([codigos]) => codigos.includes(codigo));
  if (!fila) return ['Sin dato', '🌡️'];
  return [fila[1], esDeDia ? fila[2] : fila[3]];
}

const grados = (n) => (Number.isFinite(n) ? `${Math.round(n)}°` : '–');
const maximo = (lista) => {
  const numeros = lista.filter(Number.isFinite);
  return numeros.length ? Math.max(...numeros) : null;
};

// Se queda solo con lo que se pinta (y que se guarda para cuando no haya conexión).
function resumir(r) {
  const h = r.hourly;
  return {
    dia: r.daily.time[0],
    ahora: { temp: r.current.temperature_2m, codigo: r.current.weather_code, esDeDia: r.current.is_day === 1 },
    max: r.daily.temperature_2m_max[0],
    min: r.daily.temperature_2m_min[0],
    codigo: r.daily.weather_code[0],
    lluvia: r.daily.precipitation_probability_max[0],
    tramos: TRAMOS.map((t) => ({
      nombre: t.nombre,
      temp: h.temperature_2m[t.hora],
      // El código más alto del tramo es el tiempo más adverso.
      codigo: maximo(h.weather_code.slice(t.desde, t.hasta + 1)),
      lluvia: maximo(h.precipitation_probability.slice(t.desde, t.hasta + 1)),
      esDeDia: t.nombre !== 'Noche',
    })),
  };
}

function pintar(copia, aviso = '') {
  const hoy = hoyISO();
  document.getElementById('tiempo-fecha').textContent = mayuscula(textoDiaLargo(hoy));
  const cuerpo = document.getElementById('tiempo-cuerpo');
  const nota = document.getElementById('tiempo-nota');
  const d = copia?.datos;

  // Una previsión de otro día no se enseña como si fuera la de hoy.
  if (!d || d.dia !== hoy) {
    cuerpo.replaceChildren();
    nota.textContent = aviso || 'Cargando el tiempo…';
    return;
  }

  const [texto, icono] = cielo(d.ahora.codigo, d.ahora.esDeDia);
  const ahora = crear('div', 'tiempo-ahora');
  const datos = crear('div', 'tiempo-datos');
  datos.append(
    crear('span', 'titulo', texto),
    crear('span', 'nota', `Máx. ${grados(d.max)} · Mín. ${grados(d.min)} · Lluvia ${d.lluvia ?? '–'} %`),
  );
  const simbolo = crear('span', 'tiempo-icono', icono);
  simbolo.setAttribute('aria-hidden', 'true');
  ahora.append(simbolo, crear('span', 'tiempo-grados', grados(d.ahora.temp)), datos);

  const tramos = crear('ul', 'tiempo-tramos');
  tramos.append(...d.tramos.map((t) => {
    const [estado, dibujo] = cielo(t.codigo, t.esDeDia);
    const li = crear('li');
    const marca = crear('span', 'icono', dibujo);
    marca.setAttribute('role', 'img');
    marca.setAttribute('aria-label', estado);
    li.append(
      crear('span', 'nombre', t.nombre),
      marca,
      crear('span', 'grados', grados(t.temp)),
      crear('span', 'lluvia', `💧 ${t.lluvia ?? '–'} %`),
    );
    return li;
  }));

  cuerpo.replaceChildren(ahora, tramos);
  nota.textContent = `Madrid · ${textoMomento(copia.momento)}${aviso ? ` · ${aviso}` : ''}`;
}

export async function actualizarTiempo(forzar = false) {
  const copia = (await db.obtener('ajustes', COPIA))?.valor;
  pintar(copia);
  const reciente = copia?.datos?.dia === hoyISO() && Date.now() - Date.parse(copia.momento) < MINUTOS * 60 * 1000;
  if (reciente && !forzar) return;
  try {
    const respuesta = await fetch(URL_TIEMPO, { cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!respuesta.ok) throw new Error(`Open-Meteo ${respuesta.status}`);
    const nueva = { datos: resumir(await respuesta.json()), momento: new Date().toISOString() };
    await db.guardar('ajustes', { clave: COPIA, valor: nueva });
    pintar(nueva);
  } catch (err) {
    console.warn('Tiempo:', err);
    pintar(copia, copia?.datos?.dia === hoyISO() ? 'sin conexión' : 'No se ha podido cargar el tiempo.');
  }
}
