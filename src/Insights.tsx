import { Activity, ArrowRightLeft, Coins, Crosshair, Repeat2, Shield, ShieldHalf, ShoppingCart, Timer, Zap } from 'lucide-react'
import { buyPlan, patterns, type Round } from './engine'

const icons = { timer: Timer, split: ArrowRightLeft, repeat: Repeat2 }
const credits = new Intl.NumberFormat('en-US')

function Weapon({ gun }: { gun: string }) {
  const pistol = ['Classic', 'Ghost', 'Sheriff'].includes(gun)
  const compact = ['Spectre', 'Stinger'].includes(gun)
  return <svg viewBox="0 0 148 46" className="weapon" aria-hidden="true" fill="currentColor">
    {pistol ? <g transform="translate(35 2)">
      <path d="M4 5H58L63 10L59 17H31L25 40H9L14 20H5L2 16L6 12Z M29 18H43L39 27H28V24H37L39 20H29Z"/>
      <path d="M10 9H55M17 23H24M16 27H23M15 31H22" stroke="#555e6c" strokeWidth="2"/>
    </g> : <g transform={compact ? 'translate(12 0) scale(.84 1)' : undefined}>
      <path d="M1 13H17L25 16H39V12H48L51 8H65L67 12H90V9H105V13H113V17H135V15H146V22H134V21H112L108 25H85L80 23H44L37 21H26L9 32H1Z"/>
      <path d="M45 22H57L51 39H39ZM67 22H81L84 32L91 41L78 45L71 35Z M56 23V30H68V23H65V28H59V23Z"/>
      <path d="M6 16V27M15 18H36M44 17H66M87 16H106M90 20H106M75 27L80 38" stroke="#636b79" strokeWidth="2"/>
    </g>}
  </svg>
}

export function BuyCard({ round, history }: { round: Round, history: Round[] }) {
  const plan = buyPlan(round, history)
  const Shields = plan.armor === 1000 ? Shield : ShieldHalf
  let reason = 'Match the team buy. Reserve utility and shields before upgrading your gun.'
  if (plan.next === null) reason = 'Spend this round. Credits reset at halftime.'
  else if (round.team === 'Pistol') reason = 'Prioritize opening utility, then upgrade the sidearm.'
  else if (round.team === 'Light' || round.team === 'Save') {
    reason = plan.next < plan.target
      ? `Save everything. Even then, a loss leaves you ${credits.format(plan.target - plan.next)} short of a full buy.`
      : `Keep enough for a ${credits.format(plan.target)}-credit kit next round, even after a loss.`
  } else if (plan.keep) reason = 'Keep the saved weapon and replenish shields and utility.'
  return <section className="panel buy">
    <div className="panel-heading"><h2><ShoppingCart/>Buy plan</h2><span className="balance"><Coins size={16}/>{credits.format(round.credits)} <small>credits</small></span></div>
    <div className="buy-content">
      <div className="buy-type"><strong>{plan.label}</strong><span>Team plan: {round.team.toLowerCase()}</span></div>
      <div className="items">
        <div><Weapon gun={plan.gun}/><b>{plan.gun}</b><span>{plan.keep ? 'Carried' : credits.format(plan.cost)}</span></div>
        <div><Shields/><b>{plan.armor === 1000 ? 'Heavy' : plan.armor ? 'Light' : 'No'} shields</b><span>{credits.format(plan.armor)}</span></div>
        <div><Zap/><b>Utility</b><span>{credits.format(plan.utilitySpend)}</span></div>
      </div>
      <div className="budget"><span>Credits left <b>{credits.format(plan.remaining)}</b></span><span>{plan.next === null ? 'Half ends' : <>After a loss <b>{credits.format(plan.next)}</b></>}</span></div>
      <p>{reason}</p>
    </div>
  </section>
}

export function PatternCard({ history }: { history: Round[] }) {
  const insights = patterns(history)
  return <section className="panel patterns">
    <div className="panel-heading"><h2><Activity/>Patterns detected</h2><span className="muted">{history.length} rounds analyzed</span></div>
    <div className="signals">
      {insights.length === 0 && <div><Crosshair/><p>Watching for repeat pushes, fast entries and utility fakes.</p></div>}
      {insights.map(({ icon, title, text }) => {
        const Icon = icons[icon]
        return <div key={title}><Icon/><p><b>{title}</b> {text}</p></div>
      })}
    </div>
  </section>
}
