---
title: Página movida
search: false
sidebar: false
outline: false
editLink: false
head: [['meta', { 'http-equiv': 'refresh', content: '2; url=/jaiden/guia/calculo' }]]
---

# Página movida

Esta página se movió a [Cálculo](/guia/calculo). Si no te lleva allí sola, usa ese enlace.

<script setup>
import { onMounted } from 'vue'
import { withBase } from 'vitepress'

onMounted(() => {
  window.location.replace(withBase('/guia/calculo') + ('/guia/calculo'.includes('#') ? '' : window.location.hash))
})
</script>
