import { dbToAmplitude } from '../acoustics/acoustics'

/**
 * Headphone demo of the precedence effect, using the browser's Web Audio API.
 *
 * The same short burst plays twice: the "main speaker" in the left ear and
 * the "delay speaker" in the right ear, which can arrive earlier or later
 * and be louder or quieter. Sweeping the arrival difference lets you hear the
 * sound jump sides, fuse into one sound from the main side, then split into
 * an echo.
 */

/** Seconds between bursts. */
export const BURST_PERIOD_S = 0.5

/** Length of one burst, in seconds. Short and sharp, like a click or a clap. */
const BURST_LENGTH_S = 0.006

/** Longest arrival difference the sliders can reach, in seconds (both ways). */
const MAX_DELAY_S = 0.2

/** How quickly slider changes glide into place, in seconds, to avoid clicks. */
const GLIDE_S = 0.01

export interface DemoParams {
  /** How much later the delay speaker (right) arrives than the main (left), in ms. Negative: it arrives first. */
  delayArrivesLaterByMs: number
  /** Delay speaker level relative to the main, in dB. */
  delayLouderByDb: number
  /** Overall volume, 0 to 1. */
  volume: number
}

/**
 * One period of the sound: a short burst of noise that dies away, then silence.
 * The noise comes from a fixed seed, so it sounds the same every time.
 */
export function makeBurstBuffer(context: BaseAudioContext): AudioBuffer {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.round(BURST_PERIOD_S * rate), rate)
  const data = buffer.getChannelData(0)
  const burstSamples = Math.round(BURST_LENGTH_S * rate)
  let seed = 12345
  for (let i = 0; i < burstSamples; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648
    const noise = (seed / 2147483648) * 2 - 1
    const fade = 1 - i / burstSamples
    data[i] = noise * fade * fade
  }
  return buffer
}

/** The audio graph: one source, split to a left path (main) and a right path (delay speaker). */
export class PrecedenceGraph {
  readonly source: AudioBufferSourceNode
  private readonly mainDelay: DelayNode
  private readonly delaySpeakerDelay: DelayNode
  private readonly delaySpeakerGain: GainNode
  private readonly master: GainNode
  private readonly context: BaseAudioContext

  constructor(context: BaseAudioContext, params: DemoParams) {
    this.context = context
    this.source = context.createBufferSource()
    this.source.buffer = makeBurstBuffer(context)
    this.source.loop = true

    this.master = context.createGain()
    this.master.connect(context.destination)

    // Main speaker: left ear.
    this.mainDelay = context.createDelay(MAX_DELAY_S)
    const left = context.createStereoPanner()
    left.pan.value = -1
    this.source.connect(this.mainDelay).connect(left).connect(this.master)

    // Delay speaker: right ear, with its own level.
    this.delaySpeakerDelay = context.createDelay(MAX_DELAY_S)
    this.delaySpeakerGain = context.createGain()
    const right = context.createStereoPanner()
    right.pan.value = 1
    this.source.connect(this.delaySpeakerDelay).connect(this.delaySpeakerGain).connect(right).connect(this.master)

    this.set(params, false)
  }

  /** Apply new slider values. With glide, changes ease in over 10 ms so they don't click. */
  set(params: DemoParams, glide = true): void {
    const laterS = clamp(params.delayArrivesLaterByMs / 1000, -MAX_DELAY_S, MAX_DELAY_S)
    // Only ever delay one side: the one that should arrive second.
    this.to(this.mainDelay.delayTime, Math.max(-laterS, 0), glide)
    this.to(this.delaySpeakerDelay.delayTime, Math.max(laterS, 0), glide)
    this.to(this.delaySpeakerGain.gain, dbToAmplitude(params.delayLouderByDb), glide)
    this.to(this.master.gain, clamp(params.volume, 0, 1), glide)
  }

  private to(param: AudioParam, value: number, glide: boolean): void {
    if (glide) param.setTargetAtTime(value, this.context.currentTime, GLIDE_S / 3)
    else param.value = value
  }
}

/** Plays the demo through the speakers or headphones. Create it from a click, so the browser allows sound. */
export class PrecedenceDemo {
  private context: AudioContext | null = null
  private graph: PrecedenceGraph | null = null

  get playing(): boolean {
    return this.graph !== null
  }

  start(params: DemoParams): void {
    if (this.graph) return
    this.context ??= new AudioContext()
    void this.context.resume()
    this.graph = new PrecedenceGraph(this.context, params)
    this.graph.source.start()
  }

  update(params: DemoParams): void {
    this.graph?.set(params)
  }

  stop(): void {
    this.graph?.source.stop()
    this.graph = null
  }

  close(): void {
    this.stop()
    void this.context?.close()
    this.context = null
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}
