---
title: Página movida
search: false
sidebar: false
outline: false
editLink: false
head: [['meta', { 'http-equiv': 'refresh', content: '2; url=/jaiden/guia/matrices-y-complejos' }]]
---

# Página movida

Esta página se movió a [Matrices y complejos](/guia/matrices-y-complejos). Si no te lleva allí sola, usa ese enlace.

<script setup>
import { onMounted } from 'vue'
import { withBase } from 'vitepress'

onMounted(() => {
  window.location.replace(withBase('/guia/matrices-y-complejos') + ('/guia/matrices-y-complejos'.includes('#') ? '' : window.location.hash))
})
</script>
