# Política de seguridad

## Versiones con soporte

Solo se corrigen vulnerabilidades en la **última versión menor publicada** (por ejemplo, la serie 0.8.x). Actualiza antes de informar si usas una anterior.

## Cómo informar de una vulnerabilidad

**No abras un issue público.** Usa el informe privado de GitHub: en la pestaña [Security](https://github.com/beresiartejuan/jaiden/security) elige «Report a vulnerability», o ve directamente a <https://github.com/beresiartejuan/jaiden/security/advisories/new>.

Incluye la versión, el sistema operativo, los pasos para reproducirlo y el impacto que crees que tiene. Responderé lo antes posible y acordaremos un plazo razonable para publicar la corrección antes de divulgar el problema.

## Qué se considera en el alcance

- **Almacenamiento de la clave del asistente de IA:** filtraciones o lecturas indebidas de la clave del servicio.
- **Herramienta `web_fetch` del asistente:** accesos a direcciones internas o locales (SSRF), redirecciones peligrosas o contenido web que manipule al asistente.
- **Lectura de archivos:** fallos al abrir hojas `.jaiden`, Markdown importado u otros archivos no confiables (ejecución de código, escritura fuera de lo esperado, bloqueos).
- Cualquier otra forma de ejecutar código o leer/escribir archivos sin que el usuario lo autorice.

Quedan fuera los fallos que requieren acceso previo y completo a tu cuenta de sistema, y los problemas de servicios de IA de terceros.
