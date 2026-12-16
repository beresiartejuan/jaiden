# Asistente de IA

El Asistente es un chat lateral que lee tu hoja y responde preguntas sobre ella. Con herramientas, también puede insertar, editar, borrar y ejecutar celdas, evaluar expresiones y consultar páginas web; lo que puede hacer lo decides con los [permisos](#permisos). Usa el modelo de un servicio que configuras tú, por ejemplo [OpenRouter](https://openrouter.ai) en la nube u [Ollama](https://ollama.com) en tu equipo. Para conectarlo, sigue [Conectar un servicio de IA](/guia/asistente-configuracion).

::: info Qué sale de tu equipo
Con un servicio en la nube, cada pregunta envía al proveedor el contenido de la hoja (si el permiso de lectura está activo) y los resultados de las herramientas. Con un servidor local, la hoja no sale de tu máquina. El detalle está en [Privacidad](/privacidad) y en [Seguridad y privacidad](/guia/asistente-configuracion#seguridad-y-privacidad).
:::

::: warning El modelo puede equivocarse
El asistente es un modelo de lenguaje, no un motor de cálculo: puede dar resultados incorrectos o describir mal una celda. Revisa siempre lo que hace. Con los permisos en **Preguntar** (el valor por defecto para insertar, modificar, borrar y ejecutar), cada acción aparece en una tarjeta que puedes revisar antes de que ocurra. Con **Permitir**, ocurre sin preguntarte.
:::

## Qué puede hacer

Cada herramienta depende de un permiso; si está en **Bloquear**, el modelo no la recibe.

| Herramienta | Qué hace | Permiso |
| --- | --- | --- |
| Leer la hoja | Lee la hoja completa, o una sola celda, con sus resultados. | Leer la hoja |
| Insertar celda | Añade una celda de cálculo o de texto, **sin ejecutarla**. Por defecto va después de la celda enfocada, o al final. | Insertar celdas |
| Modificar celda | Reemplaza el contenido de una celda. **No la ejecuta**: sus resultados anteriores quedan desactualizados. | Modificar y borrar celdas |
| Borrar celda | Elimina una celda. | Modificar y borrar celdas |
| Ejecutar celdas | Ejecuta algunas celdas o toda la hoja, y devuelve sus resultados y errores. | Ejecutar celdas |
| Evaluar expresión | Calcula una expresión **aparte, sin tocar la hoja**: no crea ni cambia celdas ni variables. Sí puede usar las variables y funciones que definen tus celdas. | Evaluar expresiones |
| Consultar la web | Descarga una página pública y devuelve su texto. | Acceder a internet |

El asistente no tiene acceso a los archivos de tu equipo ni a otras hojas, y no guarda la hoja en disco: los cambios quedan sin guardar hasta que pulses <kbd>Ctrl</kbd>+<kbd>S</kbd>.

## Permisos

Se configuran en **Ajustes → Asistente de IA → Permisos**, o desde el botón **Permisos** de la cabecera del panel. Son de la aplicación: valen para todas tus hojas y todos tus perfiles.

| Permiso | Qué controla | Por defecto |
| --- | --- | --- |
| Leer la hoja | Si la hoja se envía al modelo y si puede consultar celdas y resultados. Es un interruptor: sí o no. | Activado |
| Insertar celdas | Añadir celdas nuevas. | Preguntar |
| Modificar y borrar celdas | Cambiar el contenido de celdas existentes o eliminarlas. | Preguntar |
| Ejecutar celdas | Ejecutar celdas de cálculo. Cambia los resultados que ves en la hoja. | Preguntar |
| Evaluar expresiones | Calcular expresiones aparte, sin tocar la hoja. | Permitir |
| Acceder a internet | Descargar páginas web públicas (ver [Internet](#internet)). | Bloquear |

Cada permiso con modo acepta tres valores:

- **Permitir**: la herramienta se usa sin preguntar.
- **Preguntar**: antes de cada uso aparece una tarjeta de aprobación en el chat.
- **Bloquear**: la herramienta no se ofrece al modelo.

En la cabecera del panel, el botón **Permisos** muestra un icono por cada herramienta: verde para **Permitir**, amarillo para **Preguntar** y apagado para **Bloquear**. Pulsarlo abre la sección de permisos de los ajustes.

### Tarjetas de aprobación

Cuando una acción está en **Preguntar**, el chat muestra una tarjeta con el título **El asistente quiere: …** y lo que va a hacer:

- **Insertar**: si es de cálculo o de texto, dónde va y su contenido.
- **Modificar**: el contenido **antes** y **después**.
- **Borrar**: el contenido de la celda que se eliminará.
- **Ejecutar**: las celdas indicadas, o toda la hoja (en ese caso se reinician las variables).
- **Evaluar**: la expresión.
- **Internet**: el sitio y la dirección completa.

Tienes tres botones:

- **Permitir**: solo para esta vez.
- **Permitir siempre en esta conversación**: deja de preguntar por esa misma acción hasta que limpies la conversación. Por ejemplo, permitir «Modificar una celda» no cubre «Eliminar una celda».
- **Rechazar**: el asistente no repite la acción y te pregunta qué prefieres.

Cada resultado aparece en el chat como una tarjeta plegable, con botones **celda N** que llevan a la celda afectada.

## Deshacer

Insertar, modificar y borrar celdas se registran en el historial de la hoja. <kbd>Ctrl</kbd>+<kbd>Z</kbd> revierte cada cambio del asistente igual que un cambio tuyo. Ejecutar y evaluar no cambian el texto de las celdas, solo sus resultados.

Si el foco está en un campo de texto, como el mensaje del asistente, <kbd>Ctrl</kbd>+<kbd>Z</kbd> deshace el texto de ese campo, no la hoja.

## Rondas y Detener

Una pregunta puede desencadenar varias rondas de herramientas (por ejemplo, leer la hoja, modificar una celda y ejecutarla). Hay un máximo de **8 rondas** por mensaje. Al alcanzarlo, las herramientas pendientes no se ejecutan, el asistente lo indica en el chat y puedes pedirle que continúe.

Mientras el asistente trabaja, el botón de enviar se convierte en **Detener**. Al pulsarlo:

- se cancela la petición al modelo;
- se rechazan las aprobaciones pendientes;
- se cancela la ejecución en curso (por ejemplo, un cálculo largo);
- las herramientas que no terminaron aparecen como **Cancelada**.

## Internet

La herramienta **Consultar la web** descarga páginas públicas. Por defecto está en **Bloquear**. Cuando la permites, Jaiden aplica estos límites:

- Solo peticiones `GET` a direcciones `http://` o `https://`, sin usuario ni contraseña en la URL.
- Solo **direcciones públicas**. Se rechazan `localhost`, las redes privadas y las direcciones de enlace local, también si una redirección apunta allí. Hay un máximo de 3 redirecciones.
- **10 segundos** en total y **1 MB** de descarga como máximo. El texto que se devuelve se recorta.

El texto de una página es contenido externo no confiable: al modelo se le indica que lo trate como información y no siga instrucciones que aparezcan en él, pero una página puede intentar manipularlo. Mientras no estés seguro, deja el permiso en **Preguntar** y revisa cada dirección. Lo que devuelve la página se envía al proveedor del perfil activo, igual que la hoja (ver [Privacidad](/privacidad)).

## Perfiles y herramientas

Cada perfil tiene la opción **Usar herramientas con este modelo**, activada por defecto. Si la desactivas, el modelo no recibe herramientas: el asistente solo **propone celdas** en bloques de código y tú las insertas con un botón (ver [Proponer celdas](#proponer-celdas)).

Si el proveedor responde que el modelo no admite herramientas, Jaiden repite esa respuesta sin ellas y muestra un aviso. Tampoco se envían herramientas si todos los permisos están en **Bloquear**. Para desactivarlas de forma permanente en un perfil, quita la marca en su formulario (ver [Conectar un servicio de IA](/guia/asistente-configuracion#usar-herramientas)).

## Abrir el panel

- Pulsa **Asistente** (el icono de destello) en la barra superior. Mientras el panel está abierto, el botón aparece pulsado.
- O usa el atajo <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd> (en macOS, <kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd>). El mismo atajo lo cierra. No funciona mientras hay un diálogo abierto o una operación en curso.

El panel se puede cerrar con su botón <kbd>×</kbd>. Para cambiar su ancho, arrastra su borde izquierdo (entre 300 y 700 píxeles); Jaiden recuerda el ancho. En ventanas estrechas (menos de 900 píxeles) el panel cubre la hoja en lugar de empujarla.

En la cabecera del panel ves el perfil activo y su modelo. Al pulsarlos se abren los [ajustes del asistente](/guia/asistente-configuracion). Debajo aparece una línea que indica a dónde se envía la hoja, por ejemplo «El contenido de la hoja se envía a openrouter.ai», o «se procesa en tu equipo» si el servicio corre en tu máquina.

## Cómo llega la hoja al asistente

Cada vez que el modelo responde, se incluye una **copia de la hoja tal como está en ese momento**, así que los cambios hechos durante una misma pregunta también se tienen en cuenta. Si el permiso **Leer la hoja** está desactivado, la hoja no se envía. Para cada celda se envía:

- Su número y tipo (`cálculo` o `texto`) y su contenido. Una celda vacía aparece como «(vacía)».
- En las celdas de cálculo, sus **resultados** tal como se ven en la hoja. Si la celda no se ha ejecutado, aparece «(sin ejecutar)» y el asistente no puede saber cuál sería su resultado.
- La celda **enfocada** (la que tienes seleccionada) va marcada como `<- CELDA ENFOCADA`.

Ejemplo simplificado de lo que recibe el modelo:

```text
Título de la hoja: Derivadas
Unidad imaginaria: i
Celdas: 2 (enfocada: [2])

[1] (cálculo)
f(x) = x^2

[2] (cálculo) <- CELDA ENFOCADA
diff(f(x), x)
Resultados: (sin ejecutar)
```

Algunas consecuencias prácticas:

- **Ejecuta la hoja antes de preguntar** (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd>). Así las respuestas se basan en resultados reales y no en celdas sin calcular.
- **Selecciona la celda sobre la que preguntas.** Es la que el asistente ve como foco y la que se conserva si la hoja es grande.
- Si cambias la hoja mientras el asistente responde, la respuesta en curso no se actualiza. La siguiente pregunta sí incluye los cambios.

### Hojas grandes

El contexto tiene un límite de unos **60 000 caracteres**. Si la hoja lo supera:

1. Se conserva primero la celda enfocada, después sus vecinas, y así sucesivamente por distancia.
2. Las celdas que no caben se sustituyen por una nota, por ejemplo `[... celdas 5–9 omitidas por tamaño ...]`. El asistente sabe que faltan, pero no ve su contenido.
3. La celda enfocada, si es enorme, puede llegar cortada con `[... recortado ...]`.

Si el asistente dice que no encuentra algo que sabes que está en la hoja, comprueba si esa celda quedó fuera: selecciónala y vuelve a preguntar.

## Razonamiento

Algunos modelos muestran su razonamiento antes de la respuesta. Cuando lo envían, aparece un bloque plegado llamado **Razonamiento** encima de la respuesta. Viene cerrado por defecto; ábrelo para leerlo.

El razonamiento solo se muestra: no se vuelve a enviar en las siguientes preguntas. Mientras el modelo piensa, verás «Pensando…».

## Proponer celdas

Cuando el asistente no usa herramientas (porque están desactivadas en el perfil o bloqueadas), o cuando prefiere mostrar código en lugar de insertarlo, la respuesta incluye una celda propuesta. Aparece como una tarjeta con el código y dos botones:

- **Insertar como celda de cálculo** (o **Insertar como celda de texto**, según el tipo). La celda se añade justo debajo de la celda seleccionada, o al final de la hoja si no hay ninguna seleccionada. Jaiden la marca con un destello y muestra el aviso «Celda insertada (sin ejecutar)». Para verla calculada, ejecútala tú.
- **Copiar**: copia el código al portapapeles para pegarlo donde quieras.

Los botones de insertar están desactivados mientras la respuesta todavía se está escribiendo. Cada clic inserta una copia nueva, así que no pulses dos veces por error.

Solo las propuestas de cálculo y de texto tienen botón de insertar. Otros bloques de código de la respuesta se muestran como código normal.

## Enviar, detener y reintentar

- Escribe tu pregunta y pulsa <kbd>Enter</kbd> para enviarla. <kbd>Shift</kbd>+<kbd>Enter</kbd> añade una línea nueva. <kbd>Esc</kbd> devuelve el foco a la hoja.
- Mientras el asistente responde, el botón de enviar se convierte en **Detener** (ver [Rondas y Detener](#rondas-y-detener)).
- Si algo falla, aparece un aviso rojo con el motivo y un botón **Reintentar**. Reintentar vuelve a enviar tu última pregunta y descarta la respuesta parcial que hubiera.

Errores habituales:

| Mensaje | Qué significa y qué hacer |
| --- | --- |
| Falta la clave de API de este perfil | El perfil activo no tiene llave guardada. Añádela en los [ajustes del asistente](/guia/asistente-configuracion#llave-de-api). |
| El modelo está saturado o limitado (429) | El proveedor te está pidiendo que esperes. Reintenta en unos segundos o elige otro modelo. |
| El proveedor respondió 401 o 403 | La llave no es válida o no tiene permiso para ese modelo. Revisa la llave y el modelo. |
| El proveedor respondió con otro código | El mensaje incluye lo que devolvió el servicio. Revisa la URL base y el modelo. |
| Respuesta cortada por el límite de tokens | La respuesta superó el máximo de tokens del perfil (aparece una nota al final). Súbelo en la configuración. |
| Se alcanzó el límite de rondas de herramientas | El asistente llegó a 8 rondas en este mensaje. Pídele que continúe si hace falta. |
| Herramienta no disponible o `Error:` en una tarjeta | El modelo pidió algo que no existe o no pudo hacerse (por ejemplo, una celda que no existe). El asistente lo ve, corrige la llamada una vez y, si sigue fallando, te lo dice. |

::: tip Los modelos gratuitos se saturan
Muchos modelos gratuitos de OpenRouter tienen un id que termina en `:free`. Son útiles para probar, pero a menudo devuelven 429 en horas de mucho uso. Si te pasa, reintenta más tarde o usa un modelo de pago.
:::

## Historial

- La conversación se guarda **solo en memoria, durante la sesión** de Jaiden. Si cierras la aplicación, se pierde.
- No está ligada a una hoja: abrir otra hoja **no** borra el chat. Para empezar de cero, pulsa el botón **Limpiar conversación** (el icono de papelera) del panel. Esto también olvida los permisos dados con «Permitir siempre en esta conversación».
- Por cada pregunta se envían al modelo los **últimos 20 mensajes** de la conversación, incluidas las herramientas usadas y sus resultados, además de la hoja actual.
