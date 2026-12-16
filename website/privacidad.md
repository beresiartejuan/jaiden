---
description: Qué datos salen de tu equipo cuando usas Jaiden, adónde van y cómo evitarlo. La búsqueda de actualizaciones, el asistente de IA opcional, los enlaces externos y esta web, revisados contra el código.
---

# Privacidad

Jaiden funciona sin conexión. Tus hojas son archivos `.jaiden` que guardas donde quieras, y el cálculo, los gráficos y la exportación a PDF ocurren en tu equipo. Jaiden no tiene cuentas de usuario ni envía estadísticas de uso o informes de errores.

Hay pocos casos en los que Jaiden se conecta a internet, y esta página los lista todos. Está escrita a partir del código de la versión 0.9.0; si encuentras algo que no cuadra, [abre un issue](https://github.com/beresiartejuan/jaiden/issues).

## Resumen

| Qué sale | Adónde | Cuándo | Cómo evitarlo |
|---|---|---|---|
| Una consulta del archivo `latest.json` | `github.com` (GitHub Releases) | Al iniciar, como mucho una vez cada 24 horas, y cuando eliges **Más → Buscar actualizaciones** | Desactiva **Ajustes → Actualizaciones** o lanza Jaiden con `JAIDEN_DISABLE_UPDATES=1` |
| La descarga de la versión nueva (solo AppImage e instalador de Windows) | `github.com` (GitHub Releases) | Cuando pulsas **Actualizar** | No pulses **Actualizar** |
| Tu hoja, tus preguntas y los resultados de las herramientas del asistente | El servicio de IA del perfil activo | Cada vez que envías un mensaje al asistente | No configures ningún perfil, o usa un modelo en tu equipo (Ollama, LM Studio) |
| Una petición a una página web | La URL que pide el modelo | Cuando el asistente descarga una página; el permiso viene bloqueado | Deja **Acceder a internet** en **Bloquear** |
| Una petición a otro servidor | El servidor de la imagen | Al mostrar una celda de texto con una imagen remota, `![](https://…)` | No uses imágenes con URL en las celdas de texto |
| Nada, hasta que haces clic | Tu navegador abre el enlace | Al pulsar un enlace externo o **Informar un problema** | No hagas clic |

## Búsqueda de actualizaciones {#actualizaciones}

Jaiden pide este archivo por HTTPS:

```
https://github.com/beresiartejuan/jaiden/releases/latest/download/latest.json
```

Es una petición `GET` sin parámetros. No lleva tu versión de Jaiden, un identificador de instalación ni nada de tus hojas. La cabecera `User-Agent` es la del componente de actualizaciones de Tauri (`tauri-plugin-updater/2.x`). GitHub ve tu dirección IP, como en cualquier visita a su web.

La búsqueda automática se hace al iniciar, unos segundos después de que aparece la ventana, y como mucho una vez cada 24 horas. Si falla, por ejemplo sin conexión, Jaiden no vuelve a intentarlo hasta el día siguiente. **Más → Buscar actualizaciones** la hace en el momento.

Qué pasa después depende de cómo instalaste Jaiden:

- **AppImage**: si pulsas **Actualizar**, Jaiden descarga la versión nueva de GitHub Releases, comprueba su firma con la clave pública del proyecto y reemplaza el AppImage.
- **Instalador de Windows**: si pulsas **Actualizar**, Jaiden descarga el instalador nuevo de GitHub Releases, comprueba su firma con la misma clave pública y lo ejecuta. Aunque el instalador no tenga firma de código de Windows, esta firma impide instalar un archivo que no sea del proyecto. Si a tu Windows le falta WebView2, el instalador lo descarga de Microsoft al instalar; lo hace el instalador, no Jaiden.
- **Repositorio APT**: Jaiden solo te muestra el comando `sudo apt update && sudo apt upgrade`. Jaiden nunca se conecta al repositorio; lo hace `apt` cuando lo ejecutas, y entonces descarga los índices y paquetes de `beresiartejuan.github.io/jaiden/apt`.
- **`.deb` o `.rpm` sueltos, Arch, `.tar.gz` o compilado**: Jaiden muestra un aviso con enlaces a las novedades y a la descarga. No descarga nada.

Para apagarla:

- **Ajustes → Actualizaciones → Buscar actualizaciones al iniciar** desactiva la búsqueda automática. **Más → Buscar actualizaciones** sigue funcionando si la pides tú.
- La variable de entorno `JAIDEN_DISABLE_UPDATES=1` (también `true` o `yes`) desactiva toda búsqueda, automática o manual. Sirve para empaquetadores de distribuciones o para equipos sin conexión:

```bash
JAIDEN_DISABLE_UPDATES=1 jaiden
```

## Asistente de IA {#asistente}

El asistente es opcional y no se conecta a nada hasta que configuras un perfil en **Ajustes → Asistente de IA** con la dirección de un servicio, un modelo y, si el servicio la pide, una llave de API. Sin perfil, el panel solo muestra el botón **Configurar asistente**.

### Qué se envía

Cada vez que envías un mensaje, Jaiden manda al servicio del perfil activo:

- Instrucciones fijas sobre la sintaxis de Jaiden.
- La hoja abierta, si el permiso **Leer la hoja** está activado (lo está por defecto): el título, la unidad imaginaria y cada celda con su código y sus resultados, hasta unos 60 000 caracteres. Si la hoja es más larga, se envían primero la celda enfocada y sus vecinas.
- Los últimos 20 mensajes de la conversación, con las herramientas que usó el asistente y lo que devolvieron.

La petición sale de tu equipo directamente hacia la dirección del perfil. No pasa por ningún servidor del proyecto. La cabecera del panel del asistente indica el destino: «El contenido de la hoja se envía a openrouter.ai», o «se procesa en tu equipo» si la dirección es `localhost`. Con Ollama o LM Studio en tu equipo, nada sale de él.

Los perfiles predefinidos de OpenRouter añaden dos cabeceras que identifican a Jaiden ante OpenRouter: `HTTP-Referer: https://beresiartejuan.github.io/jaiden/` y `X-OpenRouter-Title: Jaiden`. Puedes quitarlas en las cabeceras extra del perfil.

Qué hace cada servicio con lo que recibe lo decide su política de privacidad, no Jaiden. Léela antes de enviar hojas con datos que no quieras compartir.

La conversación vive solo en memoria y se pierde al cerrar Jaiden. No se guarda en la hoja ni en el disco.

### Permisos

Los permisos limitan lo que el asistente puede hacer con tu hoja. Estos son los valores por defecto, que cambias en **Ajustes → Asistente de IA → Permisos**:

| Permiso | Por defecto |
|---|---|
| Leer la hoja | Activado |
| Insertar celdas | Preguntar |
| Modificar y borrar celdas | Preguntar |
| Ejecutar celdas | Preguntar |
| Evaluar expresiones | Permitir |
| Acceder a internet | Bloquear |

Con **Leer la hoja** desactivado, la hoja no se incluye en el mensaje y el asistente no puede leerla con sus herramientas.

### Acceder a internet {#internet}

Si cambias **Acceder a internet** a **Preguntar** o **Permitir**, el asistente puede pedir el texto de una página pública. La petición la hace Jaiden desde tu equipo, con la cabecera `User-Agent: Jaiden/<versión> (asistente)`. Solo acepta direcciones `http://` y `https://` públicas: rechaza `localhost`, las redes privadas y las direcciones de enlace local, también tras una redirección (3 como máximo). Corta a los 10 segundos y a 1 MB descargado.

El texto de la página se manda después al servicio de IA, como el resto de la conversación.

### Dónde se guarda la llave de API {#llave-de-api}

La llave nunca se guarda en la hoja ni en `ai.json`, y la interfaz de Jaiden no la vuelve a leer después de guardarla. Se guarda en el primero de estos sitios que esté disponible:

1. **El llavero del sistema**, con el servicio `com.jaiden.app`: Secret Service en Linux (GNOME Keyring o KWallet) y el Administrador de credenciales de Windows.
2. **`keys.json`** en la carpeta de configuración, solo si activas **Guardar en archivo local**. Este archivo no está cifrado; solo lo protegen los permisos del sistema de archivos. En Linux son `0600`, que impiden leerlo a otros usuarios del equipo. En Windows no existe `0600`: lo protegen los permisos de tu perfil de usuario, que por defecto solo tu cuenta (y los administradores) puede leer. <!-- WINDOWS-PENDIENTE: confirmar que en Windows no se aplica ningún ACL adicional a keys.json. -->
3. **La memoria** de la sesión, si no hay ninguno de los anteriores. La llave se pierde al cerrar Jaiden.

La variable de entorno `JAIDEN_AI_KEY` sirve como llave del perfil activo cuando ese perfil no tiene una guardada.

## Enlaces externos e «Informar un problema» {#enlaces}

Los enlaces de **Más → Acerca de Jaiden**, los avisos de actualización, la chuleta de funciones y los enlaces que escribes en las celdas de texto se abren en tu navegador. Jaiden no hace ninguna petición por su cuenta: la hace el navegador cuando pulsas el enlace.

**Informar un problema** abre el formulario de errores de GitHub con tres campos ya rellenados en la propia URL: la versión de Jaiden, el tipo de instalación (por ejemplo `.deb` o AppImage) y el sistema con la arquitectura. En Linux se lee de `/etc/os-release` (por ejemplo «Ubuntu 24.04.1 LTS (x86_64)»); en Windows es la versión de Windows (por ejemplo «Windows 11 (x86_64)»). <!-- WINDOWS-PENDIENTE: ajustar el ejemplo al formato real que devuelva updates.rs en Windows. --> Puedes ver y cambiar esos datos en el formulario antes de enviarlo, y nada se publica hasta que lo envías desde tu cuenta de GitHub.

## Datos en tu equipo {#datos-locales}

Jaiden guarda estos archivos en Linux (las rutas siguen `XDG_CONFIG_HOME` y `XDG_DATA_HOME` si las tienes definidas). En Windows, las carpetas equivalentes se indican debajo de la tabla.

| Qué | Dónde |
|---|---|
| Tus hojas | Donde las guardes, como archivos `.jaiden` |
| Ajustes de la aplicación, hojas recientes, fijadas y grupos de la pantalla de inicio | `~/.config/com.jaiden.app/config.json` |
| Perfiles y permisos del asistente, sin llaves | `~/.config/com.jaiden.app/ai.json` |
| Llaves de API, solo si activas el archivo local | `~/.config/com.jaiden.app/keys.json` |
| Copias de recuperación de las hojas sin guardar | `~/.local/share/com.jaiden.app/recovery/` |
| Datos del motor web (caché y el ancho del panel del asistente) | `~/.local/share/com.jaiden.app/` |

Junto a `config.json` y `ai.json` puede haber copias `.bak` del último archivo válido.

En Windows, los mismos archivos están en estas carpetas:

| Qué | Dónde |
|---|---|
| `config.json`, `ai.json`, `keys.json` y las copias de recuperación (`recovery\`) | `%APPDATA%\com.jaiden.app\` (`C:\Users\<tu usuario>\AppData\Roaming\com.jaiden.app\`) |
| Datos del motor web (WebView2: caché y el ancho del panel del asistente) | `%LOCALAPPDATA%\com.jaiden.app\` (`C:\Users\<tu usuario>\AppData\Local\com.jaiden.app\`) |

### Borrar tus datos

1. En **Ajustes → Asistente de IA**, borra cada perfil. Al borrar un perfil, Jaiden borra también su llave del llavero.
2. Cierra Jaiden y borra sus carpetas:

```bash
rm -rf ~/.config/com.jaiden.app ~/.local/share/com.jaiden.app
```

En Windows, en PowerShell:

```powershell
Remove-Item -Recurse -Force "$env:APPDATA\com.jaiden.app", "$env:LOCALAPPDATA\com.jaiden.app"
```

Tus hojas `.jaiden` no se tocan: bórralas a mano si quieres. Desinstalar el paquete tampoco borra estas carpetas; ver [Descargar](/guia/descargar).

## Esta web {#esta-web}

Este sitio está alojado en GitHub Pages, así que GitHub recibe tu dirección IP y los datos habituales de cualquier petición web, según su [declaración de privacidad](https://docs.github.com/es/site-policy/privacy-policies/github-general-privacy-statement). El sitio no tiene analítica ni cookies propias, y las fuentes (Inter y JetBrains Mono) se sirven desde el mismo sitio.

Dos cosas del sitio sí hacen peticiones o guardan algo en tu navegador:

- La sección de descarga de la portada consulta `api.github.com` desde tu navegador para mostrar la última versión y sus archivos. Los botones de descarga llevan a `github.com`.
- El tema claro u oscuro que elijas se guarda en el almacenamiento local del navegador.

El buscador funciona en tu navegador, sobre un índice que se descarga del propio sitio.
