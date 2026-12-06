import { useMemo, useState, type FormEvent } from 'react'
import { MAX_BULK_DAYS, addDays, applyBulkEdit, bulkRangeDays, formatHours, parseHoursInput, type BulkEdit } from './calendar'
import type { CalendarDay, CalendarDayKind, CalendarSettings } from './types'
import { ChevronLeftIcon } from './Icons'

interface Props {
  days: CalendarDay[]
  settings: CalendarSettings
  today: string
  onSave: (days: CalendarDay[], message: string) => boolean
  onBack: () => void
}

const kindNames: Record<CalendarDayKind | 'clear', string> = { work: 'Trabajo', holiday: 'Festivo', vacation: 'Vacaciones', clear: 'Sin tipo' }
const kindPlural: Record<CalendarDayKind, string> = { work: 'trabajo', holiday: 'festivo', vacation: 'vacaciones' }

export default function CalendarBulkEdit({ days, settings, today, onSave, onBack }: Props) {
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(addDays(today, 4))
  const [kind, setKind] = useState<BulkEdit['kind']>('work')
  const [centerText, setCenterText] = useState('')
  const [companyText, setCompanyText] = useState('')
  const [weekdaysOnly, setWeekdaysOnly] = useState(true)
  const [overwrite, setOverwrite] = useState(false)

  const centerHours = kind === 'work' ? parseHoursInput(centerText) : null
  const companyHours = kind === 'work' ? parseHoursInput(companyText) : null
  const invalidHours = Number.isNaN(centerHours) || Number.isNaN(companyHours)
  const rangeDays = bulkRangeDays(from, to)
  const invalidRange = rangeDays === 0 || rangeDays > MAX_BULK_DAYS
  const edit: BulkEdit = { from, to, kind, centerHours, companyHours, weekdaysOnly, overwrite }
  const preview = useMemo(
    () => invalidHours || invalidRange ? null : applyBulkEdit(days, edit, settings, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, settings, from, to, kind, centerHours, companyHours, weekdaysOnly, overwrite, invalidHours, invalidRange],
  )

  function hoursDescription(): string {
    if (kind !== 'work') return ''
    const center = centerHours ?? null
    const company = companyHours ?? null
    if (center === null && company === null) return ''
    const parts = [center !== null ? `centro ${formatHours(center)}` : 'centro por defecto', company !== null ? `empresa ${formatHours(company)}` : 'empresa por defecto']
    return `, ${parts.join(' + ')}`
  }

  function previewText(): string {
    if (invalidRange) return rangeDays > MAX_BULK_DAYS ? `Elige como mucho ${MAX_BULK_DAYS} días de una vez.` : 'Elige un rango válido: «Desde» no puede ser posterior a «Hasta».'
    if (invalidHours) return 'Revisa las horas: de 0 a 24, en cuartos de hora.'
    if (!preview) return ''
    const changed = preview.changed.length
    const action = kind === 'clear' ? `Se quitará el tipo a ${changed} ${changed === 1 ? 'día' : 'días'}` : `Se marcarán ${changed} ${changed === 1 ? 'día' : 'días'} como ${kindNames[kind]}${hoursDescription()}`
    if (!preview.skipped.length) return `${action}.`
    const reasons = [...new Set(preview.skipped.map((item) => kindPlural[item.kind]))].join(', ')
    return `${action}. ${preview.skipped.length} ${preview.skipped.length === 1 ? 'omitido' : 'omitidos'} (${reasons}).`
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (invalidHours || invalidRange) return
    const result = applyBulkEdit(days, edit, settings, Date.now())
    if (result.changed.length === 0) return
    if (onSave(result.days, `${result.changed.length} ${result.changed.length === 1 ? 'día actualizado' : 'días actualizados'}`)) onBack()
  }

  return (
    <section aria-labelledby="bulk-title">
      <button type="button" className="calendar-back" onClick={onBack}><ChevronLeftIcon /> Próximos días</button>
      <h1 id="bulk-title" className="calendar-title">Editar varios días</h1>
      <form className="calendar-sheet calendar-bulk" onSubmit={submit}>
        <div className="calendar-hours">
          <div className="field">
            <label htmlFor="bulk-from">Desde</label>
            <input id="bulk-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="bulk-to">Hasta</label>
            <input id="bulk-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} required />
          </div>
        </div>
        <div className="field">
          <label htmlFor="bulk-kind">Tipo</label>
          <select id="bulk-kind" aria-label="Tipo" value={kind} onChange={(event) => setKind(event.target.value as BulkEdit['kind'])}>
            <option value="work">Trabajo</option>
            <option value="holiday">Festivo</option>
            <option value="vacation">Vacaciones</option>
            <option value="clear">Quitar tipo</option>
          </select>
        </div>
        {kind === 'work' && (
          <div className="calendar-hours">
            <div className="field">
              <label htmlFor="bulk-center">Horas centro</label>
              <input id="bulk-center" aria-label="Horas centro" inputMode="decimal" value={centerText} onChange={(event) => setCenterText(event.target.value)} placeholder="Por defecto" />
            </div>
            <div className="field">
              <label htmlFor="bulk-company">Horas empresa</label>
              <input id="bulk-company" aria-label="Horas empresa" inputMode="decimal" value={companyText} onChange={(event) => setCompanyText(event.target.value)} placeholder="Por defecto" />
            </div>
          </div>
        )}
        {kind === 'work' && <p className="calendar-hint">Vacías: se usa la jornada por defecto, o las horas que el día ya tenga.</p>}
        <label className="calendar-check">
          <input type="checkbox" aria-label="Solo lunes a viernes" checked={weekdaysOnly} onChange={(event) => setWeekdaysOnly(event.target.checked)} />
          Solo lunes a viernes
        </label>
        {kind !== 'clear' && (
          <label className="calendar-check">
            <input type="checkbox" aria-label="Sobrescribir días ya marcados" checked={overwrite} onChange={(event) => setOverwrite(event.target.checked)} />
            Sobrescribir días ya marcados
          </label>
        )}
        <p className="calendar-preview" role="status" aria-live="polite">{previewText()}</p>
        <div className="calendar-sheet-actions">
          <button type="button" className="secondary-button" onClick={onBack}>Cancelar</button>
          <button type="submit" className="primary-button" disabled={invalidHours || invalidRange || !preview?.changed.length}>Aplicar</button>
        </div>
      </form>
    </section>
  )
}
