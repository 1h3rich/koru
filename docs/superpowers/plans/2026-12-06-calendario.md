# Inicio y Calendario: plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: usa superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`) para seguir el progreso.

**Objetivo:** Añadir a Koru una pantalla de inicio (Economía / Calendario) y un calendario cifrado con la siguiente información:
- los próximos 5 días,
- horas de centro y de empresa,
- notas, tareas y «Qué hice»,
- edición de varios días a la vez,
- resúmenes,
- festivos compartidos con «Meses»,
- el horario del curso cargado mediante copia de seguridad.

**Arquitectura:** La lógica va en funciones puras en `src/calendar.ts`, probadas con `node --test`. Los datos se añaden como una colección más del `CloudSnapshot` cifrado, con la misma fusión por `updatedAt` y el mismo registro de borrados. La navegación es un estado `area` en `App.tsx`, sin router.

**Tecnologías:** React + TypeScript + Vite, `node:test` con importación directa de `.ts` (Node 24).

**Especificación:** `docs/superpowers/specs/2026-12-06-calendario-design.md`. Léela junto a este plan.

## Restricciones globales

- No se añaden dependencias ni router.
- `src/calendar.ts` solo usa `import type`, sin importaciones en tiempo de ejecución, porque Node la carga directamente en las pruebas. Solo se permite sintaxis TS borrable: nada de `enum` ni de propiedades de parámetro.
- Las fechas son cadenas `'YYYY-MM-DD'`. Para calcular se usan fechas UTC (`new Date(date + 'T00:00:00Z')`, `getUTCDay`), igual que en `monthlyBudget.ts`.
- Las horas van de 0 a 24, en múltiplos de 0,25. La suma de centro y empresa no puede pasar de 24. Si el día no es `work`, las horas son `null`.
- La jornada por defecto es de 0 h de centro y 8 h de empresa.
- Toda la interfaz está en español. Cada control lleva `<label>` o `aria-label`. Ninguna acción depende de gestos.
- Debe verse bien en 375 px de ancho, con los temas claro y oscuro de `styles.css`.
- El horario personal **nunca** se guarda dentro del repositorio.
- Antes de cada commit se ejecutan `npm test`, `npm run lint` y `npm run build`, y deben pasar los tres.

## Puntos de revisión

1. **Cambio de mes y de año en los próximos 5 días.** Desde el 29 de diciembre deben salir 29, 30 y 31 de diciembre, y 1 y 2 de enero. Va en la tarea 2.
2. **Horas con coma decimal** («7,5»). Deben guardarse como 7,5 y nunca como 75 ni como `NaN`. Se reutiliza `DecimalInput` y se comprueba en la tarea 7.
3. **Copias antiguas sin calendario.** Deben seguir importándose y cargándose sin errores. Va en las tareas 1 y 5.
4. **Vaciar un día.** Debe borrarse también en los otros dispositivos y no reaparecer al sincronizar. Va en las tareas 1 y 5.
5. **Un festivo que está a la vez en «Meses» y en el calendario.** Si se quita de uno de los dos, el otro tiene que seguir contando. Va en la tarea 4.

---

### Tarea 1: Modelo de datos, validación, guardado de días y fusión

**Archivos:**
- Modificar: `src/types.ts` (añadir los tipos de la especificación, sección «Modelo de datos»)
- Crear: `src/calendar.ts`
- Prueba: `tests/calendar.test.mjs`

**Interfaces:**
- Produce (en `types.ts`): `CalendarDayKind`, `CalendarTask`, `CalendarDay`, `CalendarSettings`, exactamente como en la especificación.
- Produce (en `calendar.ts`):
  - `DEFAULT_CALENDAR_SETTINGS: CalendarSettings`, con `{ defaultCenterHours: 0, defaultCompanyHours: 8, updatedAt: 0 }`.
  - `validCalendarDay(value: unknown): value is CalendarDay`
  - `validCalendarSettings(value: unknown): value is CalendarSettings`
  - `emptyDay(date: string, now: number): CalendarDay`
  - `isEmptyDay(day: CalendarDay): boolean`
  - `withKind(day: CalendarDay, kind: CalendarDayKind | null, settings: CalendarSettings): CalendarDay`
  - `upsertDay(days: CalendarDay[], day: CalendarDay): CalendarDay[]`
  - `mergeCalendarDays(first: CalendarDay[], second: CalendarDay[], deletions: Record<string, number>): CalendarDay[]`
  - `calendarHolidays(days: CalendarDay[]): string[]`
  - `dayTotalHours(day: CalendarDay): number`

