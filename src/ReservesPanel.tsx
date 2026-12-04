import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { CalendarIcon, CryptoIcon, EditIcon, MinusIcon, PlusIcon, SavingsIcon, TrashIcon } from './Icons'
import { createCryptoCorrection, DEFAULT_CRYPTO_ASSET, getCryptoAdjustments, getCryptoAllocation, getCryptoFees, getReserveTotals, normalizeCryptoAsset, splitCryptoLoss } from './finance'
import { parseMoneyInput } from './money'
import type { ReserveAction, ReserveMovement, ReserveType } from './types'

const currency = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const dateFormatter = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short' })
const inputDateFormatter = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
const suggestedCryptoAssets = ['USDT', 'BTC', 'ETH', 'SOL', 'XRP']

interface ReservesPanelProps {
  today: string
  movements: ReserveMovement[]
  onAdd: (movement: ReserveMovement) => boolean
  onDelete: (id: string) => void
  onUpdate: (movement: ReserveMovement) => boolean
}

export default function ReservesPanel({ today, movements, onAdd, onDelete, onUpdate }: ReservesPanelProps) {
  const [reserve, setReserve] = useState<ReserveType>('savings')
  const [action, setAction] = useState<ReserveAction>('deposit')
  const [amount, setAmount] = useState('')
  const [received, setReceived] = useState('')
  const [cryptoAsset, setCryptoAsset] = useState(DEFAULT_CRYPTO_ASSET)
  const [cryptoSourceAsset, setCryptoSourceAsset] = useState(DEFAULT_CRYPTO_ASSET)
  const [description, setDescription] = useState('')
  const [movementDate, setMovementDate] = useState(today)
  const [editing, setEditing] = useState<ReserveMovement | null>(null)
  const [affectsAvailable, setAffectsAvailable] = useState(true)
  const [error, setError] = useState('')
  const previousToday = useRef(today)

  useEffect(() => {
    // Keep the default date on the current day when the app stays open across midnight.
    if (previousToday.current === today) return
    const stale = previousToday.current
    previousToday.current = today
    setMovementDate((current) => current === stale ? today : current)
  }, [today])

  const totals = useMemo(() => getReserveTotals(movements), [movements])
  const cryptoAllocation = useMemo(() => getCryptoAllocation(movements), [movements])
  const cryptoFees = useMemo(() => getCryptoFees(movements), [movements])
  const cryptoAdjustments = useMemo(() => getCryptoAdjustments(movements), [movements])
  const [correcting, setCorrecting] = useState<string | null>(null)
  const cryptoAssetOptions = useMemo(() => Array.from(new Set([
    ...suggestedCryptoAssets,
    ...cryptoAllocation.map((allocation) => allocation.asset),
  ])), [cryptoAllocation])
  const fundedCryptoAssets = cryptoAllocation.map((allocation) => allocation.asset)
  const validationMovements = editing ? movements.filter((movement) => movement.id !== editing.id) : movements
  const validationTotals = getReserveTotals(validationMovements)
  const validationAllocation = getCryptoAllocation(validationMovements)

  function changeReserve(nextReserve: ReserveType) {
    setReserve(nextReserve)
    if (nextReserve === 'savings' && action === 'transfer') setAction('deposit')
    setError('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const sent = parseMoneyInput(amount)
    const arrived = reserve === 'crypto' && received.trim() ? parseMoneyInput(received) : null

    if (!Number.isFinite(sent) || sent <= 0) {
      setError('Introduce un importe mayor que cero.')
      return
    }
    const split = splitCryptoLoss(sent, arrived)
    if (!split) {
      setError('Lo que llega debe ser mayor que cero y no puede superar lo que sale.')
      return
    }
    const numericAmount = split.amount
    const numericFee = reserve === 'crypto' ? split.fee : 0

    const destination = normalizeCryptoAsset(cryptoAsset)
    const source = normalizeCryptoAsset(cryptoSourceAsset)

    if (reserve === 'crypto' && !cryptoAsset.trim()) {
      setError('Indica el activo, por ejemplo USDT, BTC o ETH.')
      return
    }

    if (action === 'transfer') {
      if (source === destination) {
        setError('El origen y el destino deben ser distintos.')
        return
      }
      const sourceBalance = validationAllocation.find((allocation) => allocation.asset === source)?.balance ?? 0
      if (sent > sourceBalance + 0.005) {
        setError(`En ${source} tienes ${currency.format(sourceBalance)}. Lo que sale no puede superarlo.`)
        return
      }
    } else {
      const currentBalance = validationTotals[reserve]
      if (action === 'withdraw' && sent > currentBalance + 0.005) {
        setError(`No puedes retirar más de ${currency.format(currentBalance)}.`)
        return
      }
      if (reserve === 'crypto' && action === 'withdraw') {
        const assetBalance = validationAllocation.find((allocation) => allocation.asset === destination)?.balance ?? 0
        if (sent > assetBalance + 0.005) {
          setError(`En ${destination} tienes ${currency.format(assetBalance)}.`)
          return
        }
      }
    }

    const now = Date.now()
    const nextMovement: ReserveMovement = {
      id: editing?.id ?? crypto.randomUUID(),
      reserve,
      action,
      amount: numericAmount,
      affectsAvailable: reserve === 'savings' ? affectsAvailable : undefined,
      cryptoAsset: reserve === 'crypto' ? destination : undefined,
      cryptoSourceAsset: action === 'transfer' ? source : undefined,
      fee: numericFee > 0 ? numericFee : undefined,
      description: description.trim(),
      date: movementDate,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    }
    if (!(editing ? onUpdate(nextMovement) : onAdd(nextMovement))) return
    setAmount('')
    setReceived('')
    setDescription('')
    setMovementDate(today)
    setEditing(null)
    setAffectsAvailable(true)
    setError('')
  }

  function startEdit(movement: ReserveMovement) {
    setEditing(movement)
    setAffectsAvailable(movement.reserve === 'crypto' || movement.affectsAvailable === true)
    setReserve(movement.reserve)
    setAction(movement.action)
    const sentCents = Math.round(movement.amount * 100) + Math.round((movement.fee ?? 0) * 100)
    setAmount(String(sentCents / 100).replace('.', ','))
    setReceived(movement.fee ? String(movement.amount).replace('.', ',') : '')
    setCryptoAsset(normalizeCryptoAsset(movement.cryptoAsset))
    setCryptoSourceAsset(normalizeCryptoAsset(movement.cryptoSourceAsset))
    setDescription(movement.description)
    setMovementDate(movement.date)
    setError('')
    document.querySelector('#reserve-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  function cancelEdit() {
    setEditing(null)
    setAffectsAvailable(true)
    setAmount('')
    setReceived('')
    setDescription('')
    setMovementDate(today)
    setError('')
  }

  return (
    <details id="reserves-panel" className="panel reserves-panel">
      <summary className="reserve-manager-summary">
        <div className="reserve-manager-icon"><SavingsIcon /></div>
        <div>
          <strong>Gestionar reservas</strong>
          <span>Añadir, retirar o cambiar cripto</span>
        </div>
        <span className="details-plus" aria-hidden="true">+</span>
      </summary>

      <div className="reserve-lower-grid reserves-content">
        <form id="reserve-form" className="reserve-form" onSubmit={handleSubmit}>
          <div className="reserve-form-heading"><h3>{editing ? 'Corregir movimiento' : action === 'transfer' ? 'Comprar o cambiar cripto' : 'Mover dinero'}</h3>{editing && <button type="button" onClick={cancelEdit}>Cancelar</button>}</div>
          <div className="reserve-form-row">
            <div className="field">
              <label htmlFor="reserve-type">Apartado</label>
              <select id="reserve-type" value={reserve} onChange={(event) => changeReserve(event.target.value as ReserveType)}>
                <option value="savings">Ahorro</option>
                <option value="crypto">Criptomonedas</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="reserve-action">Movimiento</label>
              <select id="reserve-action" value={action} onChange={(event) => { setAction(event.target.value as ReserveAction); setError('') }}>
                <option value="deposit">Añadir fondos</option>
                <option value="withdraw">Retirar fondos</option>
                {reserve === 'crypto' && <option value="transfer">Comprar / cambiar</option>}
              </select>
            </div>
          </div>

          <div className="field reserve-date-field">
            <label htmlFor="reserve-date">Fecha</label>
            <div className="date-picker-shell reserve-date-picker"><span>{inputDateFormatter.format(new Date(`${movementDate}T12:00:00`))}</span><CalendarIcon /><input id="reserve-date" type="date" value={movementDate} onChange={(event) => setMovementDate(event.target.value)} required /></div>
          </div>

          {reserve === 'crypto' && action === 'transfer' ? (
            <div className="crypto-trade-fields">
              <div className="reserve-form-row">
                <div className="field">
                  <label htmlFor="crypto-source-asset">Desde</label>
                  <select id="crypto-source-asset" value={cryptoSourceAsset} onChange={(event) => setCryptoSourceAsset(event.target.value)} required>
                    {fundedCryptoAssets.length === 0 && <option value={DEFAULT_CRYPTO_ASSET}>{DEFAULT_CRYPTO_ASSET}</option>}
                    {fundedCryptoAssets.map((asset) => <option key={asset} value={asset}>{asset}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="crypto-asset">Hacia</label>
                  <input
                    id="crypto-asset"
                    list="crypto-asset-options"
                    value={cryptoAsset}
                    onChange={(event) => setCryptoAsset(event.target.value.toUpperCase())}
                    placeholder="Ej. BTC"
                    maxLength={14}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    required
                  />
                </div>
              </div>
              <div className="trade-direction" aria-hidden="true">
                <span>{cryptoSourceAsset}</span><b>→</b><span>{normalizeCryptoAsset(cryptoAsset)}</span>
              </div>
            </div>
          ) : reserve === 'crypto' ? (
            <div className="field crypto-target-field">
              <label htmlFor="crypto-asset">{action === 'deposit' ? 'Dónde se guarda' : 'Desde qué activo'}</label>
              <input
                id="crypto-asset"
                list="crypto-asset-options"
                value={cryptoAsset}
                onChange={(event) => setCryptoAsset(event.target.value.toUpperCase())}
                placeholder="Ej. USDT"
                maxLength={14}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                required
              />
              <small>Todo el saldo queda asignado; nunca habrá dinero “sin clasificar”.</small>
            </div>
          ) : null}

          <datalist id="crypto-asset-options">
            {cryptoAssetOptions.map((asset) => <option key={asset} value={asset} />)}
          </datalist>

          {reserve === 'crypto' ? (
            <>
              <div className="reserve-form-row">
                <div className="field">
                  <label htmlFor="reserve-amount">{action === 'deposit' ? 'Envías' : action === 'withdraw' ? `Sale de ${normalizeCryptoAsset(cryptoAsset)}` : `Sale de ${cryptoSourceAsset}`}</label>
                  <div className="amount-input">
                    <span>€</span>
                    <input id="reserve-amount" inputMode="text" value={amount} onChange={(event) => { setAmount(event.target.value); setError('') }} placeholder="0,00" required />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="crypto-received">{action === 'withdraw' ? 'Te llega' : `Llega a ${normalizeCryptoAsset(cryptoAsset)}`} <span>(opcional)</span></label>
                  <div className="amount-input">
                    <span>€</span>
                    <input id="crypto-received" inputMode="text" value={received} onChange={(event) => { setReceived(event.target.value); setError('') }} placeholder={amount || '0,00'} />
                  </div>
                </div>
              </div>
              <CryptoLossPreview sent={amount} received={received} />
              <div className="field trade-note-field">
                <label htmlFor="reserve-description">Nota <span>(opcional)</span></label>
                <input id="reserve-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder={action === 'transfer' ? 'Ej. compra periódica' : 'Ej. desde el banco'} maxLength={80} />
                <small>{action === 'withdraw'
                  ? 'La comisión o el desliz se descuentan del activo, no de tu Disponible.'
                  : 'Si llega menos de lo que sale, la diferencia se apunta como pérdida por comisión o desliz y solo reduce el total cripto.'}</small>
              </div>
            </>
          ) : (
            <div className="reserve-form-row">
              <div className="field">
                <label htmlFor="reserve-amount">Importe</label>
                <div className="amount-input">
                  <span>€</span>
                  <input id="reserve-amount" inputMode="text" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" required />
                </div>
              </div>
              <div className="field">
                <label htmlFor="reserve-description">Nota <span>(opcional)</span></label>
                <input id="reserve-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ej. fondo de emergencia" maxLength={80} />
              </div>
            </div>
          )}

          {reserve === 'savings' && editing && (
            <label className="reserve-available-option">
              <input type="checkbox" checked={affectsAvailable} onChange={(event) => setAffectsAvailable(event.target.checked)} />
              Actualizar Disponible con este traspaso
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="primary-button reserve-submit">
            {action === 'deposit' ? <PlusIcon /> : action === 'withdraw' ? <MinusIcon /> : <CryptoIcon />}
            {editing
              ? 'Guardar cambios'
              : action === 'transfer'
              ? `Cambiar ${cryptoSourceAsset} a ${normalizeCryptoAsset(cryptoAsset)}`
              : `${action === 'deposit' ? 'Añadir a' : 'Retirar de'} ${reserve === 'savings' ? 'ahorro' : normalizeCryptoAsset(cryptoAsset)}`}
          </button>
        </form>

        <div className="reserve-insights">
          {(reserve === 'crypto' || cryptoAllocation.length > 0) && (
            <section className="crypto-allocation" aria-labelledby="crypto-allocation-title">
              <div className="crypto-allocation-heading">
                <div>
                  <span className="crypto-allocation-icon"><CryptoIcon /></span>
                  <div>
                    <h3 id="crypto-allocation-title">Distribución cripto</h3>
                    <p>{currency.format(totals.crypto)} en total</p>
                    {(cryptoFees > 0 || cryptoAdjustments !== 0) && (
                      <p className="crypto-allocation-losses">
                        {cryptoFees > 0 && <span>Comisiones y desliz −{currency.format(cryptoFees)}</span>}
                        {cryptoAdjustments !== 0 && <span className={cryptoAdjustments < 0 ? 'negative' : 'positive'}>Correcciones {cryptoAdjustments > 0 ? '+' : '−'}{currency.format(Math.abs(cryptoAdjustments))}</span>}
                      </p>
                    )}
                  </div>
                </div>
                <span>{cryptoAllocation.length}</span>
              </div>

              {cryptoAllocation.length === 0 ? (
                <p className="crypto-allocation-empty">Añade fondos a USDT, BTC u otro activo para empezar.</p>
              ) : (
                <>
                <p className="crypto-allocation-tip">¿No cuadra con tu exchange? Pulsa <b>Corregir</b> e indica cuánto vale ahora. Solo se guarda la diferencia.</p>
                <ul className="crypto-allocation-list">
                  {cryptoAllocation.map((allocation) => (
                    <li key={allocation.asset}>
                      <div className="crypto-allocation-row">
                        <strong>{allocation.asset}</strong>
                        <span>{Math.round(allocation.percentage)}%</span>
                        <b>{currency.format(allocation.balance)}</b>
                        <button type="button" className="crypto-correct-button" aria-expanded={correcting === allocation.asset} onClick={() => setCorrecting(correcting === allocation.asset ? null : allocation.asset)}>
                          {correcting === allocation.asset ? 'Cerrar' : 'Corregir'}
                        </button>
                      </div>
                      <div className="crypto-allocation-track" aria-label={`${allocation.asset}: ${Math.round(allocation.percentage)}%`}>
                        <span style={{ width: `${allocation.percentage}%` }} />
                      </div>
                      {correcting === allocation.asset && (
                        <CryptoCorrectionForm
                          key={allocation.asset}
                          asset={allocation.asset}
                          balance={allocation.balance}
                          movements={movements}
                          today={today}
                          onSave={(movement) => {
                            if (!onAdd(movement)) return false
                            setCorrecting(null)
                            return true
                          }}
                        />
                      )}
                    </li>
                  ))}
                </ul>
                </>
              )}
            </section>
          )}

          <details className="reserve-history">
            <summary><span>Historial</span><b>{movements.length}</b></summary>
            <div className="reserve-history-content">
            {movements.length === 0 ? (
              <p className="reserve-empty">Aquí aparecerán los cambios de ahorro y criptomonedas.</p>
            ) : (
              <ul>
                {movements.map((movement) => {
                  const destination = normalizeCryptoAsset(movement.cryptoAsset)
                  const source = normalizeCryptoAsset(movement.cryptoSourceAsset)
                  const isTrade = movement.action === 'transfer'
                  const isCorrection = movement.reserve === 'crypto' && movement.adjustment === true
                  return (
                    <li key={movement.id}>
                      <div className={`reserve-history-icon ${movement.reserve}`}>
                        {movement.reserve === 'savings' ? <SavingsIcon /> : <CryptoIcon />}
                      </div>
                      <div className="reserve-history-copy">
                        <strong>{movement.description || (movement.reserve === 'savings' ? 'Ahorro' : isTrade ? `${source} → ${destination}` : destination)}</strong>
                        <span>
                          {isCorrection
                            ? `${destination} · Corrección de valor`
                            : isTrade
                            ? 'Cambio'
                            : `${movement.reserve === 'crypto' ? `${destination} · ` : ''}${movement.action === 'deposit' ? 'Suma' : 'Resta'}`}
                          {movement.fee ? ` · Pérdida ${currency.format(movement.fee)}` : ''}
                          {' · '}{dateFormatter.format(new Date(`${movement.date}T12:00:00`))}
                        </span>
                      </div>
                      <span className={`reserve-history-amount ${movement.action}`}>
                        {isTrade ? '' : movement.action === 'deposit' ? '+' : '−'}{currency.format(movement.amount)}
                      </span>
{!isCorrection && (
                      <button type="button" className="icon-button reserve-edit" onClick={() => startEdit(movement)} aria-label={`Editar movimiento de ${movement.reserve === 'savings' ? 'ahorro' : destination}`}>
                        <EditIcon />
                      </button>
                      )}
                      <button type="button" className="icon-button reserve-delete" onClick={() => onDelete(movement.id)} aria-label={`Eliminar ${isTrade ? `cambio de ${source} a ${destination}` : `movimiento de ${movement.reserve === 'savings' ? 'ahorro' : destination}`}`}>
                        <TrashIcon />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            </div>
          </details>
        </div>
      </div>
    </details>
  )
}

function CryptoLossPreview({ sent, received }: { sent: string, received: string }) {
  if (!received.trim()) return null
  const sentValue = parseMoneyInput(sent)
  const receivedValue = parseMoneyInput(received)
  const split = splitCryptoLoss(sentValue, receivedValue)
  if (!split) return <p className="crypto-loss-preview invalid">Lo que llega no puede superar lo que sale.</p>
  if (split.fee === 0) return <p className="crypto-loss-preview">Sin pérdida.</p>
  const percentage = (split.fee / sentValue) * 100
  return (
    <p className="crypto-loss-preview">
      Pérdida por comisión o desliz: <b>{currency.format(split.fee)}</b> ({percentage.toLocaleString('es-ES', { maximumFractionDigits: 2 })}%)
    </p>
  )
}

function CryptoCorrectionForm({ asset, balance, movements, today, onSave }: { asset: string, balance: number, movements: ReserveMovement[], today: string, onSave: (movement: ReserveMovement) => boolean }) {
  const [value, setValue] = useState(() => String(Math.round(balance * 100) / 100).replace('.', ','))
  const [error, setError] = useState('')
  const parsed = value.trim() ? parseMoneyInput(value) : Number.NaN
  const valid = Number.isFinite(parsed) && parsed >= 0
  const difference = valid ? Math.round(parsed * 100) - Math.round(balance * 100) : 0

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid) {
      setError('Introduce un valor igual o mayor que cero.')
      return
    }
    const now = Date.now()
    const movement = createCryptoCorrection(movements, asset, parsed, today, now, crypto.randomUUID())
    if (!movement) {
      setError('Ya coincide. No hace falta corregir nada.')
      return
    }
    if (!onSave(movement)) setError('No se pudo guardar. Inténtalo de nuevo.')
  }

  return (
    <form className="crypto-correction-form" onSubmit={save}>
      <div className="field">
      <label htmlFor={`crypto-correction-${asset}`}>¿Cuánto vale ahora tu {asset}?</label>
      <div className="crypto-correction-row">
        <div className="amount-input">
          <span>€</span>
          <input id={`crypto-correction-${asset}`} inputMode="decimal" value={value} onChange={(event) => { setValue(event.target.value); setError('') }} onFocus={(event) => event.currentTarget.select()} autoFocus />
        </div>
        <button type="submit" className="primary-button" disabled={!valid || difference === 0}>Guardar</button>
      </div>
      </div>
      <p className={`crypto-correction-preview ${difference < 0 ? 'negative' : difference > 0 ? 'positive' : ''}`} aria-live="polite">
        {!valid ? 'Escribe el valor actual que ves en tu exchange.'
          : difference === 0 ? 'Coincide con lo que tienes apuntado.'
          : `Se apuntará ${difference < 0 ? 'una pérdida' : 'una ganancia'} de ${currency.format(Math.abs(difference) / 100)} en ${asset}.`}
      </p>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  )
}
