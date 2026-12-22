import { z } from 'zod'

export const routes = ['A', 'Mid', 'B'] as const
export type Route = typeof routes[number]
export const guns = { Vandal: 2900, Bulldog: 2050, Spectre: 1600, Stinger: 1100, Sheriff: 800, Ghost: 500, Classic: 0 }
const gunNames = Object.keys(guns) as (keyof typeof guns)[]
const route = z.enum(routes)
const round = z.object({
  credits: z.int().min(0).max(9000),
  team: z.enum(['Pistol', 'Save', 'Light', 'Full']),
  utility: z.int().min(0).max(1500),
  weapon: z.enum(gunNames).optional(),
  route,
  firstUtility: route.nullable(),
  entry: z.int().min(0).max(100),
  won: z.boolean()
})

export type Round = z.infer<typeof round>
const replay = z.object({
  map: z.literal('Ascent'),
  simulated: z.boolean().default(false),
  rounds: z.array(round).length(12)
}).refine(data => data.rounds.every((r, i) => (r.team === 'Pistol') === (i === 0)),
  'Use Pistol only for the first round.')
export type Replay = z.infer<typeof replay>

export function validateReplay(data: unknown): Replay {
  const result = replay.safeParse(data)
  if (!result.success) {
    const { path, message } = result.error.issues[0]
    const label = typeof path[1] === 'number' ? `Round ${path[1] + 1} ${String(path[2] ?? '')}` : path.join('.')
    throw Error(label ? `${label}: ${message}` : message)
  }
  return result.data
}

// A symmetric prior keeps rare routes possible; older observations lose 10% per round.
export function forecast(history: Round[]) {
  const weights = { A: 0, Mid: 0, B: 0 }
  const counts = { ...weights }
  for (const { route } of history) {
    for (const site of routes) weights[site] *= 0.9
    weights[route]++
    counts[route]++
  }
  const total = Object.values(weights).reduce((a, b) => a + b, 0) + 3 * 0.7
  const probabilities = Object.fromEntries(routes.map(site => [site, (weights[site] + 0.7) / total])) as Record<Route, number>
  const [first, second] = [...routes].sort((a, b) => probabilities[b] - probabilities[a])
  const lead = history.length >= 2 && probabilities[first] - probabilities[second] >= 0.05 ? first : null
  return { probabilities, counts, lead }
}

export function patterns(history: Round[]) {
  const found: { icon: 'timer' | 'repeat' | 'split', title: string, text: string }[] = []
  for (const site of routes) {
    const hits = history.filter(r => r.route === site)
    const fast = hits.filter(r => r.entry <= 15).length
    if (fast >= 2) found.push({ icon: 'timer', title: `Fast ${site} hits`, text: `${fast} of ${hits.length} ${site} pushes started within 15 seconds.` })
    const opens = history.filter(r => r.firstUtility === site)
    const away = opens.filter(r => r.route !== site).length
    if (away >= 2) found.push({ icon: 'split', title: `Possible ${site} fakes`, text: `Attackers went elsewhere after opening with utility at ${site} in ${away} of ${opens.length} rounds.` })
  }
  const last = history.at(-1)?.route
  let streak = 0
  for (let i = history.length - 1; i >= 0 && history[i].route === last; i--) streak++
  if (streak >= 2) found.unshift({ icon: 'repeat', title: `${last} pressure`, text: `Attackers committed to ${last} for ${streak} rounds in a row.` })
  return found
}

export function holdAdvice(lead: Route | null, history: Round[]) {
  if (!lead) return 'Keep a balanced setup until one route stands out.'
  const quick = history.filter(r => r.route === lead && r.entry <= 15).length
  const call = lead === 'Mid' ? 'Contest Mid' : `Reinforce ${lead}`
  return `${call}. ${quick >= 2 ? 'Have stall utility ready for an early push.' : 'Keep a flex player ready to rotate.'}`
}

// Plan for a loss without kill/plant income, using the streak before this buy.
export function buyPlan({ credits, team, utility, weapon = 'Classic' }: Pick<Round, 'credits' | 'team' | 'utility' | 'weapon'>, history: Round[]) {
  const last = history.length === 11
  const income = history.at(-1)?.won !== false ? 1900 : history.at(-2)?.won !== false ? 2400 : 2900
  const target = guns.Vandal + 1000 + utility
  const reserve = !last && ['Light', 'Save'].includes(team) ? Math.max(0, target - income) : 0
  const budget = Math.max(0, credits - reserve)
  const save = team === 'Save' && !last
  const pistol = team === 'Pistol'
  const utilitySpend = Math.min(utility, budget)
  const available = budget - utilitySpend
  const choices = pistol || save ? (['Ghost', 'Classic'] as const) : gunNames
  const gun = choices.find(name => guns[name] <= guns[weapon] || guns[name] + (pistol ? 0 : 400) <= available) ?? 'Classic'
  const keep = guns[gun] <= guns[weapon]
  const cost = keep ? 0 : guns[gun]
  const armor = available - cost >= 1000 && !save ? 1000 : available - cost >= 400 ? 400 : 0
  const remaining = credits - cost - armor - utilitySpend
  const label = last ? 'Last round' : pistol ? 'Pistol' : save ? 'Save' : (keep ? weapon : gun) === 'Vandal' && armor === 1000 ? 'Full buy' : 'Light buy'
  const next = last ? null : Math.min(9000, remaining + income)
  return { gun: keep ? weapon : gun, keep: keep && weapon !== 'Classic', cost, armor, utilitySpend, remaining, label, next, target }
}

// Score each prediction against the result only after that round is revealed.
export function report(history: Round[]) {
  const rows = history.map((round, i) => {
    const { lead, probabilities } = forecast(history.slice(0, i))
    return { ...round, lead, chance: lead ? probabilities[lead] : null, correct: lead === round.route }
  })
  const attempts = rows.filter(r => r.lead).length
  const correct = rows.filter(r => r.correct).length
  return { rows, attempts, correct }
}
