---
title: Página movida
search: false
sidebar: false
outline: false
editLink: false
head: [['meta', { 'http-equiv': 'refresh', content: '2; url=/jaiden/guia/graficos' }]]
---

# Página movida

Esta página se movió a [Gráficos](/guia/graficos). Si no te lleva allí sola, usa ese enlace.

<script setup>
import { onMounted } from 'vue'
import { withBase } from 'vitepress'

onMounted(() => {
  window.location.replace(withBase('/guia/graficos') + ('/guia/graficos'.includes('#') ? '' : window.location.hash))
})
</script>
