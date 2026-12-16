# Conectar un servicio de IA

El [asistente](/guia/asistente) no trae modelo propio: usa un servicio de IA que eliges y configuras tú, en la nube (OpenRouter, OpenAI, Anthropic, Mistral…) o en tu equipo (Ollama, LM Studio). La configuración está en **Ajustes → Asistente de IA**: abre **Más → Ajustes…** o pulsa el engranaje de la cabecera del panel del asistente.

Con un servicio en la nube, la hoja y tus preguntas viajan a ese proveedor. Si no quieres eso, usa un servidor local ([Ollama o LM Studio](#uso-local-y-privado-con-ollama-o-lm-studio)). Más datos en [Privacidad](/privacidad).

## Perfiles

Un **perfil** es una conexión guardada con:

- Un **nombre** que tú eliges.
- El **protocolo** (OpenAI o Anthropic) y la **URL base** del servicio.
- La forma de **autenticación** y la **llave de API**, si el servicio la pide.
- El **modelo** que se usará.
- El **máximo de tokens** de la respuesta y, si hace falta, **cabeceras extra**.
- La casilla **Usar herramientas con este modelo**, para decidir si el asistente puede usar herramientas con ese modelo (ver [Usar herramientas](#usar-herramientas)).

Puedes tener varios perfiles y cambiar entre ellos. Solo uno está **activo** a la vez: el que marca el botón de radio de la lista. El asistente usa siempre el perfil activo. Cada perfil de la lista muestra su modelo, su host y si tiene llave (`llave ✓`).

Los perfiles se guardan en `ai.json`, dentro del directorio de configuración de Jaiden (en Linux, `~/.config/com.jaiden.app/ai.json`; en Windows, `%APPDATA%\com.jaiden.app\ai.json`). Ese archivo **no contiene llaves**; ver [Seguridad y privacidad](#seguridad-y-privacidad).

Para crear un perfil, elige una plantilla en **Nuevo perfil desde plantilla…**. Se rellenan la URL, el protocolo y la autenticación, y tú completas la llave y el modelo. Para borrar un perfil usa **Eliminar perfil** dentro de su formulario; también borra su llave.

## Dos dialectos: OpenAI y Anthropic

Jaiden habla dos formatos de API. La mayoría de servicios usan el de OpenAI; Anthropic tiene el suyo, y servicios como OpenRouter, Ollama o DeepSeek ofrecen los dos.

| | Protocolo **OpenAI** | Protocolo **Anthropic** |
| --- | --- | --- |
| Petición que hace Jaiden | `POST {URL base}/chat/completions` | `POST {URL base}/v1/messages` |
| ¿La URL base incluye `/v1`? | **Sí**, con la versión: `https://api.openai.com/v1` | **No**, sin versión: `https://api.anthropic.com` |
| Cabecera de autenticación | `Authorization: Bearer <llave>` (o ninguna) | `x-api-key: <llave>` (o `Authorization: Bearer` en algunas pasarelas) |
| Cabeceras adicionales | Solo las que añadas | Además, `anthropic-version` (por defecto `2023-06-01`, editable) |

La URL base es el error más habitual. Si el protocolo es Anthropic y la URL termina en `/v1`, el formulario lo rechaza con el aviso «En el protocolo Anthropic la URL va sin /v1 final». Con el protocolo OpenAI, la URL debe incluir la versión (`/v1`) si el servicio la usa.

En el campo **Autenticación** eliges cómo se envía la llave: **Bearer (Authorization)**, **x-api-key** o **Sin llave**. La opción *Sin llave* es para servidores locales que no piden autenticación.

## Plantillas

Estas son las plantillas incluidas. Todas rellenan protocolo, URL base y autenticación; el **modelo** lo eliges tú, salvo en Anthropic, que trae uno de ejemplo.

| Plantilla | Protocolo | URL base | Autenticación | Modelo inicial |
| --- | --- | --- | --- | --- |
| OpenRouter (OpenAI) | OpenAI | `https://openrouter.ai/api/v1` | Bearer | — |
| OpenRouter (Anthropic) | Anthropic | `https://openrouter.ai/api` | Bearer | — |
| OpenAI | OpenAI | `https://api.openai.com/v1` | Bearer | — |
| Anthropic | Anthropic | `https://api.anthropic.com` | x-api-key | `claude-opus-5-5` |
| Ollama local (OpenAI) | OpenAI | `http://localhost:11434/v1` | Sin llave | — |
| Ollama local (Anthropic) | Anthropic | `http://localhost:11434` | Sin llave | — |
| LM Studio | OpenAI | `http://localhost:1234/v1` | Sin llave | — |
| DeepSeek (OpenAI) | OpenAI | `https://api.deepseek.com` | Bearer | — |
| DeepSeek (Anthropic) | Anthropic | `https://api.deepseek.com/anthropic` | x-api-key | — |
| Groq | OpenAI | `https://api.groq.com/openai/v1` | Bearer | — |
| Mistral | OpenAI | `https://api.mistral.ai/v1` | Bearer | — |
| Google Gemini | OpenAI | `https://generativelanguage.googleapis.com/v1beta/openai` | Bearer | — |
| Moonshot / Kimi | OpenAI | `https://api.moonshot.ai/v1` | Bearer | — |
| Z.ai GLM | OpenAI | `https://api.z.ai/api/paas/v4` | Bearer | — |
| Personalizado | OpenAI | *(vacía)* | Bearer | — |

Las plantillas de OpenRouter añaden además las cabeceras `HTTP-Referer` y `X-OpenRouter-Title`, que OpenRouter usa para identificar la aplicación. No tienes que escribirlas.

## Llave de API {#llave-de-api}

Cuando la autenticación no es *Sin llave*, el formulario muestra el campo **Llave de API**:

- En un perfil nuevo, la llave se guarda junto con el perfil al pulsar **Guardar perfil**, **Listar modelos** o **Probar conexión**.
- En un perfil existente, pega la nueva llave y pulsa **Guardar llave**. Con **Reemplazar** cambias una llave ya guardada y con **Borrar** la quitas.
- El campo solo sirve para escribir la llave. Nunca vuelve a mostrarla: una vez guardada, aparece «Guardada ✓».

Dónde se guarda la llave y qué protección tiene está en [Seguridad y privacidad](#seguridad-y-privacidad).

## OpenRouter, paso a paso

[OpenRouter](https://openrouter.ai) da acceso a muchos modelos con una sola llave, algunos gratuitos, y sirve para probar el asistente sin más cuentas.

1. Crea una cuenta en [openrouter.ai](https://openrouter.ai) y genera una **llave de API** desde tu cuenta.
2. En Jaiden, abre **Ajustes** → **Asistente de IA** → **Nuevo perfil desde plantilla…** y elige **OpenRouter (OpenAI)**. Se rellenan el nombre, la URL base y la autenticación Bearer.
3. Pega la llave en el campo **Llave de API**. Jaiden la guarda al pulsar **Listar modelos**, **Probar conexión** o **Guardar perfil**, junto con el resto del perfil.
4. Pulsa **Listar modelos**. Aparece la lista de modelos del servicio. Escribe en el campo **Modelo** para filtrarla y elige uno.
5. Pulsa **Probar conexión**. Debe aparecer *Conexión correcta* con la latencia; si falla, el mensaje da el motivo.
6. Pulsa **Guardar perfil**. Si es tu primer perfil, queda activo; si no, selecciónalo con el botón de radio de la lista.
7. Cierra los ajustes con **Listo** y abre el asistente con <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd>.

::: tip Modelos gratuitos
Los modelos gratuitos de OpenRouter tienen un id que termina en `:free`. No cuestan nada, pero comparten capacidad con todos los usuarios: pueden responder con **429** (saturado o limitado). Si ocurre, espera unos segundos y reintenta, o elige otro modelo.
:::

## Anthropic

1. Consigue una llave de API de Anthropic.
2. Elige la plantilla **Anthropic**. Trae la URL `https://api.anthropic.com` (sin `/v1`), la autenticación `x-api-key` y el modelo de ejemplo `claude-opus-5-5`.
3. Pega la llave, pulsa **Listar modelos** si quieres ver los disponibles y elige el que prefieras.
4. Prueba la conexión y guarda el perfil.

El campo **anthropic-version** aparece solo con el protocolo Anthropic. Déjalo en `2023-06-01` salvo que el servicio pida otra versión.

## Uso local y privado con Ollama o LM Studio

Si quieres que la hoja **no salga de tu equipo**, usa un servidor local:

- **Ollama**: instálalo, descarga un modelo (por ejemplo, con `ollama pull`) y elige la plantilla **Ollama local (OpenAI)**. No hace falta llave: la autenticación es **Sin llave**.
- **LM Studio**: carga un modelo, arranca su servidor local y elige **LM Studio**. Tampoco pide llave.

Después pulsa **Listar modelos** para elegir el modelo instalado (o escríbelo a mano si el servidor no lo lista) y **Probar conexión**.

Con un servidor en `localhost`, el panel del asistente indica «El contenido de la hoja se procesa en tu equipo». Eso solo es cierto mientras la URL apunte a tu propia máquina: si cambias la URL base a un servidor remoto, la hoja se envía allí. Las páginas que descargue el asistente con «Acceder a internet» siguen yendo a internet.

El rendimiento depende de tu hardware y del modelo: los modelos pequeños responden más rápido pero razonan peor sobre matemáticas complejas.

## Personalizado

La plantilla **Personalizado** sirve para cualquier servicio compatible con OpenAI o con Anthropic que no esté en la lista. Rellena:

1. **Protocolo**: OpenAI (`chat/completions`) o Anthropic (`messages`), según lo que documente el servicio.
2. **Autenticación**: Bearer, x-api-key o Sin llave.
3. **URL base**: con `/v1` (u otra versión) para OpenAI; sin `/v1` para Anthropic. El formulario muestra la regla que corresponde.
4. **Modelo**: escríbelo o elígelo con **Listar modelos**.
5. **Llave de API**, si el servicio la pide.

Si el servicio exige cabeceras propias, añádelas en **Cabeceras extra** (ver más abajo).

## Cabeceras extra

Las cabeceras extra son pares *nombre / valor* que se envían en cada petición. Sirven para cabeceras que tu proveedor pide, como identificadores de aplicación.

- **No pongas secretos aquí.** Las llaves van solo en el campo **Llave de API**.
- No puedes usar `Authorization`, `x-api-key`, `Content-Type` ni `anthropic-version`: Jaiden las gestiona por su cuenta y rechaza esos nombres.

## Usar herramientas {#usar-herramientas}

Cada perfil tiene la casilla **Usar herramientas con este modelo**, activada por defecto. Déjala activada si el modelo admite herramientas (llamadas a funciones): así el asistente puede actuar sobre la hoja, siempre dentro de los [permisos](#permisos) que hayas configurado.

Desactívala si el modelo o el proveedor no las admite. El asistente entonces solo propone celdas en bloques de código que tú insertas con un botón (ver [Proponer celdas](/guia/asistente#proponer-celdas)). Si el proveedor responde que el modelo no admite herramientas, Jaiden repite esa respuesta sin ellas y lo indica en el chat, así que no hace falta desactivarla para que funcione.

## Máximo de tokens

**Máx. tokens de respuesta** limita la longitud de cada respuesta del modelo. El valor por defecto es 4096 y puede ser de 1 a 200 000.

Si una respuesta se corta, el asistente lo indica con una nota al final. Súbelo para respuestas largas, pero ten en cuenta que un límite alto puede costar más en servicios de pago. Los modelos que razonan también gastan tokens en su razonamiento, así que con ellos conviene un valor algo mayor.

Jaiden no envía parámetros de muestreo como `temperature` o `top_p`: se usan los valores por defecto del servicio.

## Permisos {#permisos}

En **Ajustes → Asistente de IA**, debajo de la lista de perfiles, la sección **Permisos** controla qué puede hacer el asistente con tu hoja. Los permisos valen para todos los perfiles y se guardan en `ai.json`, no en la hoja.

| Permiso | Por defecto | Qué controla |
| --- | --- | --- |
| Leer la hoja | Activado | Interruptor: si está desactivado, la hoja no se envía al modelo y no puede consultar celdas. |
| Insertar celdas | Preguntar | Añadir celdas nuevas, sin ejecutarlas. |
| Modificar y borrar celdas | Preguntar | Cambiar el contenido de celdas existentes o eliminarlas. |
| Ejecutar celdas | Preguntar | Ejecutar celdas de cálculo y leer sus resultados. |
| Evaluar expresiones | Permitir | Calcular expresiones aparte, sin tocar la hoja. |
| Acceder a internet | Bloquear | Descargar páginas web públicas. |

Cada permiso (salvo la lectura) puede estar en **Permitir**, **Preguntar** o **Bloquear**. Lo bloqueado no se ofrece al modelo, y «Preguntar» muestra una tarjeta en el chat para aprobar cada acción. Qué hace cada herramienta y cómo funcionan las tarjetas está explicado en [Permisos del asistente](/guia/asistente#permisos).

## Seguridad y privacidad

**Llaves de API**

Jaiden guarda cada llave en uno de estos tres sitios:

1. **Llavero del sistema** (principal): GNOME Keyring o KWallet a través de Secret Service en Linux, el Llavero de macOS (Keychain) y el Administrador de credenciales de Windows.
2. **Archivo local** (opcional, solo si no hay llavero): si el sistema no tiene llavero, Ajustes te ofrece **Guardar en archivo local**. Las llaves quedan en `keys.json`, dentro de la carpeta de configuración (ver [Archivos de configuración](/guia/ajustes#archivos-de-configuracion)), con permisos **0600** en Linux y macOS (solo tu usuario puede leerlo). En Windows no hay 0600: lo protegen los permisos de tu perfil de usuario, que impiden que otras cuentas lo lean. Desactivar la opción devuelve las llaves al llavero o a la memoria y borra el archivo.
3. **Memoria de la sesión** (último recurso): si no hay llavero ni archivo local, las llaves viven solo mientras Jaiden está abierto.

::: danger El archivo local NO está cifrado
`keys.json` guarda las llaves **en texto plano**. Lo único que las protege son los permisos del archivo (en Windows, los de tu perfil de usuario). Cualquiera con acceso a tu cuenta de usuario, o a una copia de seguridad que incluya la carpeta de configuración, puede leerlas. Actívalo solo en un equipo que controles, y prefiere el llavero siempre que sea posible.
:::

Reglas que valen en todos los casos:

- Las llaves **nunca** se guardan en archivos `.jaiden` ni en `ai.json`. Ese archivo solo contiene la configuración de los perfiles.
- No se pueden leer desde la interfaz. Tras guardar la llave, el campo muestra «Guardada ✓» y nunca vuelve a mostrar su valor. Solo puedes **reemplazarla** o **borrarla**.
- Si un mensaje de error del proveedor contiene la llave, Jaiden la sustituye por `***` antes de mostrarlo.
- Las peticiones al proveedor salen desde el **backend de Rust**, no desde la interfaz web. La llave no pasa por el código de la pantalla.
- Si `keys.json` se daña, se aparta como `keys.json.corrupt-…` (sin copia de seguridad, para no duplicar secretos) y verás un aviso. Tendrás que volver a introducir esas llaves.

**Variable de entorno `JAIDEN_AI_KEY`**

Si defines la variable de entorno `JAIDEN_AI_KEY`, Jaiden la usa como llave del **perfil activo** cuando ese perfil no tiene ninguna llave guardada. Es útil en CI o en un uso avanzado. Jaiden no la copia a ningún sitio y, como cualquier llave, la oculta en los mensajes de error.

::: warning Sin llavero y sin archivo local
Si el sistema no tiene un llavero disponible (por ejemplo, en Linux sin GNOME Keyring ni KWallet en ejecución), o si falla el guardado en el llavero, Ajustes lo muestra con un aviso. Puedes activar el archivo local (sin cifrar) o dejar las llaves solo en memoria: se pierden al cerrar Jaiden y tendrás que volver a introducirlas.
:::

**Contenido de la hoja**

- El contenido de la hoja y tus preguntas se envían al proveedor del perfil activo en cada consulta al modelo. El panel indica a qué servidor van. También se envían los resultados de las herramientas, incluido el texto de las páginas que el asistente descargue con «Acceder a internet». Resumen general en [Privacidad](/privacidad).
- Con un servicio en la nube, eso incluye tus celdas, sus resultados y las preguntas. Lo que el proveedor haga con esos datos depende de su propia política de privacidad: consúltala si tu hoja tiene información sensible.
- Con un servidor local (Ollama, LM Studio) en tu equipo, la hoja no sale de tu máquina. Lo único que puede salir hacia internet es la descarga de páginas que permitas con «Acceder a internet».
- El asistente no tiene acceso a tus archivos ni a otras hojas: solo ve la hoja que tienes abierta, y no lee archivos de tu equipo.
