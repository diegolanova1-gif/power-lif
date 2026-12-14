'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

// Si una página no pudo leer sus datos, se avisa con un error real en vez de
// mostrar listas vacías que parecen datos perdidos.
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()

  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="text-center py-16">
      <h2 className="text-xl font-semibold text-foreground mb-2">No pudimos cargar esta pantalla</h2>
      <p className="text-muted-foreground mb-6">
        Tus datos están guardados. Fue un problema de conexión; probá de nuevo.
      </p>
      <Button
        onClick={() => {
          router.refresh()
          reset()
        }}
      >
        <RotateCcw className="mr-2 h-4 w-4" />
        Reintentar
      </Button>
    </div>
  )
}
