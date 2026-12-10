# Koru

Aplicación privada y local para registrar ingresos y gastos.

## Puesta en marcha

```bash
npm install
npm run dev
```

Koru pide una contraseña de acceso en cada nueva sesión. Conserva datos en el navegador y sincroniza un snapshot cifrado con AES-GCM. La sesión se mantiene en `sessionStorage` hasta cerrar la pestaña o pulsar «Cerrar sesión».

## Privacidad

- Los movimientos y el plan de ahorro se cifran en el dispositivo antes de sincronizarse mediante `/api/sync`.
- «Leer un ticket» utiliza exclusivamente Gemini: la fotografía se envía al proveedor solo al solicitar su lectura. Si falla, se muestra el error y no se utiliza OCR local.
- «Añadir con Gemini» lee capturas bancarias y conserva únicamente cargos con signo negativo visible. Los ingresos, abonos e importes sin signo se excluyen. «Añadir sin IA» es una opción local independiente, también limitada a negativos.
- Las capturas de una compra se almacenan una vez por fuente. Los campos antiguos con imágenes repetidas se compactan al guardar, conservando fuentes y valores.
- No hay recorte silencioso a 20/30 valores. Se prueban lectura, guardado y recuperación de 94 importes/productos. Una respuesta truncada de Gemini se rechaza y los fallos de espacio conservan el borrador.

## Meses, gastos fijos y ahorro a futuro

«Disponible» conserva el saldo acumulado al cambiar de ciclo. El corte se aplica a los contadores de ingresos y gastos y a la vista de movimientos. El mes siguiente se abre el día 25 o el cuarto día hábil desde el final del mes. El corte hábil descuenta los fines de semana y los festivos que añadas. Los periodos anteriores se consultan en «Movimientos → Historial por periodo».

En «Meses» puedes añadir cobros pendientes recurrentes, nóminas de un solo mes o ingresos extra. Al confirmar un cobro puedes crear un movimiento con la fecha y el importe reales o vincular uno anotado anteriormente. El resumen de Meses cuenta las nóminas y los recurrentes cobrados y resta los gastos registrados. Los ingresos extra cobrados cuentan para el disponible del ciclo.

En «Gastos fijos» puedes marcar cada cobro como pagado y consultar su historial. Un gasto del día 4 vuelve a estar pendiente el día 4 de su siguiente ciclo. Los avisos aparecen dentro de Koru durante los siete días previos. Los gastos sin fecha usan el mes natural y van sin aviso.

«Ahorro a futuro» usa el total de ingresos recurrentes del mes seleccionado y resta la suma de gastos fijos activos. Para un objetivo total, divide el objetivo entre ese margen y redondea hacia arriba a meses completos. La estimación parte de cero y supone que ahorras el margen íntegro cada mes. Los ingresos planificados, las marcas de pago y el objetivo se guardan en la copia cifrada que sincroniza Koru.

En el resumen, «Enviado a ahorros» muestra lo traspasado al ahorro dentro del ciclo actual (envíos menos retiradas). Si tienes un ahorro mensual en «Ahorro a futuro», también indica el excedente sobre ese objetivo. «Disponible» no cambia por esta información.

En criptomonedas, cada movimiento admite «Sale» y «Llega». La diferencia se guarda como pérdida por comisión o desliz y solo reduce el total cripto, nunca el Disponible.

Si el valor de un activo no cuadra con tu exchange, pulsa «Corregir» junto a ese activo en «Distribución cripto» (o «Corregir cripto» en la tarjeta Reservado) y escribe cuánto vale ahora. Koru guarda solo la diferencia como corrección de valor, sin tener que repetir movimientos.

## Inicio y Kalendario

Después de la contraseña, Koru abre una pantalla de inicio con tres accesos: «Economía» (todo lo anterior), «Kalendario» y «Proyektos». Cada área tiene un botón «Inicio» para volver.

El Kalendario se abre en los próximos 5 días, desde hoy y con fines de semana incluidos. Cada día dice si trabajas y cuántas horas tienes de centro y de empresa, o por qué no trabajas: festivo, vacaciones o fin de semana. Al tocar un día se abre su ficha con el tipo de día, las horas de centro y de empresa, «Qué hice», notas y tareas. «Día anterior» y «Día siguiente» guardan antes de cambiar de día.

Al marcar un día como Trabajo se aplica la jornada por defecto, que puedes cambiar en «Jornada por defecto». Con «Varios días» aplicas un tipo y unas horas a un rango, por defecto solo de lunes a viernes. Los días que ya tienen otro tipo se omiten salvo que marques «Sobrescribir». Esta opción nunca toca los registros, las notas ni las tareas.

«Mes» muestra la cuadrícula del mes con sus totales. «Resumen» cuenta los días trabajados, festivos, vacaciones y horas de una semana, un mes o un rango, lista lo apuntado día a día y permite copiarlo como texto.

Los festivos del calendario cuentan en «Meses» igual que los añadidos allí, también para el corte del cuarto día hábil y la fecha de cobro. En la lista de «Meses» aparecen como «del calendario» y se quitan desde el calendario. El calendario viaja en la misma copia cifrada que el resto y se incluye en las copias de seguridad.

## Proyektos

«Proyektos» muestra los proyectos de `~/Proyectos` (Personales, Clase y Profesionales): sus carpetas, código, PDF y capturas. Permite añadir fotos arrastrándolas, descargar una copia en zip y subirla a Proton Drive.

No guarda nada en Koru: pide los datos a **Vitrina**, un servidor local que corre en el ordenador de Rich (`http://localhost:8770`, código en `~/Proyectos/ProyectosPersonales/vitrina`). Por eso sólo funciona en ese ordenador. En cualquier otro sitio, por ejemplo en el móvil, muestra un aviso. La primera vez, Chrome pregunta si Koru puede acceder a la red local; hay que permitirlo. Vitrina sólo atiende a `koru.onl`, `koru-rho.vercel.app` y `localhost:5173`.

## Comprobaciones

`npm test` verifica el filtro de signos, 94 valores, respuestas incompletas, tickets y fórmulas del presupuesto. `npm run build` y `npm run lint` comprueban tipos, compilación y estilo. Las pruebas usan respuestas controladas y datos propios; no acreditan la precisión de Gemini para cualquier fotografía.
