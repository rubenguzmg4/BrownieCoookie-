import { Copy, Share2, ShoppingCart } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { sugerenciaCompra } from '@/lib/stock'
import type { Insumo } from '@/types/db'

/** Lista de compras con los insumos en o bajo el mínimo; se puede copiar o compartir (WhatsApp, Notas…). */
export function ListaComprasModal({ insumos, onClose }: { insumos: Insumo[]; onClose: () => void }) {
  const f = useFormat()
  const filas = insumos.map((i) => {
    const sugerido = sugerenciaCompra(i)
    return { insumo: i, sugerido, costo: sugerido * i.costo_unitario }
  })
  const total = filas.reduce((s, r) => s + r.costo, 0)

  const texto = [
    `Lista de compras (${new Date().toLocaleDateString(f.locale)})`,
    ...filas.map(
      (r) =>
        `• ${r.insumo.nombre}: ${f.cantidad(r.sugerido, r.insumo.unidad)}` +
        (r.insumo.proveedor ? ` — ${r.insumo.proveedor}` : '') +
        (r.costo > 0 ? ` (~${f.money(r.costo)})` : ''),
    ),
    total > 0 ? `Total estimado: ${f.money(total)}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      toast.success('Lista copiada')
    } catch {
      toast.error('No se pudo copiar')
    }
  }

  const compartir = async () => {
    try {
      await navigator.share({ title: 'Lista de compras', text: texto })
    } catch {
      /* el usuario canceló */
    }
  }

  const puedeCompartir = typeof navigator !== 'undefined' && 'share' in navigator

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Lista de compras"
      description="Insumos en o por debajo del mínimo. Sugerido = lo necesario para tener el doble del mínimo."
      footer={
        filas.length > 0 && (
          <>
            <Button variant="outline" onClick={copiar}>
              <Copy /> Copiar
            </Button>
            {puedeCompartir && (
              <Button onClick={compartir}>
                <Share2 /> Compartir
              </Button>
            )}
          </>
        )
      }
    >
      {filas.length === 0 ? (
        <EmptyState icon={<ShoppingCart />} title="Todo en orden" description="Ningún insumo está por debajo de su mínimo." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-stone-200">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs text-stone-500">
              <tr>
                <th className="px-3 py-2 font-medium">Insumo</th>
                <th className="px-3 py-2 font-medium">Tienes</th>
                <th className="px-3 py-2 font-medium">Comprar</th>
                <th className="px-3 py-2 text-right font-medium">Estimado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filas.map((r) => (
                <tr key={r.insumo.id}>
                  <td className="px-3 py-2">
                    <p className="font-medium text-stone-900">{r.insumo.nombre}</p>
                    {r.insumo.proveedor && <p className="text-xs text-stone-500">{r.insumo.proveedor}</p>}
                  </td>
                  <td className="px-3 py-2 text-stone-600 tabular-nums">{f.cantidad(r.insumo.stock_actual, r.insumo.unidad)}</td>
                  <td className="px-3 py-2 font-medium text-stone-900 tabular-nums">{f.cantidad(r.sugerido, r.insumo.unidad)}</td>
                  <td className="px-3 py-2 text-right text-stone-600 tabular-nums">{f.money(r.costo)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-brand-50">
              <tr>
                <td colSpan={3} className="px-3 py-2 font-medium text-stone-700">
                  Total estimado
                </td>
                <td className="px-3 py-2 text-right font-semibold text-stone-900 tabular-nums">{f.money(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Modal>
  )
}
