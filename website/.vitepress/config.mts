import { defineConfig } from 'vitepress'

const REPO = 'https://github.com/beresiartejuan/jaiden'

export default defineConfig({
  lang: 'es',
  title: 'Jaiden',
  description:
    'Un cuaderno de matemáticas ligero: cálculo simbólico con Nerdamer, gráficos 2D rápidos en Rust, hojas .jaiden y exportación a Markdown y PDF.',
  base: '/jaiden/',
  cleanUrls: true,
  lastUpdated: false,
  appearance: true, // modo oscuro/claro; sigue la preferencia del sistema
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/jaiden/logo.svg' }],
    ['meta', { name: 'theme-color', content: '#7a7bf0' }],
  ],
  markdown: {
    math: true,
    lineNumbers: false,
  },
  vue: {
    template: {
      compilerOptions: {
        isCustomElement: (tag) => tag.startsWith('mjx-'),
      },
    },
  },
  themeConfig: {
    logo: '/logo.svg',
    siteTitle: 'Jaiden',
    nav: [
      { text: 'Descargar', link: '/#descargar' },
      { text: 'Guía', link: '/guia/introduccion', activeMatch: '/guia/' },
      { text: 'Referencia', link: '/referencia/funciones', activeMatch: '/referencia/' },
      { text: 'Desarrollo', link: '/desarrollo/arquitectura', activeMatch: '/desarrollo/' },
    ],
    sidebar: {
      '/guia/': [
        {
          text: 'Empezar',
          items: [
            { text: 'Introducción', link: '/guia/introduccion' },
            { text: 'Descargar', link: '/guia/descargar' },
            { text: 'Compilar desde el código', link: '/guia/instalacion' },
            { text: 'Primeros pasos', link: '/guia/primeros-pasos' },
          ],
        },
        {
          text: 'Usar Jaiden',
          items: [
            { text: 'Celdas', link: '/guia/celdas' },
            { text: 'Sintaxis', link: '/guia/sintaxis' },
            { text: 'Gráficos', link: '/guia/graficos' },
            { text: 'Hojas y exportación', link: '/guia/hojas-y-exportacion' },
            { text: 'Asistente de IA', link: '/guia/asistente' },
            { text: 'Conectar un servicio de IA', link: '/guia/asistente-configuracion' },
            { text: 'Ajustes', link: '/guia/ajustes' },
          ],
        },
      ],
      '/referencia/': [
        {
          text: 'Referencia',
          items: [
            { text: 'Funciones', link: '/referencia/funciones' },
            { text: 'Atajos de teclado', link: '/referencia/atajos' },
            { text: 'Formato .jaiden', link: '/referencia/formato-jaiden' },
          ],
        },
      ],
      '/desarrollo/': [
        {
          text: 'Desarrollo',
          items: [
            { text: 'Arquitectura', link: '/desarrollo/arquitectura' },
            { text: 'Contribuir', link: '/desarrollo/contribuir' },
          ],
        },
      ],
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
      message: 'Software libre bajo GPL-3.0-or-later.',
      copyright: 'Jaiden — un cuaderno de matemáticas ligero.',
    },
  },
})
