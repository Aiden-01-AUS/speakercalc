/**
 * The acoustics formulas from CLAUDE.md, as small pure functions.
 * Numbers in, numbers out. No rounding: round only when displaying.
 *
 * Units: metres (m), milliseconds (ms), dB SPL, watts (W), °C, m/s.
 */

/** Air temperature used when the user has not set one, in °C. */
export const DEFAULT_TEMPERATURE_C = 20

/** Precedence (Haas) offset added to each delay, in ms. */
export const DEFAULT_OFFSET_MS = 15

/** Spare level kept above the target when sizing amplifiers, in dB. */
export const DEFAULT_HEADROOM_DB = 10

/** Distances closer than this are treated as this, in metres. */
export const MIN_DISTANCE_M = 1

/** The level increase we count as "twice as loud", in dB. */
export const TWICE_AS_LOUD_DB = 10

/** Speed of sound in air, in m/s, for a temperature in °C: c = 331.3 + 0.606 × T. */
export function speedOfSound(temperatureC: number): number {
  return 331.3 + 0.606 * temperatureC
}

/** Distance in metres, raised to MIN_DISTANCE_M if it is closer than that. */
function clampDistanceM(distanceM: number): number {
  return Math.max(distanceM, MIN_DISTANCE_M)
}

/**
 * SPL in dB from one speaker at a distance:
 * sensitivity + 10 × log10(power) − 20 × log10(distance).
 *
 * Distances under 1 m count as 1 m. A speaker at 0 W (or less) gives no
 * output, so this returns null instead of −∞.
 */
export function splAtDistanceDb(sensitivityDb: number, powerW: number, distanceM: number): number | null {
  if (powerW <= 0) return null
  return sensitivityDb + powerGainDb(powerW) - distanceLossDb(distanceM)
}

/** Level added by amplifier power, in dB: 10 × log10(power). Power must be above 0 W. */
export function powerGainDb(powerW: number): number {
  return 10 * Math.log10(powerW)
}

/** Level lost over a distance, in dB: 20 × log10(distance), with under 1 m treated as 1 m. */
export function distanceLossDb(distanceM: number): number {
  return 20 * Math.log10(clampDistanceM(distanceM))
}

/** The distance the formulas actually use, in metres: under 1 m counts as 1 m. */
export function effectiveDistanceM(distanceM: number): number {
  return clampDistanceM(distanceM)
}

/**
 * Total SPL in dB from several speakers: 10 × log10(Σ 10^(L/10)).
 * Levels of null (speakers with no output) are left out. Returns null if
 * nothing is left.
 */
export function combineLevelsDb(levelsDb: readonly (number | null)[]): number | null {
  const present = levelsDb.filter((l): l is number => l !== null)
  if (present.length === 0) return null
  const totalPower = present.reduce((sum, l) => sum + 10 ** (l / 10), 0)
  return 10 * Math.log10(totalPower)
}

export interface DelayInputs {
  /** Distance from the main speakers to the listener, in metres. */
  mainDistanceM: number
  /** Distance from the delay speaker to the same listener, in metres. */
  delayDistanceM: number
  /** Air temperature, in °C. */
  temperatureC: number
  /** Precedence offset, in ms. */
  offsetMs: number
}

export interface DelayResult {
  /** Delay to set on the delay speaker, in ms. Never negative. */
  delayMs: number
  /** True if the formula gave less than 0 ms and the result was raised to 0. */
  clamped: boolean
}

/**
 * Delay for a delay speaker, in ms:
 * (main distance − delay distance) ÷ c × 1000 + offset, never below 0.
 */
export function delayTime({ mainDistanceM, delayDistanceM, temperatureC, offsetMs }: DelayInputs): DelayResult {
  const raw = arrivalGapMs(mainDistanceM, delayDistanceM, temperatureC) + offsetMs
  return raw < 0 ? { delayMs: 0, clamped: true } : { delayMs: raw, clamped: false }
}

/**
 * How much later the main speakers' sound arrives than the delay speaker's,
 * in ms, before the offset: (main distance − delay distance) ÷ c × 1000.
 * Negative when the delay speaker is the further one.
 */
export function arrivalGapMs(mainDistanceM: number, delayDistanceM: number, temperatureC: number): number {
  return ((mainDistanceM - delayDistanceM) / speedOfSound(temperatureC)) * 1000
}

