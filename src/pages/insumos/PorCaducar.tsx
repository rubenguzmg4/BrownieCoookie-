import { useMemo } from 'react'
import { CalendarClock } from 'lucide-react'
import { useConfig } from '@/api/config'
import { useInsumos, useLotesCompra } from '@/api/insumos'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { useFormat } from '@/hooks/useFormat'
import { alertasCaducidad, textoCaducidad, type AlertaCaducidad } from '@/lib/caducidad'

export function useAlertasCaducidad(): AlertaCaducidad[] {
  const { config } = useConfig()
  const { data: insumos = [] } = useInsumos()
  const { data: lotes = [] } = useLotesCompra()
  return useMemo(() => alertasCaducidad(insumos, lotes, config.dias_aviso_caducidad), [insumos, lotes, config.dias_aviso_caducidad])
}

/** Lista de lo que está por caducar o ya caducó (estimado), con acceso rápido a registrar merma. */
export function PorCaducar({
  alertas,
  onMerma,
  limite,
  className,
}: {
  alertas: AlertaCaducidad[]
  onMerma?: (insumoId: string) => void
  limite?: number
  className?: string
}) {
  const f = useFormat()
  const { config } = useConfig()
  if (alertas.length === 0) return null
  const visibles = limite ? alertas.slice(0, limite) : alertas
  return (
    <Card className={className}>
      <CardHeader
        title="Por caducar"
        description={`Compras que siguen en tu stock y vencen en ${config.dias_aviso_caducidad} días o menos`}
        icon={<CalendarClock className="size-5" />}
      />
      <ul className="divide-y divide-stone-100 border-t border-stone-100">
        {visibles.map((a) => (
          <li key={a.lote.id} className="flex items-center gap-3 px-5 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-stone-800">{a.insumo.nombre}</p>
              <p className="truncate text-xs text-stone-500">
                ≈ {f.cantidad(a.cantidad, a.insumo.unidad)} de la compra del {f.fechaCorta(a.lote.fecha)}
              </p>
            </div>
            <Badge tono={a.dias < 0 ? 'danger' : a.dias <= 2 ? 'warning' : 'info'}>{textoCaducidad(a.dias)}</Badge>
            {onMerma && (
              <Button variant="ghost" size="sm" onClick={() => onMerma(a.insumo.id)}>
                Merma
              </Button>
            )}
          </li>
        ))}
      </ul>
      {limite && alertas.length > limite && (
        <p className="border-t border-stone-100 px-5 py-2 text-xs text-stone-500">y {alertas.length - limite} más…</p>
      )}
    </Card>
  )
}
