import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Gift, Pencil, Plus, ShoppingBag } from 'lucide-react'
import { useCombos } from '@/api/combos'
import { useConfig } from '@/api/config'
import { useFotoUrls } from '@/api/fotos'
import { useInsumos } from '@/api/insumos'
import { useRecetas } from '@/api/recetas'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorBox, PantallaCarga } from '@/components/ui/feedback'
import { useFormat } from '@/hooks/useFormat'
import { costearCombo } from '@/lib/combos'
import { costearReceta } from '@/lib/costeo'
import { cn } from '@/lib/utils'
import { MiniFoto } from '@/pages/recetas/FotoReceta'
import { ComboFormModal } from './ComboFormModal'

export default function CombosPage() {
  const f = useFormat()
  const { config } = useConfig()
  const combosQ = useCombos()
  const { data: recetas = [], isLoading: cargandoRecetas } = useRecetas()
  const { data: insumos = [], isLoading: cargandoInsumos } = useInsumos()
  const [formId, setFormId] = useState<string | 'nuevo' | null>(null)

  const combos = combosQ.data ?? []
  const recetasPorId = useMemo(() => new Map(recetas.map((r) => [r.id, r])), [recetas])
  const insumosPorId = useMemo(() => new Map(insumos.map((i) => [i.id, i])), [insumos])
  const costeos = useMemo(
    () => new Map(recetas.map((r) => [r.id, costearReceta(r, r.receta_items, insumosPorId, config)])),
    [recetas, insumosPorId, config],
  )
  const { data: fotos } = useFotoUrls(recetas.map((r) => r.foto_path))

  const comboForm = formId && formId !== 'nuevo' ? (combos.find((c) => c.id === formId) ?? null) : null
  const cargando = combosQ.isLoading || cargandoRecetas || cargandoInsumos

  return (
    <>
      <PageHeader
        title="Combos y cajas"
        description="Paquetes listos para vender: productos + empaque con su costo y precio."
        actions={
          <Button onClick={() => setFormId('nuevo')} disabled={recetas.length === 0}>
            <Plus /> Nuevo combo
          </Button>
        }
      />

      {cargando ? (
        <PantallaCarga />
      ) : combosQ.error ? (
        <ErrorBox error={combosQ.error} />
      ) : combos.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Gift />}
            title="Aún no tienes combos"
            description={
              recetas.length === 0
                ? 'Primero crea tus recetas; luego arma cajas como "Caja 12 surtida" o "Kit de cumpleaños".'
                : 'Arma cajas como "Caja 12 surtida" (6 chocochip + 6 brownies + caja kraft) y agrégalas a un pedido con un toque.'
            }
            action={
              recetas.length > 0 && (
                <Button onClick={() => setFormId('nuevo')}>
                  <Plus /> Crear el primero
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {combos.map((combo) => {
            const c = costearCombo(combo, recetasPorId, costeos, insumosPorId, config)
            const fotosCombo = combo.combo_items
              .map((it) => (it.receta_id ? recetasPorId.get(it.receta_id)?.foto_path : null))
              .filter((p): p is string => Boolean(p))
              .slice(0, 3)
            return (
              <Card key={combo.id} className={cn('flex flex-col p-4', !combo.activo && 'opacity-60')}>
                <div className="flex items-start gap-3">
                  {fotosCombo.length > 0 ? (
                    <div className="flex -space-x-3">
                      {fotosCombo.map((p) => (
                        <MiniFoto key={p} url={fotos?.get(p)} alt="" className="size-11 ring-2 ring-white" />
                      ))}
                    </div>
                  ) : (
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-700">
                      <Gift className="size-5" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate font-semibold text-stone-900">{combo.nombre}</h3>
                      {!combo.activo && <Badge>Inactivo</Badge>}
                    </div>
                    {combo.descripcion && <p className="truncate text-xs text-stone-500">{combo.descripcion}</p>}
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label={`Editar ${combo.nombre}`} onClick={() => setFormId(combo.id)}>
                    <Pencil />
                  </Button>
                </div>

                <ul className="mt-3 flex-1 space-y-0.5 text-sm text-stone-600">
                  {c.lineas.map((l, i) => (
                    <li key={i} className="flex justify-between gap-2">
                      <span className="truncate">
                        {f.num(l.item.cantidad)} × {l.nombre}
                      </span>
                      <span className="text-stone-400 tabular-nums">{f.money(l.costo)}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex items-end justify-between gap-2 border-t border-stone-100 pt-3">
                  <div>
                    <p className="text-xl font-semibold text-stone-900 tabular-nums">{f.money(c.precioVenta)}</p>
                    <p className="text-xs text-stone-500">
                      costo {f.money(c.costo)} · ganas {f.money(c.ganancia)}
                      {!c.precioEsManual && ' · sugerido'}
                    </p>
                  </div>
                  <Badge tono={c.ganancia < 0 ? 'danger' : c.margen < 20 ? 'warning' : 'success'}>{f.pct(c.margen)}</Badge>
                </div>
                {c.ahorro > 0 && <p className="mt-1 text-xs text-stone-500">Por separado {f.money(c.precioSeparado)} · ahorra {f.money(c.ahorro)}</p>}
                {combo.activo && (
                  <Link
                    to={`/pedidos?nuevo=1&combo=${combo.id}`}
                    className="mt-3 inline-flex items-center justify-center gap-2 rounded-lg bg-brand-100 px-3 py-2 text-sm font-medium text-brand-900 hover:bg-brand-200"
                  >
                    <ShoppingBag className="size-4" /> Nuevo pedido con este combo
                  </Link>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {formId !== null && (formId === 'nuevo' || comboForm) && (
        <ComboFormModal
          key={formId}
          combo={comboForm}
          recetas={recetas}
          insumos={insumos}
          costeos={costeos}
          config={config}
          onClose={() => setFormId(null)}
        />
      )}
    </>
  )
}
