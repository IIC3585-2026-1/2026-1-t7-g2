<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from "vue";
import type { TrackedCoin } from "../data/coins";

/*
 * ISLA VUE — Filtros y configuración.
 *
 * Astro nos pasa la lista de monedas como prop (datos estáticos generados en
 * el servidor). Vue solo se encarga de la INTERACTIVIDAD del cliente.
 */
const props = defineProps<{ coins: TrackedCoin[] }>();

// --- Estado reactivo ---
// `ref` crea estado reactivo: cuando cambia, la plantilla se re-renderiza sola.
// Empezamos con TODAS las monedas seleccionadas.
const selectedIds = ref<string[]>(props.coins.map((c) => c.id));
const search = ref(""); // ligado al input con v-model (two-way binding)

// Lista filtrada por el texto de búsqueda. Es un valor derivado simple;
// lo calculamos como función para mantenerlo legible.
function visibleCoins() {
  const q = search.value.trim().toLowerCase();
  if (!q) return props.coins;
  return props.coins.filter(
    (c) => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q)
  );
}

// --- EL PUENTE ENTRE ISLAS ---
// Astro NO comparte estado entre frameworks. La solución: custom events en
// `window`. Vue (emisor) dispara 'crypto-changed'; Svelte (receptor) lo escucha.
function broadcast() {
  const detail = props.coins.filter((c) => selectedIds.value.includes(c.id));
  window.dispatchEvent(new CustomEvent("crypto-changed", { detail }));
}

// `watch` observa el estado: cada vez que cambia la selección, avisamos.
// { deep: true } porque selectedIds es un array (cambios internos).
watch(selectedIds, broadcast, { deep: true });

onMounted(() => {
  // Problema de orden de carga: esta isla usa client:load (carga ya),
  // pero la de Svelte usa client:visible (carga al hacer scroll). Si Svelte
  // se monta DESPUÉS, se pierde nuestro primer broadcast.
  // Solución (handshake): cuando Svelte aparece, pide el estado actual con
  // 'crypto-request' y nosotros respondemos re-emitiendo la selección.
  window.addEventListener("crypto-request", broadcast);
  broadcast(); // emisión inicial por si Svelte ya estaba escuchando
});

onBeforeUnmount(() => {
  window.removeEventListener("crypto-request", broadcast);
});

function toggleAll() {
  selectedIds.value =
    selectedIds.value.length === props.coins.length
      ? []
      : props.coins.map((c) => c.id);
}
</script>

<template>
  <div class="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-6">
    <p class="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-cyan-300">
      Isla Vue · client:load
    </p>
    <h3 class="text-xl font-bold text-white">Filtros y configuración</h3>

    <!-- v-model = two-way binding. El input y `search` quedan sincronizados. -->
    <input
      v-model="search"
      type="text"
      placeholder="Buscar moneda…"
      class="mt-4 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
    />

    <div class="mt-4 flex items-center justify-between text-sm">
      <span class="text-slate-400">{{ selectedIds.length }} seleccionadas</span>
      <button
        type="button"
        @click="toggleAll"
        class="rounded-lg border border-slate-700 px-3 py-1 text-slate-200 transition hover:border-cyan-400 hover:text-white"
      >
        {{ selectedIds.length === coins.length ? "Limpiar" : "Todas" }}
      </button>
    </div>

    <div class="mt-4 space-y-2">
      <!-- v-for recorre la lista; v-model sobre el array marca/desmarca por id -->
      <label
        v-for="coin in visibleCoins()"
        :key="coin.id"
        class="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2 transition hover:border-cyan-500/40"
      >
        <input
          type="checkbox"
          :value="coin.id"
          v-model="selectedIds"
          class="h-4 w-4 accent-cyan-400"
        />
        <span class="font-semibold text-white">{{ coin.symbol }}</span>
        <span class="text-sm text-slate-400">{{ coin.name }}</span>
      </label>
    </div>
  </div>
</template>
