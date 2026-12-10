import { useCallback, useEffect, useState } from 'react'
import { loadProtonStatus, startProtonUpload, type ProtonStatus } from './projects'

// La subida la hace Vitrina en segundo plano; aquí sólo se lanza y se consulta cómo va.
export default function ProtonButton() {
  const [status, setStatus] = useState<ProtonStatus | null>(null)

  const refresh = useCallback(() => { loadProtonStatus().then(setStatus).catch(() => setStatus(null)) }, [])

  useEffect(() => { refresh() }, [refresh])
  useEffect(() => {
    if (!status?.activo) return
    const timer = window.setTimeout(refresh, 3000)
    return () => window.clearTimeout(timer)
  }, [status, refresh])

  const start = async () => {
    if (!window.confirm('¿Subir una copia de todos los proyectos a Proton Drive? Puede tardar.')) return
    await startProtonUpload()
    refresh()
  }

  let text = ''
  if (status?.automatica) text = 'Copia automática en marcha…'
  else if (status?.activo) text = `Subiendo ${status.hechos}/${status.total}: ${status.actual}`
  else if (status?.fin) text = status.errores.length ? `Subida con ${status.errores.length} error(es)` : `Subida completa (${status.fin})`
  else if (status?.ultima) text = `Última copia: ${status.ultima}`

  return (
    <>
      {text && <span className="proton-status" title={status?.errores.join('\n')}>{text}</span>}
      <button type="button" className="primary-button" onClick={start} disabled={!status || status.activo}>Subir a Proton</button>
    </>
  )
}
