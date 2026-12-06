# Koru: pantalla de inicio y calendario

Fecha: 2026-12-06

## Intención

Hasta ahora Koru solo gestiona dinero. Ahora pasa a tener dos áreas: **Economía**, que es todo lo que existe hoy, y **Calendario**. En el calendario el usuario apunta, día a día:

- qué días trabaja y cuántas horas,
- qué días son festivos,
- qué hizo en el trabajo,
- notas y tareas personales.

Todo va en un **único calendario**, sin separar lo personal de lo profesional.

**Horario del curso (añadido el mismo día).** El usuario está en un curso de formación dual. Tiene un horario oficial desde junio de 2026 hasta septiembre de 2027 en el que cada día es de centro de formación, de empresa, mixto, festivo o vacaciones. Quiere **mirar Koru y saber al momento si trabaja**, sin tener que buscar en un calendario mensual. Por eso la pantalla principal de Calendario son **los próximos 5 días**.

**Por qué.** Lo apuntado sirve para **contar** (días trabajados, festivos, horas) y para **resumir** lo que hizo en una semana o un rango de días. El usuario quiere que Claude rellene días y redacte resúmenes manejando Koru desde el navegador integrado de Claude. El usuario escribe la contraseña y Claude usa la sesión abierta. **Koru no incorpora IA para esto.**

## Objetivos

1. Tras la contraseña, una pantalla de inicio con dos accesos: «Economía» y «Calendario».
2. **Pantalla principal: los próximos 5 días**, con si trabaja o no y cuántas horas de centro y de empresa. La vista de mes, con cada día marcado por su tipo y por si tiene contenido, pasa a ser secundaria.
3. Ficha de día con tipo, horas, registro de trabajo, notas y tareas.
4. Edición de varios días a la vez, para que rellenar un mes no exija ir día por día.
5. Resumen de semana, mes o rango: días trabajados, festivos, vacaciones, horas de centro y de empresa, y lista de registros, legible para el usuario y para Claude.
6. Los festivos del calendario cuentan también en el cálculo del corte del cuarto día hábil de «Meses».
7. Los datos del calendario se cifran, sincronizan y respaldan igual que los demás.
8. El horario del curso (jun 2026–sep 2027) queda cargado sin que el usuario rellene nada a mano.

## No objetivos (v1)

- IA dentro de Koru para rellenar o resumir. No se usa Gemini en el calendario.
- Eventos con hora de inicio y fin, recordatorios o notificaciones.
- Eventos o tareas recurrentes.
- Más tipos de día aparte de trabajo, festivo y vacaciones (por ejemplo, baja). El modelo debe permitir añadirlos después sin migrar datos.
- Hora de entrada y salida. Solo se guardan horas de centro y horas de empresa, como números.
- Incluir el horario del curso en el código o en el repositorio.
- Arrastrar las tareas pendientes de un día a otro, o una lista global de tareas.
- Integración con Google Calendar u otros calendarios externos.

## Antiobjetivos (fallaría aunque funcione)

- Que el calendario toque o altere los datos económicos, salvo los festivos en el corte del ciclo (objetivo 6).
- Que los datos del calendario salgan del dispositivo sin cifrar o vayan a un servicio nuevo. El horario personal tampoco puede quedar en el repositorio.
- Que para saber si trabaja mañana tenga que abrir el mes y buscar el día.
- Que Claude no pueda manejarlo desde el navegador: controles sin etiqueta accesible, acciones que solo funcionan con gestos, o un rellenado masivo que obligue a hacer clic día por día.
- Que entrar en Economía cueste más que hoy. Debe bastar un toque desde el inicio.

## Restricciones

- Hay que mantener la pila actual: React + TypeScript + Vite, sin router y sin dependencias nuevas.
- Los datos van en la misma copia cifrada (`CloudSnapshot` en `src/storage.ts`, AES-GCM, `/api/sync`). Se fusionan con el mismo sistema de versiones (`updatedAt`) y borrados (`DeletionLog`).
- Hay que tener en cuenta el límite de `localStorage` (~5 MB) y `MAX_CLOUD_PLAINTEXT_BYTES`. El calendario solo guarda texto, así que su tamaño es pequeño frente a las fotos de tickets.
- La interfaz está en español y debe funcionar en móvil, que es el uso principal de Koru (PWA). La vista de mes tiene que caber en 375 px de ancho.
- El modo sin conexión (`OFFLINE_SESSION`) debe seguir funcionando: los cambios del calendario se guardan en local y se sincronizan después.