- [ ] **Paso 1: Escribir las pruebas que deben fallar**

En `tests/calendar.test.mjs`, con un ayudante `day(date, extra)` que construye un `CalendarDay` válido:
- `validCalendarDay`:
  - acepta un día de trabajo con `centerHours: 4, companyHours: 4`;
  - rechaza: `id !== date`, fecha `'2026-13-01'`, `kind: 'sick'`, `centerHours: 7.3` (no es múltiplo de 0,25), `centerHours: 20, companyHours: 8` (suman más de 24), `kind: 'holiday', companyHours: 8` y `tasks: [{ id: 'a', text: 1 }]`.
- `isEmptyDay`:
  - es `true` para `emptyDay('2026-12-07', 1)`;
  - es `false` si hay notas `'x'`, una tarea o `kind: 'vacation'`;
  - es `true` si las notas solo tienen espacios `'  '`.
- `withKind`:
  - de `null` a `'work'` aplica 0 h de centro y 8 h de empresa;
  - de `'work'` (4 h + 4 h, `workLog: 'migración'`) a `'holiday'` deja las dos horas en `null` y mantiene `workLog === 'migración'`;
  - de `'work'` a `'work'` conserva las horas que ya tenía.
- `upsertDay`:
  - inserta y ordena por fecha de forma ascendente;
  - sustituye el día con el mismo `id`;
  - si recibe un día vacío, lo elimina del array.
- `mergeCalendarDays`:
  - gana la versión con el `updatedAt` mayor;
  - un borrado con `deletions['2026-12-07'] = 50` elimina el día si su `updatedAt` es 40, y lo conserva si es 60.
- `calendarHolidays` devuelve solo las fechas `holiday`, ordenadas y sin incluir las de `vacation`.
- `dayTotalHours` da 8 para 4 + 4, da 0 para `null` + `null` y da 7,5 para 3,25 + 4,25.

- [ ] **Paso 2:** Ejecuta `node --test tests/calendar.test.mjs`. Debe fallar con un error de módulo no encontrado.
- [ ] **Paso 3:** Añade los tipos a `src/types.ts` e implementa las funciones en `src/calendar.ts`. `mergeCalendarDays` sigue la misma semántica que `mergeCollection` de `storage.ts`.
- [ ] **Paso 4:** Ejecuta `npm test`. Debe pasar todo.
- [ ] **Paso 5:** Commit: `Add calendar day model, validation and merge`.

### Tarea 2: Próximos días, textos de estado y rangos

**Archivos:** Modificar `src/calendar.ts` y `tests/calendar.test.mjs`.

**Interfaces:**
- Consume: lo que produce la tarea 1.
- Produce:
  - `addDays(date: string, offset: number): string`
  - `isWeekend(date: string): boolean`
  - `upcomingDays(days: CalendarDay[], today: string, count: number): { date: string, day: CalendarDay | null }[]`
  - `dayStatusText(day: CalendarDay | null, date: string): string`
  - `hasContent(day: CalendarDay | null): boolean`, que es `true` si el día tiene `workLog`, notas o tareas.
  - `weekRange(date: string): { from: string, to: string }`, de lunes a domingo.
  - `monthRange(month: string): { from: string, to: string }`
  - `formatDayLabel(date: string): string`, por ejemplo «Lunes 7 de diciembre». Usa `Intl` `es-ES` en UTC con la primera letra en mayúscula.

