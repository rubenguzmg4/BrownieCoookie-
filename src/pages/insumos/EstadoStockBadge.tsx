import { Badge } from '@/components/ui/badge'
import { estadoStock, nivelStock } from '@/lib/stock'
import { cn } from '@/lib/utils'
import type { Insumo } from '@/types/db'

export function EstadoStockBadge({ insumo }: { insumo: Insumo }) {
  const estado = estadoStock(insumo)
  if (estado === 'agotado') return <Badge tono="danger">Agotado</Badge>
  if (estado === 'bajo') return <Badge tono="warning">Bajo</Badge>
  return null
}

export function BarraStock({ insumo, className }: { insumo: Insumo; className?: string }) {
  const estado = estadoStock(insumo)
  const nivel = nivelStock(insumo)
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-stone-100', className)}>
      <div
        className={cn(
          'h-full rounded-full transition-all',
          estado === 'agotado' && 'bg-red-500',
          estado === 'bajo' && 'bg-amber-500',
          estado === 'ok' && 'bg-emerald-500',
        )}
        style={{ width: `${Math.max(nivel * 100, estado === 'agotado' ? 0 : 4)}%` }}
      />
    </div>
  )
}
