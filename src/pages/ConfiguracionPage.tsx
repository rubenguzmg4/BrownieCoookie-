import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useConfig, useGuardarConfig } from '@/api/config'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Field, Input, NumberInput, Segmented, Select } from '@/components/ui/form'
import { useAuth } from '@/hooks/useAuth'
import { crearFormateadores, MONEDAS } from '@/lib/format'
import { precioDesdeCosto } from '@/lib/costeo'
import { supabase } from '@/lib/supabase'
import { mensajeError, numToInput, parseNum } from '@/lib/utils'
import type { ModoMargen } from '@/types/db'
import { NotificacionesCard } from './NotificacionesCard'

export default function ConfiguracionPage() {
  const { config, isLoading } = useConfig()
  const guardar = useGuardarConfig()
  const { user } = useAuth()

  const [nombre, setNombre] = useState(config.nombre_negocio)
  const [moneda, setMoneda] = useState(config.moneda)
  const [tarifa, setTarifa] = useState(numToInput(config.tarifa_hora, 2))
  const [indirectos, setIndirectos] = useState(numToInput(config.porcentaje_indirectos, 2))
  const [margen, setMargen] = useState(numToInput(config.margen_objetivo, 2))
  const [modo, setModo] = useState<ModoMargen>(config.modo_margen)
  const [prefijo, setPrefijo] = useState(config.prefijo_telefono)
  const [diasCaducidad, setDiasCaducidad] = useState(String(config.dias_aviso_caducidad))

  // Cuando llega la configuración del servidor, rellenar el formulario.
  useEffect(() => {
    if (isLoading) return
    setNombre(config.nombre_negocio)
    setMoneda(config.moneda)
    setTarifa(numToInput(config.tarifa_hora, 2))
    setIndirectos(numToInput(config.porcentaje_indirectos, 2))
    setMargen(numToInput(config.margen_objetivo, 2))
    setModo(config.modo_margen)
    setPrefijo(config.prefijo_telefono)
    setDiasCaducidad(String(config.dias_aviso_caducidad))
  }, [isLoading, config])

  const f = crearFormateadores(moneda)
  const m = parseNum(margen) ?? 0
  const ejemploCosto = 10
  const ejemploPrecio = precioDesdeCosto(ejemploCosto, m, modo)
  const ejemploGanancia = ejemploPrecio - ejemploCosto

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    guardar.mutate(
      {
        nombre_negocio: nombre.trim() || 'Mi negocio',
        moneda,
        tarifa_hora: Math.max(parseNum(tarifa) ?? 0, 0),
        porcentaje_indirectos: Math.max(parseNum(indirectos) ?? 0, 0),
        margen_objetivo: Math.max(m, 0),
        modo_margen: modo,
        prefijo_telefono: prefijo.replace(/\D/g, ''),
        dias_aviso_caducidad: Math.min(Math.max(Math.round(parseNum(diasCaducidad) ?? 7), 0), 90),
      },
      { onSuccess: () => toast.success('Configuración guardada') },
    )
  }

  return (
    <>
      <PageHeader title="Configuración" description="Datos del negocio y parámetros para calcular costos y precios." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <form onSubmit={onSubmit} className="space-y-4">
          <Card>
            <CardHeader title="Negocio" />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre del negocio" htmlFor="c-nombre">
                <Input id="c-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </Field>
              <Field label="Moneda" htmlFor="c-moneda">
                <Select id="c-moneda" value={moneda} onChange={(e) => setMoneda(e.target.value)}>
                  {MONEDAS.map((x) => (
                    <option key={x.code} value={x.code}>
                      {x.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Código de país para WhatsApp"
                htmlFor="c-prefijo"
                hint="Ej. 52 México, 57 Colombia, 56 Chile, 51 Perú. Se agrega a teléfonos sin “+”."
              >
                <Input id="c-prefijo" inputMode="numeric" placeholder="52" value={prefijo} onChange={(e) => setPrefijo(e.target.value)} />
              </Field>
              <Field label="Avisar caducidad con (días)" htmlFor="c-cad" hint="Cuántos días antes de que caduque una compra te aviso.">
                <NumberInput id="c-cad" value={diasCaducidad} onChange={(e) => setDiasCaducidad(e.target.value)} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Costos y precios" description="Se aplican a todas las recetas (cada receta puede tener su propio %)." />
            <CardBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tu tarifa por hora de trabajo" htmlFor="c-tarifa" hint="Cuánto quieres ganar por cada hora que cocinas.">
                  <NumberInput id="c-tarifa" value={tarifa} placeholder="0.00" onChange={(e) => setTarifa(e.target.value)} />
                </Field>
                <Field
                  label="Gastos indirectos (%)"
                  htmlFor="c-ind"
                  hint="Luz, gas, agua, desgaste del horno… como % del costo de insumos."
                >
                  <NumberInput id="c-ind" value={indirectos} onChange={(e) => setIndirectos(e.target.value)} />
                </Field>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-stone-700">¿Cómo quieres calcular tu ganancia?</p>
                <Segmented
                  value={modo}
                  onChange={setModo}
                  options={[
                    { value: 'markup', label: '% sobre mi inversión' },
                    { value: 'margen', label: '% de cada venta' },
                  ]}
                />
              </div>
              <Field label="Ganancia objetivo (%)" htmlFor="c-margen">
                <NumberInput id="c-margen" value={margen} onChange={(e) => setMargen(e.target.value)} className="sm:max-w-40" />
              </Field>
              <div className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-stone-700">
                Ejemplo: si una pieza te cuesta <strong>{f.money(ejemploCosto)}</strong>, el precio sugerido es{' '}
                <strong>{f.money(ejemploPrecio)}</strong> y ganas <strong>{f.money(ejemploGanancia)}</strong>
                {ejemploPrecio > 0 && (
                  <>
                    {' '}
                    ({f.pct((ejemploGanancia / ejemploCosto) * 100)} sobre el costo · {f.pct((ejemploGanancia / ejemploPrecio) * 100)}{' '}
                    del precio)
                  </>
                )}
                .
              </div>
            </CardBody>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={guardar.isPending}>
              {guardar.isPending ? 'Guardando…' : 'Guardar configuración'}
            </Button>
          </div>
        </form>

        <div className="space-y-4">
          <NotificacionesCard />
          <Card>
            <CardHeader title="Cuenta" description={user?.email} />
            <CardBody>
              <CambiarPassword />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Instalar en iPhone / iPad / Mac" />
            <CardBody className="space-y-2 text-sm text-stone-600">
              <p>
                <strong>iPhone/iPad (Safari):</strong> botón Compartir → “Agregar a inicio”.
              </p>
              <p>
                <strong>Mac (Safari):</strong> menú Archivo → “Agregar al Dock”.
              </p>
              <p>Se abrirá como una app, sin barra del navegador, y siempre con tus datos sincronizados.</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  )
}

function CambiarPassword() {
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [enviando, setEnviando] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (pass.length < 8) return toast.error('Usa al menos 8 caracteres.')
    if (pass !== pass2) return toast.error('Las contraseñas no coinciden.')
    setEnviando(true)
    const { error } = await supabase.auth.updateUser({ password: pass })
    setEnviando(false)
    if (error) return toast.error(mensajeError(error))
    setPass('')
    setPass2('')
    toast.success('Contraseña actualizada')
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Field label="Nueva contraseña" htmlFor="p1">
        <Input id="p1" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      </Field>
      <Field label="Repetir contraseña" htmlFor="p2">
        <Input id="p2" type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
      </Field>
      <Button type="submit" variant="outline" disabled={enviando || !pass}>
        Cambiar contraseña
      </Button>
    </form>
  )
}
