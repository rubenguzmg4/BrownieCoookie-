# BrownieCookie · Sistema de gestión de repostería

App web para gestionar un negocio personal de galletas y postres: insumos/stock, recetas con costeo,
pedidos, clientes y finanzas. **Un solo usuario** (el dueño), usada desde Mac, iPhone e iPad (ecosistema
Apple, Safari) con datos sincronizados en la nube. Todo el UI y los textos van **en español**.

## Reglas de trabajo (acordadas con el usuario)

- **Git lo maneja el usuario**: NO hacer `git init`, branch, commit, push ni PRs. Solo editar archivos.
- Consultar antes de decisiones grandes de arquitectura; proponer y luego construir por fases.
- **Solo online** (decisión del usuario): sin modo offline/sync local. Siempre cuenta con internet.
- Desplegar en **Vercel** (frontend estático). Sin VPS. Base de datos: **Supabase** (Postgres + Auth).
- Mantener este archivo **< 200 líneas** y actualizarlo al terminar cada fase.

## Stack

- React 19 + Vite 6 + TypeScript (SPA). Router: `react-router` v7 (importar desde `react-router`).
- Tailwind CSS v4 (`@tailwindcss/vite`, tema en `src/index.css` con paleta `brand-*` "cacao" y `cream`).
- Componentes UI propios en `src/components/ui` (estilo shadcn, sin Radix). Íconos `lucide-react`, toasts `sonner`.
- Datos: `@supabase/supabase-js` + `@tanstack/react-query` (refetch al enfocar = sincronía entre dispositivos).
- PWA: `public/manifest.webmanifest` + meta tags Apple + íconos PNG. `public/sw.js` es **solo para push**
  (no cachea nada; la app sigue siendo online). Se registra en `main.tsx` (no en `npm run dev`).
- Páginas (salvo Inicio/Login) cargan con `React.lazy` en `App.tsx` (bundle inicial más chico).
- No hay tipos generados de Supabase: los tipos están a mano en `src/types/db.ts` y se normalizan
  los `numeric` con `toNum()` en `src/api/*`.

## Comandos

```powershell
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build  (usar para verificar tipos)
```

Variables (`.env.local`, y en Vercel → Settings → Environment Variables):
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (anon/publishable key; nunca service_role),
`VITE_VAPID_PUBLIC_KEY` (opcional, push). Sin las de Supabase la app muestra `SinConfigurarPage`.

## Estructura

```
supabase/migrations/   SQL a ejecutar en Supabase SQL Editor (orden numérico)
supabase/functions/    enviar-avisos (Edge Function Deno, push) · supabase/cron_avisos.sql (plantilla pg_cron)
src/api/               hooks react-query por dominio (config, insumos, recetas, clientes, pedidos, finanzas,
                       combos, fotos)
src/components/ui/     button, form (Input, NumberInput, QtyInput, Select, Segmented…), card, modal, badge, feedback
src/components/layout/ AppLayout (sidebar fija en lg, drawer en móvil), RequireAuth
src/hooks/             useAuth (AuthProvider), useFormat (moneda/cantidades/fechas según config)
src/lib/               costeo, stock, unidades, format, catalogos, pedidos, finanzas, caducidad, combos,
                       imagen (compresión), push, utils, supabase (.ts)
src/pages/             DashboardPage, ConfiguracionPage (+ NotificacionesCard), LoginPage, SinConfigurarPage,
                       insumos/* (PorCaducar), recetas/* (FotoReceta), combos/*, pedidos/*, clientes/*,
                       finanzas/* (Resumen/Gastos/Precios, graficas.tsx)
```

## Modelo de datos (Fase 1 — `0001_fase1.sql`)

Todas las tablas: `user_id uuid default auth.uid()` + RLS policy "propietario" (`user_id = auth.uid()`).

- `configuracion` (PK user_id): nombre_negocio, moneda, tarifa_hora, porcentaje_indirectos,
  margen_objetivo, modo_margen ('markup' | 'margen').
