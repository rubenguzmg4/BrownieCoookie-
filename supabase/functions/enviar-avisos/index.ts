// Supabase Edge Function (Deno): envía notificaciones push de BrownieCookie.
//
//  · POST {"modo":"cron"}   con  Authorization: Bearer <CRON_SECRET>  → la llama pg_cron cada hora:
//      - recordatorio ~2-3 h antes de cada entrega (una sola vez por pedido)
//      - resumen diario a la hora elegida (entregas, atrasados, por cobrar, stock, caducidad, cumpleaños)
//  · POST {"modo":"prueba"} con el JWT del usuario (supabase.functions.invoke) → aviso de prueba.
//
// Secretos (Dashboard → Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
// VAPID_SUBJECT (mailto:tu-correo), CRON_SECRET. SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya existen.
// Desplegar SIN verificación de JWT (la función valida el secreto o el usuario por su cuenta):
//   npx supabase functions deploy enviar-avisos --no-verify-jwt

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (datos: unknown, status = 200) =>
  new Response(JSON.stringify(datos), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const env = (k: string) => Deno.env.get(k)?.trim() ?? ''

interface Aviso {
  title: string
  body: string
  url: string
  tag: string
}

const AVISOS_DEFAULT = { resumen: true, recordatorio: true, stock: true, caducidad: true, cobrar: true, cumpleanos: true }
const ACTIVOS = ['pendiente', 'en_preparacion', 'listo']
const LOCALES: Record<string, string> = {
  MXN: 'es-MX', USD: 'es-US', CLP: 'es-CL', COP: 'es-CO', PEN: 'es-PE', ARS: 'es-AR', GTQ: 'es-GT',
  DOP: 'es-DO', CRC: 'es-CR', UYU: 'es-UY', BOB: 'es-BO', VES: 'es-VE', EUR: 'es-ES',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Usa POST' }, 405)

  const [pub, priv, subject] = [env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'), env('VAPID_SUBJECT')]
  if (!pub || !priv || !subject) return json({ error: 'Faltan los secretos VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT' }, 500)
  webpush.setVapidDetails(subject, pub, priv)

  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
  const body = await req.json().catch(() => ({}))
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')

  try {
    if (body?.modo === 'prueba') {
      const { data, error } = await admin.auth.getUser(token)
      if (error || !data.user) return json({ error: 'No autorizado' }, 401)
      const enviados = await enviarA(admin, data.user.id, {
        title: '¡Notificaciones activadas!',
        body: 'Así te llegarán tus recordatorios de entregas y el resumen del día.',
        url: '/',
        tag: 'prueba',
      })
      return json({ enviados })
    }

    const secreto = env('CRON_SECRET')
    if (!secreto || token !== secreto) return json({ error: 'No autorizado' }, 401)
    return json(await procesarCron(admin))
  } catch (e) {
    console.error(e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})

// ---------------------------------------------------------------------------------------------

async function enviarA(admin: SupabaseClient, userId: string, aviso: Aviso) {
  const { data: subs } = await admin.from('push_suscripciones').select('id, endpoint, p256dh, auth').eq('user_id', userId)
  let enviados = 0
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(aviso), {
        TTL: 6 * 60 * 60,
        urgency: 'high',
      })
      enviados++
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) await admin.from('push_suscripciones').delete().eq('id', s.id) // suscripción caducada
      else console.error('push', status, (e as { body?: string }).body ?? e)
    }
  }
  return enviados
}

function partesLocales(fecha: Date, zona: string) {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha)
  const hora = Number(new Intl.DateTimeFormat('en-US', { timeZone: zona, hour: 'numeric', hourCycle: 'h23' }).format(fecha))
  return { ymd, hora }
}

function sumarDiasYmd(ymd: string, n: number) {
  const [y, m, d] = ymd.split('-').map(Number)
  const x = new Date(Date.UTC(y, m - 1, d + n))
  return x.toISOString().slice(0, 10)
}

function diasEntre(desdeYmd: string, hastaYmd: string) {
  const a = Date.parse(`${desdeYmd}T00:00:00Z`)
  const b = Date.parse(`${hastaYmd}T00:00:00Z`)
  return Math.round((b - a) / 86_400_000)
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v))

