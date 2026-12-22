import { describe, expect, it } from 'vitest'
import demo from '../src/ascent.json'
import { buyPlan, forecast, patterns, report, validateReplay, type Round } from '../src/engine'

const { rounds } = validateReplay(demo)
const full = rounds[8]

describe('replay', () => {
  it('rejects partial halves, invalid lanes, bad credits, and missing outcomes', () => {
    expect(() => validateReplay({ ...demo, rounds: rounds.slice(1) })).toThrow()
    for (const change of [{ route: 'C' }, { credits: -1 }, { won: undefined }, { weapon: 'constructor' }]) {
      expect(() => validateReplay({ ...demo, rounds: [{ ...rounds[0], ...change }, ...rounds.slice(1)] })).toThrow('Round 1')
    }
  })
  it('abstains on little evidence and follows changes in route preference', () => {
    expect(forecast([]).lead).toBeNull()
    expect(forecast(rounds.slice(0, 2)).lead).toBeNull()
    const { probabilities, lead } = forecast([rounds[0], rounds[0], rounds[1], rounds[1], rounds[1]])
    expect(lead).toBe('B')
    expect(probabilities.A + probabilities.B + probabilities.Mid).toBeCloseTo(1)
    expect(probabilities.Mid).toBeGreaterThan(0)
  })
  it('scores only previous calls even when the observed route changes', () => {
    const prior = [rounds[0], rounds[0]]
    const hit = report([...prior, rounds[0]])
    const miss = report([...prior, rounds[1]])
    expect(hit).toMatchObject({ attempts: 1, correct: 1 })
    expect(miss).toMatchObject({ attempts: 1, correct: 0 })
    expect(hit.rows[2].chance).toBe(miss.rows[2].chance)
    expect(miss.rows[2].lead).toBe('A')
  })
  it('distinguishes repeat pressure, fast entries and possible fakes', () => {
    const signals = patterns(rounds.slice(0, 8))
    expect(signals.map(s => s.title)).toEqual(['A pressure', 'Fast A hits', 'Possible B fakes'])
    expect(signals[1].text).toContain('4 of 5')
    expect(signals[2].text).toContain('3 of 5')
  })
})

describe('economy', () => {
  it('budgets a pistol round and a full buy', () => {
    expect(buyPlan(rounds[0], [])).toMatchObject({ gun: 'Ghost', remaining: 0 })
    expect(buyPlan(full, rounds.slice(0, 8))).toMatchObject({ gun: 'Vandal', armor: 1000, remaining: 200, next: 2100 })
  })
  it('retains a carried rifle and caps income at 9,000', () => {
    expect(buyPlan({ ...rounds[3], credits: 9000 }, rounds.slice(0, 3))).toMatchObject({ gun: 'Vandal', cost: 0, keep: true, next: 9000 })
  })
  it('protects the next buy across loss streaks but not halftime', () => {
    const light: Round = { ...full, credits: 4000, team: 'Light' }
    const save = buyPlan(light, rounds.slice(0, 2))
    expect(save.next).toBeGreaterThanOrEqual(save.target)
    expect(save.next).toBe(save.remaining + 2900)
    expect(buyPlan(light, rounds.slice(0, 11))).toMatchObject({ next: null, gun: 'Vandal', armor: 400 })
  })
  it('never overspends or double-charges gear at price thresholds', () => {
    for (const team of ['Save', 'Light', 'Full'] as const) {
      for (const credits of [0, 300, 499, 500, 899, 900, 2499, 2500, 3799, 3800, 4400, 9000]) {
        const plan = buyPlan({ ...full, team, credits }, [rounds[0]])
        expect(plan.remaining).toBeGreaterThanOrEqual(0)
        expect(plan.armor + plan.utilitySpend + plan.cost + plan.remaining).toBe(credits)
      }
    }
  })
})
