<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { TrackedCoin } from "../data/coins";

  /*
   * ISLA SVELTE — Datos en tiempo real (polling cada 5s).
   *
   * Recibe la lista completa de monedas como prop desde Astro, pero SOLO
   * muestra las que el usuario eligió en la isla Vue. Se entera de esa
   * elección escuchando el custom event 'crypto-changed' en `window`.
   */
  // En Svelte 5 (runes mode) las props se reciben con $props().
  let { coins = [] }: { coins: TrackedCoin[] } = $props();

  // En Svelte 5 el estado reactivo se declara con $state(). Al asignarlo,
  // el DOM se actualiza solo (sin virtual DOM => bundle mínimo).
  // Solo queremos `coins` como valor INICIAL (luego lo manda la isla Vue).
  // untrack() le dice a Svelte "léelo una vez, no lo trates como dependencia
  // reactiva" — eso silencia el aviso state_referenced_locally.
  let selected = $state<TrackedCoin[]>(untrack(() => coins));
  let prices = $state<Record<string, { price: number; change: number }>>({});
  let status = $state("Esperando datos…");

  // Prueba visible de client:visible: cuántos segundos pasaron entre que la
  // página cargó y que ESTA isla se hidrató. Si cargas, esperas y luego haces
  // scroll, el número será grande => confirma que el JS no corrió antes.
  // OJO: la hidratación ocurre UNA sola vez; por eso este número nunca cambia.
  let hydratedAfter = $state<number | null>(null);

  // Actividad en vivo: a diferencia de la hidratación, esto sí cambia en cada
  // refresco (polling de 5s o cambio de selección). Demuestra que la isla
  // sigue VIVA y reaccionando sin volver a hidratarse.
  let lastUpdated = $state<string | null>(null);
  let refreshCount = $state(0);

  let timer: ReturnType<typeof setInterval>;

  // --- Polling al API público de Binance ---
  async function fetchPrices() {
    if (selected.length === 0) {
      prices = {};
      status = "Sin monedas seleccionadas";
      return;
    }
    try {
      // Binance: /ticker/24hr da precio actual + variación 24h.
      const results = await Promise.all(
        selected.map(async (coin) => {
          const url = `https://api.binance.com/api/v3/ticker/24hr?symbol=${coin.wsSymbol.toUpperCase()}`;
          const res = await fetch(url);
          if (!res.ok) throw new Error(String(res.status));
          const data = await res.json();
          return [
            coin.id,
            {
              price: parseFloat(data.lastPrice),
              change: parseFloat(data.priceChangePercent),
            },
          ] as const;
        })
      );
      prices = Object.fromEntries(results);
      status = "En vivo · actualiza cada 5s";
      lastUpdated = new Date().toLocaleTimeString();
      refreshCount += 1;
    } catch (e) {
      status = "Error al consultar Binance (reintentando)";
    }
  }

  // --- EL RECEPTOR DEL PUENTE ---
  function onCryptoChanged(event: Event) {
    const detail = (event as CustomEvent<TrackedCoin[]>).detail;
    selected = detail ?? [];
    fetchPrices(); // refresco inmediato al cambiar el filtro
  }

  onMount(() => {
    // performance.now() = ms desde que arrancó la navegación de la página.
    // Como onMount solo corre al hidratar, esto mide el retraso real.
    hydratedAfter = performance.now() / 1000;

    window.addEventListener("crypto-changed", onCryptoChanged);

    // Handshake: esta isla carga con client:visible (tarde). Pedimos a Vue
    // el estado actual por si nos perdimos su primer 'crypto-changed'.
    window.dispatchEvent(new CustomEvent("crypto-request"));

    fetchPrices();
    timer = setInterval(fetchPrices, 5000); // polling cada 5 segundos

    // Lo que retorna onMount es la limpieza, y SOLO corre en el cliente.
    // (Ojo: onDestroy en Svelte 5 también corre en el servidor durante SSR,
    // por eso evitamos tocar `window` ahí.)
    return () => {
      window.removeEventListener("crypto-changed", onCryptoChanged);
      clearInterval(timer);
    };
  });

  function fmt(n: number) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: n < 1 ? 4 : 2,
    }).format(n);
  }
</script>

<div class="rounded-2xl border border-purple-500/30 bg-purple-950/20 p-6">
  <div class="mb-3 flex flex-wrap items-center gap-3">
    <p class="text-sm font-bold uppercase tracking-[0.2em] text-purple-300">
      Isla Svelte · client:visible
    </p>
    <span class="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-200">
      🌐 Fuente: Binance API (polling en el cliente)
    </span>
    {#if hydratedAfter !== null}
      <span class="rounded-full bg-purple-500/15 px-3 py-1 text-xs font-medium text-purple-200">
        ⚡ Hidratada {hydratedAfter.toFixed(1)}s después de cargar la página
      </span>
    {/if}
  </div>
  <div class="flex items-center justify-between">
    <h3 class="text-xl font-bold text-white">Precios en tiempo real</h3>
    <span class="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs text-purple-200">
      {status}
    </span>
  </div>

  {#if lastUpdated}
    <p class="mt-2 text-xs text-slate-400">
      Última actualización: <span class="font-semibold text-slate-200">{lastUpdated}</span>
      · refresco #{refreshCount}
    </p>
  {/if}

  <div class="mt-5 space-y-3">
    {#each selected as coin (coin.id)}
      {@const p = prices[coin.id]}
      <div class="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
        <div>
          <p class="font-bold text-white">{coin.symbol}</p>
          <p class="text-xs text-slate-400">{coin.name}</p>
        </div>
        <div class="text-right">
          <p class="font-black text-white">{p ? fmt(p.price) : "—"}</p>
          {#if p}
            <!-- Barra CSS pura: ancho proporcional a |variación| -->
            <p class="text-sm font-semibold {p.change >= 0 ? 'text-emerald-300' : 'text-red-300'}">
              {p.change >= 0 ? "+" : ""}{p.change.toFixed(2)}%
            </p>
            <div class="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-slate-800">
              <div
                class="h-full {p.change >= 0 ? 'bg-emerald-400' : 'bg-red-400'}"
                style="width: {Math.min(Math.abs(p.change) * 8, 100)}%"
              ></div>
            </div>
          {/if}
        </div>
      </div>
    {:else}
      <p class="text-slate-400">Selecciona monedas en la isla Vue para verlas aquí.</p>
    {/each}
  </div>
</div>