- [ ] **Paso 1: Escribir las pruebas que deben fallar**
  - `upcomingDays([], '2026-12-29', 5)` devuelve las fechas `['2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02']` y en todas `day: null`.
  - `dayStatusText` devuelve exactamente:
    - con 4 h + 4 h: `'Centro 4 h + Empresa 4 h'`;
    - con 0 + 8: `'Empresa 8 h'`;
    - con 6 + `null`: `'Centro 6 h'`;
    - con 3,5 + 0: `'Centro 3,5 h'`;
    - trabajo sin horas: `'Trabajo'`;
    - festivo: `'Festivo · no trabajas'`;
    - vacaciones: `'Vacaciones · no trabajas'`;
    - `null` en `'2026-12-12'` (sábado): `'Fin de semana · no trabajas'`;
    - `null` en `'2026-12-14'` (lunes): `'Sin horario'`.
  - `weekRange('2026-12-10')` da `{ from: '2026-12-07', to: '2026-12-13' }` y `weekRange('2026-12-13')` da lo mismo.
  - `monthRange('2027-02')` da `{ from: '2027-02-01', to: '2027-02-28' }`.
  - `formatDayLabel('2026-12-07')` da `'Lunes 7 de diciembre'`.
- [ ] **Paso 2:** Ejecuta `npm test`. Deben fallar las pruebas nuevas.
- [ ] **Paso 3:** Implementa las funciones. Los números se escriben con coma decimal (`Intl.NumberFormat('es-ES')`).
- [ ] **Paso 4:** Ejecuta `npm test`. Debe pasar todo.
- [ ] **Paso 5:** Commit: `Add upcoming days and day status text`.

### Tarea 3: Editar varios días y resumen

**Archivos:** Modificar `src/calendar.ts` y `tests/calendar.test.mjs`.

**Interfaces:**
- Consume: lo que producen las tareas 1 y 2.
- Produce:
  - `interface BulkEdit { from: string, to: string, kind: CalendarDayKind | 'clear', centerHours: number | null, companyHours: number | null, weekdaysOnly: boolean, overwrite: boolean }`
  - `applyBulkEdit(days: CalendarDay[], edit: BulkEdit, settings: CalendarSettings, now: number): { days: CalendarDay[], changed: string[], skipped: { date: string, kind: CalendarDayKind }[] }`
  - `interface CalendarSummary { from: string, to: string, workedDays: number, holidays: number, vacationDays: number, centerHours: number, companyHours: number, totalHours: number, averageHours: number | null, workDaysWithoutHours: number, entries: CalendarDay[] }`
  - `summarize(days: CalendarDay[], from: string, to: string): CalendarSummary`. `entries` son los días del rango que no están vacíos, en orden ascendente.
  - `summaryText(summary: CalendarSummary): string`

**Reglas de `applyBulkEdit`** (las fija la especificación):
- El rango incluye las dos fechas. Con `weekdaysOnly`, el sábado y el domingo quedan fuera del rango (no cuentan como omitidos).
- Si el día ya tiene otro tipo y `overwrite` es `false`, se añade a `skipped`. Para `kind: 'clear'` nunca se omite nada.
- Con `work`:
  - si se dan horas, se usan esas;
  - si no se dan y el día ya era de trabajo, se conservan las suyas;
  - en otro caso, se aplica la jornada por defecto.
  - Si se da solo una de las dos horas, la otra se toma de la regla anterior.
- Con `holiday` o `vacation`, las horas pasan a `null`.
- Con `clear`, el tipo y las horas pasan a `null`, y el día se elimina si queda vacío (usa `upsertDay`).
- `workLog`, `notes` y `tasks` no se tocan nunca.
- `changed` solo incluye los días que han cambiado de verdad. Esos días reciben `updatedAt = now`, y los que se crean reciben además `createdAt = now`.

