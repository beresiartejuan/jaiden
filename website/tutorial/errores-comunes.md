---
title: Página movida
search: false
sidebar: false
outline: false
editLink: false
head: [['meta', { 'http-equiv': 'refresh', content: '2; url=/jaiden/guia/errores-comunes' }]]
---

# Página movida

Esta página se movió a [Errores comunes](/guia/errores-comunes). Si no te lleva allí sola, usa ese enlace.

<script setup>
import { onMounted } from 'vue'
import { withBase } from 'vitepress'

onMounted(() => {
  window.location.replace(withBase('/guia/errores-comunes') + ('/guia/errores-comunes'.includes('#') ? '' : window.location.hash))
})
</script>
