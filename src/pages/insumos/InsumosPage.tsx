import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AlertTriangle, Minus, Package, Pencil, Plus, Search, ShoppingCart } from 'lucide-react'
import { useInsumos } from '@/api/insumos'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorBox, PantallaCarga } from '@/components/ui/feedback'
import { Input } from '@/components/ui/form'
import { useFormat } from '@/hooks/useFormat'
import { CATEGORIAS_INSUMO, etiquetaCategoria } from '@/lib/catalogos'
import { requiereReposicion } from '@/lib/stock'
import { cn, normalizar } from '@/lib/utils'
import type { CategoriaInsumo, Insumo } from '@/types/db'
import { BarraStock, EstadoStockBadge } from './EstadoStockBadge'
import { InsumoDetalleModal } from './InsumoDetalleModal'
import { InsumoFormModal } from './InsumoFormModal'
import { ListaComprasModal } from './ListaComprasModal'
import { MovimientoModal, type TipoManual } from './MovimientoModal'
import { PorCaducar, useAlertasCaducidad } from './PorCaducar'
import { textoCaducidad } from '@/lib/caducidad'

type Filtro = 'todas' | CategoriaInsumo

export default function InsumosPage() {
  const f = useFormat()
  const { data: insumos = [], isLoading, error } = useInsumos()
  const [params, setParams] = useSearchParams()
  const soloBajo = params.get('filtro') === 'bajo'

  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState<Filtro>('todas')
  const [verInactivos, setVerInactivos] = useState(false)

  // Modales: guardamos ids y buscamos el insumo en la lista para tener datos siempre frescos.
  const [formId, setFormId] = useState<string | 'nuevo' | null>(null)
  const [detalleId, setDetalleId] = useState<string | null>(null)
  const [mov, setMov] = useState<{ id: string; tipo: TipoManual } | null>(null)
  const [listaCompras, setListaCompras] = useState(false)

  const porId = useMemo(() => new Map(insumos.map((i) => [i.id, i])), [insumos])
  const bajos = useMemo(() => insumos.filter(requiereReposicion), [insumos])
  const caducidades = useAlertasCaducidad()
  const conCaducidad = useMemo(() => new Map(caducidades.map((a) => [a.insumo.id, a.dias] as const).reverse()), [caducidades])
  const valorInventario = useMemo(
    () => insumos.reduce((s, i) => s + Math.max(i.stock_actual, 0) * i.costo_unitario, 0),
    [insumos],
  )

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim())
    return insumos.filter((i) => {
      if (!verInactivos && !i.activo) return false
      if (soloBajo && !requiereReposicion(i)) return false
      if (categoria !== 'todas' && i.categoria !== categoria) return false
      if (q && !normalizar(`${i.nombre} ${i.proveedor ?? ''}`).includes(q)) return false
      return true
    })
  }, [insumos, busqueda, categoria, soloBajo, verInactivos])

  const toggleBajo = () => {
    const p = new URLSearchParams(params)
    if (soloBajo) p.delete('filtro')
    else p.set('filtro', 'bajo')
    setParams(p, { replace: true })
  }

  const insumoForm = formId && formId !== 'nuevo' ? porId.get(formId) ?? null : null
  const insumoDetalle = detalleId ? porId.get(detalleId) : undefined
  const insumoMov = mov ? porId.get(mov.id) : undefined

  return (
    <>
      <PageHeader
        title="Insumos y stock"
        description={`${insumos.filter((i) => i.activo).length} insumos · Valor en inventario ${f.money(valorInventario)}`}
        actions={
          <>
            <Button variant="outline" onClick={() => setListaCompras(true)}>
              <ShoppingCart /> Lista de compras
              {bajos.length > 0 && <Badge tono="warning">{bajos.length}</Badge>}
            </Button>
            <Button onClick={() => setFormId('nuevo')}>
              <Plus /> Nuevo insumo
            </Button>
          </>
        }
      />

      {bajos.length > 0 && !soloBajo && (
        <button
          onClick={toggleBajo}
          className="mb-4 flex w-full cursor-pointer items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 hover:bg-amber-100"
        >
          <AlertTriangle className="size-5 shrink-0 text-amber-600" />
          <span className="flex-1">
            <strong>{bajos.length}</strong> {bajos.length === 1 ? 'insumo necesita' : 'insumos necesitan'} reposición:{' '}
            {bajos
              .slice(0, 4)
              .map((i) => i.nombre)
              .join(', ')}
            {bajos.length > 4 && '…'}
          </span>
          <span className="font-medium whitespace-nowrap">Ver</span>
        </button>
      )}

      <PorCaducar alertas={caducidades} onMerma={(id) => setMov({ id, tipo: 'merma' })} className="mb-4" />

      <div className="mb-4 flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
          <Input
            placeholder="Buscar por nombre o proveedor…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Chip activo={soloBajo} onClick={toggleBajo} tono="warning">
            <AlertTriangle className="size-3.5" /> Stock bajo ({bajos.length})
          </Chip>
          <Chip activo={categoria === 'todas'} onClick={() => setCategoria('todas')}>
            Todos
          </Chip>
          {CATEGORIAS_INSUMO.map((c) => (
            <Chip key={c.value} activo={categoria === c.value} onClick={() => setCategoria(c.value)}>
              {c.plural}
            </Chip>
          ))}
          <Chip activo={verInactivos} onClick={() => setVerInactivos((v) => !v)}>
            Inactivos
          </Chip>
        </div>
      </div>

      {isLoading ? (
        <PantallaCarga />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (
        <Card className="overflow-hidden">
          {visibles.length === 0 ? (
            insumos.length === 0 ? (
              <EmptyState
                icon={<Package />}
                title="Aún no tienes insumos"
                description="Registra tus ingredientes, especias, empaques y materiales para controlar el stock y costear tus recetas."
                action={
                  <Button onClick={() => setFormId('nuevo')}>
                    <Plus /> Agregar el primero
                  </Button>
                }
              />
            ) : (
              <EmptyState title="Sin resultados" description="Prueba con otro filtro o búsqueda." />
            )
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_7.5rem] gap-4 border-b border-stone-100 bg-stone-50/70 px-4 py-2 text-xs font-medium text-stone-500 md:grid">
                <span>Insumo</span>
                <span>Stock</span>
                <span>Mínimo</span>
                <span>Costo</span>
                <span className="text-right">Acciones</span>
              </div>
              <ul className="divide-y divide-stone-100">
                {visibles.map((i) => (
                  <FilaInsumo
                    key={i.id}
                    insumo={i}
                    diasCaducidad={conCaducidad.get(i.id)}
                    onAbrir={() => setDetalleId(i.id)}
                    onCompra={() => setMov({ id: i.id, tipo: 'compra' })}
                    onUso={() => setMov({ id: i.id, tipo: 'consumo' })}
                    onEditar={() => setFormId(i.id)}
                  />
                ))}
              </ul>
            </>
          )}
        </Card>
      )}

      {formId !== null && (formId === 'nuevo' || insumoForm) && (
        <InsumoFormModal key={formId} insumo={insumoForm} onClose={() => setFormId(null)} />
      )}
      {insumoDetalle && !mov && formId === null && (
        <InsumoDetalleModal
          insumo={insumoDetalle}
          onClose={() => setDetalleId(null)}
          onMovimiento={(tipo) => setMov({ id: insumoDetalle.id, tipo })}
          onEditar={() => setFormId(insumoDetalle.id)}
        />
      )}
      {mov && insumoMov && <MovimientoModal insumo={insumoMov} tipoInicial={mov.tipo} onClose={() => setMov(null)} />}
      {listaCompras && <ListaComprasModal insumos={bajos} onClose={() => setListaCompras(false)} />}
    </>
  )
}

