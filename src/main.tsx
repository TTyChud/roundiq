import { useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import * as Dialog from '@radix-ui/react-dialog'
import * as Tabs from '@radix-ui/react-tabs'
import { ArrowRight, ChartNoAxesCombined, Check, ChevronLeft, CircleHelp, Download, FileUp, LayoutDashboard, Pause, Play, RotateCcw, Shield, Swords, X } from 'lucide-react'
import clsx from 'clsx'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import './style.css'
import demoData from './ascent.json'
import demoUrl from './ascent.json?url'
import { report, validateReplay, type Round, type Replay } from './engine'
import { BuyCard, PatternCard } from './Insights'
import { TacticalMap } from './TacticalMap'
import { Tournament } from './Tournament'

const demo = validateReplay(demoData)
const number = (n: number) => String(n).padStart(2, '0')
const percent = new Intl.NumberFormat('en-US', { style: 'percent' }).format

function Modal({ label, icon, children, onOpen }: { label: string, icon: ReactNode, children: ReactNode, onOpen: () => void }) {
  return <Dialog.Root onOpenChange={open => { if (open) onOpen() }}>
    <Dialog.Trigger className="secondary" aria-label={label}>{icon}{label === 'Import replay' && <span>{label}</span>}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="overlay"/>
      <Dialog.Content className="modal" aria-describedby={undefined}>
        <Dialog.Title>{label}</Dialog.Title><Dialog.Close className="close" aria-label="Close"><X/></Dialog.Close>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

function ReplayFile({ load }: { load: (replay: Replay) => void }) {
  const [file, setFile] = useState<Replay | null>(null)
  const [error, setError] = useState('')
  async function readFile(input: File) {
    setFile(null)
    setError('')
    try {
      if (input.size > 100_000) throw Error('Select a JSON replay under 100 KB.')
      setFile(validateReplay(JSON.parse(await input.text())))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load replay.')
    }
  }
  return <>
    <p>Load a completed 12-round Ascent defense half. Files stay in your browser. Use the example format, not a raw game replay.</p>
    <a download="ascent.json" href={demoUrl}><Download size={16}/>Download example JSON</a>
    <p>Each round starts with credits, team plan (Pistol, Save, Light or Full), utility budget and an optional carried weapon. Record the first committed route and opening utility lane (A, B or Mid; null for no utility), entry time in seconds, and whether defenders won. Set simulated to false for recorded data.</p>
    <input type="file" aria-label="Replay JSON" accept=".json,application/json" onChange={e => { const f = e.target.files?.[0]; if (f) void readFile(f) }}/>
    {error && <p className="loss" role="alert">{error}</p>}
    <div className="actions"><Dialog.Close className="secondary" onClick={() => load(demo)}>Restore demo</Dialog.Close><Dialog.Close className="primary" disabled={!file} onClick={() => file && load(file)}>Start replay</Dialog.Close></div>
  </>
}

function About() {
  return <>
    <h3>Tournament scouting</h3>
    <p>Filter SEN City Classic 2026 by team, map, side and weapon. Select an evidence row’s Open button for recorded gear, first kill and plant time. Step through the map or press Play to see forecasts before results. These are historical VLR.gg logs, not a live feed. Equipment is possession, not necessarily a purchase. Early picks are first kills in the first 20 seconds.</p>
    <h3>Training replay</h3>
    <p>Training and Accuracy use a separate Ascent simulation or an imported half. Select any round to rewind or skip. Play reveals a new round every six seconds. The tournament logs do not report first committed routes or opening utility.</p>
    <h3>Attack forecast</h3><p>The three routes describe the first committed push, not the final plant. Each route starts with 0.7 votes. Each completed round adds one vote, and previous votes lose 10% of their weight. A call needs two observed rounds and a five-point lead. The map is schematic; dashed lines are illustrative.</p>
    <h3>Buy plan</h3><p>Uses the recorded team plan, starting credits and utility budget. Assumes fresh shields, no teammate drops and a death on loss with no kill income. Light and save rounds reserve funds for a Vandal, heavy shields and the same utility budget where possible. Prices are a fixed training scenario, not a live shop.</p>
    <h3>Accuracy</h3><p>Each prediction uses only earlier rounds. Accuracy excludes rounds with no call. Small samples can be misleading.</p>
  </>
}

function Performance({ history, review }: { history: Round[], review: (i: number) => void }) {
  const { rows, attempts, correct } = report(history)
  return <section className="panel performance">
    <div className="panel-heading"><h2><ChartNoAxesCombined/>Forecast accuracy</h2><span>{attempts ? percent(correct / attempts) : 'No calls yet'}</span></div>
    <p>{correct} of {attempts} calls correct · {history.length - attempts} rounds without a call. Select a round to review its forecast.</p>
    <div className="table-wrap"><table>
      <thead><tr><th>Round</th><th>Call</th><th>Actual</th><th>Entry</th><th>Result</th></tr></thead>
      <tbody>{rows.map(({ lead, chance, correct, route, won, entry }, i) => <tr key={i}>
        <td><button onClick={() => review(i)}>{number(i + 1)} <ArrowRight size={14}/></button></td>
        <td className={!lead ? '' : correct ? 'win' : 'loss'}>{lead ? `${lead} · ${percent(chance!)}` : '—'}</td>
        <td>{route}</td><td>{entry}s</td><td className={won ? 'win' : 'loss'}>{won ? 'Won' : 'Lost'}</td>
      </tr>)}</tbody>
    </table></div>
    {!rows.length && <p>Advance the replay to reveal results.</p>}
  </section>
}

function Timeline({ history, seek }: { history: Round[], seek: (i: number) => void }) {
  return <section className="panel timeline">
    <div className="timeline-head"><h2>Round timeline</h2><div className="legend"><span>Won</span><span>Lost</span><span>Current</span></div></div>
    <div className="track">{Array.from({ length: 12 }, (_, i) => {
      const r = history[i]
      const current = i === history.length
      const outcome = r ? `${r.won ? 'Won' : 'Lost'} · ${r.route}` : current ? 'Buy phase' : 'Unrevealed'
      return <button key={i} className={clsx(r && (r.won ? 'won' : 'lost'), current && 'current')} title={outcome} aria-current={current ? 'step' : undefined} aria-label={`Round ${i + 1}: ${outcome}`} onClick={() => seek(i)}>
        {r && (r.won ? <Check/> : <X/>)}{number(i + 1)}
      </button>
    })}</div>
  </section>
}

function App() {
  const [replay, setReplay] = useState(demo)
  const [index, setIndex] = useState(8)
  const [playing, setPlaying] = useState(false)
  const [view, setView] = useState('scout')
  const history = replay.rounds.slice(0, index)
  const round = replay.rounds[index]
  const wins = history.filter(r => r.won).length
  const pause = () => setPlaying(false)
  function seek(i: number) {
    pause()
    setIndex(i)
    setView('desk')
  }
  function load(data: Replay) {
    setReplay(data)
    seek(data === demo ? 8 : 0)
  }
  useEffect(() => {
    if (!playing) return
    const id = window.setTimeout(() => {
      setIndex(index + 1)
      if (index + 1 === replay.rounds.length) setPlaying(false)
    }, 6000)
    return () => window.clearTimeout(id)
  }, [playing, index, replay])

  return <Tabs.Root value={view} onValueChange={tab => { pause(); setView(tab) }}>
    <header><div className="wrap top">
      <div className="brand"><svg width="34" height="32" viewBox="0 0 34 32" fill="currentColor" aria-hidden="true"><path d="M2 1H22L31 10L20 21H12L23 10L20 7H8L2 13Z M2 17L10 9H18L2 25Z M12 24H21L28 31H19Z"/></svg>Round<span>IQ</span></div>
      <Tabs.List aria-label="Dashboard"><Tabs.Trigger value="scout"><Swords/>Scouting</Tabs.Trigger><Tabs.Trigger value="desk"><LayoutDashboard/>Training</Tabs.Trigger><Tabs.Trigger value="model"><ChartNoAxesCombined/>Accuracy</Tabs.Trigger></Tabs.List>
      <div className="tools"><Modal label="Import replay" icon={<FileUp/>} onOpen={pause}><ReplayFile load={load}/></Modal><Modal label="How it works" icon={<CircleHelp/>} onOpen={pause}><About/></Modal></div>
    </div></header>
    <main className="wrap">
      <Tabs.Content value="scout"><Tournament/></Tabs.Content>
      {view !== 'scout' && <><div className="overview">
        <div className="round-title" aria-live="polite"><div className="eyebrow"><i/>{replay.simulated ? 'Simulated replay' : 'Recorded replay'}</div><h1>{round ? `Round ${number(index + 1)}` : 'Half over'}{round && <small>Buy phase</small>}</h1></div>
        <div className="score"><span className="win"><Shield/>Defenders</span><b className="win">{wins}</b><em>:</em><b className="loss">{index - wins}</b><span className="loss">Attackers<Swords/></span></div>
        <div className="controls">
          <button className="secondary" disabled={!index} onClick={() => seek(index - 1)} aria-label="Previous round"><ChevronLeft/></button>
          {round && <button className="secondary" title={playing ? 'Pause' : 'Play every 6 seconds'} aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>{playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}</button>}
          <button className="primary" onClick={() => seek(round ? index + 1 : 0)}>{round ? <>{index === 11 ? 'Finish half' : 'Next round'}<ArrowRight/></> : <>Restart<RotateCcw/></>}</button>
        </div>
      </div>
      <Tabs.Content value="desk">{round ? <div className="grid"><TacticalMap history={history}/><aside><BuyCard round={round} history={history}/><PatternCard history={history}/></aside></div> : <Performance history={history} review={seek}/>}</Tabs.Content>
      <Tabs.Content value="model"><Performance history={history} review={seek}/></Tabs.Content>
      <Timeline history={history} seek={seek}/></>}
    </main>
  </Tabs.Root>
}

createRoot(document.getElementById('root')!).render(<App/>)
