// Genera public/llms-full.txt: una sola página de Markdown plano con el contenido clave
// de la documentación, para asistentes de IA. Concatena los .md fuente, quita el
// frontmatter y los componentes de Vue (convierte <SampleCell> en un bloque de código).
// También copia public/llms.txt a public/llm.txt.
//
// Uso: node scripts/build-llms-full.mjs   (se ejecuta antes de `vitepress build`)

import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const WEBSITE = join(dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = join(WEBSITE, 'public')
const BASE = 'https://beresiartejuan.github.io/jaiden'

// Orden de aparición en llms-full.txt (rutas relativas a website/).
const SOURCES = [
  'documentacion/index.md',
  'guia/introduccion.md',
  'tutorial/index.md',
  'tutorial/basico.md',
  'tutorial/algebra.md',
  'tutorial/calculo.md',
  'tutorial/matrices-y-complejos.md',
  'tutorial/graficos.md',
  'tutorial/errores-comunes.md',
  'guia/celdas.md',
  'guia/sintaxis.md',
  'guia/primeros-pasos.md',
  'guia/graficos.md',
  'guia/hojas-y-exportacion.md',
  'guia/ajustes.md',
  'guia/asistente.md',
  'guia/asistente-configuracion.md',
  'referencia/atajos.md',
  'referencia/formato-jaiden.md',
  'referencia/funciones.md',
]

const CONTAINER_LABEL = { tip: 'Consejo', info: 'Nota', warning: 'Atención', danger: 'Atención', details: 'Detalle' }

function decodeAttr(s) {
  return s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

/** Markdown de una página de VitePress → Markdown plano sin componentes. */
function toPlainMarkdown(src, sourcePath) {
  let s = src.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')

  // <SampleCell code="..." decimal="..."> ... </SampleCell>  →  bloque de código + resultado
  s = s.replace(/<SampleCell\s+code="([\s\S]*?)"(?:\s+decimal="[^"]*")?\s*>/g, (_, code) => {
    return `\n\`\`\`nerdamer\n${decodeAttr(code)}\n\`\`\`\n\nResultado:\n`
  })
  s = s.replace(/<\/SampleCell>/g, '')

  // Otros componentes (y envoltorios) de Vue: se quitan, se conserva su contenido.
  s = s.replace(/<\/?(?:[A-Z][A-Za-z]*|template|ClientOnly)\b[^>]*>/g, '')
  s = s.replace(/<kbd>([\s\S]*?)<\/kbd>/g, '$1')

  // Contenedores de VitePress: ::: tip Título  →  **Título**
  s = s.replace(/^:{3,4}\s*(tip|info|warning|danger|details)\b[ \t]*(.*)$/gm, (_, kind, title) => {
    const label = title.trim() || CONTAINER_LABEL[kind]
    return `**${label}**`
  })
  s = s.replace(/^:{3,4}[ \t]*$/gm, '')

  // Anclas personalizadas en títulos: "## Título {#ancla}" → "## Título"
  s = s.replace(/^(#{1,6} .*?)\s*\{#[^}]+\}\s*$/gm, '$1')

  // Enlaces internos a URL absolutas.
  s = s.replace(/\]\((\/[^)\s]*)\)/g, (_, p) => `](${BASE}${p})`)

  // Un nivel menos de título (el H1 de la página pasa a H2), y una línea con la fuente.
  // Las líneas dentro de bloques de código no son títulos y no se tocan.
  let demoted = false
  let inFence = false
  s = s
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence
        return line
      }
      const m = /^(#{1,5}) (.*)$/.exec(line)
      if (inFence || !m) return line
      if (demoted) return `#${line}`
      demoted = true
      return `## ${m[2]}\n\nFuente: ${BASE}/${sourcePath.replace(/\.md$/, '').replace(/\/index$/, '/')}`
    })
    .join('\n')

  return s.replace(/\n{3,}/g, '\n\n').trim()
}

async function buildFull() {
  const header = [
    '# Jaiden: documentación completa',
    '',
    `> Versión de texto plano de la documentación de Jaiden (${BASE}/), generada a partir de los archivos fuente del sitio. Un índice con enlaces está en ${BASE}/llms.txt.`,
    '',
  ].join('\n')

  const parts = []
  for (const rel of SOURCES) {
    const src = await readFile(join(WEBSITE, rel), 'utf8')
    parts.push(toPlainMarkdown(src, rel))
  }

  const out = `${header}\n${parts.join('\n\n---\n\n')}\n`
  await writeFile(join(PUBLIC, 'llms-full.txt'), out, 'utf8')
  return { files: SOURCES.length, bytes: Buffer.byteLength(out, 'utf8') }
}

const { files, bytes } = await buildFull()
await copyFile(join(PUBLIC, 'llms.txt'), join(PUBLIC, 'llm.txt'))
console.log(`llms-full.txt: ${files} páginas, ${(bytes / 1024).toFixed(1)} KiB. llm.txt copiado desde llms.txt.`)