function Chip({
  activo,
  onClick,
  children,
  tono,
}: {
  activo: boolean
  onClick: () => void
  children: ReactNode
  tono?: 'warning'
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition',
        activo
          ? tono === 'warning'
            ? 'border-amber-500 bg-amber-500 text-white'
            : 'border-brand-700 bg-brand-700 text-white'
          : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:text-stone-900',
      )}
    >
      {children}
    </button>
  )
}

function FilaInsumo({
  insumo: i,
  diasCaducidad,
  onAbrir,
  onCompra,
  onUso,
  onEditar,
}: {
  insumo: Insumo
  diasCaducidad?: number
  onAbrir: () => void
  onCompra: () => void
  onUso: () => void
  onEditar: () => void
}) {
  const f = useFormat()
  return (
    <li
      onClick={onAbrir}
      className={cn(
        'grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-50/60',
        'md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_7.5rem] md:gap-4',
        !i.activo && 'opacity-60',
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium text-stone-900">{i.nombre}</span>
          {!i.activo && <Badge>Inactivo</Badge>}
        </div>
        <p className="truncate text-xs text-stone-500">
          {diasCaducidad !== undefined && (
            <span className={cn('font-medium', diasCaducidad < 0 ? 'text-red-700' : 'text-amber-700')}>
              {textoCaducidad(diasCaducidad)} ·{' '}
            </span>
          )}
          {etiquetaCategoria(i.categoria)}
          {i.proveedor && ` · ${i.proveedor}`}
        </p>
        {/* Resumen de stock en móvil */}
        <div className="mt-1.5 flex items-center gap-2 md:hidden">
          <span className="text-sm font-medium text-stone-800 tabular-nums">{f.cantidad(i.stock_actual, i.unidad)}</span>
          <EstadoStockBadge insumo={i} />
          <BarraStock insumo={i} className="max-w-24" />
        </div>
      </div>

      <div className="hidden md:block">
        <div className="flex items-center gap-2">
          <span className="font-medium text-stone-800 tabular-nums">{f.cantidad(i.stock_actual, i.unidad)}</span>
          <EstadoStockBadge insumo={i} />
        </div>
        <BarraStock insumo={i} className="mt-1.5 max-w-36" />
      </div>
      <div className="hidden text-sm text-stone-600 tabular-nums md:block">
        {i.stock_minimo > 0 ? f.cantidad(i.stock_minimo, i.unidad) : '—'}
      </div>
      <div className="hidden text-sm text-stone-600 tabular-nums md:block">{f.costoUnidad(i.costo_unitario, i.unidad)}</div>

      <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
        <Button variant="secondary" size="icon-sm" title="Registrar compra" aria-label="Registrar compra" onClick={onCompra}>
          <Plus />
        </Button>
        <Button variant="ghost" size="icon-sm" title="Registrar uso" aria-label="Registrar uso" onClick={onUso}>
          <Minus />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Editar"
          aria-label="Editar"
          onClick={onEditar}
          className="hidden md:inline-flex"
        >
          <Pencil />
        </Button>
      </div>
    </li>
  )
}