## Enfoques considerados

| Enfoque | Qué supone | Decisión |
|---|---|---|
| **Misma copia cifrada + navegación con estado en `App.tsx`** | Se añade una colección más al snapshot. El inicio es un estado `area: 'home' \| 'economy' \| 'calendar'`. | **Elegido.** Reutiliza cifrado, fusión, borrados y respaldo, y no añade dependencias. |
| Copia cifrada separada para el calendario | Segunda clave de almacenamiento y segunda sincronización. | Descartado: duplica sincronización, conflictos y copias de seguridad sin aportar nada. |
| Añadir React Router | Rutas `/`, `/economia`, `/calendario`. | Descartado: una dependencia para tres pantallas, cuando Koru no usa rutas. |

Sobre cómo se rellena y se resume, el usuario descartó tres opciones: IA en Koru (Gemini), exportar e importar texto a mano, y la combinación de ambas. Eligió que Claude maneje la ventana. Por eso pesan tanto la edición masiva y una vista de resumen legible.

## Lo que decidió el usuario

- Un único calendario. En la pantalla de inicio se llama «Calendario».
- Se cuentan **días y horas**.
- Se mantiene todo lo anterior (notas, tareas, «Qué hice», resúmenes) y se añaden el horario del curso y la vista de próximos 5 días como pantalla principal.
- Aprobó los puntos sobre el horario: 5 días, horas de centro y de empresa, vacaciones y carga mediante copia de seguridad.
- El propósito es contar y resumir, y lo hará Claude desde la ventana, sin IA dentro de Koru.
- La contraseña la escribe siempre el usuario.

## Decisiones propuestas por Claude (el usuario puede corregirlas)

- **Tipos de día:** `work` (trabajo), `holiday` (festivo), `vacation` (vacaciones) o sin marcar. Se guardan como cadena para poder añadir tipos más adelante.
- **Horas:** cada día de trabajo tiene **horas de centro** y **horas de empresa**. Son números decimales opcionales de 0 a 24, en pasos de 0,25, y su suma no puede pasar de 24. Al marcar un día como trabajo se rellenan con la **jornada por defecto**, que al principio es 0 h de centro y 8 h de empresa y se puede cambiar en un ajuste del calendario. Un día de trabajo sin horas cuenta como día trabajado y suma 0 h. El resumen indica cuántos días no tienen horas.
- **Próximos 5 días:** son 5 días naturales seguidos desde hoy, fines de semana incluidos. Cada línea muestra:
  - Trabajo: «Centro 4 h + Empresa 4 h», sin mostrar la parte que sea 0 h.
  - Festivo: «Festivo · no trabajas».
  - Vacaciones: «Vacaciones · no trabajas».
  - Sábado o domingo sin tipo: «Fin de semana · no trabajas».
  - Día laborable sin tipo: «Sin horario».
  - Un punto si el día tiene notas, tareas o registro.
  
  Hoy aparece destacado. Se actualiza cuando cambia la fecha, igual que el `today` de `App.tsx`.
- **El resumen muestra «Qué hice» de cualquier día que lo tenga**, sea del tipo que sea.
- **Periodo del resumen:** mes natural, semana de lunes a domingo, o rango libre. No se usa el ciclo del día 25 de Economía.
- **Festivos y «Meses»** *(confirmado por el usuario)*: los festivos del calendario cuentan exactamente igual que los de «Meses», también en meses pasados y en la fecha de cobro «cuarto día hábil». Pueden cambiar a qué mes pertenece un movimiento si el festivo cae en el tramo del corte. El corte hábil usa la **unión** de los festivos de `MonthCycle.holidays` y los días `holiday` del calendario. La lista de «Meses» se mantiene y muestra también los del calendario, sin poder quitarlos desde ahí, con una nota de que vienen del calendario. No se copia nada entre las dos listas.
- **Carga del horario:** Claude transcribe la imagen del horario (o el Excel, si el usuario lo aporta) y enseña al usuario la lista de días para que la revise. Después genera un archivo de copia de Koru (`BackupData`, versión 1, con `calendarDays` y el resto de colecciones vacías) **fuera del repositorio**, y el usuario lo importa con «Recuperar copia». La importación combina los datos sin borrar nada. Los tipos de la hoja se traducen así:
  - Tipo 1 y Tipo 4 → trabajo, 6 h centro.
  - Tipo 2 → trabajo, 8 h empresa.
  - Tipo 3 → trabajo, 4 h centro + 4 h empresa.
  - Rojo → festivo.
  - Morado → vacaciones.
  - Sin color → sin registro.