- [ ] **Paso 1: Escribir las pruebas que deben fallar**
  - Del 7 al 13 de diciembre de 2026, `work`, sin horas, `weekdaysOnly: true`: `changed` tiene 5 fechas y en todas se aplica 0 h de centro + 8 h de empresa.
  - El mismo rango con el día 8 ya festivo y `overwrite: false`: `skipped` es `[{ date: '2026-12-08', kind: 'holiday' }]` y el día 8 sigue siendo festivo. Con `overwrite: true`, el día 8 pasa a trabajo.
  - Un día de trabajo con 4 h + 4 h y una edición `work` sin horas: conserva 4 h + 4 h y no aparece en `changed`.
  - `work` con `centerHours: 6, companyHours: null` sobre un día nuevo: queda en 6 h de centro y 8 h de empresa (la jornada por defecto rellena la que falta).
  - `clear` sobre un día festivo que tiene notas `'x'`: queda `kind: null` y se conservan las notas. Sobre un día festivo sin nada más, el día desaparece del array.
  - `summarize` en una semana con 3 días de trabajo (4+4, 0+8 y sin horas), 1 festivo y 1 de vacaciones da:
    - `workedDays` 3, `holidays` 1, `vacationDays` 1;
    - `centerHours` 4, `companyHours` 12, `totalHours` 16;
    - `averageHours` 16/3;
    - `workDaysWithoutHours` 1.
  - `summarize` sin días de trabajo da `averageHours === null`.
  - `summaryText` contiene la línea `'Días trabajados: 3 · Festivos: 1 · Vacaciones: 1'`, la línea `'Horas: centro 4 h · empresa 12 h · total 16 h'`, y una línea por día de `entries` que empieza por `formatDayLabel(date)`. El `workLog` va en una línea `'  Qué hice: …'`, las notas en `'  Notas: …'` y las tareas en `'  Tareas: [x] a; [ ] b'`.
- [ ] **Paso 2:** Ejecuta `npm test`. Deben fallar las pruebas nuevas.
- [ ] **Paso 3:** Implementa las funciones. La primera línea de `summaryText` es `Resumen del {formatDayLabel(from)} al {formatDayLabel(to)}`.
- [ ] **Paso 4:** Ejecuta `npm test`. Debe pasar todo.
- [ ] **Paso 5:** Commit: `Add bulk day editing and calendar summaries`.

### Tarea 4: Festivos del calendario en «Meses»

**Archivos:**
- Modificar: `src/monthlyBudget.ts`, `src/MonthsPanel.tsx`
- Prueba: `tests/monthly-budget.test.mjs`

**Interfaces:**
- Produce: `withCalendarHolidays(budget: MonthlyBudget, holidays: string[]): MonthlyBudget`, en `monthlyBudget.ts`. Devuelve el presupuesto con `cycle.holidays` = la unión ordenada y sin duplicados de `cycle.holidays` (o de `defaultMonthCycle` si no hay `cycle`) y `holidays`. Si `holidays` está vacío, devuelve el mismo objeto.
- `MonthsPanel` recibe dos props nuevas: `ownHolidays: string[]` y `calendarHolidays: string[]`.

- [ ] **Paso 1: Escribir las pruebas que deben fallar**
  - Con `cutoff: 'fourth-business-day'` y el último lunes hábil de un mes marcado como festivo solo en el calendario, `getBudgetMonth` da el mismo resultado que si ese festivo estuviera en `cycle.holidays`. Toma como referencia una prueba de corte hábil que ya exista en `tests/monthly-budget.test.mjs`.
  - `withCalendarHolidays(b, ['2026-12-08'])` cuando `b.cycle.holidays` ya incluye `'2026-12-08'` da `['2026-12-08']`, sin duplicar.
  - `withCalendarHolidays(b, [])` devuelve el mismo `b`.
