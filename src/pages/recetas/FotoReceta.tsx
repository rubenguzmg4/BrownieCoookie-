import { useRef, useState } from 'react'
import { Camera, ImageOff, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useFotoUrls, useQuitarFotoReceta, useSubirFotoReceta } from '@/api/fotos'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { cn } from '@/lib/utils'
import type { Receta } from '@/types/db'

/** Miniatura cuadrada (o un ícono si no hay foto). */
export function MiniFoto({ url, alt, className }: { url?: string; alt: string; className?: string }) {
  return url ? (
    <img src={url} alt={alt} loading="lazy" className={cn('size-10 shrink-0 rounded-lg object-cover', className)} />
  ) : (
    <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-300', className)}>
      <Camera className="size-4" />
    </span>
  )
}

/** Foto de la receta en el detalle: tocar para ver en grande, cambiar o quitar. */
export function FotoReceta({ receta }: { receta: Receta }) {
  const input = useRef<HTMLInputElement>(null)
  const subir = useSubirFotoReceta()
  const quitar = useQuitarFotoReceta()
  const { data: urls, isLoading } = useFotoUrls([receta.foto_path])
  const [ver, setVer] = useState(false)
  const url = receta.foto_path ? urls?.get(receta.foto_path) : undefined
  const ocupado = subir.isPending || quitar.isPending

  const elegir = () => input.current?.click()
  const onArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    subir.mutate(
      { receta, archivo },
      {
        onSuccess: () => {
          toast.success('Foto guardada')
          setVer(false)
        },
      },
    )
  }

  return (
    <>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={onArchivo} />
      <button
        type="button"
        onClick={() => (receta.foto_path ? setVer(true) : elegir())}
        disabled={ocupado}
        aria-label={receta.foto_path ? 'Ver foto' : 'Agregar foto'}
        className={cn(
          'relative grid size-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl sm:size-24',
          !receta.foto_path && 'border-2 border-dashed border-brand-200 bg-brand-50/60 text-brand-600 hover:bg-brand-50',
        )}
      >
        {url ? (
          <img src={url} alt={receta.nombre} className="size-full object-cover" />
        ) : receta.foto_path && isLoading ? (
          <Loader2 className="size-5 animate-spin text-stone-400" />
        ) : receta.foto_path ? (
          <ImageOff className="size-5 text-stone-400" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs font-medium">
            <Camera className="size-5" /> Agregar foto
          </span>
        )}
        {ocupado && (
          <span className="absolute inset-0 grid place-items-center bg-white/70">
            <Loader2 className="size-5 animate-spin text-brand-700" />
          </span>
        )}
      </button>

      {ver && (
        <Modal
          open
          onClose={() => setVer(false)}
          size="lg"
          title={receta.nombre}
          footer={
            <>
              <Button
                variant="ghost"
                className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700"
                disabled={ocupado}
                onClick={() => {
                  if (!confirm('¿Quitar la foto de esta receta?')) return
                  quitar.mutate(receta, {
                    onSuccess: () => {
                      toast.success('Foto quitada')
                      setVer(false)
                    },
                  })
                }}
              >
                Quitar
              </Button>
              <Button variant="outline" onClick={elegir} disabled={ocupado}>
                <Camera /> {subir.isPending ? 'Subiendo…' : 'Cambiar foto'}
              </Button>
            </>
          }
        >
          {url ? (
            <img src={url} alt={receta.nombre} className="max-h-[70dvh] w-full rounded-xl object-contain" />
          ) : (
            <p className="text-sm text-stone-500">No se pudo cargar la foto.</p>
          )}
        </Modal>
      )}
    </>
  )
}
