import { describe, expect, it } from 'vitest'
import example from '../../data/speakers.example.json'
import { mergeLibrary, parseSpeakerLibrary, type SpeakerModel } from './speakerLibrary'

const good = {
  id: 'test-1',
  manufacturer: 'Test',
  model: 'T1',
  description: 'A test speaker',
  sensitivityDb: 95,
  powerContinuousW: 200,
  maxSplDb: 120,
  impedanceOhms: 8,
  coverageHorizontalDeg: 90,
  coverageVerticalDeg: 60,
}

const fileWith = (...speakers: unknown[]) => JSON.stringify({ speakers })

describe('parseSpeakerLibrary', () => {
  it('reads the example file with nothing skipped', () => {
    const result = parseSpeakerLibrary(JSON.stringify(example))
    expect(result.problem).toBeNull()
    expect(result.skipped).toEqual([])
    expect(result.models.map((m) => m.model)).toEqual(['EX-12', 'EX-15', 'EX-C4'])
  })

  it('accepts a bare list as well as { speakers: [...] }', () => {
    expect(parseSpeakerLibrary(JSON.stringify([good])).models).toHaveLength(1)
  })

  it('skips a speaker with a silly value, keeps the rest, and says why', () => {
    const result = parseSpeakerLibrary(fileWith(good, { ...good, id: 'bad', model: 'Loud', sensitivityDb: 900 }))
    expect(result.models.map((m) => m.id)).toEqual(['test-1'])
    expect(result.skipped).toHaveLength(1)
    expect(result.skipped[0].label).toContain('Loud')
    expect(result.skipped[0].reasons[0]).toMatch(/sensitivityDb is 900 dB, outside 70 to 120/)
  })

  it('skips a speaker with a missing field', () => {
    const { powerContinuousW: _, ...noPower } = good
    const result = parseSpeakerLibrary(fileWith(noPower))
    expect(result.models).toEqual([])
    expect(result.skipped[0].reasons).toContain('powerContinuousW is missing')
  })

  it('skips a number written as text', () => {
    const result = parseSpeakerLibrary(fileWith({ ...good, maxSplDb: '120' }))
    expect(result.skipped[0].reasons).toContain('maxSplDb must be a number')
  })

  it('skips zero or negative power', () => {
    expect(parseSpeakerLibrary(fileWith({ ...good, powerContinuousW: 0 })).skipped).toHaveLength(1)
    expect(parseSpeakerLibrary(fileWith({ ...good, powerContinuousW: -5 })).skipped).toHaveLength(1)
  })

  it('skips a second speaker with the same id', () => {
    const result = parseSpeakerLibrary(fileWith(good, { ...good, model: 'Copy' }))
    expect(result.models).toHaveLength(1)
    expect(result.skipped[0].reasons[0]).toMatch(/same|already uses/)
  })

  it('counts ids that differ only by spaces at the ends as the same id', () => {
    const result = parseSpeakerLibrary(fileWith(good, { ...good, id: ` ${good.id} `, model: 'Copy' }))
    expect(result.models).toHaveLength(1)
    expect(result.skipped).toHaveLength(1)
  })

  it('gives a whole-file message for broken JSON, a missing list or an empty list', () => {
    expect(parseSpeakerLibrary('{ not json').problem).toMatch(/not valid JSON/)
    expect(parseSpeakerLibrary('{"things": []}').problem).toMatch(/"speakers" list/)
    expect(parseSpeakerLibrary('{"speakers": []}').problem).toMatch(/empty/)
    expect(parseSpeakerLibrary('42').problem).toMatch(/"speakers" list/)
  })

  it('never throws, whatever it is given', () => {
    for (const text of ['', 'null', '[null, 1, "x"]', '{"speakers": [[]]}']) {
      expect(() => parseSpeakerLibrary(text)).not.toThrow()
    }
  })
})

describe('mergeLibrary', () => {
  const a = { ...good, id: 'a' } as SpeakerModel
  const b = { ...good, id: 'b' } as SpeakerModel

  it('adds new models and replaces ones with the same id', () => {
    const newA = { ...a, model: 'A mk2' }
    expect(mergeLibrary([a, b], [newA, { ...good, id: 'c' } as SpeakerModel]).map((m) => `${m.id}:${m.model}`)).toEqual([
      'a:A mk2',
      'b:T1',
      'c:T1',
    ])
  })
})
