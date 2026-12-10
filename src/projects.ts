// Proyektos lee las carpetas del ordenador a través de Vitrina, un servidor local
// (~/Proyectos/ProyectosPersonales/vitrina). Fuera de ese ordenador no hay datos.
export const VITRINA = 'http://localhost:8770'

export interface ProjectCard { nombre: string; ruta: string; portada: string | null; descripcion: string }
export interface ProjectCategory { nombre: string; ruta: string; proyectos: ProjectCard[] }
export interface ProjectFile { nombre: string; ruta: string; tamano: number; tipo: string }
export interface ProjectFolder {
  nombre: string
  ruta: string
  capturas: string[]
  readme: string | null
  carpetas: ProjectCard[]
  archivos: ProjectFile[]
}
export interface ProtonStatus { activo: boolean; total: number; hechos: number; actual: string; errores: string[]; fin: string | null; ultima?: string | null; automatica?: boolean }

const query = (ruta: string) => `ruta=${encodeURIComponent(ruta)}`
export const fileUrl = (ruta: string) => `${VITRINA}/archivo?${query(ruta)}`
export const backupUrl = `${VITRINA}/api/copia.zip`

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${VITRINA}${path}`, init)
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
  return response.json() as Promise<T>
}

export const loadCategories = () => request<ProjectCategory[]>('/api/proyectos')
export const loadFolder = (ruta: string) => request<ProjectFolder>(`/api/carpeta?${query(ruta)}`)
export const loadProtonStatus = () => request<ProtonStatus>('/api/proton')
export const startProtonUpload = () => request<{ empezada: boolean }>('/api/proton', { method: 'POST' })
export const uploadPhoto = (ruta: string, file: File) =>
  request<{ ruta: string }>(`/api/capturas?${query(ruta)}&nombre=${encodeURIComponent(file.name)}`, { method: 'POST', body: file })

export async function loadText(ruta: string): Promise<string> {
  const response = await fetch(fileUrl(ruta))
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
  return response.text()
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

// Los nombres de categoría llegan como «ProyectosClase»; en pantalla basta «Clase».
export const shortName = (name: string) => name.replace(/^Proyectos/, '')
