# Crypto Islands Dashboard

Panel de monitoreo de criptomonedas construido con **Astro** y la
**arquitectura de islas**: una página estática que hidrata solo los
componentes interactivos que hace falta, usando **Vue** y **Svelte** como
islas dentro del mismo sitio.

## Arquitectura

```text
┌──────────────────────────────────────────────────────────┐
│  ASTRO  (el "océano" estático: HTML, layout, estilos)      │
│  - Header / Footer estáticos (Layout.astro)                │
│  - Fetch INICIAL en el servidor (snapshot.astro)           │
│                                                            │
│   ┌────────────────────────┐   window CustomEvent          │
│   │  ISLA VUE  client:load  │ ──"crypto-changed"──┐         │
│   │  Filtros + búsqueda      │ <─"crypto-request"─┐│         │
│   │  (v-model, reactividad)  │                    ││         │
│   └────────────────────────┘                    ▼│         │
│   ┌────────────────────────┐                     ││         │
│   │ ISLA SVELTE client:visible │ <───────────────┘│         │
│   │ Precios en vivo (polling 5s)│ ────────────────┘         │
│   │ Escucha el evento de Vue     │                          │
│   └────────────────────────────┘                          │
└──────────────────────────────────────────────────────────┘
```

**Cada framework hace lo que mejor sabe:**

- **Astro** genera el HTML estático y hace el primer `fetch` a CoinGecko en el
  servidor (datos que no cambian a cada segundo).
- **Vue** (`client:load`) maneja el formulario de filtros. Su `v-model` y su
  reactividad son ideales para controles de usuario. Se hidrata de inmediato.
- **Svelte** (`client:visible`) muestra precios en tiempo real con polling cada
  5 s. Es liviano y solo carga su JS cuando entra en pantalla.

### El puente entre islas (desafío técnico)

Astro no comparte estado entre frameworks. La comunicación se resuelve con
**custom events** sobre `window`:

1. La isla Vue dispara `window.dispatchEvent(new CustomEvent('crypto-changed', { detail: monedasSeleccionadas }))`.
2. La isla Svelte escucha ese evento y actualiza qué precios consulta.
3. **Handshake:** como Svelte se hidrata más tarde, al montarse dispara
   `crypto-request`; Vue lo escucha y re-emite su selección actual. Así Svelte
   nunca se pierde el estado por haber llegado tarde.

## Estructura de archivos

```text
src/
├── data/
│   └── coins.ts              # Lista estática de monedas (id, símbolo, ids de API)
├── layouts/
│   └── Layout.astro          # Header/Footer estáticos + estilos globales
├── components/
│   ├── Welcome.astro         # Hero estático
│   ├── snapshot.astro        # Fetch INICIAL en el servidor (CoinGecko)
│   ├── island_roadmap.astro  # Monta las dos islas y les pasa props
│   ├── CryptoFilter.vue      # ISLA VUE: filtros (emite "crypto-changed")
│   └── LivePrices.svelte     # ISLA SVELTE: precios en vivo (escucha el evento)
└── pages/
    └── index.astro           # Arma la página: Welcome + Snapshot + islas
```

## Flujo de datos

1. **Build/servidor:** `snapshot.astro` consulta CoinGecko y renderiza las
   tarjetas iniciales en HTML estático.
2. **Carga en el cliente:** la isla Vue se hidrata (`client:load`) y emite la
   selección inicial.
3. **Al hacer scroll:** la isla Svelte se hidrata (`client:visible`), pide el
   estado con `crypto-request` y empieza el polling a Binance.
4. **Interacción:** el usuario marca/desmarca monedas en Vue → evento
   `crypto-changed` → Svelte actualiza precios al instante.

## Fuentes de datos

El proyecto usa **dos APIs distintas a propósito**, una por rol:

- **`snapshot.astro` → CoinGecko** (`/coins/markets`): datos ricos (market cap,
  volumen, logo) para el render inicial en el servidor.
- **`LivePrices.svelte` → Binance** (`/ticker/24hr`): feed liviano y rápido,
  pensado para hacer polling cada 5 s.

Cada componente muestra un badge con su fuente. Nota: CoinGecko agrega varios
exchanges y Binance es uno solo, así que el precio del snapshot y el precio en
vivo pueden diferir levemente — es esperado, no un error.

