import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, ChartNoAxesColumn, ChevronLeft, ChevronRight, Crosshair, ExternalLink, Pause, Play, ScanEye, ShieldCheck, X } from 'lucide-react'
import { games, plantForecast, scout, teams, weapons, type Evidence, type Filters, type Game } from './scouting'
import './tournament.css'

const pct = new Intl.NumberFormat('en-US', { style: 'percent' }).format
const eventUrl = 'https://www.vlr.gg/event/matches/3265/sen-city-classic-2026/'
const total = games.reduce((sum, g) => sum + g.rounds.length, 0)
const initial: Filters = { team: '100T', side: 'Defense', map: 'All maps', weapon: 'Operator' }

function Review({ game, start, weapon }: { game: Game, start: number, weapon: string }) {
  const [index, setIndex] = useState(start)
  const [playing, setPlaying] = useState(false)
  const [revealed, setRevealed] = useState(true)
  const round = game.rounds[index]
  const last = index === game.rounds.length - 1
  const { values, plants, lead } = plantForecast(game, index)
  const history = game.rounds.slice(0, index + Number(revealed))
  function move(next: number) {
    setIndex(next)
    setRevealed(false)
    setPlaying(false)
  }
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (revealed) {
        setIndex(index + 1)
        setRevealed(false)
      } else {
        setRevealed(true)
        if (last) setPlaying(false)
      }
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [index, last, playing, revealed])

  return <>
    <Dialog.Title>{game.map} · Round {index + 1} of {game.rounds.length}</Dialog.Title>
    <Dialog.Close className="close" aria-label="Close review"><X/></Dialog.Close>
    <div className="review-nav"><a href={game.source} target="_blank" rel="noreferrer">{game.stage} · VLR log <ExternalLink size={14}/></a>
      <div className="controls">
        <button className="secondary" disabled={!index} aria-label="Previous recorded round" onClick={() => move(index - 1)}><ChevronLeft/></button>
        <button className="secondary" disabled={last && revealed} aria-label={playing ? 'Pause replay' : 'Play replay'} onClick={() => setPlaying(!playing)}>{playing ? <Pause/> : <Play/>}</button>
        <button className="secondary" disabled={last} aria-label="Next recorded round" onClick={() => move(index + 1)}><ChevronRight/></button>
      </div>
    </div>
    <div className="forecast-box">
      <b>{round.attack} plant forecast</b><span>{plants} prior plants</span>
      <div className="probabilities">{values.map(v => <div key={v.site} className={v.site === lead ? 'leading' : ''}>{v.site} <strong>{pct(v.probability)}</strong></div>)}</div>
      <p>{lead ? `Prepare a ${lead} retake. ${round.attack} planted there ${values.find(v => v.site === lead)!.count} of ${plants} times.` : 'No clear preference yet. Keep rotations flexible.'}</p>
    </div>
    <div className="outcome">{revealed ? <><b>{round.winner} won · {round.site ? `${round.site} plant at ${round.time}s` : 'No plant'}</b><p>{round.opening}s · {round.firstKill} eliminated {round.victim} with {round.source}.</p></> : <button className="primary" onClick={() => { setRevealed(true); setPlaying(false) }}>Reveal result</button>}</div>
    <div className="lineups">{game.teams.map((team, t) => <div key={team}>
      <h3>{team} · {team === round.attack ? 'Attack' : 'Defense'} <span>{history.filter(r => r.winner === team).length}</span></h3>
      {game.roster.slice(t * 5, t * 5 + 5).map((player, i) => {
        const [gun, armor, bank] = round.gear[t * 5 + i]
        return <div key={player.name}><span>{player.name}<small>{player.agent}</small></span><span className={gun === weapon ? 'highlight' : ''}>{gun}<small>{armor} · {bank.toLocaleString('en-US')}</small></span></div>
      })}
    </div>)}</div>
    <small>Recorded weapon, armor and remaining credits after buy. Forecast assumes a plant and adds one prior per site to this team’s earlier plants on this map. No path or ability data inferred.</small>
  </>
}