async function procesarCron(admin: SupabaseClient) {
  const { data: subs } = await admin.from('push_suscripciones').select('user_id')
  const usuarios = Array.from(new Set((subs ?? []).map((s) => s.user_id as string)))
  const ahora = new Date()
  const resultado = { usuarios: usuarios.length, recordatorios: 0, resumenes: 0 }

  for (const userId of usuarios) {
    const { data: cfg } = await admin.from('configuracion').select('*').eq('user_id', userId).maybeSingle()
    const zona = cfg?.zona_horaria || 'America/Mexico_City'
    const prefs = { ...AVISOS_DEFAULT, ...(cfg?.avisos ?? {}) }
    const locale = LOCALES[cfg?.moneda ?? 'MXN'] ?? 'es-MX'
    let money: Intl.NumberFormat
    try {
      money = new Intl.NumberFormat(locale, { style: 'currency', currency: cfg?.moneda ?? 'MXN', maximumFractionDigits: 0 })
    } catch {
      money = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
    }
    const horaFmt = new Intl.DateTimeFormat(locale, { timeZone: zona, hour: '2-digit', minute: '2-digit', hour12: false })

    // ---- Recordatorio de entrega (ventana: próximas 3 h) ----
    if (prefs.recordatorio) {
      const { data: proximos } = await admin
        .from('pedidos')
        .select('id, numero, fecha_entrega, modalidad, clientes(nombre), pedido_items(descripcion, cantidad)')
        .eq('user_id', userId)
        .in('estado', ACTIVOS)
        .eq('recordatorio_enviado', false)
        .gt('fecha_entrega', ahora.toISOString())
        .lte('fecha_entrega', new Date(ahora.getTime() + 3 * 3600_000).toISOString())
      for (const p of proximos ?? []) {
        const cliente = (p.clientes as { nombre?: string } | null)?.nombre ?? 'Cliente'
        const items = ((p.pedido_items as { descripcion: string; cantidad: number }[]) ?? [])
          .map((it) => `${num(it.cantidad)} ${it.descripcion}`)
          .join(', ')
        await enviarA(admin, userId, {
          title: `${p.modalidad === 'envio' ? 'Envío' : 'Entrega'} a las ${horaFmt.format(new Date(p.fecha_entrega))} · #${p.numero}`,
          body: `${cliente}: ${items || 'ver pedido'}`,
          url: `/pedidos?pedido=${p.id}`,
          tag: `recordatorio-${p.id}`,
        })
        await admin.from('pedidos').update({ recordatorio_enviado: true }).eq('id', p.id)
        resultado.recordatorios++
      }
    }

    // ---- Resumen diario ----
    const { ymd: hoy, hora } = partesLocales(ahora, zona)
    if (!prefs.resumen || hora !== (cfg?.aviso_hora ?? 8) || cfg?.ultimo_resumen === hoy) continue

    const lineas: string[] = []
    const manana = sumarDiasYmd(hoy, 1)

    const { data: activos } = await admin
      .from('pedidos')
      .select('id, fecha_entrega, clientes(nombre)')
      .eq('user_id', userId)
      .in('estado', ACTIVOS)
      .lt('fecha_entrega', new Date(ahora.getTime() + 3 * 86_400_000).toISOString())
      .order('fecha_entrega')
    const deHoy = (activos ?? []).filter((p) => partesLocales(new Date(p.fecha_entrega), zona).ymd === hoy)
    const atrasados = (activos ?? []).filter((p) => new Date(p.fecha_entrega) < ahora && partesLocales(new Date(p.fecha_entrega), zona).ymd < hoy)
    const deManana = (activos ?? []).filter((p) => partesLocales(new Date(p.fecha_entrega), zona).ymd === manana)
    if (deHoy.length) {
      const detalle = deHoy
        .slice(0, 3)
        .map((p) => `${horaFmt.format(new Date(p.fecha_entrega))} ${((p.clientes as { nombre?: string } | null)?.nombre ?? '').split(' ')[0]}`)
        .join(', ')
      lineas.push(`🧁 Hoy: ${deHoy.length} ${deHoy.length === 1 ? 'entrega' : 'entregas'} (${detalle}${deHoy.length > 3 ? '…' : ''})`)
    }
    if (atrasados.length) lineas.push(`⚠️ ${atrasados.length} ${atrasados.length === 1 ? 'pedido atrasado' : 'pedidos atrasados'}`)
    if (deManana.length) lineas.push(`📅 Mañana: ${deManana.length} ${deManana.length === 1 ? 'entrega' : 'entregas'}`)

    if (prefs.cobrar) {
      const { data: entregados } = await admin
        .from('pedidos')
        .select('descuento, costo_envio, pedido_items(cantidad, precio_unitario), pagos(monto)')
        .eq('user_id', userId)
        .eq('estado', 'entregado')
      let total = 0
      let n = 0
      for (const p of entregados ?? []) {
        const items = ((p.pedido_items as { cantidad: number; precio_unitario: number }[]) ?? []).reduce(
          (s, it) => s + num(it.cantidad) * num(it.precio_unitario),
          0,
        )
        const pagado = ((p.pagos as { monto: number }[]) ?? []).reduce((s, pg) => s + num(pg.monto), 0)
        const saldo = Math.max(items - num(p.descuento) + num(p.costo_envio), 0) - pagado
        if (saldo > 0.009) {
          total += saldo
          n++
        }
      }
      if (n) lineas.push(`💰 Por cobrar: ${money.format(total)} (${n} ${n === 1 ? 'pedido' : 'pedidos'})`)
    }

    if (prefs.stock || prefs.caducidad) {
      const { data: insumos } = await admin
        .from('insumos')
        .select('id, nombre, stock_actual, stock_minimo, activo')
        .eq('user_id', userId)
        .eq('activo', true)
      if (prefs.stock) {
        const bajos = (insumos ?? []).filter((i) => num(i.stock_minimo) > 0 && num(i.stock_actual) <= num(i.stock_minimo))
        if (bajos.length)
          lineas.push(`🛒 Reponer: ${bajos.slice(0, 3).map((i) => i.nombre).join(', ')}${bajos.length > 3 ? ` y ${bajos.length - 3} más` : ''}`)
      }
      if (prefs.caducidad) {
        // Misma estimación que la app (src/lib/caducidad.ts): FIFO sobre el stock actual.
        const { data: lotes } = await admin
          .from('movimientos_insumo')
          .select('insumo_id, cantidad, caduca, fecha')
          .eq('user_id', userId)
          .eq('tipo', 'compra')
          .order('fecha', { ascending: false })
          .limit(1000)
        const limite = num(cfg?.dias_aviso_caducidad ?? 7)
        const nombres: string[] = []
        for (const ins of insumos ?? []) {
          let restante = num(ins.stock_actual)
          if (restante <= 0) continue
          for (const l of (lotes ?? []).filter((x) => x.insumo_id === ins.id)) {
            if (restante <= 0) break
            restante -= Math.min(num(l.cantidad), restante)
            if (l.caduca && diasEntre(hoy, l.caduca) <= limite) {
              nombres.push(ins.nombre)
              break
            }
          }
        }
        if (nombres.length)
          lineas.push(`⏳ Por caducar: ${nombres.slice(0, 3).join(', ')}${nombres.length > 3 ? ` y ${nombres.length - 3} más` : ''}`)
      }
    }

    if (prefs.cumpleanos) {
      const { data: clientes } = await admin.from('clientes').select('nombre, cumpleanos').eq('user_id', userId).not('cumpleanos', 'is', null)
      const proximos = (clientes ?? [])
        .map((c) => {
          const md = String(c.cumpleanos).slice(5) // MM-DD
          for (let d = 0; d <= 3; d++) if (sumarDiasYmd(hoy, d).slice(5) === md) return { nombre: c.nombre as string, d }
          return null
        })
        .filter((x): x is { nombre: string; d: number } => x !== null)
        .sort((a, b) => a.d - b.d)
      if (proximos.length)
        lineas.push(
          `🎂 ${proximos
            .slice(0, 3)
            .map((c) => `${c.nombre.split(' ')[0]} ${c.d === 0 ? 'hoy' : c.d === 1 ? 'mañana' : `en ${c.d} días`}`)
            .join(', ')}`,
        )
    }

    await admin.from('configuracion').update({ ultimo_resumen: hoy }).eq('user_id', userId)
    if (lineas.length === 0) continue // día tranquilo: no molestar

    await enviarA(admin, userId, {
      title: `Tu día en ${cfg?.nombre_negocio ?? 'BrownieCookie'}`,
      body: lineas.join('\n'),
      url: '/',
      tag: `resumen-${hoy}`,
    })
    resultado.resumenes++
  }
  return resultado
}
