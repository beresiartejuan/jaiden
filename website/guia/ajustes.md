# Ajustes

Se abren con el botón de engranaje de la barra superior. Hay dos grupos: los ajustes **de la hoja** (se guardan dentro del archivo `.jaiden`) y los de la **aplicación** (valen para todo Jaiden y no van en la hoja).

El botón **Restablecer** del diálogo devuelve los ajustes de la hoja a sus valores por defecto. No toca el límite de memoria.

## Cálculo

| Ajuste | Por defecto | Descripción |
| --- | --- | --- |
| Mostrar aproximación decimal | Sí | Junto al resultado exacto se muestra su valor decimal (la píldora `≈ …`), cuando el resultado no tiene variables libres. |
| Precisión | 10 | Dígitos **significativos** de las aproximaciones decimales (de 1 a 50). |
| Unidad imaginaria | `i` | Símbolo para $\sqrt{-1}$. Ver más abajo. |
| Ejecución automática | No | Ejecuta la celda al salir de ella (pierde el foco) si cambió. |

### Unidad imaginaria {#unidad-imaginaria}

Por defecto $\sqrt{-1}$ se escribe `i`. Si trabajas en ingeniería eléctrica, donde `i` es la corriente, cambia a `j`: así `i` queda libre como variable. Hay un selector rápido `i` / `j` y un campo de texto para usar cualquier otro símbolo.

<SampleCell code="# con la unidad imaginaria j
solve(y^2 + 1, y)">

$$\operatorname{solve}\left(y^{2}+1,y\right) = \left\{j,-j\right\}$$

</SampleCell>

Reglas y límites:

- Debe empezar con una **letra** y contener solo letras, números o guion bajo (máximo 16 caracteres en el campo).
- No puede coincidir con un nombre reservado: `e`, `pi`, `inf`, `infinity`, `plot`, `nintegrate`, ni con el de una función de Nerdamer, una función tuya o una función de la [referencia](/referencia/funciones). Si no es válido, se mantiene la unidad anterior y se avisa en la celda.
- Si ya tenías una variable con el nombre de la nueva unidad, **se elimina** (con un aviso), porque habría tapado a la unidad.
- Es un ajuste **de la hoja**: se guarda en el `.jaiden`.
- Las expresiones con valores complejos no se pueden [graficar](/guia/graficos) ni integrar con `nintegrate`.

## Gráficos {#graficos}

| Ajuste | Por defecto | Descripción |
| --- | --- | --- |
| Muestras por serie | 1000 | Puntos que se calculan por curva (de 10 a 100 000 en la interfaz). |
| X mínimo | −10 | Extremo izquierdo cuando `plot` no indica un rango. |
| X máximo | 10 | Extremo derecho del rango por defecto. |

## Apariencia

| Ajuste | Por defecto | Descripción |
| --- | --- | --- |
| Tema | Oscuro | Oscuro o claro. Se guarda junto con la hoja. También hay un botón de sol/luna en la barra superior. |

## Límite de memoria {#limite-de-memoria}

Esta sección es de la **aplicación**: no se guarda en la hoja, sino en `config.json` dentro del directorio de configuración de la aplicación (en Linux, `~/.config/com.jaiden.app/config.json`).

Permite poner un **tope de RAM** a Jaiden y a su motor web. El mínimo es 512 MB y el máximo es la RAM total del equipo; hay atajos de 1, 2, 4 y 8 GB (los que quepan en tu RAM). Debajo se muestra una barra con el **uso actual**.

### Cómo funciona

Es una función **solo de Linux** y necesita `systemd` con cgroup v2 y sesión de usuario. Cuando hay un límite configurado, Jaiden se relanza a sí mismo dentro de un *scope* de systemd:

```text
systemd-run --user --scope --quiet -p MemoryHigh=<90 %> -p MemoryMax=<límite> -- jaiden
```

Los procesos hijos (el motor web, WebKit) heredan ese cgroup. `MemoryHigh` está al 90 % del máximo, por lo que el sistema empieza a frenar antes de llegar al tope.

El uso que ves se lee del propio cgroup cuando hay límite; sin límite, es la suma de la memoria residente del proceso y sus descendientes. Se actualiza cada 2 segundos y Jaiden te avisa **una vez al 85 %** del límite (y se rearma si baja del 75 %).

### Cosas a tener en cuenta

::: warning Guarda a menudo
Si se alcanza el límite, el sistema puede cerrar el proceso del motor web y la pantalla quedaría en **blanco**. El límite es duro: no es un aviso, es un tope del kernel.
:::

- **Hay que reiniciar para aplicarlo.** Al cambiar el valor, el diálogo dice «Pendiente: reinicia para aplicar» y ofrece **Reiniciar ahora**. Si la hoja tiene cambios te pregunta si guardar, descartar o cancelar.
- Si quitas el límite, también se necesita reiniciar: Jaiden se relanza en un scope sin límite.
- Si falta `systemd-run` o `systemctl --user` no funciona, Jaiden arranca normalmente y el diálogo muestra el motivo. En macOS y Windows el control aparece deshabilitado («No disponible en este sistema»).
- El límite vale para toda la aplicación, no por hoja.

## Asistente de IA

También está en **Ajustes**, al final del diálogo, en la sección **Asistente de IA**. Aquí eliges el servicio de IA que usa el [asistente](/guia/asistente), guardas sus perfiles y su llave de API. Es un ajuste de la **aplicación**: no se guarda en la hoja. Cómo configurarlo, paso a paso, está en [Conectar un servicio de IA](/guia/asistente-configuracion).
