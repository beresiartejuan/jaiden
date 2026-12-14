import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import { h } from 'vue'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import HeroVisual from './components/HeroVisual.vue'
import SampleCell from './components/SampleCell.vue'
import ArchDiagram from './components/ArchDiagram.vue'

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'home-hero-image': () => h(HeroVisual),
    })
  },
  enhanceApp({ app }) {
    app.component('SampleCell', SampleCell)
    app.component('ArchDiagram', ArchDiagram)
  },
} satisfies Theme
