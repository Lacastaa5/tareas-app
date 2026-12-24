# Diseño

Para verlo todo junto: abrir `muestra.html` (en local, `http://localhost:8080/muestra.html`).

## Capas
- `css/tema.css`: solo variables (colores claro y oscuro, letra, tamaños, espacios, radios, sombras, animación). Para cambiar el aspecto, empezar aquí.
- `css/piezas.css`: piezas reutilizables; solo usan variables del tema.
- `css/pantallas.css`: solo colocación de cada pantalla, sin colores ni tamaños propios.

## Piezas
| Pieza | Para qué sirve | Cómo se usa |
|---|---|---|
| Cabecera | Título de la app y fecha | `header.cabecera` con `h1` y `p.fecha`; `con-boton` para un `.boton.redondo` a la izquierda |
| Títulos | Secciones y subsecciones | `h2`, `h3` |
| Fila de título | Título con un botón o filtro a la derecha | `div.fila-titulo`; `fija` la deja arriba al desplazar un panel de detalle |
| Nota | Texto secundario o de estado | `p.nota` |
| Vacío | «No hay nada» | `p.vacio` |
| Texto largo | Respetar saltos de línea | `.texto-largo` |
| Aviso | Algo ha ido mal | `.aviso` |
| Botón | Acción secundaria (píldora con borde) | `button.boton` o `a.boton`; `disabled` lo apaga; `aria-pressed="true"` lo marca |
| Botón principal | La acción importante de la pantalla | `.boton.principal` |
| Botón suave | Acción destacada dentro de una tarjeta | `.boton.suave` |
| Botón enlace | Acción discreta junto a un título | `.boton.enlace` |
| Botón redondo | Volver y otros botones de un solo signo | `.boton.redondo` con `aria-label` |
| Botón icono | Borrar u otra acción pequeña dentro de una tarjeta | `.boton-icono` con `aria-label` |
| Acciones | Varios botones en fila | `div.acciones`; `pegada` las deja abajo a la vista |
| Etiqueta | Dato corto en píldora | `span.etiqueta`; variantes `propia`, `hora`, `atrasada`, `nueva` |
| Lista | Tarjetas en una columna | `ul.lista` con `li.tarjeta` |
| Mosaico | Dos columnas de alturas distintas (se lee de arriba abajo) | `ul.mosaico` con `li.tarjeta` |
| Tarjeta | Caja básica | `.tarjeta`; `hueca` quita el relleno |
| Tarjeta en fila | Marca a la izquierda, cuerpo y botón (lavanda; gris si hecha) | `.tarjeta.fila` (+ `hecha`) con `.tarjeta-cuerpo` (`.titulo` y `.tarjeta-pie`) |
| Pie de tarjeta | Etiquetas y fecha en línea | `div.tarjeta-pie` (si está vacío no ocupa) |
| Casilla | Marcar como hecha | `input.casilla` (checkbox) |
| Punto | Ocupa el sitio de la casilla en un evento | `span.punto` |
| Tarjeta que se toca | Toda la tarjeta abre algo | `li.tarjeta.hueca` con `button.tarjeta-boton`; `.fila` en una línea; `.mas` para «Ver más» |
| Cuándo | Fecha pequeña y gris | `span.cuando` |
| Resumen | Tarjetas de lectura: origen, título grande, detalle, fecha | `ul.lista.resumen` con `.origen`, `.titulo`, `.detalle`, `.dia` |
| Apunte | Nota del mosaico (lavanda o gris; rosa si urge) | `li.tarjeta.apunte` (+ `urgente`) con `.tarjeta-arriba` |
| Formulario | Campos y envío | `form.formulario`; `label.campo` (+ `ancho`) para campo con nombre |
| Área de texto | Texto de varias líneas | `textarea.area-texto` |
| Selector | Elegir una opción entre pocas | `div.selector` con `label` + `input type="radio"`; `varias` si no caben en una línea |
| Filtro | Píldora que se activa y desactiva | `label.filtro` con `input type="checkbox"` |
| Semana | Siete días en círculo con flechas | `.semana` con `.flecha` y `.dias` > `button.dia-semana` (`.letra`, `.numero`, `.cuantas`; `es-hoy`, `aria-pressed`) |
| Tiempo | Tiempo de ahora y por tramos, dentro de una tarjeta | `.tiempo-ahora` (`.tiempo-icono`, `.tiempo-grados`, `.tiempo-datos`) y `ul.tiempo-tramos` con `.nombre`, `.icono`, `.grados`, `.lluvia`; `a.nota` para la fuente |
| Mes | Semanas completas en casillas, con lo de cada día | `div.mes`: siete `span.letra` y `button.dia-mes` (`.numero`, `.ficha-dia`, `.cuantas` para «+2»; `es-hoy`, `otro-mes`, `aria-pressed`) |
| Color de asignatura | Un color por asignatura (1 a 7) | clase `asig-N` junto a la pieza: `.ficha-dia`, `.tramo.materia`, `.tarjeta.materia` |
| Ficha del día | Bloque pequeño de color con una palabra | `span.ficha-dia` (+ `asig-N`, `examen` o `marcado`) |
| Fila de día | Fecha y fichas en una línea que se toca | `button.fila-dia` con `.cuando` y `.ficha-dia` |
| Tarjeta de asignatura | Tarjeta con borde de color | `li.tarjeta.materia.asig-N` |
| Progreso | Horas hechas sobre el total | `progress.progreso` |
| Contador | − número + | `div.contador` con dos `.boton-icono` y un `input` |
| Cronograma | Las 24 horas de un día | `div.cronograma` con `.hora-linea`, `.tramo` (+ `materia asig-N`, `examen`, `evento`, `descanso`, `marcado`) y `.ahora`; la posición son variables CSS puestas desde JS (`js/dia.js`) |
| Tirador | Borde que se arrastra para alargar o acortar un tramo | `button.tirador` dentro de `.tramo` |
| Casilla en un tramo | Marcar cumplido | `input.casilla` dentro de `.tramo`, antes del `.asa` |
| Asa | Mueve un tramo entero arrastrándolo | `button.asa` dentro de `.tramo` |
| Hoja | Opciones pegadas abajo sin tapar lo de detrás | `div.hoja` con `.hoja-cuerpo` y `.acciones` |
| Cambios | Lista de lo que cambiaría | `ul.cambios` |
| Desplegable | Tarjeta que se abre al tocar su título | `details.desplegable` con `summary` |
| Panel desplegable | Menú flotante arriba a la izquierda | `div.panel` con `id` y `popover`; lo abre un botón con `popovertarget` |
| Panel de detalle | Pantalla completa encima de la actual | `dialog.dialogo`; en la app, `mostrarDialogo(nodos)` de `js/dialogo.js` |
| Ficha | Lista de campo y valor | `dl.ficha` con `dt` y `dd` |
| Menú de pestañas | Navegación inferior; la activa es una píldora con nombre | Lo genera `js/app.js` en `nav.menu` |

## Animaciones
- Entrar: sola, al mostrarse una `section.vista` o abrirse un `dialog.dialogo`.
- Marcar: añadir la clase `marcando` a la tarjeta y esperar a que acabe (ver `js/inicio.js`).
- Pulsar: botones y menú encogen un poco.
- Con «reducir movimiento» activado en el móvil no hay ninguna.

## Añadir una pestaña
1. Añadir `{ vista, nombre, icono, sincroniza? }` a `PESTANAS` en `js/app.js` (`icono`: trazado SVG relleno en 24×24).
2. Añadir `<section id="vista-<vista>" class="vista" hidden>` en `index.html`.
3. Con más de cinco pestañas, comprobar que el menú cabe a 360 px.

## Añadir una pieza nueva
Crearla en `css/piezas.css` (con variables de `tema.css`; si falta una, añadirla allí), apuntarla en la tabla y ponerla en `muestra.html`. Subir `VERSION` en `sw.js`.

## A tener en cuenta
- La CSP no admite atributos `style` ni fuentes o estilos externos.
- El degradado violeta y `herramientas/iconos.ps1` (icono de la app) usan los mismos tonos: si cambia uno, cambiar el otro y ejecutar el script.