- `insumos`: categoria ('ingrediente','especia','material','empaque','utensilio'), unidad base
  ('g','ml','pza'), presentacion_cantidad + presentacion_precio → `costo_unitario` (columna generada,
  costo por unidad base), stock_actual, stock_minimo, proveedor, notas, activo. Nombre único por usuario.
- `movimientos_insumo`: tipo ('compra','consumo','produccion','merma','ajuste'), `cantidad` **con signo**
  (+ entra / − sale), costo_total (compras), produccion_id. **Trigger** `aplicar_movimiento` mantiene
  `insumos.stock_actual` (insert suma, delete revierte → "deshacer").
- `recetas`: rendimiento + unidad_rendimiento, tiempo_min (mano de obra), pasos (texto, 1 por línea),
  precio_venta (manual, opcional), margen_objetivo (override opcional).
- `receta_items`: receta_id, insumo_id (FK restrict), cantidad en unidad base del insumo, orden.
- `producciones`: lote horneado (receta_nombre, lotes, unidades, costo_insumos). Borrarla en cascada
  borra sus movimientos y devuelve el stock.
- RPC `guardar_receta(p_receta jsonb, p_items jsonb)`: crea/actualiza receta + reemplaza items (atómico).
- RPC `registrar_produccion(p_receta_id, p_lotes, p_nota, p_pedido_id default null)`: producción + movimientos
  negativos (firma de 4 args desde 0002).

## Modelo de datos (Fase 2 — `0002_fase2.sql`)

