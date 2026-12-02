import { describe, expect, it } from 'vitest'
import { EXAMPLE_MODELS } from './room'
import { speakerWarnings } from './warnings'

const ex12 = EXAMPLE_MODELS.find((m) => m.model === 'EX-12')!

describe('speakerWarnings', () => {
  it('has nothing to say at or below rated power', () => {
    expect(speakerWarnings(ex12, 30)).toEqual([])
    expect(speakerWarnings(ex12, ex12.powerContinuousW)).toEqual([])
  })

  it('warns above rated continuous power', () => {
    expect(speakerWarnings(ex12, 301)[0]).toMatch(/above its rated 300 W/)
  })

  it('warns when the level at 1 m passes the max SPL', () => {
    const warnings = speakerWarnings(ex12, 400)
    expect(warnings).toHaveLength(2)
    expect(warnings[1]).toMatch(/max SPL/)
  })

  it('has nothing to say for a speaker that is off', () => {
    expect(speakerWarnings(ex12, 0)).toEqual([])
  })
})
