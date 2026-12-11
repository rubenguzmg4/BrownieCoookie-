import { ArrowRight, Bike, Clock, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useConfig } from '@/api/config'
import { useCambiarEstadoPedido } from '@/api/pedidos'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/hooks/useFormat'
import { ESTADOS_PAGO, ESTADOS_PEDIDO, estaAtrasado, hora, resumenItems, totalesPedido, whatsappUrl } from '@/lib/pedidos'
import { cn } from '@/lib/utils'
import type { Pedido } from '@/types/db'

export function EstadoPedidoBadge({ pedido }: { pedido: Pedido }) {
  const e = ESTADOS_PEDIDO[pedido.estado]
  return <Badge tono={e.tono}>{e.label}</Badge>
}

export function EstadoPagoBadge({ pedido }: { pedido: Pedido }) {
  const t = totalesPedido(pedido)
  if (pedido.estado === 'cancelado') return null
  if (t.porCobrar) return <Badge tono="danger">Entregado por cobrar</Badge>
  const e = ESTADOS_PAGO[t.estadoPago]
  return <Badge tono={e.tono}>{e.label}</Badge>
}

export function PedidoCard({
  pedido: p,
  onAbrir,
  mostrarFecha = false,
  compacto = false,
}: {
  pedido: Pedido
  onAbrir: () => void
  mostrarFecha?: boolean
  compacto?: boolean
}) {
  const f = useFormat()
  const { config } = useConfig()
  const cambiar = useCambiarEstadoPedido()
  const t = totalesPedido(p)
  const e = ESTADOS_PEDIDO[p.estado]
  const atrasado = estaAtrasado(p)
  const wa = whatsappUrl(p.cliente?.telefono, config.prefijo_telefono)

  return (
    <div
      onClick={onAbrir}
      className={cn(
        'group flex cursor-pointer gap-3 rounded-xl border bg-white p-3 transition hover:border-brand-300 hover:shadow-sm',
        atrasado ? 'border-red-200 bg-red-50/40' : 'border-stone-200',
        p.estado === 'cancelado' && 'opacity-60',
      )}
    >
      <div className={cn('w-1 shrink-0 rounded-full', e.dot)} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className={cn('flex items-center gap-1 text-sm font-semibold tabular-nums', atrasado ? 'text-red-700' : 'text-stone-900')}>
                <Clock className="size-3.5" />
                {mostrarFecha ? `${f.fechaCorta(p.fecha_entrega)} · ` : ''}
                {hora(p.fecha_entrega, f.locale)}
              </span>
              <span className="truncate font-medium text-stone-800">{p.cliente?.nombre ?? 'Sin cliente'}</span>
              <span className="text-xs text-stone-400">#{p.numero}</span>
              {p.modalidad === 'envio' && <Bike className="size-3.5 text-stone-400" aria-label="Envío a domicilio" />}
            </div>
            {!compacto && <p className="mt-0.5 line-clamp-2 text-sm text-stone-600">{resumenItems(p) || 'Sin productos'}</p>}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-semibold text-stone-900 tabular-nums">{f.money(t.total)}</p>
            {t.saldo > 0 && t.pagado > 0 && <p className="text-xs text-red-600 tabular-nums">debe {f.money(t.saldo)}</p>}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {atrasado && <Badge tono="danger">Atrasado</Badge>}
            <EstadoPedidoBadge pedido={p} />
            <EstadoPagoBadge pedido={p} />
          </div>
          <div className="ml-auto flex gap-1" onClick={(ev) => ev.stopPropagation()}>
          {wa && !compacto && (
            <a
              href={wa}
              target="_blank"
              rel="noreferrer"
              className="grid size-8 place-items-center rounded-lg text-emerald-600 hover:bg-emerald-50"
              title="WhatsApp"
              aria-label="Abrir WhatsApp"
            >
              <MessageCircle className="size-4" />
            </a>
          )}
          {e.siguiente && (
            <Button
              size="sm"
              variant="secondary"
              disabled={cambiar.isPending}
              onClick={() =>
                cambiar.mutate(
                  { id: p.id, estado: e.siguiente! },
                  {
                    onSuccess: () => {
                      if (e.siguiente === 'entregado' && t.saldo > 0)
                        toast.warning(`Entregado. Queda por cobrar ${f.money(t.saldo)}`)
                      else toast.success(`Pedido #${p.numero}: ${ESTADOS_PEDIDO[e.siguiente!].label}`)
                    },
                  },
                )
              }
            >
              {e.accion} <ArrowRight />
            </Button>
          )}
          </div>
        </div>
      </div>
    </div>
  )
}
