# Contribuir a Jaiden

¡Gracias por querer ayudar! Esta es la versión corta; la guía completa (comandos, tests, mapa del código) está en [https://beresiartejuan.github.io/jaiden/desarrollo/contribuir](https://beresiartejuan.github.io/jaiden/desarrollo/contribuir) y en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). El formato de archivo está en [docs/FORMAT.md](docs/FORMAT.md).

Al participar aceptas el [Código de conducta](CODE_OF_CONDUCT.md).

## Antes de empezar

- **Errores:** busca si ya existe un issue y, si no, abre uno con la plantilla «Informar un error».
- **Mejoras:** abre primero un issue con la plantilla «Proponer una mejora» y conversemos el enfoque antes de escribir mucho código. Así evitas trabajo que quizá no encaje.
- **Dudas de uso:** usa las [Discusiones](https://github.com/beresiartejuan/jaiden/discussions) (ver [SUPPORT.md](SUPPORT.md)).
- Los issues marcados con `buen-primer-issue` o `ayuda-bienvenida` son un buen punto de partida.

## Preparar el entorno

Necesitas Node.js 24, [pnpm](https://pnpm.io), [Rust](https://www.rust-lang.org/tools/install) y las [dependencias de sistema de Tauri 2](https://v2.tauri.app/start/prerequisites/). En Windows hace falta además el toolchain MSVC de Rust, Visual Studio Build Tools con la carga «Desarrollo para el escritorio con C++» y WebView2; ver [Compilar desde el código](https://beresiartejuan.github.io/jaiden/guia/instalacion).

```bash
git clone https://github.com/beresiartejuan/jaiden.git
cd jaiden
pnpm install
pnpm tauri dev
```

## Comandos habituales

| Comando | Qué hace |
|---|---|
| `pnpm tauri dev` | Aplicación de escritorio en modo desarrollo |
| `pnpm check` | `svelte-check` sobre todo el proyecto |
| `pnpm test` | Tests del frontend (Vitest) |
| `cargo test` | Tests del backend (en `src-tauri/`) |
| `pnpm e2e` | Pruebas E2E con la app real (solo Linux; requisitos en la guía completa) |
| `cargo clippy --all-targets -- -D warnings` | Lints de Rust; cualquier aviso falla |
| `cargo fmt` | Formato de Rust |

## Convenciones

- La interfaz, los mensajes de error y la documentación están **en español, tuteando al usuario** («tú»).
- Un refactor que no cambia el comportamiento deja los tests en verde sin tocar sus expectativas. Si fallan los tests de caracterización numérica (`characterisation_*`), el resultado ha cambiado.
- Los commits van en español, en una línea clara que diga qué cambia (por ejemplo, «Celda de gráfico: ajustes de las constantes» o «docs: ...» para documentación). Mantén cada commit centrado en una sola cosa.
- Si cambias el contrato entre el frontend y Rust, actualiza `src/lib/types.ts`, `src/lib/api.ts` y la documentación de arquitectura.

## Abrir un pull request

1. Parte de `main` y trabaja en una rama.
2. Comprueba `pnpm check`, `pnpm test` y, si tocaste Rust, `cargo test` y `cargo clippy`. Prueba el cambio en la aplicación, no solo con los tests.
3. Rellena la plantilla del pull request; añade capturas si cambia la interfaz.

No hace falta firmar ningún CLA. Tu contribución se publica bajo la [GPL-3.0-or-later](LICENSE), igual que el resto del proyecto.
