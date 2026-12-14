# Asistente de IA

El **Asistente** es un chat lateral que lee tu hoja y responde preguntas sobre ella: explica resultados, busca errores y propone celdas nuevas. Usa el modelo de lenguaje de un servicio que configuras tú (por ejemplo [OpenRouter](https://openrouter.ai) o [Ollama](https://ollama.com) en tu equipo). Cómo conectarlo está en [Conectar un servicio de IA](/guia/asistente-configuracion).

::: warning El asistente nunca ejecuta nada
Lo que propone el asistente **no se calcula** hasta que tú lo insertes y lo ejecutes. Las celdas que propone se insertan con un clic y quedan sin ejecutar. Revisa siempre lo que sugiere: es un modelo de lenguaje, no un motor de cálculo.
:::

## Qué hace y qué no hace

Sí hace:

- Explicar los resultados de la hoja o de una celda concreta.
- Buscar errores o incoherencias en las celdas.
- Proponer celdas de cálculo o de texto que tú decides si insertar.

No hace:

- No ejecuta celdas ni código, ni siquiera las celdas que propone.
- No cambia la hoja por su cuenta: solo lo haces tú, con el botón **Insertar**.
- No guarda nada en el archivo `.jaiden`. La conversación vive solo en la sesión de la aplicación.

## Abrir el panel

- Pulsa el botón **Asistente** (el icono de destello) de la barra superior. Mientras el panel está abierto, el botón aparece pulsado.
- O usa el atajo <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd> (en macOS, <kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd>). El mismo atajo lo cierra. No funciona mientras hay un diálogo abierto o una operación en curso.

El panel se puede cerrar con su botón <kbd>×</kbd>. Para cambiar su ancho, arrastra su borde izquierdo (entre 300 y 700 píxeles); Jaiden recuerda el ancho. En ventanas estrechas (menos de 900 píxeles) el panel cubre la hoja en lugar de empujarla.

En la cabecera del panel ves el perfil activo y su modelo. Al pulsarlos se abren los [ajustes del asistente](/guia/asistente-configuracion). Debajo aparece una línea que indica a dónde se envía la hoja, por ejemplo «El contenido de la hoja se envía a openrouter.ai», o «se procesa en tu equipo» si el servicio corre en tu máquina.

## Cómo llega la hoja al asistente

Cada pregunta que envías incluye una **copia de la hoja tal como está en ese momento**: el título, la unidad imaginaria y todas las celdas en orden. Para cada celda se envía:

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

Cuando la respuesta incluye una celda propuesta, aparece como una tarjeta con el código y dos botones:

- **Insertar como celda de cálculo** (o **Insertar como celda de texto**, según el tipo). La celda se añade justo debajo de la celda seleccionada, o al final de la hoja si no hay ninguna seleccionada. Jaiden la marca con un destello y muestra el aviso «Celda insertada (sin ejecutar)». Para verla calculada, ejecútala tú.
- **Copiar**: copia el código al portapapeles para pegarlo donde quieras.

Los botones de insertar están desactivados mientras la respuesta todavía se está escribiendo. Cada clic inserta una copia nueva, así que no pulses dos veces por error.

Solo las propuestas de cálculo y de texto tienen botón de insertar. Otros bloques de código de la respuesta se muestran como código normal.

## Enviar, detener y reintentar

- Escribe tu pregunta y pulsa <kbd>Enter</kbd> para enviarla. <kbd>Shift</kbd>+<kbd>Enter</kbd> añade una línea nueva. <kbd>Esc</kbd> devuelve el foco a la hoja.
- Mientras el asistente responde, el botón de enviar se convierte en **Detener**. Al detenerla, la petición se cancela y el texto que ya llegó se queda en la conversación.
- Si algo falla, aparece un aviso rojo con el motivo y un botón **Reintentar**. Reintentar vuelve a enviar tu última pregunta y descarta la respuesta parcial que hubiera.

Errores habituales:

| Mensaje | Qué significa y qué hacer |
| --- | --- |
| Falta la clave de API de este perfil | El perfil activo no tiene llave guardada. Añádela en los [ajustes del asistente](/guia/asistente-configuracion#llave-de-api). |
| El modelo está saturado o limitado (429) | El proveedor te está pidiendo que esperes. Reintenta en unos segundos o elige otro modelo. |
| El proveedor respondió 401 o 403 | La llave no es válida o no tiene permiso para ese modelo. Revisa la llave y el modelo. |
| El proveedor respondió con otro código | El mensaje incluye lo que devolvió el servicio. Revisa la URL base y el modelo. |
| Respuesta cortada por el límite de tokens | La respuesta superó el máximo de tokens del perfil (aparece una nota al final). Súbelo en la configuración. |

::: tip Los modelos gratuitos se saturan
Muchos modelos gratuitos de OpenRouter tienen un id que termina en `:free`. Son útiles para probar, pero a menudo devuelven 429 en horas de mucho uso. Si te pasa, reintenta más tarde o usa un modelo de pago.
:::

## Historial

- La conversación se guarda **solo en memoria, durante la sesión** de Jaiden. Si cierras la aplicación, se pierde.
- No está ligada a una hoja: abrir otra hoja **no** borra el chat. Para empezar de cero, pulsa el botón **Limpiar conversación** (el icono de papelera) del panel.
- Por cada pregunta se envían al modelo los **últimos 20 mensajes** de la conversación, además de la hoja actual.
