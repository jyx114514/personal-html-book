import { labs } from './labs-registry.mjs'
import type { Component } from 'vue'
import CourseOutline from './components/CourseOutline.vue'
import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import { useRoute } from 'vitepress'
import { onMounted, onUnmounted, watch } from 'vue'
import { mountDiagrams } from './diagrams'
import { mountGeneViewers } from './gene-viewer'
import CoursePanel from './components/CoursePanel.vue'
import './custom.css'

const components = import.meta.glob<Component>('./components/*.vue', { eager: true, import: 'default' })

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    for (const name of Object.keys(labs)) {
      const component = components[`./components/${name}.vue`]
      if (!component) throw new Error(`Missing registered lab component: ${name}`)
      app.component(name, component)
    }
    app.component('CourseOutline', CourseOutline)
    app.component('CoursePanel', CoursePanel)
  },
  setup() {
    const route = useRoute()
    let cleanup = () => {}
    const mount = () => {
      cleanup()
      const diagrams = mountDiagrams(document), genes = mountGeneViewers(document)
      cleanup = () => { diagrams(); genes() }
    }
    onMounted(mount)
    watch(() => route.path, mount, { flush: 'post' })
    onUnmounted(() => cleanup())
  },
} satisfies Theme
