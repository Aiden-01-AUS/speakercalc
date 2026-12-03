/**
 * Speaker models (from a manufacturer's spec sheet) and the importer that
 * checks a library file. Pure functions: text in, models and messages out.
 */

export interface SpeakerModel {
  id: string
  manufacturer: string
  model: string
  description: string
  /** Level at 1 m with 1 W, in dB. */
  sensitivityDb: number
  /** Rated continuous (RMS) power, in watts. */
  powerContinuousW: number
  /** Maximum SPL from the spec sheet, in dB. */
  maxSplDb: number
  impedanceOhms: number
  coverageHorizontalDeg: number
  coverageVerticalDeg: number
}

export interface SkippedSpeaker {
  /** Something to recognise the entry by: its model, id or position in the file. */
  label: string
  reasons: string[]
}

export interface LibraryImport {
  models: SpeakerModel[]
  skipped: SkippedSpeaker[]
  /** A problem with the whole file, such as it not being JSON. */
  problem: string | null
}

type NumberKey =
  | 'sensitivityDb'
  | 'powerContinuousW'
  | 'maxSplDb'
  | 'impedanceOhms'
  | 'coverageHorizontalDeg'
  | 'coverageVerticalDeg'

/** The range we accept for each number. Anything outside is treated as a typo. */
export const NUMBER_RULES: readonly { key: NumberKey; min: number; max: number; unit: string }[] = [
  { key: 'sensitivityDb', min: 70, max: 120, unit: 'dB' },
  { key: 'powerContinuousW', min: 1, max: 20000, unit: 'W' },
  { key: 'maxSplDb', min: 80, max: 160, unit: 'dB' },
  { key: 'impedanceOhms', min: 1, max: 64, unit: 'ohms' },
  { key: 'coverageHorizontalDeg', min: 1, max: 360, unit: 'degrees' },
  { key: 'coverageVerticalDeg', min: 1, max: 360, unit: 'degrees' },
]

const TEXT_KEYS = ['id', 'manufacturer', 'model'] as const

/** "Example Audio EX-12" */
export function modelLabel(m: SpeakerModel): string {
  return `${m.manufacturer} ${m.model}`
}

/**
 * Read a speaker library file. Good speakers are returned; bad ones are
 * skipped with the reasons, so one typo doesn't throw away the whole file.
 * Accepts { "speakers": [...] } (our format) or a bare list.
 */
export function parseSpeakerLibrary(text: string): LibraryImport {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { models: [], skipped: [], problem: 'This file is not valid JSON, so no speakers could be read from it.' }
  }

  const list = Array.isArray(data) ? data : isObject(data) ? data.speakers : undefined
  if (!Array.isArray(list)) {
    return { models: [], skipped: [], problem: 'The file needs a "speakers" list. See data/speakers.example.json.' }
  }
  if (list.length === 0) {
    return { models: [], skipped: [], problem: 'The file has an empty "speakers" list.' }
  }

  const models: SpeakerModel[] = []
  const skipped: SkippedSpeaker[] = []
  const seenIds = new Set<string>()

  list.forEach((entry, index) => {
    const label = labelFor(entry, index)
    if (!isObject(entry)) {
      skipped.push({ label, reasons: ['is not a speaker entry (expected { ... })'] })
      return
    }

    const reasons: string[] = []
    for (const key of TEXT_KEYS) {
      const value = entry[key]
      if (typeof value !== 'string' || value.trim() === '') reasons.push(`${key} is missing`)
    }
    if (entry.description !== undefined && typeof entry.description !== 'string') {
      reasons.push('description must be text')
    }
    for (const { key, min, max, unit } of NUMBER_RULES) {
      const value = entry[key]
      if (value === undefined || value === null) reasons.push(`${key} is missing`)
      else if (typeof value !== 'number' || !Number.isFinite(value)) reasons.push(`${key} must be a number`)
      else if (value < min || value > max) reasons.push(`${key} is ${value} ${unit}, outside ${min} to ${max} ${unit}`)
    }
    // Ids are stored trimmed, so "x" and "x " are the same id.
    if (typeof entry.id === 'string' && seenIds.has(entry.id.trim())) {
      reasons.push(`uses the id "${entry.id}", which an earlier speaker in the file already uses`)
    }

    if (reasons.length > 0) {
      skipped.push({ label, reasons })
      return
    }
    seenIds.add((entry.id as string).trim())
    models.push({
      id: (entry.id as string).trim(),
      manufacturer: (entry.manufacturer as string).trim(),
      model: (entry.model as string).trim(),
      description: typeof entry.description === 'string' ? entry.description : '',
      sensitivityDb: entry.sensitivityDb as number,
      powerContinuousW: entry.powerContinuousW as number,
      maxSplDb: entry.maxSplDb as number,
      impedanceOhms: entry.impedanceOhms as number,
      coverageHorizontalDeg: entry.coverageHorizontalDeg as number,
      coverageVerticalDeg: entry.coverageVerticalDeg as number,
    })
  })

  return { models, skipped, problem: null }
}

/** The library after an import: same id replaces the old model, new ids are added. */
export function mergeLibrary(existing: readonly SpeakerModel[], incoming: readonly SpeakerModel[]): SpeakerModel[] {
  const incomingById = new Map(incoming.map((m) => [m.id, m]))
  const replaced = existing.map((m) => incomingById.get(m.id) ?? m)
  const existingIds = new Set(existing.map((m) => m.id))
  return [...replaced, ...incoming.filter((m) => !existingIds.has(m.id))]
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function labelFor(entry: unknown, index: number): string {
  const position = `Speaker ${index + 1} in the file`
  if (!isObject(entry)) return position
  const name = [entry.manufacturer, entry.model].filter((v) => typeof v === 'string' && v.trim() !== '').join(' ')
  if (name) return `${name} (${position.toLowerCase()})`
  if (typeof entry.id === 'string' && entry.id) return `${entry.id} (${position.toLowerCase()})`
  return position
}
