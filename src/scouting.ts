import { z } from 'zod'
import data from './sen-city-2026.json'

// The gear tuple follows roster order. A weapon held after the buy isn't necessarily a purchase.
const gameSchema = z.object({
  stage: z.string(), map: z.string(), number: z.number(), source: z.url(),
  teams: z.array(z.string()).length(2),
  roster: z.array(z.object({ name: z.string(), agent: z.string() })).length(10),
  rounds: z.array(z.object({
    attack: z.string(), winner: z.string(), site: z.enum(['A', 'B', 'C']).nullable(), time: z.number().nullable(),
    firstKill: z.string(), opening: z.number(), victim: z.string(), source: z.string(),
    gear: z.array(z.tuple([z.string(), z.string(), z.number()])).length(10)
  }))
})
export type Game = z.infer<typeof gameSchema>
export const games = z.array(gameSchema).parse(data)
export const teams = [...new Set(games.flatMap(g => g.teams))]
export const weapons = [...new Set(games.flatMap(g => g.rounds.flatMap(r => r.gear.map(([gun]) => gun))))].sort()
export type Filters = { team: string, map: string, side: 'Defense' | 'Attack', weapon: string }
export type Evidence = { game: Game, index: number, holders: string[], opener: boolean }

export function scout({ team, map, side, weapon }: Filters) {
  const matches = games.filter(g => g.teams.includes(team) && (map === 'All maps' || g.map === map))
  const rows: Evidence[] = []
  const players = new Map<string, number>()
  for (const game of matches) {
    const start = game.teams.indexOf(team) * 5
    const lineup = game.roster.slice(start, start + 5)
    game.rounds.forEach((round, index) => {
      if ((round.attack === team) !== (side === 'Attack')) return
      const holders = lineup.filter((_, i) => round.gear[start + i][0] === weapon).map(p => p.name)
      for (const name of holders) players.set(name, (players.get(name) ?? 0) + 1)
      // Attribute kills to the logged source, not the loadout (pickups and swaps occur).
      const opener = round.source === weapon && lineup.some(p => p.name === round.firstKill)
      rows.push({ game, index, holders, opener })
    })
  }
  const held = rows.filter(r => r.holders.length)
  const kills = held.filter(r => r.opener)
  const early = kills.filter(r => r.game.rounds[r.index].opening <= 20)
  const won = held.filter(r => r.game.rounds[r.index].winner === team)
  const leaders = [...players].sort((a, b) => b[1] - a[1])
  const series = new Set(matches.map(g => new URL(g.source).pathname)).size
  return { rows, held, kills, early, won, leaders, series }
}

// Predict the plant destination conditional on a plant. Never treat no-plant rounds as a site.
export function plantForecast(game: Game, index: number) {
  const sites = ['Lotus', 'Haven'].includes(game.map) ? ['A', 'B', 'C'] : ['A', 'B']
  const attack = game.rounds[index].attack
  const history = game.rounds.slice(0, index).filter(r => r.attack === attack && r.site)
  const scores = sites.map(site => ({ site, count: history.filter(r => r.site === site).length }))
  const values = scores.map(({ site, count }) => ({ site, count, probability: (count + 1) / (history.length + sites.length) }))
  const [first, second] = [...values].sort((a, b) => b.count - a.count)
  return { values, plants: history.length, lead: history.length >= 3 && first.count > second.count ? first.site : null }
}