- [ ] **Paso 2:** Ejecuta `npm test`. Deben fallar las pruebas nuevas.
- [ ] **Paso 3:** Implementa `withCalendarHolidays`. En `MonthsPanel`, `CycleSettings` muestra los festivos de `calendarHolidays` en la misma lista, con el texto «del calendario» y sin botón de quitar. Al añadir o quitar un festivo, el nuevo `cycle.holidays` se calcula **a partir de `ownHolidays`**, nunca de la unión, para que no se copien en «Meses» los del calendario. El botón «Añadir festivo» se desactiva si la fecha ya está en cualquiera de las dos listas.
- [ ] **Paso 4:** Ejecuta `npm test`, `npm run lint` y `npm run build`. Deben pasar los tres. La compilación fallará en `Dashboard` mientras no se le pasen las props; añádelas en la tarea 6 o pásalas ya como `[]` de forma provisional.
- [ ] **Paso 5:** Commit: `Count calendar holidays in the monthly cutoff`.

### Tarea 5: Guardado, sincronización y copias de seguridad

**Archivos:** Modificar `src/storage.ts`, `src/BackupPanel.tsx` y `src/App.tsx` (solo la llamada a `syncToCloud` y la combinación al importar).

**Interfaces:**
- Consume: `validCalendarDay`, `validCalendarSettings`, `mergeCalendarDays` y `DEFAULT_CALENDAR_SETTINGS`, de la tarea 1.
- Produce:
  - `interface SyncState { transactions, reserveMovements, loans, futureSavings: FutureSavingsPlan | null, transactionDraft: TransactionFormDraftRecord | null, fixedExpenses, monthlyBudget?: MonthlyBudget, calendarDays: CalendarDay[], calendarSettings: CalendarSettings }`
  - `syncToCloud(state: SyncState): Promise<void>`. Sustituye a la firma posicional y mantiene el mismo comportamiento.
  - `loadCalendarDays(): CalendarDay[]` y `loadCalendarSettings(): CalendarSettings`, con las claves `koru.calendar.v1` y `koru.calendar-settings.v1`.
  - `CloudSnapshot.calendarDays?` y `CloudSnapshot.calendarSettings?`.
  - `DeletionLog.calendarDays`.
  - `BackupData.calendarDays?` y `BackupData.calendarSettings?`.

- [ ] **Paso 1:** Amplía `storage.ts`:
  - `emptyDeletions`, `normalizeSnapshot` (filtra con `validCalendarDay`), `mergeDeletionLogs` (añade `'calendarDays'` a la lista de claves), `mergeSnapshots` (usa `mergeCalendarDays`; en los ajustes gana el `updatedAt` mayor), `localSnapshot`, `saveSnapshotLocally` y `recordMissingIds` para `calendarDays`, de modo que un día vaciado quede registrado como borrado.
  - Cambia `syncToCloud` a `SyncState` y actualiza la única llamada, que es `sync()` en `App.tsx`.
- [ ] **Paso 2:** En `BackupPanel`:
  - la copia incluye `calendarDays` y `calendarSettings`;
  - la validación de la importación acepta archivos sin esos campos, y si los trae, exige que cada día pase `validCalendarDay` y que los ajustes pasen `validCalendarSettings`.
  
  `importBackup` en `App.tsx` combina `calendarDays` con la misma función `combine`, y en los ajustes gana el `updatedAt` mayor.
- [ ] **Paso 3:** Ejecuta `npm test`, `npm run lint` y `npm run build`. Deben pasar los tres.
- [ ] **Paso 4:** Commit: `Store and sync calendar in the encrypted snapshot`.

### Tarea 6: Pantalla de inicio y navegación

**Archivos:**
- Crear: `src/HomeScreen.tsx`, `src/homeSummary.ts`
- Modificar: `src/App.tsx`, `src/Dashboard.tsx`, `src/styles.css`

**Interfaces:**
- Consume: `dayStatusText` y `upcomingDays` (tarea 2), `withCalendarHolidays` y `calendarHolidays` (tareas 4 y 1), y `loadCalendarDays` y `loadCalendarSettings` (tarea 5).
- Produce:
  - `getHomeBalance(transactions, loans, reserveMovements, budget, today): number`, en `homeSummary.ts`. Es el mismo cálculo que `balance` en `Dashboard.tsx` (ledger sin reservas enlazadas, con `withFixedPaymentMovements` y `getAvailableBalance`). `Dashboard` pasa a usarlo para que los dos cálculos no se separen.
  - `HomeScreen` con las props `{ balance: number, todayStatus: string, syncStatus: SyncStatus, onOpen: (area: 'economy' | 'calendar') => void, onLogout: () => void }`.
  - `Dashboard` recibe tres props nuevas: `onHome: () => void`, `ownHolidays: string[]` y `calendarHolidays: string[]`.
  - `App` expone `saveCalendar(nextDays: CalendarDay[], nextSettings: CalendarSettings, message: string): boolean`.

