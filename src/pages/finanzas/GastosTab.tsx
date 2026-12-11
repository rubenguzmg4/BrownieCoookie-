import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Plus, Receipt, ShoppingBasket } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import type { Formateadores } from '@/lib/format'
import { aFecha, enRango, etiquetaGasto, type Rango } from '@/lib/finanzas'
import type { Compra, Gasto } from '@/types/db'
import { GastoFormModal } from './GastoFormModal'

export function GastosTab({
  gastos,
  compras,
  rango,
  f,
  nombrePeriodo,
}: {
  gastos: Gasto[]
  compras: Compra[]
  rango: Rango
  f: Formateadores
  nombrePeriodo: string
}) {
  const [formId, setFormId] = useState<string | 'nuevo' | null>(null)
  const delPeriodo = useMemo(() => gastos.filter((g) => enRango(g.fecha, rango)), [gastos, rango])
  const comprasPeriodo = useMemo(() => compras.filter((c) => enRango(c.fecha, rango)), [compras, rango])
  const totalGastos = delPeriodo.reduce((s, g) => s + g.monto, 0)
  const totalFijos = delPeriodo.filter((g) => g.fijo).reduce((s, g) => s + g.monto, 0)
  const totalCompras = comprasPeriodo.reduce((s, c) => s + c.costo_total, 0)
  const gastoForm = formId && formId !== 'nuevo' ? (gastos.find((g) => g.id === formId) ?? null) : null

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Resumen label="Gastos" valor={f.money(totalGastos)} hint={`${delPeriodo.length} registros`} />
        <Resumen label="De ellos, fijos" valor={f.money(totalFijos)} hint="Marcados como fijos" />
        <Resumen label="Compras de insumos" valor={f.money(totalCompras)} hint={`${comprasPeriodo.length} compras`} />
        <Resumen label="Total de salidas" valor={f.money(totalGastos + totalCompras)} hint={nombrePeriodo} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader
            title="Gastos del negocio"
            description="Luz, gas, transporte, equipo, publicidad…"
            icon={<Receipt className="size-5" />}
            action={
              <Button size="sm" onClick={() => setFormId('nuevo')}>
                <Plus /> Gasto
              </Button>
            }
          />
          {delPeriodo.length === 0 ? (
            <EmptyState title="Sin gastos en este periodo" description="Registra aquí lo que pagas además de los insumos." className="py-8" />
          ) : (
            <ul className="divide-y divide-stone-100 border-t border-stone-100">
              {delPeriodo.map((g) => (
                <li
                  key={g.id}
                  onClick={() => setFormId(g.id)}
                  className="flex cursor-pointer items-center gap-3 px-5 py-2.5 transition-colors hover:bg-brand-50/60"
                >
                  <span className="w-14 shrink-0 text-xs text-stone-500">{f.fechaCorta(aFecha(g.fecha).toISOString())}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-stone-800">{g.descripcion}</p>
                    <p className="truncate text-xs text-stone-500">
                      {etiquetaGasto(g.categoria)} · {g.metodo}
                      {g.nota && ` · ${g.nota}`}
                    </p>
                  </div>
                  {g.fijo && <Badge tono="brand">Fijo</Badge>}
                  <span className="w-24 shrink-0 text-right text-sm font-medium text-stone-900 tabular-nums">{f.money(g.monto)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            title="Compras de insumos"
            description="Vienen de los movimientos de inventario con costo"
            icon={<ShoppingBasket className="size-5" />}
            action={
              <Link to="/insumos" className="text-sm font-medium text-brand-700 hover:underline">
                Ir a insumos
              </Link>
            }
          />
          {comprasPeriodo.length === 0 ? (
            <EmptyState title="Sin compras en este periodo" description="Registra compras desde Insumos con su costo total." className="py-8" />
          ) : (
            <ul className="divide-y divide-stone-100 border-t border-stone-100">
              {comprasPeriodo.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="w-14 shrink-0 text-xs text-stone-500">{f.fechaCorta(c.fecha)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-stone-800">{c.insumo_nombre}</p>
                    <p className="truncate text-xs text-stone-500">
                      {f.cantidad(c.cantidad, c.unidad)}
                      {c.nota && ` · ${c.nota}`}
                    </p>
                  </div>
                  <span className="w-24 shrink-0 text-right text-sm font-medium text-stone-900 tabular-nums">{f.money(c.costo_total)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {formId !== null && (formId === 'nuevo' || gastoForm) && <GastoFormModal key={formId} gasto={gastoForm} onClose={() => setFormId(null)} />}
    </div>
  )
}

function Resumen({ label, valor, hint }: { label: string; valor: string; hint: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-stone-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-stone-900 tabular-nums">{valor}</p>
      <p className="mt-0.5 text-xs text-stone-500">{hint}</p>
    </Card>
  )
}
