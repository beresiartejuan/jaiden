import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import HomeHero from './landing/HomeHero.vue'
import CellDemo from './landing/CellDemo.vue'
import PlotDemo from './landing/PlotDemo.vue'
import Features from './landing/Features.vue'
import Assistant from './landing/Assistant.vue'
import Arch from './landing/Arch.vue'
import Download from './landing/Download.vue'
import LandingFooter from './landing/Footer.vue'
import SampleCell from './components/SampleCell.vue'
import ArchDiagram from './components/ArchDiagram.vue'
import DocCards from './components/DocCards.vue'
import ReleaseNotes from './components/ReleaseNotes.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('HomeHero', HomeHero)
    app.component('CellDemo', CellDemo)
    app.component('PlotDemo', PlotDemo)
    app.component('Features', Features)
    app.component('Assistant', Assistant)
    app.component('Arch', Arch)
    app.component('Download', Download)
    app.component('LandingFooter', LandingFooter)
    app.component('SampleCell', SampleCell)
    app.component('ArchDiagram', ArchDiagram)
    app.component('DocCards', DocCards)
    app.component('ReleaseNotes', ReleaseNotes)
  },
} satisfies Theme