- [ ] **Paso 1:** En `App.tsx`:
  - añade el estado `calendarDays`, `calendarSettings` y `area`, con `'home'` como valor inicial y también al autenticarse;
  - carga el calendario en `authenticatedWith` y en cualquier otro sitio donde se aplique un `CloudSnapshot`;
  - calcula con `useMemo` `effectiveBudget = withCalendarHolidays(monthlyBudget, calendarHolidays(calendarDays))` y úsalo en `recordIncomeReceipt`, en `withFixedPaymentMovements` y en la prop `monthlyBudget` de `Dashboard`. Guardar el presupuesto sigue usando los cambios en crudo;
  - `sync()` incluye el calendario actual.
- [ ] **Paso 2:** En `HomeScreen`:
  - dos tarjetas `<button>` grandes: «Economía» con el disponible en euros y «Calendario» con «Hoy: {dayStatusText}»;
  - abajo, el estado de sincronización y «Cerrar sesión».
  
  En la cabecera de `Dashboard`, añade el botón «Inicio».
- [ ] **Paso 3:** Ejecuta `npm test`, `npm run lint` y `npm run build`. Deben pasar los tres.
- [ ] **Paso 4:** Commit: `Add home screen to choose economy or calendar`.

### Tarea 7: Vista de Calendario: próximos 5 días, mes y ficha del día

**Archivos:**
- Crear: `src/CalendarView.tsx`, `src/CalendarDaySheet.tsx`
- Modificar: `src/App.tsx` (para mostrar `CalendarView` cuando `area === 'calendar'`), `src/styles.css`

**Interfaces:**
- Consume: las funciones de las tareas 1 y 2, y `saveCalendar` de la tarea 6.
- `CalendarView` tiene las props `{ days: CalendarDay[], settings: CalendarSettings, today: string, onSave: (days: CalendarDay[], settings: CalendarSettings, message: string) => boolean, onHome: () => void }` y el estado interno `view: 'upcoming' | 'month' | 'bulk' | 'summary'`.

- [ ] **Paso 1:** Vista de próximos días:
  - 5 filas `<button>` con `formatDayLabel`, «Hoy»/«Mañana» delante cuando corresponda, `dayStatusText` y un punto si `hasContent`;
  - la fila de hoy, destacada;
  - debajo, los botones «Ver mes», «Editar varios días» y «Resumen»;
  - un ajuste «Jornada por defecto» con dos `DecimalInput` (centro y empresa).
- [ ] **Paso 2:** Vista de mes:
  - `MonthPicker`;
  - cuadrícula de lunes a domingo con celdas `<button>`. El `aria-label` de cada celda sigue el formato de la especificación;
  - el color del tipo va acompañado de una inicial visible: T, F o V;
  - contadores del mes, con `summarize(monthRange)`;
  - botón «Próximos días» para volver.
- [ ] **Paso 3:** `CalendarDaySheet`:
  - campos y comportamiento según la especificación (sección «Ficha del día»): el tipo con radios (usa `withKind`), las horas con `DecimalInput`, «Qué hice» visible si es trabajo o si ya tiene texto, notas y tareas;
  - «Guardar» llama a `onSave(upsertDay(...))`;
  - «Día anterior» y «Día siguiente» guardan primero y luego se mueven;
  - si las horas no son válidas según `validCalendarDay`, se muestra el error y no se guarda.