function EvidenceList({ result, filters }: { result: Record<'held' | 'kills' | 'early' | 'rows', Evidence[]>, filters: Filters }) {
  const [group, setGroup] = useState('Weapon held')
  const [selected, setSelected] = useState<Evidence | null>(null)
  const groups: Record<string, Evidence[]> = { 'Weapon held': result.held, 'Opening kills': result.kills, 'Early picks': result.early, 'All rounds': result.rows }
  const rows = groups[group]
  return <section className="panel evidence">
    <div className="panel-heading"><h2><ScanEye/>Round evidence · {rows.length}</h2>
      <select aria-label="Evidence subset" value={group} onChange={e => setGroup(e.target.value)}>{Object.keys(groups).map(key => <option key={key}>{key}</option>)}</select>
    </div>
    <div className="table-wrap"><table><thead><tr><th>Match</th><th>Map</th><th>Round</th><th>{filters.weapon} holder</th><th>First kill</th><th>Plant</th><th>{filters.team}</th><th>Review</th></tr></thead>
      <tbody>{rows.map(row => {
        const { game, index, holders } = row
        const r = game.rounds[index]
        const won = r.winner === filters.team
        return <tr key={game.source + index}>
          <td>{game.teams.join(' vs ')}<small>{game.stage}</small></td><td>{game.map}</td><td>{index + 1}</td><td>{holders.join(', ') || '—'}</td>
          <td>{r.firstKill}<small>{r.source} · {r.opening}s</small></td><td>{r.site ? `${r.site} · ${r.time}s` : 'None'}</td>
          <td className={won ? 'win' : 'loss'}>{won ? 'Won' : 'Lost'}</td><td><button onClick={() => setSelected(row)} aria-label={`Review ${game.stage} ${game.map} round ${index + 1}`}>Open <ArrowUpRight/></button></td>
        </tr>
      })}</tbody>
    </table></div>
    {!rows.length && <p>No matching rounds. Choose All rounds or broaden the filters.</p>}
    <Dialog.Root open={!!selected} onOpenChange={open => { if (!open) setSelected(null) }}>
      <Dialog.Portal><Dialog.Overlay className="overlay"/><Dialog.Content aria-describedby={undefined} className="modal review">
        {selected && <Review game={selected.game} start={selected.index} weapon={filters.weapon}/>}
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </section>
}

export function Tournament() {
  const [filters, setFilters] = useState(initial)
  const { team, weapon, side } = filters
  const options = { team: teams, map: ['All maps', ...new Set(games.filter(g => g.teams.includes(team)).map(g => g.map))], side: ['Defense', 'Attack'], weapon: weapons }
  const result = scout(filters)
  const { rows, held, kills, early, won, leaders, series } = result
  const leader = leaders[0]
  const advice = !leader ? `No ${weapon} recorded in these loadouts. Check other weapons before planning a counter.`
    : !kills.length ? `No opening kills with the ${weapon} in this sample. Review the holds before committing extra utility.`
    : early.length * 2 >= kills.length ? `Use recon or a flash before the first duel. ${early.length} of ${kills.length} ${weapon} openers came within 20 seconds.`
    : `Save a smoke for the second contact. ${kills.length - early.length} of ${kills.length} ${weapon} openers came after 20 seconds.`
  return <div className="scouting">
    <div className="event-heading"><div><div className="eyebrow"><i/>Tournament scouting</div><h1>SEN City Classic 2026</h1></div>
      <a href={eventUrl} target="_blank" rel="noreferrer">{games.length} maps · {total} rounds · VLR.gg <ExternalLink size={14}/></a>
    </div>
    <div className="filters">{(Object.keys(options) as (keyof Filters)[]).map(key => <label key={key}>{key}
      <select value={filters[key]} onChange={e => setFilters({ ...filters, ...(key === 'team' && { map: 'All maps' }), [key]: e.target.value })}>
        {options[key].map(label => <option key={label}>{label}</option>)}
      </select>
    </label>)}</div>
    <div className="scout-panels">
      <section className="panel"><div className="panel-heading"><h2><Crosshair/>{weapon} profile</h2><span className="muted">{series} {series === 1 ? 'match' : 'matches'}</span></div>
        <div className="profile"><div className="stats"><div><strong>{pct(held.length / rows.length)}</strong><span>{held.length} of {rows.length} {side.toLowerCase()} rounds</span></div>
          <div><strong>{kills.length}</strong><span>Opening kills</span></div><div><strong>{held.length ? pct(won.length / held.length) : '—'}</strong><span>{won.length}/{held.length} rounds won</span></div></div>
          <p>Counted once per round when at least one {team} player held the weapon after buy. Wins and opening kills use only those rounds.</p>
        </div>
      </section>
      <section className="panel"><div className="panel-heading"><h2><ChartNoAxesColumn/>Weapon holders</h2><span className="muted">Rounds equipped</span></div>
        <div className="bars">{leaders.map(([name, n]) => <div key={name}><b>{name}</b><div><span style={{width:pct(n / held.length)}}/></div><span>{n} / {held.length}</span></div>)}
          {!leader && <p>No recorded holders.</p>}
          {leader && <p>{leader[0]} held the {weapon} in {pct(leader[1] / held.length)} of these rounds. Multiple players can hold one in the same round.</p>}
        </div>
      </section>
    </div>
    <div className="panel coach"><ShieldCheck/><div><strong>Cloud9 preparation</strong><p>{advice} {kills.length > 0 && kills.length < 5 && 'Small sample; verify in the round log.'}</p></div></div>
    <EvidenceList key={JSON.stringify(filters)} result={result} filters={filters}/>
  </div>
}
