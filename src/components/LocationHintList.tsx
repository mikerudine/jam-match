import { useEffect, useState } from 'react'
import {
  searchLocationHints,
  type LocationHint,
} from '@/api/locationHints'
import { useLocale } from '@/i18n/LocaleContext'

export interface LocationHintListProps {
  query: string
  disabled?: boolean
  onPick: (hint: LocationHint) => void
}

/** Debounced Photon address/name suggestions for create-location forms. */
export function LocationHintList({
  query,
  disabled = false,
  onPick,
}: LocationHintListProps) {
  const { t } = useLocale()
  const [hints, setHints] = useState<LocationHint[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setHints([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const handle = window.setTimeout(() => {
      searchLocationHints(q)
        .then((rows) => {
          if (!cancelled) setHints(rows)
        })
        .catch(() => {
          if (!cancelled) setHints([])
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 280)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [query])

  if (query.trim().length < 2) return null

  return (
    <div className="space-y-1.5 rounded-xl border border-line/70 bg-ink/30 p-2">
      <p className="px-1 text-[11px] font-medium uppercase tracking-wide text-mute">
        {t.locations.hintsTitle}
        {loading ? ` · ${t.common.loading}` : ''}
      </p>
      {!loading && hints.length === 0 ? (
        <p className="px-1 text-xs text-mute">{t.locations.hintsEmpty}</p>
      ) : (
        <ul className="max-h-40 space-y-1 overflow-y-auto">
          {hints.map((hint) => (
            <li key={hint.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(hint)}
                className="w-full rounded-lg border border-transparent px-2 py-1.5 text-left hover:border-teal/40 hover:bg-teal/10 disabled:opacity-60"
              >
                <p className="text-sm font-medium text-cream">{hint.name}</p>
                <p className="text-xs text-mute">{hint.address}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
