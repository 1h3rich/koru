import { useEffect, useState } from 'react'
import { CloseIcon } from './Icons'
import { fileUrl, formatSize, loadText, type ProjectFile } from './projects'

const MAX_TEXT = 400_000 // más que esto no se pinta como texto: se abre aparte

function looksBinary(text: string): boolean {
  const start = text.slice(0, 2000)
  return start.includes('\u0000') || /�{3}/.test(start)
}

export default function ProjectFileViewer({ file, onClose }: { file: ProjectFile; onClose: () => void }) {
  const [text, setText] = useState<string | null>(null)
  const isImage = file.tipo.startsWith('image/')
  const isPdf = file.tipo === 'application/pdf'
  const asText = !isImage && !isPdf && file.tamano <= MAX_TEXT

  useEffect(() => {
    if (!asText) return
    loadText(file.ruta).then(setText).catch((error: Error) => setText(`No se pudo leer: ${error.message}`))
  }, [file.ruta, asText])

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  let content
  if (isImage) content = <img src={fileUrl(file.ruta)} alt={file.nombre} />
  else if (isPdf) content = <iframe src={fileUrl(file.ruta)} title={file.nombre} />
  else if (!asText) content = <p className="projects-empty">Archivo grande ({formatSize(file.tamano)}). Usa «Abrir aparte».</p>
  else if (text === null) content = <p className="projects-empty">Cargando…</p>
  else if (looksBinary(text)) content = <p className="projects-empty">No es texto. Usa «Abrir aparte».</p>
  else content = <pre>{text}</pre>

  return (
    <div className="project-viewer" role="dialog" aria-modal="true" aria-label={file.nombre} onClick={onClose}>
      <div className="project-viewer-box" onClick={(event) => event.stopPropagation()}>
        <div className="project-viewer-head">
          <strong>{file.nombre}</strong>
          <a href={fileUrl(file.ruta)} target="_blank" rel="noreferrer">Abrir aparte</a>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar"><CloseIcon /></button>
        </div>
        <div className="project-viewer-body">{content}</div>
      </div>
    </div>
  )
}
