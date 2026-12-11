# BrownieCookie · Gestión de repostería

App web (instalable en iPhone, iPad y Mac) para controlar insumos y stock, recetas con costeo automático,
producción, pedidos, clientes y finanzas.

**Stack:** React + Vite + TypeScript · Tailwind CSS · Supabase (Postgres + Auth) · Vercel.

## 1. Requisitos

- [Node.js LTS](https://nodejs.org) (incluye `npm`).
- Cuenta en [Supabase](https://supabase.com) y en [Vercel](https://vercel.com).

## 2. Configurar Supabase (una sola vez)

1. Crea un proyecto nuevo en Supabase (elige la región más cercana).
2. Ve a **SQL Editor → New query**, pega el contenido de `supabase/migrations/0001_fase1.sql` y pulsa **Run**.
   Repite con `0002_fase2.sql`, `0003_fase3.sql`, `0004_fase4.sql` y `0005_permisos.sql` (siempre en orden
   numérico; cada archivo nuevo se ejecuta una vez). La 0004 también crea el bucket privado `fotos` de Storage
   para las fotos de recetas; la 0005 da permisos sobre las tablas al usuario con sesión (proyectos nuevos de
   Supabase ya no los dan solos).
3. Ve a **Authentication → Users → Add user → Create new user**: tu correo y contraseña, con
   **Auto Confirm User** activado.
4. Ve a **Authentication → Sign In / Providers** y **desactiva "Allow new users to sign up"**
   (así nadie más puede registrarse).
5. Copia los datos de conexión en **Project Settings → API** (o el botón **Connect**):
   - Project URL
   - `anon` public key (o la *publishable key* `sb_publishable_…`). **Nunca** uses la `service_role`.

## 3. Correr en tu computadora

```powershell
copy .env.example .env.local   # luego edita .env.local con tu URL y clave
npm install
npm run dev
```

Abre http://localhost:5173 e ingresa con el usuario que creaste.

## 4. Publicar en Vercel

1. Sube el proyecto a GitHub.
2. En Vercel: **Add New → Project → Import** tu repositorio (detecta Vite automáticamente).
3. En **Environment Variables** agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. **Deploy**. Cada `push` a la rama principal vuelve a publicar.
5. En Supabase → **Authentication → URL Configuration**, pon tu dominio de Vercel como **Site URL**.

## 5. Instalar como app

- **iPhone / iPad (Safari):** abre tu URL → botón Compartir → **Agregar a inicio**.
- **Mac (Safari):** menú **Archivo → Agregar al Dock**.

## 6. Notificaciones push (opcional)

Llegan aunque la app esté cerrada: recordatorio 2–3 h antes de cada entrega y un resumen diario (entregas, atrasados,
por cobrar, stock bajo, por caducar, cumpleaños). En iPhone/iPad requieren iOS 16.4+ y la app **instalada en inicio**.

1. **Claves VAPID** (en tu computadora, una sola vez):
   ```powershell
   npx web-push generate-vapid-keys
   ```
   Guarda la *Public Key* y la *Private Key*. La privada **nunca** va en Vercel ni en el código.
2. **Vercel → Environment Variables:** agrega `VITE_VAPID_PUBLIC_KEY` = la *Public Key* y vuelve a desplegar.
3. **Supabase → Edge Functions → Secrets**, agrega:
   - `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` (las del paso 1)
   - `VAPID_SUBJECT` = `mailto:tu-correo@ejemplo.com`
   - `CRON_SECRET` = un texto largo al azar (por ejemplo el resultado de
     `node -e "console.log(crypto.randomUUID() + crypto.randomUUID())"`).
4. **Desplegar la función** `supabase/functions/enviar-avisos` **sin verificación de JWT** (ella misma valida):
   ```powershell
   npx supabase login
   npx supabase functions deploy enviar-avisos --no-verify-jwt --project-ref TU-PROJECT-REF
   ```
   (O en el Dashboard: Edge Functions → *Deploy a new function → Via editor*, nombre `enviar-avisos`, pega el
   contenido de `index.ts` y desactiva *Verify JWT* en los ajustes de la función.)
5. **Programarla cada hora:** abre `supabase/cron_avisos.sql`, reemplaza `<<URL_DEL_PROYECTO>>` y `<<CRON_SECRET>>`
   y ejecútalo en SQL Editor.
6. En cada dispositivo: abre la app (instalada) → **Configuración → Notificaciones → Activar** → **Enviar prueba**.
   Ahí mismo eliges la hora del resumen y qué avisos quieres.

## Módulos

| Módulo | Estado |
| --- | --- |
| Login y barra lateral | ✅ Fase 1 |
| Insumos, stock, alertas, lista de compras | ✅ Fase 1 |
| Recetas con costeo, escalado, precio sugerido/manual y producción | ✅ Fase 1 |
| Configuración (moneda, tarifa por hora, indirectos, % de ganancia) | ✅ Fase 1 |
| Pedidos (agenda, calendario, anticipos, pagos parciales, propinas, WhatsApp) | ✅ Fase 2 |
| Clientes (historial, saldo, favoritos, cumpleaños) | ✅ Fase 2 |
| Finanzas (caja, ganancia, gráficas, gastos, meta mensual, punto de equilibrio, exportar CSV) | ✅ Fase 3 |
| Calculadora de precios (por costo, por mercado, por ganancia) | ✅ Fase 3 |
| Fotos de recetas (Supabase Storage) | ✅ Fase 4 |
| Caducidad de insumos por compra con alertas | ✅ Fase 4 |
| Combos y cajas (costo, precio, ahorro; se agregan a pedidos y descuentan empaque) | ✅ Fase 4 |
| Notificaciones push (recordatorios y resumen diario) | ✅ Fase 4 |
| Exportar a Excel / PDF | 🔜 Pendiente |
