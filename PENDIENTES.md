# BrownieCookie · Pendientes para la próxima sesión

> **Cómo usar este archivo:** abre una sesión nueva de Claude Code en `D:\Code\BrownieCookie-Champf4` y escribe:
> *"Lee PENDIENTES.md y CLAUDE.md y continuemos con el siguiente punto pendiente."*
> CLAUDE.md tiene todo el contexto técnico (stack, modelo de datos, convenciones). Este archivo dice **qué falta**.
> Al terminar cada punto, márcalo con `[x]`. Cuando todo esté hecho, este archivo se puede borrar.

## Dónde estamos (6 dic 2026)

- La app está **completa** (Fases 1–4); solo falta "Exportar a Excel/PDF", que se dejó para después.
- **Supabase listo**: proyecto `browniecookie` (región elegida por el usuario), migraciones **0001–0005**
  ejecutadas, Storage con bucket `fotos`, usuario creado, registros nuevos desactivados.
- `.env.local` ya tiene `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (publishable key). No se sube a Git.
- La app corre en local (`npm run dev` → http://localhost:5173), inicia sesión y guarda la Configuración.
- **Git NO está instalado** todavía. El usuario tiene cuenta de **GitHub** y de **Vercel**.
- Regla: **el usuario maneja Git** (init, commit, push, ramas). Claude solo edita archivos y explica.

## Orden recomendado

Las notificaciones push **necesitan la app publicada en HTTPS** (Vercel): en `npm run dev` el service worker no
se registra y el iPhone solo recibe push con la app instalada en la pantalla de inicio. Por eso van al final.

### 1. Probar con datos reales (se puede hacer ya, en local)

- [ ] Configuración: moneda, tarifa por hora, indirectos, % de ganancia → Guardar.
- [ ] Crear 3–5 **insumos** (con presentación y precio) y registrar una **compra** con fecha de caducidad.
- [ ] Crear una **receta** con esos insumos; revisar costeo y precio sugerido; subir una **foto**.
- [ ] Registrar una **producción** → el stock baja; probar "deshacer".
- [ ] Crear un **cliente** y un **pedido** con anticipo → marcar listo/entregado (descontar insumos) → abono.
- [ ] Crear un **combo** y agregarlo a un pedido.
- [ ] Registrar un **gasto** y revisar **Finanzas** (resumen, gráfica, CSV).
- [ ] Anotar cualquier error (captura del aviso rojo) para corregirlo.

### 2. Instalar Git (Windows 11)

```powershell
winget install --id Git.Git -e --source winget
```

Cerrar y volver a abrir la terminal, luego:

```powershell
git --version
git config --global user.name "Tu Nombre"
git config --global user.email "tu-correo@ejemplo.com"
git config --global init.defaultBranch main
```

### 3. Subir a GitHub

- [ ] En github.com: **New repository** → `browniecookie` → **Private** → sin README/.gitignore/licencia.
- [ ] En la carpeta del proyecto:

```powershell
git init
git add .
git status
```

- [ ] Revisar en `git status` que **NO** aparezcan `.env.local` ni `node_modules` (el `.gitignore` ya los excluye).

```powershell
git commit -m "BrownieCookie: fases 1 a 4"
git remote add origin https://github.com/TU-USUARIO/browniecookie.git
git push -u origin main
```

(En el primer push se abre el navegador para autorizar GitHub: Git Credential Manager.)

### 4. Publicar en Vercel

- [ ] Vercel → **Add New → Project** → importar `browniecookie` (detecta Vite solo; no cambiar el build).
- [ ] **Environment Variables**: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (mismos valores que `.env.local`).
- [ ] **Deploy** → anotar la URL (ej. `browniecookie.vercel.app`).
- [ ] Supabase → **Authentication → URL Configuration → Site URL** = esa URL.
- [ ] Abrir la URL en iPhone/iPad (Safari) → Compartir → **Agregar a pantalla de inicio**. En Mac: Archivo → Agregar al Dock.

### 5. Notificaciones push (README §6, paso a paso)

- [ ] Generar claves VAPID: `npx web-push generate-vapid-keys` (guardar Public y Private Key).
- [ ] Vercel → `VITE_VAPID_PUBLIC_KEY` = Public Key → **Redeploy**. (Opcional: también en `.env.local`.)
- [ ] Supabase → **Edge Functions → Secrets**: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
      `VAPID_SUBJECT` (`mailto:tu-correo`), `CRON_SECRET` (texto largo al azar:
      `node -e "console.log(crypto.randomUUID() + crypto.randomUUID())"`).
- [ ] Desplegar la función `enviar-avisos` **sin verificación de JWT**: más fácil desde el Dashboard
      (Edge Functions → Deploy a new function → Via editor → nombre `enviar-avisos` → pegar
      `supabase/functions/enviar-avisos/index.ts` → desactivar *Verify JWT*). Alternativa por CLI en README §6
      (si pide Docker, agregar `--use-api`).
- [ ] Ejecutar `supabase/cron_avisos.sql` en SQL Editor reemplazando `<<URL_DEL_PROYECTO>>` y `<<CRON_SECRET>>`.
- [ ] En cada dispositivo (app instalada): Configuración → Notificaciones → **Activar** → **Enviar prueba**.
- [ ] **Verificar con Claude**: la función usa `SUPABASE_SERVICE_ROLE_KEY` (variable automática de Supabase).
      El proyecto usa las llaves nuevas (publishable/secret); si la prueba falla con error de autorización,
      revisar si hay que leer la secret key nueva en su lugar. Ver logs en Edge Functions → `enviar-avisos` → Logs.

### 6. Después (cuando el usuario quiera)

- [ ] Exportar a Excel / PDF.
- [ ] Vercel Hobby es para uso no comercial; si el negocio crece, evaluar el plan Pro.
