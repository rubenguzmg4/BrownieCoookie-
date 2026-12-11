import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BookOpen, Plus, Search } from 'lucide-react'
import { useConfig } from '@/api/config'
import { useFotoUrls } from '@/api/fotos'
import { useInsumos } from '@/api/insumos'
import { useRecetas } from '@/api/recetas'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorBox, PantallaCarga } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/form'
import { useFormat } from '@/hooks/useFormat'
import { costearReceta } from '@/lib/costeo'
import { cn, normalizar } from '@/lib/utils'
import type { Receta } from '@/types/db'
import { MiniFoto } from './FotoReceta'
import { RecetaDetalle } from './RecetaDetalle'
import { RecetaFormModal } from './RecetaFormModal'

export default function RecetasPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const f = useFormat()
  const { config } = useConfig()
  const recetasQ = useRecetas()
  const insumosQ = useInsumos()
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('todas')
  const [form, setForm] = useState<{ receta: Receta | null; duplicar?: boolean } | null>(null)

  const recetas = recetasQ.data ?? []
  const insumos = insumosQ.data ?? []
  const insumosPorId = useMemo(() => new Map(insumos.map((i) => [i.id, i])), [insumos])
  const categorias = useMemo(() => Array.from(new Set(recetas.map((r) => r.categoria))).sort(), [recetas])
  const costeos = useMemo(
    () => new Map(recetas.map((r) => [r.id, costearReceta(r, r.receta_items, insumosPorId, config)])),
    [recetas, insumosPorId, config],
  )

  const visibles = recetas.filter((r) => {
    if (categoria !== 'todas' && r.categoria !== categoria) return false
    const q = normalizar(busqueda.trim())
    return !q || normalizar(`${r.nombre} ${r.categoria}`).includes(q)
  })

  const { data: fotos } = useFotoUrls(recetas.map((r) => r.foto_path))
  const hayFotos = recetas.some((r) => r.foto_path)
  const seleccionada = id ? recetas.find((r) => r.id === id) : undefined
  const cargando = recetasQ.isLoading || insumosQ.isLoading

  return (
    <>
      <div className={cn(id && 'hidden lg:block')}>
        <PageHeader
          title="Recetas"
          description="Costeo automático con el precio actual de tus insumos."
          actions={
            <Button onClick={() => setForm({ receta: null })}>
              <Plus /> Nueva receta
            </Button>
          }
        />
      </div>

      {cargando ? (
        <PantallaCarga />
      ) : recetasQ.error ? (
        <ErrorBox error={recetasQ.error} />
      ) : recetas.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BookOpen />}
            title="Tu recetario está vacío"
            description="Guarda tus recetas con sus ingredientes y conoce al instante cuánto te cuesta cada pieza y a cuánto venderla."
            action={
              <Button onClick={() => setForm({ receta: null })}>
                <Plus /> Crear mi primera receta
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
          {/* Lista */}
          <aside className={cn('space-y-3', id && 'hidden lg:block')}>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
              <Input placeholder="Buscar receta…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="pl-9" />
            </div>
            {categorias.length > 1 && (
              <Select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoría">
                <option value="todas">Todas las categorías</option>
                {categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
            <Card className="overflow-hidden">
              {visibles.length === 0 ? (
                <EmptyState title="Sin resultados" className="py-8" />
              ) : (
                <ul className="divide-y divide-stone-100 lg:max-h-[calc(100dvh-17rem)] lg:overflow-y-auto">
                  {visibles.map((r) => {
                    const c = costeos.get(r.id)
                    return (
                      <li key={r.id}>
                        <button
                          onClick={() => navigate(`/recetas/${r.id}`)}
                          className={cn(
                            'flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors',
                            r.id === id ? 'bg-brand-100/70' : 'hover:bg-brand-50/60',
                          )}
                        >
                          {hayFotos && <MiniFoto url={r.foto_path ? fotos?.get(r.foto_path) : undefined} alt={r.nombre} />}
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-stone-900">{r.nombre}</p>
                            <p className="truncate text-xs text-stone-500">
                              {r.categoria} · {f.num(r.rendimiento)} {r.unidad_rendimiento}
                            </p>
                          </div>
                          {c && (
                            <div className="text-right text-xs">
                              <p className="font-semibold text-stone-900 tabular-nums">{f.money(c.precioVenta)}</p>
                              <p className="text-stone-500 tabular-nums">costo {f.money(c.costoUnitario)}</p>
                            </div>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </aside>

          {/* Detalle */}
          <section className={cn(!id && 'hidden lg:block')}>
            {seleccionada ? (
              <RecetaDetalle
                key={`${seleccionada.id}-${seleccionada.updated_at}`}
                receta={seleccionada}
                insumosPorId={insumosPorId}
                config={config}
                onVolver={() => navigate('/recetas')}
                onEditar={() => setForm({ receta: seleccionada })}
                onDuplicar={() => setForm({ receta: seleccionada, duplicar: true })}
                onEliminada={() => navigate('/recetas')}
              />
            ) : (
              <Card>
                <EmptyState
                  icon={<BookOpen />}
                  title={id ? 'Receta no encontrada' : 'Selecciona una receta'}
                  description="Verás ingredientes, costo por pieza, precio sugerido y podrás registrar una producción."
                />
              </Card>
            )}
          </section>
        </div>
      )}

      {form && (
        <RecetaFormModal
          receta={form.receta}
          duplicar={form.duplicar}
          insumos={insumos}
          config={config}
          categoriasExistentes={categorias}
          onClose={() => setForm(null)}
          onGuardado={(nuevoId) => {
            setForm(null)
            navigate(`/recetas/${nuevoId}`)
          }}
        />
      )}
    </>
  )
}
