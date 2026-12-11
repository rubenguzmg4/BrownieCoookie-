import { useEffect, useState } from 'react'
import { Bell, BellOff, Send } from 'lucide-react'
import { toast } from 'sonner'
import { AVISOS_DEFAULT, useConfig, useGuardarConfig } from '@/api/config'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Checkbox, Field, Select } from '@/components/ui/form'
import { activarPush, desactivarPush, enviarPrueba, estadoPush, type EstadoPush } from '@/lib/push'
import { mensajeError } from '@/lib/utils'
import type { PreferenciasAvisos } from '@/types/db'

const TIPOS: { clave: keyof PreferenciasAvisos; label: string; hint: string }[] = [
  { clave: 'recordatorio', label: 'Recordatorio de entrega', hint: 'Unas 2–3 horas antes de cada pedido.' },
  { clave: 'resumen', label: 'Resumen del día', hint: 'Entregas de hoy y mañana, atrasados.' },
  { clave: 'cobrar', label: 'Por cobrar', hint: 'Dentro del resumen.' },
  { clave: 'stock', label: 'Stock bajo', hint: 'Dentro del resumen.' },
  { clave: 'caducidad', label: 'Por caducar', hint: 'Dentro del resumen.' },
  { clave: 'cumpleanos', label: 'Cumpleaños de clientes', hint: 'Hoy y próximos 3 días.' },
]

const MENSAJES: Record<EstadoPush, { texto: string; tono: 'neutral' | 'warning' | 'success' | 'danger' }> = {
  'sin-configurar': { texto: 'Falta configurar (VITE_VAPID_PUBLIC_KEY)', tono: 'neutral' },
  'no-soportado': { texto: 'Este navegador no las soporta', tono: 'neutral' },
  instalar: { texto: 'Primero instala la app', tono: 'warning' },
  bloqueado: { texto: 'Permiso bloqueado', tono: 'danger' },
  inactivo: { texto: 'Desactivadas en este dispositivo', tono: 'neutral' },
  activo: { texto: 'Activas en este dispositivo', tono: 'success' },
}

export function NotificacionesCard() {
  const { config } = useConfig()
  const guardar = useGuardarConfig()
  const [estado, setEstado] = useState<EstadoPush | null>(null)
  const [trabajando, setTrabajando] = useState(false)

  const refrescar = () => estadoPush().then(setEstado, () => setEstado('no-soportado'))
  useEffect(() => {
    refrescar()
  }, [])

  const correr = async (accion: () => Promise<unknown>, ok: string) => {
    setTrabajando(true)
    try {
      await accion()
      toast.success(ok)
    } catch (e) {
      toast.error(mensajeError(e))
    } finally {
      setTrabajando(false)
      refrescar()
    }
  }

  const guardarPref = (cambios: Partial<{ aviso_hora: number; avisos: PreferenciasAvisos }>) =>
    guardar.mutate({
      ...cambios,
      // La zona horaria del dispositivo decide a qué hora llega el resumen.
      zona_horaria: Intl.DateTimeFormat().resolvedOptions().timeZone || config.zona_horaria,
    })

  const avisos = { ...AVISOS_DEFAULT, ...config.avisos }
  const m = estado ? MENSAJES[estado] : null

  return (
    <Card>
      <CardHeader
        title="Notificaciones"
        description="Avisos en tu iPhone, iPad o Mac aunque la app esté cerrada."
        icon={<Bell className="size-5" />}
      />
      <CardBody className="space-y-4 text-sm">
        {m && <Badge tono={m.tono}>{m.texto}</Badge>}
        {estado === 'instalar' && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">
            En iPhone/iPad las notificaciones solo funcionan con la app instalada: Compartir → “Agregar a inicio”, ábrela desde el ícono y
            vuelve aquí (requiere iOS 16.4 o superior).
          </p>
        )}
        {estado === 'bloqueado' && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
            Bloqueaste las notificaciones. Actívalas en Ajustes → Notificaciones → {config.nombre_negocio} (iPhone) o en los ajustes del
            sitio en Safari (Mac).
          </p>
        )}
        {estado === 'sin-configurar' && (
          <p className="rounded-xl bg-stone-50 px-4 py-3 text-stone-600">
            Para activarlas hay que crear las claves y la función de avisos en Supabase (pasos en el README, sección “Notificaciones push”).
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {estado === 'inactivo' && (
            <Button onClick={() => correr(activarPush, 'Notificaciones activadas en este dispositivo')} disabled={trabajando}>
              <Bell /> Activar en este dispositivo
            </Button>
          )}
          {estado === 'activo' && (
            <>
              <Button variant="outline" onClick={() => correr(enviarPrueba, 'Aviso de prueba enviado')} disabled={trabajando}>
                <Send /> Enviar prueba
              </Button>
              <Button variant="ghost" onClick={() => correr(desactivarPush, 'Desactivadas en este dispositivo')} disabled={trabajando}>
                <BellOff /> Desactivar aquí
              </Button>
            </>
          )}
        </div>

        <Field label="Hora del resumen diario" htmlFor="n-hora" hint="Según la zona horaria de este dispositivo." className="sm:max-w-56">
          <Select id="n-hora" value={config.aviso_hora} onChange={(e) => guardarPref({ aviso_hora: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid gap-1">
          {TIPOS.map((t) => (
            <Checkbox
              key={t.clave}
              checked={avisos[t.clave]}
              onChange={(v) => guardarPref({ avisos: { ...avisos, [t.clave]: v } })}
              label={t.label}
              hint={t.hint}
            />
          ))}
        </div>
      </CardBody>
    </Card>
  )
}
