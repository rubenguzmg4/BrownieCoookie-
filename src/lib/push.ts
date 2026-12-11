import { supabase } from '@/lib/supabase'

export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim() ?? ''

export type EstadoPush =
  | 'sin-configurar' // falta VITE_VAPID_PUBLIC_KEY
  | 'no-soportado' // navegador sin Push API
  | 'instalar' // iPhone/iPad: hay que agregar la app a la pantalla de inicio
  | 'bloqueado' // el usuario negó el permiso
  | 'inactivo' // se puede activar
  | 'activo' // este dispositivo está suscrito

export function esIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function esStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function pushSoportado() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** Registra el service worker (solo push). Se llama una vez al arrancar la app. */
export function registrarServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return
  navigator.serviceWorker.register('/sw.js').catch(() => {
    /* sin SW no hay push; la app funciona igual */
  })
}

async function registro() {
  return (await navigator.serviceWorker.getRegistration('/')) ?? (await navigator.serviceWorker.register('/sw.js'))
}

export async function estadoPush(): Promise<EstadoPush> {
  if (!VAPID_PUBLIC_KEY) return 'sin-configurar'
  if (esIOS() && !esStandalone()) return 'instalar'
  if (!pushSoportado()) return 'no-soportado'
  if (Notification.permission === 'denied') return 'bloqueado'
  const reg = await navigator.serviceWorker.getRegistration('/')
  const sub = await reg?.pushManager.getSubscription()
  return sub ? 'activo' : 'inactivo'
}

function base64UrlABytes(base64: string) {
  const relleno = '='.repeat((4 - (base64.length % 4)) % 4)
  const b64 = (base64 + relleno).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

function nombreDispositivo() {
  const ua = navigator.userAgent
  if (/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad'
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/Mac/.test(ua)) return 'Mac'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  return 'Navegador'
}

/** Pide permiso (debe llamarse desde un toque/clic) y guarda la suscripción en Supabase. */
export async function activarPush() {
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') throw new Error('No diste permiso para notificaciones.')
  const reg = await registro()
  await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlABytes(VAPID_PUBLIC_KEY) }))
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const { error } = await supabase
    .from('push_suscripciones')
    .upsert(
      { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, dispositivo: nombreDispositivo() },
      { onConflict: 'endpoint' },
    )
  if (error) throw error
}

export async function desactivarPush() {
  const reg = await navigator.serviceWorker.getRegistration('/')
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.from('push_suscripciones').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

/** Pide a la Edge Function un aviso de prueba a todos tus dispositivos. */
export async function enviarPrueba() {
  const { data, error } = await supabase.functions.invoke('enviar-avisos', { body: { modo: 'prueba' } })
  if (error) throw error
  return data as { enviados: number }
}
