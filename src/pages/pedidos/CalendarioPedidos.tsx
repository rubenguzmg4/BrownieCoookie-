import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useFormat } from '@/hooks/useFormat'
import { claveDia, ESTADOS_PEDIDO, etiquetaDia, hora } from '@/lib/pedidos'
import { cn } from '@/lib/utils'
import type { Pedido } from '@/types/db'
import { PedidoCard } from './PedidoCard'

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

/** 17:00 — formato corto para que quepa en la celda. */
function horaCorta(iso: string) {
  const d = new Date(iso)
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Calendario mensual: en cada día se ven los pedidos; al tocar un día se listan abajo. */
export function CalendarioPedidos({
  pedidos,
  onAbrir,
  onNuevo,
}: {
  pedidos: Pedido[]
  onAbrir: (id: string) => void
  onNuevo: (fecha: string) => void
}) {
  const f = useFormat()
  const hoy = claveDia(new Date())
  const [mes, setMes] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [diaSel, setDiaSel] = useState(hoy)

  const porDia = useMemo(() => {
    const m = new Map<string, Pedido[]>()
    for (const p of pedidos) {
      if (p.estado === 'cancelado') continue
      const k = claveDia(p.fecha_entrega)
      m.set(k, [...(m.get(k) ?? []), p])
    }
    return m
  }, [pedidos])

  const celdas = useMemo(() => {
    const primero = new Date(mes)
    const offset = (primero.getDay() + 6) % 7 // lunes = 0
    const inicio = new Date(primero)
    inicio.setDate(1 - offset)
    const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0)
    const total = Math.ceil((offset + ultimo.getDate()) / 7) * 7
    return Array.from({ length: total }, (_, i) => {
      const d = new Date(inicio)
      d.setDate(inicio.getDate() + i)
      return d
    })
  }, [mes])

  const titulo = new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(mes)
  const delDia = porDia.get(diaSel) ?? []

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
          <p className="font-semibold text-stone-900 first-letter:uppercase">{titulo}</p>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label="Mes anterior" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}>
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const d = new Date()
                setMes(new Date(d.getFullYear(), d.getMonth(), 1))
                setDiaSel(hoy)
              }}
            >
              Hoy
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Mes siguiente" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}>
              <ChevronRight />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-7 border-b border-stone-100 bg-stone-50/70 text-center text-xs font-medium text-stone-500">
          {DIAS.map((d) => (
            <div key={d} className="py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {celdas.map((d) => {
            const k = claveDia(d)
            const lista = (porDia.get(k) ?? []).sort((a, b) => a.fecha_entrega.localeCompare(b.fecha_entrega))
            const fueraMes = d.getMonth() !== mes.getMonth()
            return (
              <button
                key={k}
                onClick={() => setDiaSel(k)}
                className={cn(
                  'flex min-h-16 cursor-pointer flex-col gap-1 border-r border-b border-stone-100 p-1.5 text-left transition-colors sm:min-h-24',
                  fueraMes && 'bg-stone-50/60 text-stone-400',
                  k === diaSel ? 'bg-brand-50 ring-2 ring-brand-400 ring-inset' : 'hover:bg-brand-50/50',
                )}
              >
                <span
                  className={cn(
                    'grid size-6 place-items-center rounded-full text-xs font-medium',
                    k === hoy ? 'bg-brand-700 text-white' : fueraMes ? 'text-stone-400' : 'text-stone-700',
                  )}
                >
                  {d.getDate()}
                </span>
                {/* Móvil: puntos · Escritorio: chips con hora y cliente */}
                <span className="flex flex-wrap gap-0.5 sm:hidden">
                  {lista.slice(0, 4).map((p) => (
                    <span key={p.id} className={cn('size-1.5 rounded-full', ESTADOS_PEDIDO[p.estado].dot)} />
                  ))}
                </span>
                <span className="hidden w-full flex-col gap-0.5 sm:flex">
                  {lista.slice(0, 3).map((p) => (
                    <span
                      key={p.id}
                      title={`${hora(p.fecha_entrega, f.locale)} · ${p.cliente?.nombre ?? ''}`}
                      className="flex items-center gap-1 truncate rounded bg-white px-1 py-0.5 text-[11px] text-stone-700 shadow-sm"
                    >
                      <span className={cn('size-1.5 shrink-0 rounded-full', ESTADOS_PEDIDO[p.estado].dot)} />
                      <span className="truncate">
                        <span className="tabular-nums text-stone-500">{horaCorta(p.fecha_entrega)}</span> {p.cliente?.nombre.split(' ')[0]}
                      </span>
                    </span>
                  ))}
                  {lista.length > 3 && <span className="px-1 text-[11px] text-stone-500">+{lista.length - 3} más</span>}
                </span>
              </button>
            )
          })}
        </div>
      </Card>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold text-stone-900">
            {etiquetaDia(diaSel, f.locale)} <span className="font-normal text-stone-500">· {delDia.length} pedidos</span>
          </h3>
          <Button size="sm" variant="secondary" onClick={() => onNuevo(diaSel)}>
            <Plus /> Pedido este día
          </Button>
        </div>
        {delDia.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-200 px-4 py-6 text-center text-sm text-stone-500">Sin pedidos para este día.</p>
        ) : (
          <div className="space-y-2">
            {delDia.map((p) => (
              <PedidoCard key={p.id} pedido={p} onAbrir={() => onAbrir(p.id)} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
