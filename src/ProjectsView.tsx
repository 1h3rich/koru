import { useEffect, useRef, useState, type DragEvent } from 'react'
import { ChevronLeftIcon, FolderIcon, HomeIcon } from './Icons'
import ProjectFileViewer from './ProjectFileViewer'
import ProtonButton from './ProtonButton'
import {
  backupUrl, fileUrl, formatSize, loadCategories, loadFolder, loadText, shortName, uploadPhoto,
  type ProjectCard, type ProjectCategory, type ProjectFile, type ProjectFolder,
} from './projects'

function ProjectGrid({ items, compact, onOpen }: { items: ProjectCard[]; compact?: boolean; onOpen: (ruta: string) => void }) {
  return (
    <div className="projects-grid">
      {items.map((item) => (compact && !item.portada ? (
        <button key={item.ruta} type="button" className="project-card compact" onClick={() => onOpen(item.ruta)}>
          <FolderIcon /> <strong>{item.nombre}</strong>
        </button>
      ) : (
        <button key={item.ruta} type="button" className="project-card" onClick={() => onOpen(item.ruta)}>
          <span className="project-cover">
            {item.portada ? <img src={fileUrl(item.portada)} alt="" loading="lazy" /> : <span>{item.nombre[0]}</span>}
          </span>
          <strong>{item.nombre}</strong>
          {item.descripcion && <small>{item.descripcion}</small>}
        </button>
      )))}
    </div>
  )
}

function PhotoStrip({ folder, onOpen, onUploaded }: { folder: ProjectFolder; onOpen: (ruta: string) => void; onUploaded: () => void }) {
  const [message, setMessage] = useState('Arrastra fotos aquí o pulsa para elegirlas')
  const [over, setOver] = useState(false)

  const upload = async (files: FileList | null) => {
    const images = [...(files ?? [])].filter((file) => file.type.startsWith('image/'))
    if (!images.length) return
    setMessage(`Subiendo ${images.length} foto(s)…`)
    try {
      for (const image of images) await uploadPhoto(folder.ruta, image)
      setMessage('Arrastra fotos aquí o pulsa para elegirlas')
      onUploaded()
    } catch (error) {
      setMessage(`No se pudo subir: ${(error as Error).message}`)
    }
  }
  const drop = (event: DragEvent) => { event.preventDefault(); setOver(false); upload(event.dataTransfer.files) }

  return (
    <div className="project-photos">
      {folder.capturas.map((ruta) => (
        <button key={ruta} type="button" className="project-photo" onClick={() => onOpen(ruta)}>
          <img src={fileUrl(ruta)} alt="" loading="lazy" />
        </button>
      ))}
      {!folder.capturas.length && <p className="projects-empty">Sin capturas.</p>}
      <label className={`project-drop${over ? ' over' : ''}`} onDragOver={(event) => { event.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)} onDrop={drop}>
        <input type="file" accept="image/*" multiple hidden onChange={(event) => upload(event.target.files)} />
        <span>{message}</span>
      </label>
    </div>
  )
}