export interface WavefrontInputs {
  /** Time since the speaker started its sound, in ms. */
  elapsedMs: number
  temperatureC: number
  /** Height of the speaker above the floor, in metres. */
  speakerHeightM: number
  /** Ear height the ring is drawn at, in metres. */
  earHeightM: number
}

/**
 * How far out across the floor plan a speaker's sound has reached at ear
 * height, in metres, after a time. The sound has travelled c × t ÷ 1000
 * in a straight (3D) line, so across the plan that is
 * √((c × t ÷ 1000)² − (speaker height − ear height)²).
 * Null before the sound starts or before it has come down (or up) to ear height.
 */
export function wavefrontRadiusM({ elapsedMs, temperatureC, speakerHeightM, earHeightM }: WavefrontInputs): number | null {
  if (elapsedMs < 0) return null
  const travelledM = (speedOfSound(temperatureC) * elapsedMs) / 1000
  const heightGapM = speakerHeightM - earHeightM
  const squared = travelledM * travelledM - heightGapM * heightGapM
  return squared < 0 ? null : Math.sqrt(squared)
}

export interface PowerInputs {
  /** Level wanted at the listener, in dB SPL. */
  targetSplDb: number
  /** Speaker sensitivity (1 W / 1 m), in dB. */
  sensitivityDb: number
  /** Distance from speaker to listener, in metres. Under 1 m counts as 1 m. */
  distanceM: number
  /** Spare level above the target, in dB. Defaults to DEFAULT_HEADROOM_DB. */
  headroomDb?: number
}

/**
 * Amplifier power in watts to reach a target SPL with headroom:
 * 10 ^ ((target + headroom − sensitivity + 20 × log10(distance)) ÷ 10).
 */
export function amplifierPowerW({
  targetSplDb,
  sensitivityDb,
  distanceM,
  headroomDb = DEFAULT_HEADROOM_DB,
}: PowerInputs): number {
  const neededDb = targetSplDb + headroomDb - sensitivityDb + 20 * Math.log10(clampDistanceM(distanceM))
  return 10 ** (neededDb / 10)
}

/** Power in watts after raising the level by increaseDb: start × 10^(increase ÷ 10). */
export function powerForLevelIncreaseW(startPowerW: number, increaseDb: number): number {
  return startPowerW * 10 ** (increaseDb / 10)
}

/**
 * Amplitude ratio for a level change in dB: 10 ^ (dB ÷ 20). This scales a
 * signal (for example an audio gain), where power ratios use ÷ 10.
 * +6 dB is about twice the amplitude; −20 dB is a tenth.
 */
export function dbToAmplitude(levelDb: number): number {
  return 10 ** (levelDb / 20)
}

/**
 * Level lost at the edge of a speaker's coverage angle, in dB. Makers quote
 * the coverage angle as the angle between the two points 6 dB down.
 */
export const COVERAGE_EDGE_DB = -6

/** The most a speaker can lose off axis, in dB: real speakers still leak sound behind them. */
export const OFF_AXIS_FLOOR_DB = -20

export interface OffAxisInputs {
  /** How far the listener is to the side of where the speaker points, seen from above, in degrees (0 to 180). */
  horizontalOffDeg: number
  /** How far the listener is above or below where the speaker points, in degrees. */
  verticalOffDeg: number
  /** The speaker's horizontal coverage angle (edge to edge), in degrees. */
  coverageHorizontalDeg: number
  /** The speaker's vertical coverage angle (edge to edge), in degrees. */
  coverageVerticalDeg: number
}

/**
 * Off-axis loss in dB, added to the level from splAtDistanceDb:
 * −6 × [ (θh ÷ (H/2))² + (θv ÷ (V/2))² ], never below OFF_AXIS_FLOOR_DB.
 *
 * 0 dB straight ahead, exactly −6 dB at the edge of the coverage angle
 * (the spec-sheet definition), and steeper beyond it.
 */
export function offAxisLossDb({ horizontalOffDeg, verticalOffDeg, coverageHorizontalDeg, coverageVerticalDeg }: OffAxisInputs): number {
  const h = horizontalOffDeg / (coverageHorizontalDeg / 2)
  const v = verticalOffDeg / (coverageVerticalDeg / 2)
  return Math.max(COVERAGE_EDGE_DB * (h * h + v * v), OFF_AXIS_FLOOR_DB)
}
