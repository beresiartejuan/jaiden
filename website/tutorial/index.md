---
title: Página movida
search: false
sidebar: false
outline: false
editLink: false
head: [['meta', { 'http-equiv': 'refresh', content: '2; url=/jaiden/guia/sintaxis#que-es-nerdamer' }]]
---

# Página movida

Esta página se movió a [Sintaxis: qué es Nerdamer](/guia/sintaxis#que-es-nerdamer). Si no te lleva allí sola, usa ese enlace.

<script setup>
import { onMounted } from 'vue'
import { withBase } from 'vitepress'

onMounted(() => {
  window.location.replace(withBase('/guia/sintaxis#que-es-nerdamer') + ('/guia/sintaxis#que-es-nerdamer'.includes('#') ? '' : window.location.hash))
})
</script>
