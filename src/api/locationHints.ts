/** Photon (Komoot) place hint — free, CORS-friendly geocoder. */

export interface LocationHint {
  id: string
  name: string
  address: string
  url: string
}

const KYIV = { lat: 50.4501, lon: 30.5234 }

type PhotonFeature = {
  properties?: {
    osm_id?: number | string
    osm_type?: string
    name?: string
    street?: string
    housenumber?: string
    district?: string
    city?: string
    town?: string
    village?: string
    state?: string
    country?: string
  }
  geometry?: {
    coordinates?: [number, number]
  }
}

function formatAddress(p: NonNullable<PhotonFeature['properties']>): string {
  const line1 = [p.street, p.housenumber].filter(Boolean).join(', ')
  const place = p.city || p.town || p.village || p.district || ''
  const parts = [line1, place, p.state].filter(Boolean)
  return parts.join(', ') || p.name || ''
}

function mapsUrl(lon: number, lat: number, label: string): string {
  const q = encodeURIComponent(`${label} @${lat},${lon}`)
  return `https://www.google.com/maps/search/?api=1&query=${q}`
}

/** Ranked place hints near Kyiv for name/address autocomplete. */
export async function searchLocationHints(
  query: string,
  limit = 6,
): Promise<LocationHint[]> {
  const q = query.trim()
  if (q.length < 2) return []

  const url = new URL('https://photon.komoot.io/api/')
  url.searchParams.set('q', q)
  url.searchParams.set('lat', String(KYIV.lat))
  url.searchParams.set('lon', String(KYIV.lon))
  url.searchParams.set('limit', String(limit))
  url.searchParams.set('lang', 'uk')

  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`location_hints_${res.status}`)

  const body = (await res.json()) as { features?: PhotonFeature[] }
  const hints: LocationHint[] = []
  for (const f of body.features ?? []) {
    const p = f.properties
    const coords = f.geometry?.coordinates
    if (!p || !coords || coords.length < 2) continue
    const [lon, lat] = coords
    const name = p.name?.trim() || formatAddress(p)
    const address = formatAddress(p) || name
    if (!name || !address) continue
    const id = `${p.osm_type ?? 'n'}-${p.osm_id ?? `${lat},${lon}`}`
    hints.push({
      id,
      name,
      address,
      url: mapsUrl(lon, lat, `${name}, ${address}`),
    })
  }
  return hints
}
