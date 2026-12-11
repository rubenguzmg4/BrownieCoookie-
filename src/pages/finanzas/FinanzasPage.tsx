import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useConfig } from '@/api/config'
import { useCompras, useGastos } from '@/api/finanzas'
import { useInsumos } from '@/api/insumos'
import { usePedidos } from '@/api/pedidos'
import { useRecetas } from '@/api/recetas'
import { PageHeader } from '@/components/PageHeader'
import { ErrorBox, PantallaCarga } from '@/components/ui/feedback'
import { Input, Segmented } from '@/components/ui/form'
import { useFormat } from '@/hooks/useFormat'
import { calcularFinanzas, PERIODOS, rangoPeriodo, totalPorCobrar, type PeriodoId } from '@/lib/finanzas'
import { claveDia } from '@/lib/pedidos'
import { GastosTab } from './GastosTab'
import { PreciosTab } from './PreciosTab'
import { ResumenTab } from './ResumenTab'

type Tab = 'resumen' | 'gastos' | 'precios'

export default function FinanzasPage() {
  const f = useFormat()
  const { config } = useConfig()
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'gastos' ? 'gastos' : params.get('tab') === 'precios' ? 'precios' : 'resumen'
  const [periodo, setPeriodo] = useState<PeriodoId>('mes')
  const hoy = claveDia(new Date())
  const [custom, setCustom] = useState({ desde: hoy.slice(0, 8) + '01', hasta: hoy })

  const pedidosQ = usePedidos()
  const gastosQ = useGastos()
  const comprasQ = useCompras()
  const recetasQ = useRecetas()
  const insumosQ = useInsumos()

  const pedidos = pedidosQ.data
  const gastos = gastosQ.data
  const compras = comprasQ.data

  const rango = useMemo(() => rangoPeriodo(periodo, custom), [periodo, custom])
  const nombrePeriodo =
    periodo === 'custom'
      ? `${f.fechaCorta(rango.desde.toISOString())} – ${f.fechaCorta(new Date(rango.hasta.getTime() - 1).toISOString())}`
      : PERIODOS.find((p) => p.value === periodo)!.label.replace('30 días', 'Últimos 30 días').replace('90 días', 'Últimos 90 días')

  const datos = useMemo(() => ({ pedidos: pedidos ?? [], gastos: gastos ?? [], compras: compras ?? [] }), [pedidos, gastos, compras])
  const fin = useMemo(() => calcularFinanzas(datos, rango, f.locale), [datos, rango, f.locale])
  const finMes = useMemo(() => calcularFinanzas(datos, rangoPeriodo('mes'), f.locale), [datos, f.locale])
  const porCobrar = useMemo(() => totalPorCobrar(datos.pedidos), [datos.pedidos])

  const cambiarTab = (t: Tab) => {
    const p = new URLSearchParams(params)
    if (t === 'resumen') p.delete('tab')
    else p.set('tab', t)
    setParams(p, { replace: true })
  }

  const cargando =
    tab === 'precios' ? recetasQ.isLoading || insumosQ.isLoading : pedidosQ.isLoading || gastosQ.isLoading || comprasQ.isLoading
  const error = tab === 'precios' ? (recetasQ.error ?? insumosQ.error) : (pedidosQ.error ?? gastosQ.error ?? comprasQ.error)

  return (
    <>
      <PageHeader title="Finanzas" description="Cuánto vendes, cuánto te queda y a cuánto vender." />

      <div className="mb-4 flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
        <Segmented
          value={tab}
          onChange={cambiarTab}
          options={[
            { value: 'resumen', label: 'Resumen' },
            { value: 'gastos', label: 'Gastos' },
            { value: 'precios', label: 'Precios' },
          ]}
        />
        {tab !== 'precios' && (
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <Segmented value={periodo} onChange={setPeriodo} options={PERIODOS} />
            {periodo === 'custom' && (
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  aria-label="Desde"
                  value={custom.desde}
                  max={custom.hasta}
                  onChange={(e) => e.target.value && setCustom({ ...custom, desde: e.target.value })}
                  className="w-auto"
                />
                <span className="text-sm text-stone-500">a</span>
                <Input
                  type="date"
                  aria-label="Hasta"
                  value={custom.hasta}
                  min={custom.desde}
                  onChange={(e) => e.target.value && setCustom({ ...custom, hasta: e.target.value })}
                  className="w-auto"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {cargando ? (
        <PantallaCarga />
      ) : error ? (
        <ErrorBox error={error} />
      ) : tab === 'resumen' ? (
        <ResumenTab fin={fin} finMes={finMes} porCobrar={porCobrar} config={config} f={f} nombrePeriodo={nombrePeriodo} />
      ) : tab === 'gastos' ? (
        <GastosTab gastos={datos.gastos} compras={datos.compras} rango={rango} f={f} nombrePeriodo={nombrePeriodo} />
      ) : (
        <PreciosTab recetas={recetasQ.data ?? []} insumos={insumosQ.data ?? []} config={config} f={f} />
      )}
    </>
  )
}