## Comandos

| Comando            | Acción                                       |
| :----------------- | :------------------------------------------- |
| `npm install`      | Instala dependencias                         |
| `npm run dev`      | Servidor local en `localhost:4321`           |
| `npm run build`    | Build de producción a `./dist/`              |
| `npm run preview`  | Previsualiza el build                        |

## Problemas que enfrentamos y cómo los resolvimos

### 1. Comunicación entre dos frameworks distintos (el desafío central)

**Problema:** Vue y Svelte no comparten estado. Cambiar un filtro en Vue no
afectaba a Svelte.
**Solución:** custom events sobre `window` (`crypto-changed`). Vue emite,
Svelte escucha.
**Por qué importa:** es la esencia de la arquitectura de islas — cada isla es
independiente, así que la comunicación tiene que ser explícita y desacoplada.
Los eventos del DOM funcionan porque ambas islas viven en la misma página.

### 2. La isla receptora se hidrata tarde y se pierde el evento

**Problema:** Vue (`client:load`) emite su selección apenas carga la página,
pero Svelte (`client:visible`) recién se hidrata al hacer scroll. Para entonces
el evento inicial ya pasó, y si el usuario cambió el filtro antes de bajar, esos
cambios también se perdieron.
**Solución:** un *handshake*. Al montarse, Svelte dispara `crypto-request`; Vue
lo escucha y re-emite su selección actual.
**Por qué importa:** un evento enviado **antes** de que exista el listener se
pierde para siempre. Con el layout actual Svelte SIEMPRE llega después que Vue,
así que el handshake no es opcional: garantiza que el receptor recupere el
estado sin importar cuándo se hidrate.

### 3. `state_referenced_locally` en Svelte 5

**Problema:** al inicializar `let selected = $state(coins)`, Svelte avisaba que
solo se capturaba el valor inicial de `coins` (una prop reactiva).
**Solución:** `untrack(() => coins)` para leer la prop una sola vez sin
tratarla como dependencia reactiva.
**Por qué importa:** en Svelte 5 (runes mode) casi todo es reactivo por
defecto. `untrack` es la forma explícita de decir "quiero el valor inicial y
nada más", que es justo nuestro caso (el estado real llega luego por el evento).

### 4. `window is not defined` durante el build (SSR)

**Problema:** el build fallaba porque el código de la isla tocaba `window` en el
servidor. En Svelte 5, `onDestroy` se ejecuta también durante el render del
servidor.
**Solución:** retornar la función de limpieza desde `onMount` (que solo corre en
el cliente) en vez de usar `onDestroy`.
**Por qué importa:** Astro renderiza las islas primero en el servidor; cualquier
API del navegador (`window`, `document`) debe usarse solo en código que corre en
el cliente.

### 5. `export let` en runes mode

**Problema:** usar `$state()` activa el "runes mode" de Svelte 5, que ya no
admite `export let` para las props.
**Solución:** recibir props con `let { coins } = $props()`.
**Por qué importa:** Svelte 5 cambió la API de reactividad; mezclar la sintaxis
vieja (`export let`) con la nueva (`$state`) no compila.

### 6. Hidratación vs. reactividad (entendiendo el ciclo de vida)

**Observación:** el badge de "hidratada en Xs" no cambia al actualizar los
filtros, aunque la isla sí reacciona.
**Explicación:** la hidratación ocurre **una sola vez** (cuando `client:visible`
dispara). Después la isla queda viva y los cambios son re-renders normales, no
nuevas hidrataciones. Por eso agregamos un segundo indicador ("última
actualización" + contador de refrescos) que sí cambia en cada poll o cambio de
filtro.
**Por qué importa:** distinguir *hidratar una vez* de *reaccionar muchas veces*
es la clave para entender qué hace realmente la arquitectura de islas.

## Cómo comprobar que `client:visible` funciona

1. Abre la página y **espera unos segundos sin hacer scroll**.
2. En DevTools → Network: el JS de `LivePrices` y las llamadas a `binance.com`
   **no aparecen** todavía.
3. Baja hasta la isla Svelte: en ese momento aparecen las llamadas y el badge
   muestra "⚡ Hidratada Xs después de cargar la página". Cuanto más esperaste
   antes de bajar, mayor es ese número.