- **Fines de semana:** no se marcan solos. En la edición masiva hay una casilla «Solo lunes a viernes», activada por defecto.
- **Al entrar:** después de la contraseña siempre aparece el inicio. Dentro de la sesión, cada área tiene un botón «Inicio». «Cerrar sesión» está en el inicio y sigue también en Ajustes de Economía.

## Diseño

### Modelo de datos (`src/types.ts`)

```ts
type CalendarDayKind = 'work' | 'holiday' | 'vacation'

interface CalendarTask { id: string, text: string, done: boolean }

interface CalendarDay {
  id: string            // = date, 'YYYY-MM-DD': un registro por fecha
  date: string
  kind: CalendarDayKind | null
  centerHours: number | null   // horas en el centro de formación
  companyHours: number | null  // horas en la empresa
  workLog: string       // lo que hizo en el trabajo
  notes: string
  tasks: CalendarTask[]
  createdAt: number
  updatedAt: number
}

interface CalendarSettings { defaultCenterHours: number, defaultCompanyHours: number, updatedAt: number }
```

- Las horas de un día que no es de trabajo son siempre `null`.
- Un día sin tipo, sin horas, sin texto y sin tareas **no se guarda**. Si se vacía, se elimina y queda registrado en `deletions.calendarDays`.
- La fusión es a nivel de día y gana el `updatedAt` más reciente, igual que en `mergeCollection`. Si se edita el mismo día en dos dispositivos sin sincronizar, gana la última edición del día completo. Se acepta en la v1.

### Almacenamiento y sincronización (`src/storage.ts`)

- Nuevas claves: `koru.calendar.v1` (días) y `koru.calendar-settings.v1`.
- `CloudSnapshot` gana `calendarDays?: CalendarDay[]` y `calendarSettings?: CalendarSettings`. `DeletionLog` gana `calendarDays`.
- `normalizeSnapshot`, `mergeSnapshots`, `localSnapshot`, `saveSnapshotLocally` y `syncToCloud` incluyen el calendario. Los días se validan con un `validCalendarDay`. Para los ajustes gana el `updatedAt` mayor.
- Las copias antiguas sin calendario siguen cargando, porque los campos son opcionales.
- `BackupData` incluye `calendarDays` y `calendarSettings`, y al importar se combinan igual que el resto.

### Navegación (`src/App.tsx`)

- Estado `area: 'home' | 'economy' | 'calendar'`, que vale `'home'` al autenticarse.
- `home`: componente `HomeScreen` con dos tarjetas grandes, Economía y Calendario. Cada una muestra un dato breve: el disponible en Economía y las horas del mes en Calendario. Abajo, el estado de sincronización y «Cerrar sesión».
- `economy`: el `Dashboard` actual, con un botón «Inicio» en la cabecera.
- `calendar`: componente `CalendarView`, que se abre en la vista de próximos 5 días.
- La tarjeta Calendario del inicio muestra cómo es hoy: «Hoy: Centro 4 h + Empresa 4 h» o «Hoy no trabajas».

### Calendario (`src/CalendarView.tsx` y componentes auxiliares)

**Próximos 5 días** (vista por defecto)
- Lista de 5 filas, cada una un `<button>` que abre la ficha del día. El texto sigue lo descrito en «Próximos 5 días».
- Debajo, los botones «Ver mes», «Editar varios días» y «Resumen».

**Vista de mes** (secundaria, con un botón «Próximos días» para volver)
- Selector de mes (se puede reutilizar `MonthPicker` si encaja).
- Cuadrícula de lunes a domingo. Cada celda muestra el número del día, el color del tipo (trabajo, festivo o vacaciones), las horas si las hay y un punto si tiene notas, tareas o registro. Hoy aparece resaltado.
- Debajo de la cuadrícula, los contadores del mes: días trabajados, festivos, días de vacaciones y horas de centro, de empresa y en total.
- Cada celda es un `<button>` con `aria-label` completo, por ejemplo «Lunes 7 de diciembre, trabajo, centro 4 h, empresa 4 h, con registro».