- [ ] **Paso 4:** Ejecuta `npm run lint` y `npm run build`, que deben pasar. Después, `npm run dev` en el navegador integrado a 375 px; el usuario escribe la contraseña. Comprueba:
  - aparecen 5 filas;
  - un día con «7,5» en empresa se guarda como «Empresa 7,5 h»;
  - al vaciar un día, el punto desaparece;
  - funcionan los temas claro y oscuro.
- [ ] **Paso 5:** Commit: `Add calendar upcoming days, month view and day sheet`.

### Tarea 8: Pantallas de «Editar varios días» y «Resumen»

**Archivos:** Crear `src/CalendarBulkEdit.tsx` y `src/CalendarSummaryView.tsx`. Modificar `src/CalendarView.tsx` y `src/styles.css`.

**Interfaces:** Consume `applyBulkEdit`, `summarize`, `summaryText`, `weekRange` y `monthRange` (tareas 2 y 3).

- [ ] **Paso 1:** `CalendarBulkEdit`:
  - campos: Desde, Hasta, Tipo (Trabajo / Festivo / Vacaciones / Quitar tipo), Horas centro y Horas empresa (opcionales, visibles solo con Trabajo), «Solo lunes a viernes» (marcada) y «Sobrescribir días ya marcados» (desmarcada);
  - vista previa en vivo calculada con `applyBulkEdit` sin guardar: «Se marcarán N días como Trabajo, centro X h + empresa Y h», y «M omitidos (festivo…)» si hay omitidos;
  - «Aplicar» guarda con `onSave`.
- [ ] **Paso 2:** `CalendarSummaryView`:
  - selector Semana / Mes / Rango;
  - totales en `<dl>` y la lista de días en `<ol>`, con encabezados semánticos;
  - «Copiar resumen» llama a `navigator.clipboard.writeText(summaryText(...))` y avisa con «Resumen copiado».
- [ ] **Paso 3:** Ejecuta `npm run lint` y `npm run build`, que deben pasar. En el navegador integrado:
  - edita del 7 al 13 de diciembre como Trabajo con el día 8 ya festivo: la vista previa indica 1 omitido;
  - `get_page_text` sobre el Resumen devuelve los totales y los días como texto legible.
- [ ] **Paso 4:** Commit: `Add bulk edit and summary screens to calendar`.

### Tarea 9: README y verificación final

- [ ] **Paso 1:** Añade una sección «Inicio y Calendario» al `README.md`, con el mismo tono que las demás:
  - qué muestra el inicio;
  - los próximos 5 días;
  - los tipos de día y las horas de centro y de empresa;
  - editar varios días;
  - el resumen;
  - los festivos compartidos con «Meses»;
  - que el calendario va en la copia cifrada.
- [ ] **Paso 2:** Ejecuta `npm test`, `npm run lint` y `npm run build`. Deben pasar los tres.
- [ ] **Paso 3:** Commit: `Document home screen and calendar`.

### Tarea 10: Cargar el horario del curso (la hace Claude con el usuario, no un subagente)

**Archivos:** Ninguno dentro del repositorio. El archivo se genera en el directorio temporal de la sesión.

- [ ] **Paso 1:** Transcribe el horario, de junio de 2026 a septiembre de 2027, a una lista por fecha. Si el usuario aporta el `.xlsx`, léelo de ahí. La traducción de tipos es la de la especificación («Carga del horario»).
- [ ] **Paso 2:** Enseña al usuario la lista agrupada por mes y su recuento. Compáralo con la hoja: festivos 11, vacaciones 18, tipo 2: 53 días, tipo 3: 109 días y tipo 4: 11 días. Corrige lo que el usuario indique.
- [ ] **Paso 3:** Genera `koru-horario-curso.json` como `BackupData` de versión 1 (`transactions`, `reserveMovements` y `loans` vacíos, `calendarDays` con `createdAt = updatedAt = Date.now()`). Valídalo con `validCalendarDay` mediante un script de Node.
- [ ] **Paso 4:** El usuario lo importa con Ajustes → «Recuperar copia». Comprueba en el navegador integrado que los próximos 5 días coinciden con la hoja.
