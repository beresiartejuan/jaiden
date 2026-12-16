import { defineConfig } from 'vitepress'

const REPO = 'https://github.com/beresiartejuan/jaiden'

// Una sola barra lateral para toda la documentación. El grupo que contiene la página
// actual se abre solo (VitePress expande los grupos con el enlace activo).
const DOCS_SIDEBAR = [
  { text: 'Inicio de la documentación', link: '/documentacion/' },
  {
    text: 'Empezar',
    collapsed: false,
    items: [
      { text: 'Introducción', link: '/guia/introduccion' },
      { text: 'Descargar', link: '/guia/descargar' },
      { text: 'Primeros pasos', link: '/guia/primeros-pasos' },
    ],
  },
  {
    text: 'Usar Jaiden',
    collapsed: true,
    items: [
      { text: 'Celdas', link: '/guia/celdas' },
      { text: 'Sintaxis', link: '/guia/sintaxis' },
      { text: 'Álgebra', link: '/guia/algebra' },
      { text: 'Cálculo', link: '/guia/calculo' },
      { text: 'Matrices y complejos', link: '/guia/matrices-y-complejos' },
      { text: 'Gráficos', link: '/guia/graficos' },
      { text: 'Errores comunes', link: '/guia/errores-comunes' },
      { text: 'Hojas y exportación', link: '/guia/hojas-y-exportacion' },
      { text: 'Pantalla de inicio', link: '/guia/inicio' },
      { text: 'Ajustes', link: '/guia/ajustes' },
    ],
  },
  {
    text: 'Asistente de IA',
    collapsed: true,
    items: [
      { text: 'Qué hace el asistente', link: '/guia/asistente' },
      { text: 'Conectar un servicio de IA', link: '/guia/asistente-configuracion' },
    ],
  },
  {
    text: 'Referencia',
    collapsed: true,
    items: [
      { text: 'Funciones', link: '/referencia/funciones' },
      { text: 'Atajos de teclado', link: '/referencia/atajos' },
      { text: 'Formato .jaiden', link: '/referencia/formato-jaiden' },
    ],
  },
  {
    text: 'Desarrollo',
    collapsed: true,
    items: [
      { text: 'Arquitectura', link: '/desarrollo/arquitectura' },
      { text: 'Contribuir', link: '/desarrollo/contribuir' },
      { text: 'Compilar desde el código', link: '/guia/instalacion' },
    ],
  },
  {
    text: 'Sobre Jaiden',
    collapsed: false,
    items: [
      { text: 'Novedades', link: '/novedades' },
      { text: 'Privacidad', link: '/privacidad' },
    ],
  },
]

export default defineConfig({
  lang: 'es',
  title: 'Jaiden',
  description:
    'Cuaderno de matemáticas de escritorio para Linux: cálculo simbólico con Nerdamer, gráficos 2D y 3D dibujados en Rust, constantes con deslizador, hojas .jaiden y exportación a Markdown y PDF. Libre, GPL-3.0.',
  base: '/jaiden/',
  cleanUrls: true,
  lastUpdated: false,
  appearance: true, // modo oscuro/claro; sigue la preferencia del sistema
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/jaiden/favicon.svg' }],
    ['link', { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/jaiden/favicon-32.png' }],
    ['link', { rel: 'apple-touch-icon', href: '/jaiden/apple-touch-icon.png' }],
    ['meta', { name: 'theme-color', content: '#7b3cc8', media: '(prefers-color-scheme: light)' }],
    ['meta', { name: 'theme-color', content: '#a877ea', media: '(prefers-color-scheme: dark)' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'Jaiden' }],
    ['meta', { property: 'og:description', content: 'Cuaderno de matemáticas para Linux: escribe una expresión y obtén el resultado exacto en LaTeX y su gráfica 2D o 3D. Libre y funciona sin conexión.' }],
    ['meta', { property: 'og:image', content: 'https://beresiartejuan.github.io/jaiden/og-image.png' }],
    ['meta', { property: 'og:image:width', content: '1200' }],
    ['meta', { property: 'og:image:height', content: '630' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  markdown: {
    math: true,
    lineNumbers: false,
    // Los bloques ```nerdamer se resaltan como JavaScript (la sintaxis es parecida).
    languageAlias: { nerdamer: 'js' },
  },
  vue: {
    template: {
      compilerOptions: {
        isCustomElement: (tag) => tag.startsWith('mjx-'),
      },
    },
  },
  themeConfig: {
    logo: { light: '/logo.svg', dark: '/logo-dark.svg' },
    siteTitle: 'Jaiden',
    nav: [
      { text: 'Descargar', link: '/#descargar' },
      {
        text: 'Documentación',
        link: '/documentacion/',
        activeMatch: '^/(documentacion|guia|tutorial|referencia|desarrollo|novedades|privacidad)',
      },
    ],
    sidebar: {
      '/documentacion/': DOCS_SIDEBAR,
      '/guia/': DOCS_SIDEBAR,
      '/referencia/': DOCS_SIDEBAR,
      '/desarrollo/': DOCS_SIDEBAR,
      '/novedades': DOCS_SIDEBAR,
      '/privacidad': DOCS_SIDEBAR,
    },
    socialLinks: [{ icon: 'github', link: REPO }],
    editLink: {
      pattern: `${REPO}/edit/main/website/:path`,
      text: 'Editar esta página en GitHub',
    },
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: 'Buscar', buttonAriaLabel: 'Buscar' },
          modal: {
            displayDetails: 'Mostrar detalles',
            resetButtonTitle: 'Limpiar búsqueda',
            backButtonTitle: 'Cerrar búsqueda',
            noResultsText: 'Sin resultados para',
            footer: {
              selectText: 'seleccionar',
              selectKeyAriaLabel: 'Intro',
              navigateText: 'navegar',
              navigateUpKeyAriaLabel: 'Flecha arriba',
              navigateDownKeyAriaLabel: 'Flecha abajo',
              closeText: 'cerrar',
              closeKeyAriaLabel: 'Esc',
            },
          },
        },
      },
    },
    outline: { level: [2, 3], label: 'En esta página' },
    docFooter: { prev: 'Anterior', next: 'Siguiente' },
    darkModeSwitchLabel: 'Apariencia',
    lightModeSwitchTitle: 'Cambiar a tema claro',
    darkModeSwitchTitle: 'Cambiar a tema oscuro',
    sidebarMenuLabel: 'Menú',
    returnToTopLabel: 'Volver arriba',
    langMenuLabel: 'Cambiar idioma',
    skipToContentLabel: 'Saltar al contenido',
    notFound: {
      title: 'Página no encontrada',
      quote: 'Esta página no existe o se movió de lugar.',
      linkLabel: 'ir al inicio',
      linkText: 'Volver al inicio',
    },
    footer: {
      message:
        'Software libre bajo GPL-3.0-or-later. <a href="/jaiden/privacidad">Privacidad</a>. Para agentes de IA: <a href="/jaiden/llms.txt">llms.txt</a>, <a href="/jaiden/llms-full.txt">llms-full.txt</a> y <a href="/jaiden/llm.txt">llm.txt</a>.',
      copyright: 'Jaiden, cuaderno de matemáticas de escritorio.',
    },
  },
})