- `configuracion.prefijo_telefono` (código de país para wa.me). `useConfig` tolera que falte (error 42703).
- `clientes`: nombre, telefono, notas (alergias/preferencias), cumpleanos (date).
- `pedidos`: numero (identity, folio #), cliente_id (FK **restrict**), fecha_entrega (timestamptz), estado de
  **entrega** ('pendiente','en_preparacion','listo','entregado','cancelado'), modalidad ('recoge','envio'),
  direccion, descuento, costo_envio, **propina** (aparte, NO suma al total), stock_descontado, entregado_at.
- `pedido_items`: receta_id (null = producto libre), descripcion, cantidad, precio_unitario,
  costo_unitario (snapshot del costeo al guardar, para finanzas).
- `pagos`: monto, tipo ('anticipo','abono','liquidacion'), metodo ('efectivo','transferencia','tarjeta','otro'), fecha.
- `producciones.pedido_id` para revertir lo descontado por un pedido.
- Estado de **pago** NO se guarda: se deriva en `lib/pedidos.ts → totalesPedido()` (total = items − descuento
  + envío; saldo = total − pagos; sin_pago / parcial / pagado; `porCobrar` = entregado con saldo > 0).
- RPC `guardar_pedido(p_pedido, p_items, p_anticipo)`: crea cliente si viene `cliente_nombre` sin id,
  reemplaza items, registra anticipo opcional. RPC `producir_pedido(id)` (lotes = cantidad ÷ rendimiento)
  y `revertir_produccion_pedido(id)`.
- `usePedidos()` trae TODOS los pedidos con `clientes, pedido_items, pagos` embebidos (volumen bajo);
  si pasa de ~1000 filas, paginar/filtrar por fecha en el servidor.

## Modelo de datos (Fase 3 — `0003_fase3.sql`) y métricas

- `gastos`: fecha (date), categoria ('servicios','transporte','equipo','publicidad','renta','sueldos',
  'comisiones','insumos_varios','otro'), descripcion, monto > 0, metodo, fijo (bool), nota.
- `recetas.precio_mercado` (competencia, por unidad). `configuracion.gastos_fijos_mensuales`, `meta_ganancia_mensual`.
- Compras = `movimientos_insumo` tipo 'compra' con costo_total (`useCompras`). No duplicarlas en `gastos`.
- `lib/finanzas.ts → calcularFinanzas(datos, rango)` (todo en cliente):
  - **Ventas** = total de pedidos `entregado` con `entregado_at ?? fecha_entrega` en rango. **Ganancia** = ventas −
    envíos − Σ(costo_unitario × cantidad) (el costo ya trae mano de obra + indirectos ⇒ ganancia "extra").
  - **Caja ("Dinero que te quedó")** = pagos.fecha en rango + propinas (de entregados) − compras − gastos.
  - Serie: día si ≤16 días, semana (lunes) si ≤95, si no mes. Fechas `YYYY-MM-DD` se leen en hora local (`aFecha`).
  - Meta del mes: objetivo = fijos + meta; piezas = faltante ÷ ganancia promedio por pieza del mes.
- Gráficas hechas a mano (HTML/CSS, sin Recharts), paleta validada `COLORES` en `finanzas/graficas.tsx`
  (azul #257de0 entradas, naranja #f47230 salidas); siempre leyenda + tooltip + "Ver tabla".
- URL: `/finanzas?tab=gastos|precios`. Movimientos exportan CSV con BOM (Excel/Numbers).

## Modelo de datos (Fase 4 — `0004_fase4.sql`)

- **Fotos**: `recetas.foto_path`; bucket privado `fotos` (5 MB, jpeg/png/webp), policies en `storage.objects`
  por carpeta `<user_id>/…`. Se comprime en el navegador (`lib/imagen.ts`, máx. 1600 px JPEG) y se leen con
  URLs firmadas de 1 h (`useFotoUrls`). Al reemplazar/quitar/borrar receta se borra el archivo viejo.
- **Caducidad simple**: `movimientos_insumo.caduca` (solo compras) + `configuracion.dias_aviso_caducidad`.
  `lib/caducidad.ts` estima qué compras siguen en stock (FIFO: de la más reciente hacia atrás hasta cubrir
  `stock_actual`); una merma baja el stock y la alerta se va sola. Misma lógica duplicada en la Edge Function.
- **Combos**: `combos` (precio_venta null = sugerido) + `combo_items` (receta_id **o** insumo_id, cantidad).
  RPC `guardar_combo`. `pedido_items.combo_id`; `producir_pedido` expande combos (recetas → producciones,
  empaques → movimiento `consumo` con `movimientos_insumo.pedido_id`); `revertir_produccion_pedido` borra ambos.
  Costeo en `lib/combos.ts`. URL `/pedidos?nuevo=1&combo=<id>`.
- **Push**: `push_suscripciones` (endpoint único, p256dh, auth, dispositivo), `pedidos.recordatorio_enviado`
  (se reinicia si cambia la fecha), `configuracion.zona_horaria / aviso_hora / avisos (jsonb) / ultimo_resumen`.
  Edge Function `enviar-avisos` (deploy `--no-verify-jwt`): `{"modo":"cron"}` con `Bearer CRON_SECRET` (pg_cron
  cada hora) → recordatorios (entregas en ≤3 h) + resumen diario a `aviso_hora` local; `{"modo":"prueba"}` con
  JWT del usuario. Usa service role (solo en el servidor) y `npm:web-push`; borra suscripciones 404/410.

## Convenciones

- Cantidades se guardan SIEMPRE en unidad base (g/ml/pza). El usuario puede escribir en kg, l, lb,
  taza, docena… (`UNIDADES_ENTRADA` en `lib/unidades.ts`) y se convierte con `aBase()`.
- Inputs numéricos: `NumberInput` (texto + `inputMode="decimal"`), parsear con `parseNum()` (acepta coma).
- Mutaciones: usar `mutation.mutate(data, { onSuccess })`; los errores se muestran con un toast global
  (`MutationCache` en `main.tsx`) vía `mensajeError()`.
- Modales: montarlos condicionalmente (`{x && <Modal open …/>}`) para resetear estado; en móvil son
  hoja inferior. Guardar ids en estado y leer el objeto fresco de la query.
- iOS: inputs ≥16px en móvil (evita zoom), safe areas con `env(safe-area-inset-*)`, `100dvh`.
- Costeo (`lib/costeo.ts`): insumos + mano de obra (tiempo × tarifa) + indirectos (% de insumos).
  markup: precio = costo × (1+%) · margen: precio = costo ÷ (1−%). Mostrar ambos % reales.

## Fases

- [x] **Fase 1**: login, layout con sidebar, insumos + stock + alertas + lista de compras (copiar/compartir),
  movimientos con deshacer, recetas con costeo/escalado/precio, producción que descuenta stock, configuración.
- [x] **Fase 2 — Pedidos y clientes**: pedidos con agenda (atrasados/hoy/por día), calendario mensual,
  "Por cobrar", historial; detalle con estados, pagos (anticipo/abono/liquidación), propina, WhatsApp con
  resumen, repetir pedido, descontar/revertir insumos (se ofrece al marcar listo/entregado). Clientes con
  historial, total comprado, saldo, favoritos y cumpleaños próximos. Inicio con próximas entregas y por cobrar.
  URLs: `/pedidos?pedido=<id>`, `/pedidos?nuevo=1&cliente=<id>`, `/pedidos?vista=calendario|cobrar|historial`,
  `/clientes?cliente=<id>`.
- [x] **Fase 3 — Finanzas**: periodos (mes, mes pasado, 30/90 días, año, fechas), caja, ventas, ganancia,
  ticket, por cobrar, gráfica entradas/salidas, métodos de pago, gastos por categoría, mejores clientes,
  rentabilidad por producto, movimientos + CSV, meta mensual y punto de equilibrio; gastos CRUD; tabla de
  precios con precio de mercado editable y calculadora (por costo / mercado / ganancia, redondeo, aplicar).
- [x] **Fase 4 — Extras**: fotos de recetas, caducidad simple por compra (alertas en Insumos, Inicio y badge
  del menú), combos/cajas (página propia + en pedidos + descuento de empaques), notificaciones push reales.
- [ ] **Pendiente**: exportar a Excel/PDF (el usuario lo dejó para después). pgvector solo si se agrega IA.

## Configuración inicial de Supabase (resumen; detalle en README.md)

1. Crear proyecto → SQL Editor → ejecutar `0001` … `0005` (en orden; `0005_permisos` = grants a `authenticated`,
   los proyectos nuevos no los dan por defecto). Push: README §6 (VAPID, secretos,
   deploy de la función, `cron_avisos.sql`).
2. Authentication → Users → "Add user" (email + contraseña, auto-confirm).
3. Authentication → Sign In / Providers → desactivar "Allow new users to sign up".
4. Authentication → URL Configuration → Site URL = dominio de Vercel.

## Estado / notas de sesión

- 2026-12-06: Fase 1 escrita. Node.js LTS (v26) instalado con winget en esta PC (Windows); `npm run build`
  pasa sin errores. UI revisada en navegador (login, dashboard, formularios, vista móvil) con sesión
  simulada; **falta probar contra un proyecto Supabase real** (crear insumo, receta, producción).
- npm avisa que el postinstall de esbuild no se ejecutó (install-scripts); no afecta el build.
- 2026-12-06: Fase 2 escrita; build OK. UI revisada con un mock local de PostgREST (scratchpad, no en el
  repo) + sesión simulada en localStorage (`sb-localhost-auth-token`). Falta probar escrituras en Supabase real.
- 2026-12-06: Fase 3 escrita; build OK; revisada con el mock (escritorio y móvil). Falta probar en Supabase real.
- 2026-12-06: Fase 4 escrita (sin Excel/PDF); build OK; UI revisada con el mock. **Sin probar**: subida real a
  Storage, RPCs nuevas, Edge Function/web-push en Deno y entrega real de push en iPhone.
- Vercel Hobby es para uso no comercial; si el negocio crece, evaluar plan Pro.
- 2026-12-06: proyecto Supabase real creado (`browniecookie`), 0001–0004 ejecutadas, signups desactivados,
  `.env.local` con URL + publishable key. El rol `anon` no tiene grants (proyecto nuevo) → se agregó `0005_permisos`
  (ya ejecutada; login y guardar Configuración funcionan). **Siguiente: ver `PENDIENTES.md`** (pruebas con datos
  reales, Git, GitHub, Vercel, push).
