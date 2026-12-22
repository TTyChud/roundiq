import { describe, expect, it } from 'vitest'
import { games, plantForecast, scout, type Filters } from '../src/scouting'

const selection: Filters = { team: '100T', side: 'Defense', map: 'All maps', weapon: 'Operator' }

describe('SEN City Classic 2026', () => {
  it('covers the eight series including both grand final results and overtime', () => {
    expect(new Set(games.map(g => new URL(g.source).pathname)).size).toBe(8)
    expect(games.flatMap(g => g.rounds)).toHaveLength(441)
    const final = games.filter(g => g.stage === 'Grand final')
    expect(final.map(g => [g.map, ...g.teams.map(t => g.rounds.filter(r => r.winner === t).length)])).toEqual([['Lotus',13,5],['Corrode',13,10]])
    expect(games.some(g => g.rounds.length === 36)).toBe(true)
  })
  it('keeps the two sides separate and counts one round per team even with multiple holders', () => {
    const defense = scout(selection)
    expect(defense.rows).toHaveLength(71)
    expect(defense.held).toHaveLength(32)
    expect(defense.leaders).toEqual([['Cryocells', 32]])
    expect(defense.kills).toHaveLength(12)
    expect(defense.early).toHaveLength(7)
    const attack = scout({ ...selection, map:'Corrode', side:'Attack' })
    expect(attack.held.length).toBeLessThan(attack.leaders.reduce((sum, [,n]) => sum + n, 0))
    expect(attack.rows.every(r => r.game.map === 'Corrode' && r.game.rounds[r.index].attack === '100T')).toBe(true)
  })
  it('attributes the opener to the recorded kill source, not just the starting gun', () => {
    const result = scout({ ...selection, team:'FNC', side:'Attack', map:'Corrode', weapon:'Classic' })
    const pistol = result.rows.find(r => r.game.stage === 'Grand final' && r.index === 0)!
    expect(pistol.holders).toContain('marteen')
    expect(pistol.opener).toBe(false)
    expect(pistol.game.rounds[0].source).toBe('Headhunter')
  })
  it('uses only past plants by this attacker, ignoring no-plants and future results', () => {
    const lotus = games.find(g => g.map === 'Lotus' && g.stage === 'Grand final')!
    expect(plantForecast(lotus, 3).lead).toBeNull()
    expect(plantForecast(lotus, 4).lead).toBe('A')
    expect(plantForecast(lotus, 10).plants).toBe(9)
    expect(plantForecast(lotus, 12).plants).toBe(0)
    expect(plantForecast(games[1], 0).values.map(s => s.site)).toEqual(['A','B'])
  })
})
