import { splAtDistanceDb } from '../acoustics/acoustics'
import { modelOf, type PlacedSpeaker } from './room'
import type { SpeakerModel } from './speakerLibrary'

/**
 * Reasons a speaker is being pushed past its spec sheet. These are warnings
 * only: the app still allows it (CLAUDE.md, "Speaker limits").
 */
export function speakerWarnings(model: SpeakerModel, powerW: number): string[] {
  const warnings: string[] = []
  if (powerW > model.powerContinuousW) {
    warnings.push(`${round(powerW)} W is above its rated ${round(model.powerContinuousW)} W continuous power.`)
  }
  const atOneMetre = splAtDistanceDb(model.sensitivityDb, powerW, 1)
  if (atOneMetre !== null && atOneMetre > model.maxSplDb) {
    warnings.push(`It would make ${atOneMetre.toFixed(1)} dB at 1 m, above its ${model.maxSplDb.toFixed(1)} dB max SPL.`)
  }
  return warnings
}

/** The warnings for a placed speaker, from its model in the library (none if the model is missing). */
export function warningsFor(models: readonly SpeakerModel[], speaker: PlacedSpeaker): string[] {
  const model = modelOf(models, speaker)
  return model ? speakerWarnings(model, speaker.powerW) : []
}

function round(w: number): string {
  return Math.round(w).toString()
}