export default function ProjectsView({ onHome }: { onHome: () => void }) {
  const [path, setPath] = useState('')
  const [categories, setCategories] = useState<ProjectCategory[] | null>(null)
  const [folder, setFolder] = useState<ProjectFolder | null>(null)
  const [readme, setReadme] = useState('')
  const [openFile, setOpenFile] = useState<ProjectFile | null>(null)
  const [error, setError] = useState(false)
  const [reloads, setReloads] = useState(0)
  const load = () => setReloads((count) => count + 1)

  // Cada carpeta es una entrada del historial: el botón Atrás del navegador o del móvil
  // sube de carpeta, y desde la portada de Proyektos vuelve al inicio de Koru.
  const go = (ruta: string) => { window.history.pushState({ proyektos: ruta }, ''); setPath(ruta) }
  const goHome = useRef(onHome)
  useEffect(() => { goHome.current = onHome })
  useEffect(() => {
    window.history.pushState({ proyektos: '' }, '')
    const onBack = (event: PopStateEvent) => {
      if (event.state && 'proyektos' in event.state) setPath(event.state.proyektos)
      else goHome.current()
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  useEffect(() => {
    let stale = false // si cambias de carpeta antes de que llegue la respuesta, se descarta
    const request = path
      ? loadFolder(path).then(async (next) => ({ next, text: next.readme ? await loadText(next.readme) : '' }))
      : loadCategories()
    request.then((result) => {
      if (stale) return
      if (Array.isArray(result)) setCategories(result)
      else { setReadme(result.text); setFolder(result.next) }
      setError(false)
    }).catch(() => { if (!stale) setError(true) })
    window.scrollTo(0, 0)
    return () => { stale = true }
  }, [path, reloads])

  const parts = path ? path.split('/') : []
  const openPhoto = (ruta: string) => setOpenFile({ nombre: ruta.split('/').pop() ?? ruta, ruta, tamano: 0, tipo: 'image/' })
  const current = path && folder?.ruta === path ? folder : null

  return (
    <div className="app-page">
      <header className="app-header">
        <div className="header-inner">
          <span className="brand"><span className="brand-mark">K</span><span>Proyektos</span></span>
          <div className="header-actions">
            <a className="secondary-button" href={backupUrl} title="Zip con todos los proyectos, sin dependencias">Descargar copia</a>
            <ProtonButton />
            <button type="button" className="secondary-button home-button" onClick={onHome} aria-label="Inicio">
              <HomeIcon /> <span>Inicio</span>
            </button>
          </div>
        </div>
      </header>

      <main className="projects-page">
        {parts.length > 0 && (
          <nav className="projects-crumbs" aria-label="Ruta">
            <button type="button" className="projects-back" onClick={() => go(parts.slice(0, -1).join('/'))}>
              <ChevronLeftIcon /> Atrás
            </button>
            <button type="button" onClick={() => go('')}>Proyektos</button>
            {parts.map((part, index) => (
              <button key={index} type="button" onClick={() => go(parts.slice(0, index + 1).join('/'))}>
                {index === 0 ? shortName(part) : part}
              </button>
            ))}
          </nav>
        )}

        {error && (
          <div className="projects-offline">
            <h1>Proyektos sólo funciona en tu ordenador</h1>
            <p>Lee tus carpetas a través de Vitrina, que corre en tu PC. Si estás en él, comprueba que el servicio está encendido
              (<code>systemctl --user status vitrina</code>) y que el navegador permite el acceso a la red local.</p>
            <button type="button" className="secondary-button" onClick={load}>Reintentar</button>
          </div>
        )}

        {!error && !path && categories?.map((category) => (
          <section key={category.ruta}>
            <h2>{shortName(category.nombre)} <small>{category.proyectos.length}</small></h2>
            <ProjectGrid items={category.proyectos} onOpen={go} />
          </section>
        ))}

        {!error && current && (
          <>
            <h1>{current.nombre}</h1>
            <PhotoStrip folder={current} onOpen={openPhoto} onUploaded={load} />
            {current.carpetas.length > 0 && <><h2>Carpetas</h2><ProjectGrid items={current.carpetas} compact onOpen={go} /></>}
            {current.archivos.length > 0 && (
              <>
                <h2>Archivos</h2>
                <ul className="project-files">
                  {current.archivos.map((file) => (
                    <li key={file.ruta}>
                      <button type="button" onClick={() => setOpenFile(file)}>{file.nombre}</button>
                      <small>{formatSize(file.tamano)}</small>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {readme && <><h2>Léeme</h2><pre className="project-readme">{readme}</pre></>}
          </>
        )}
      </main>

      {openFile && <ProjectFileViewer file={openFile} onClose={() => setOpenFile(null)} />}
    </div>
  )
}