**Ficha del día** (al tocar una celda)
- Tipo: cuatro botones de opción: Sin marcar / Trabajo / Festivo / Vacaciones.
- Horas centro y Horas empresa: dos campos numéricos, visibles solo si es Trabajo y rellenados con la jornada por defecto.
- «Qué hice»: área de texto, visible si es Trabajo **o si ya tiene texto**. Así, cambiar el tipo nunca oculta ni borra un registro. Al cambiar de Trabajo a otro tipo se borran las horas y se conserva el texto. *(Decisión de Claude.)*
- Notas: área de texto.
- Tareas: lista con casillas, campo «Añadir tarea» y botón para borrar cada una.
- Botones «Guardar» y «Cancelar», y «Día anterior» y «Día siguiente» para recorrer días sin cerrar la ficha. **Día anterior y Día siguiente guardan los cambios antes de moverse**, sin pedir confirmación. *(Decisión de Claude.)*
- Todos los campos llevan `<label>`. No hay acciones que dependan de gestos.

**Edición de varios días**
- Botón «Editar varios días» que abre un formulario con: Desde, Hasta, Tipo (Trabajo / Festivo / Vacaciones / Quitar tipo), Horas centro y Horas empresa (opcionales) y la casilla «Solo lunes a viernes».
- Antes de aplicar se ve una vista previa: «Se marcarán 9 días como Trabajo, centro 4 h + empresa 4 h».
- No toca registros, notas ni tareas. Solo cambia tipo y horas.
- **Días que ya tienen otro tipo:** por defecto se saltan, así un «Trabajo» masivo no pisa festivos. La casilla «Sobrescribir días ya marcados» viene desactivada; si se activa, también se cambian. La vista previa lo indica: «9 días → Trabajo, 1 omitido (festivo)». *(Decisión de Claude.)*
- **Horas vacías:** si el tipo es Trabajo, cada día recibe la jornada por defecto. Si un día ya era de trabajo y tenía horas, se conservan. *(Decisión de Claude.)*
- Con «Quitar tipo» se borran tipo y horas. El día se elimina si se queda vacío.

**Resumen**
- Botón «Resumen» que permite elegir Semana (la semana del día seleccionado), Mes (el mes visible) o Rango (Desde/Hasta).
- Muestra:
  - Días trabajados, festivos, días de vacaciones, horas de centro, horas de empresa, horas totales, media de horas por día trabajado y días de trabajo sin horas.
  - Una lista cronológica con una línea por día que tenga contenido: fecha, tipo, horas y el texto «Qué hice». Las notas y las tareas aparecen debajo, en secundario.
- Botón «Copiar resumen» que copia el resumen como texto plano al portapapeles.
- La vista es texto semántico (encabezados y listas), para que Claude la lea con `get_page_text` sin capturas.

### Lógica pura (`src/calendar.ts`) y pruebas

- Funciones puras: `upcomingDays(days, today, count)`, `dayStatusText(day, date)`, `isEmptyDay`, `upsertDay`, `applyBulkEdit(days, range, options)`, `summarize(days, from, to)`, `weekRange(date)`, `monthRange(month)`, `calendarHolidays(days)` y `summaryText(summary)`.
- `monthlyBudget.ts`: el corte hábil acepta festivos extra, o recibe ya la unión con los del calendario. El builder decide cuál de las dos.
- Pruebas nuevas en `tests/calendar.test.mjs`:
  - edición masiva con y sin fines de semana,
  - limpieza de días vacíos,
  - suma de horas de centro y de empresa con decimales, y días sin horas,
  - próximos 5 días cruzando fin de mes y fin de semana, y el texto de cada tipo,
  - límites de semana y mes,
  - fusión con borrados,
  - festivos del calendario aplicados al corte.

### Estilo

- Mismo sistema visual que Koru: las variables y temas claro y oscuro de `styles.css`.
- Colores de tipo de día con contraste suficiente en los dos temas. Además del color, cada celda lleva un indicador de texto o icono, para que no dependa solo del color.

## Lo que queda al builder

- Cómo dividir los componentes y los nombres internos.
- Si `syncToCloud` pasa a recibir un objeto en vez de argumentos posicionales. Ya tiene siete y el calendario añade dos más. Se recomienda que sí.
- Los detalles visuales: tamaños, colores exactos y animaciones, dentro del estilo actual.
- Cómo hacer llegar la unión de festivos a `monthlyBudget.ts`.
- Actualizar el README con una sección sobre el calendario.
