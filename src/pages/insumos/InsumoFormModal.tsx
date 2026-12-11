import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useGuardarInsumo } from '@/api/insumos'
import { Button } from '@/components/ui/button'
import { Checkbox, Field, Input, NumberInput, QtyInput, Select, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { CATEGORIAS_INSUMO } from '@/lib/catalogos'
import { aBase, UNIDADES_BASE, UNIDADES_ENTRADA, unidadComoda } from '@/lib/unidades'
import { numToInput, parseNum } from '@/lib/utils'
import type { CategoriaInsumo, Insumo, UnidadBase } from '@/types/db'

function unidadPorDefecto(base: UnidadBase) {
  return base === 'g' ? 'kg' : base === 'ml' ? 'l' : 'pza'
}

export function InsumoFormModal({ insumo, onClose }: { insumo: Insumo | null; onClose: () => void }) {
  const f = useFormat()
  const guardar = useGuardarInsumo()
  const pres = insumo ? unidadComoda(insumo.presentacion_cantidad, insumo.unidad) : null
  const min = insumo ? unidadComoda(insumo.stock_minimo, insumo.unidad) : null

  const [nombre, setNombre] = useState(insumo?.nombre ?? '')
  const [categoria, setCategoria] = useState<CategoriaInsumo>(insumo?.categoria ?? 'ingrediente')
  const [unidad, setUnidad] = useState<UnidadBase>(insumo?.unidad ?? 'g')
  const [presCant, setPresCant] = useState(pres ? numToInput(pres.valor) : '1')
  const [presUnidad, setPresUnidad] = useState(pres?.unidad ?? 'kg')
  const [presPrecio, setPresPrecio] = useState(insumo ? numToInput(insumo.presentacion_precio, 2) : '')
  const [stockIni, setStockIni] = useState('')
  const [stockIniU, setStockIniU] = useState('kg')
  const [minimo, setMinimo] = useState(min ? numToInput(min.valor) : '')
  const [minimoU, setMinimoU] = useState(min?.unidad ?? 'kg')
  const [proveedor, setProveedor] = useState(insumo?.proveedor ?? '')
  const [notas, setNotas] = useState(insumo?.notas ?? '')
  const [activo, setActivo] = useState(insumo?.activo ?? true)
  const [error, setError] = useState<string | null>(null)

  const unidadesEntrada = UNIDADES_ENTRADA[unidad].map((u) => u.value)

  const cambiarUnidadBase = (u: UnidadBase) => {
    setUnidad(u)
    const def = unidadPorDefecto(u)
    setPresUnidad(def)
    setStockIniU(def)
    setMinimoU(def)
  }

  const presCantBase = aBase(parseNum(presCant) ?? 0, unidad, presUnidad)
  const precio = parseNum(presPrecio) ?? 0
  const costoUnitario = presCantBase > 0 ? precio / presCantBase : 0

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!nombre.trim()) return setError('Escribe el nombre del insumo.')
    if (presCantBase <= 0) return setError('La cantidad del paquete debe ser mayor a cero.')
    if (precio < 0) return setError('El precio no puede ser negativo.')
    const minimoBase = aBase(parseNum(minimo) ?? 0, unidad, minimoU)
    if (minimoBase < 0) return setError('El mínimo no puede ser negativo.')

    guardar.mutate(
      {
        id: insumo?.id,
        nombre: nombre.trim(),
        categoria,
        unidad,
        presentacion_cantidad: presCantBase,
        presentacion_precio: precio,
        stock_minimo: minimoBase,
        proveedor: proveedor.trim() || null,
        notas: notas.trim() || null,
        activo,
        stockInicial: insumo ? undefined : aBase(parseNum(stockIni) ?? 0, unidad, stockIniU),
      },
      {
        onSuccess: () => {
          toast.success(insumo ? 'Insumo actualizado' : 'Insumo creado')
          onClose()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={insumo ? 'Editar insumo' : 'Nuevo insumo'}
      description="Ingredientes, especias, materiales, empaques o utensilios."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-insumo" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </>
      }
    >
      <form id="form-insumo" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="nombre" className="sm:col-span-2">
          <Input
            id="nombre"
            autoFocus
            placeholder="Ej. Harina de trigo, Chispas de chocolate, Caja kraft 12"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </Field>
        <Field label="Categoría" htmlFor="categoria">
          <Select id="categoria" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaInsumo)}>
            {CATEGORIAS_INSUMO.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Se mide en"
          htmlFor="unidad"
          hint={insumo ? 'Si la cambias, revisa las recetas que lo usan.' : 'Las recetas usarán esta medida.'}
        >
          <Select id="unidad" value={unidad} onChange={(e) => cambiarUnidadBase(e.target.value as UnidadBase)}>
            {UNIDADES_BASE.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </Select>
        </Field>

        <div className="rounded-xl bg-brand-50 p-4 sm:col-span-2">
          <p className="mb-3 text-sm font-medium text-stone-800">¿Cómo lo compras?</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Cantidad del paquete" htmlFor="pres-cant">
              <QtyInput
                id="pres-cant"
                value={presCant}
                onValueChange={setPresCant}
                unidad={presUnidad}
                onUnidadChange={setPresUnidad}
                unidades={unidadesEntrada}
              />
            </Field>
            <Field label="Precio que pagas" htmlFor="pres-precio">
              <NumberInput id="pres-precio" placeholder="0.00" value={presPrecio} onChange={(e) => setPresPrecio(e.target.value)} />
            </Field>
          </div>
          <p className="mt-3 text-sm text-stone-600">
            Costo calculado:{' '}
            <span className="font-semibold text-brand-800 tabular-nums">{f.costoUnidad(costoUnitario, unidad)}</span>
            {unidad !== 'pza' && (
              <span className="text-stone-500"> ({f.money(costoUnitario)} por {unidad})</span>
            )}
          </p>
        </div>

        {!insumo && (
          <Field label="Stock actual (lo que tienes hoy)" htmlFor="stock-ini">
            <QtyInput
              id="stock-ini"
              value={stockIni}
              onValueChange={setStockIni}
              unidad={stockIniU}
              onUnidadChange={setStockIniU}
              unidades={unidadesEntrada}
            />
          </Field>
        )}
        <Field label="Avisarme cuando quede menos de" htmlFor="minimo" hint="Stock mínimo. Déjalo en 0 para no recibir alertas.">
          <QtyInput
            id="minimo"
            value={minimo}
            onValueChange={setMinimo}
            unidad={minimoU}
            onUnidadChange={setMinimoU}
            unidades={unidadesEntrada}
          />
        </Field>
        <Field label="Proveedor / dónde lo compras" htmlFor="proveedor" className={insumo ? '' : 'sm:col-span-2'}>
          <Input id="proveedor" placeholder="Opcional" value={proveedor} onChange={(e) => setProveedor(e.target.value)} />
        </Field>
        <Field label="Notas" htmlFor="notas" className="sm:col-span-2">
          <Textarea id="notas" placeholder="Marca preferida, caducidad, etc." value={notas} onChange={(e) => setNotas(e.target.value)} />
        </Field>
        {insumo && (
          <div className="sm:col-span-2">
            <Checkbox
              checked={activo}
              onChange={setActivo}
              label="Activo"
              hint="Desactívalo si ya no lo usas; se conserva el historial."
            />
          </div>
        )}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</p>}
      </form>
    </Modal>
  )
}
