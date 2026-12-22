import { Crosshair, MapPin, ShieldCheck } from 'lucide-react'
import { forecast, holdAdvice, routes, type Round } from './engine'

// Abstract lanes, not a scale map. Each route denotes the first committed push.
const lanes = {
  A: { x: 510, y: 117, d: 'M338 326 L386 278 H482 L545 215 V181 L510 146' },
  Mid: { x: 316, y: 177, d: 'M320 322 V281 L282 243 V211 L298 195' },
  B: { x: 119, y: 126, d: 'M302 326 L264 288 H171 L94 211 V184 L119 159' },
}

function Blueprint() {
  return <g strokeLinejoin="round">
    <defs>
      <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path stroke="#626d79" opacity=".36" d="M0 0V6" strokeWidth="1.5" />
      </pattern>
      <pattern id="mesh" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M14 0H0V14" fill="none" stroke="#667586" opacity=".16"/></pattern>
      <path id="floor" d="M265 21H369L397 49V67H439V41H525L560 76V136H587V232L519 300H406L352 354H287L247 314H150L53 217V146H33V83H72V54H161V74H236V50Z" />
      <g id="buildings">
        <path d="M162 54H218V86H196V133H158V109H141V87H162Z M78 39H132V57H78Z M36 51H70V90H52V111H19V70Z"/>
        <path d="M25 139H69V172H51V217H23Z M51 236L71 216L114 259L103 270H74L51 247Z M119 273L145 299H201V329H142L103 290Z"/>
        <path d="M149 163H184V140H226V113H257V191L228 220H180L149 189Z M124 203H146L180 237H230V263H165L124 222Z"/>
        <path d="M218 313H243L280 350V364H222Z M244 244H262V257L290 285V298H273L244 269Z"/>
        <path d="M213 28H262V65H246V84H208V48Z M276 64H304V116H282V98H256V83Z M324 69H365V92H390V120H347V102H324Z"/>
        <path d="M366 9H401L423 31H452V65H393L366 38Z M465 25H535L567 57L546 78L517 49H465Z M557 91H594V166H570V135H557Z"/>
        <path d="M395 89H442V142H478V182H456V213H415L370 168V143H408V111H395Z M349 216L385 180L409 204V244H375V271H350Z"/>
        <path d="M431 237H482V211H506V230L480 256H431Z M577 180H605V244H567L550 227L577 200Z M543 258L563 278L521 320H479V300H501Z"/>
        <path d="M421 301H464V331H407L377 361H353L413 301Z M299 229H327V254H314Z"/>
      </g>
      <g id="crate" stroke="#778491" strokeWidth="1.2" fill="#414a55"><rect width="18" height="18" rx="1"/><path d="M2 2L16 16M16 2L2 16" opacity=".65"/></g>
    </defs>
    <use href="#floor" fill="#252e38" stroke="#818c97" strokeWidth="2"/>
    <use href="#floor" fill="url(#mesh)"/>
    <g stroke="#566271" fill="none" strokeWidth="1.5">
      <path d="M71 88V161H136V74H90V88Z M464 66V157H546V82L530 66Z M330 130H289L265 154V198H350V151Z" strokeDasharray="4 3"/>
      <path d="M109 244V225H129M178 279V265M183 279V265M188 279V265M193 279V265M198 279V265M203 279V265M208 279V265M213 279V265M218 279V265M344 292H366M344 297H361M344 302H356M344 307H351M231 92H200M231 96H200M231 100H200M231 104H200M231 108H200M238 110V88H252M290 49H349M290 53H349M290 57H349M420 83H451V112M530 172H557M533 177H557M538 182H557M543 187H557M548 192H557M492 259L505 272M496 255L509 268M500 251L513 264M504 247L517 260"/>
    </g>
    <use href="#buildings" transform="translate(0 5)" fill="#090d12" stroke="#090d12" strokeWidth="4"/>
    <use href="#buildings" fill="#151b23" stroke="#535f6b" strokeWidth="2"/>
    <use href="#buildings" fill="url(#hatch)"/>
    <g fill="#333d48" stroke="#76818a"><path d="M182 171H225V191H182Z M391 272H415V290H391Z M90 68H120V79H90Z M490 161H513V170H490Z M68 171H80V198H68Z"/></g>
    <use href="#crate" x="86" y="88"/><use href="#crate" x="105" y="88"/><use href="#crate" x="122" y="175"/><use href="#crate" x="292" y="121"/><use href="#crate" x="338" y="187"/><use href="#crate" x="470" y="80"/><use href="#crate" x="528" y="126"/><use href="#crate" x="528" y="145"/><use href="#crate" x="226" y="290"/>
  </g>
}

export function TacticalMap({ history }: { history: Round[] }) {
  const { probabilities, lead } = forecast(history)
  return <section className="panel map-panel">
    <div className="panel-heading"><h2><Crosshair/>Attack forecast</h2><span className="map-name"><MapPin size={15}/>Ascent</span></div>
    <div className="map-stage">
      <svg viewBox="0 0 640 384" role="img" aria-label={`Attack routes: ${routes.map(r => `${r} ${Math.round(probabilities[r] * 100)}%`).join(', ')}`}>
        <Blueprint/>
        {routes.map(site => {
          const { x, y, d } = lanes[site]
          const active = lead === site
          const color = active ? 'var(--lime)' : 'var(--ice)'
          const w = site === 'Mid' ? 116 : 98
          return <g key={site} color={color}>
            <radialGradient id={`glow${site}`}><stop stopColor="currentColor" stopOpacity={active ? .45 : .2}/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></radialGradient>
            <marker id={`tip${site}`} viewBox="0 0 12 12" markerWidth="5" markerHeight="5" refX="10" refY="6" orient="auto"><path d="M1 1L11 6L1 11L4 6Z" fill="currentColor"/></marker>
            <circle cx={x} cy={y} r={active ? 115 : 79} fill={`url(#glow${site})`}/>
            <path d={d} fill="none" stroke="#0b1119" strokeWidth="6" opacity=".6"/>
            <path d={d} className={active ? 'route' : ''} fill="none" stroke="currentColor" strokeWidth={active ? 3.6 : 2.6} strokeDasharray="8 6" opacity={active ? 1 : .82} markerEnd={`url(#tip${site})`}/>
            <g transform={`translate(${x - w / 2} ${y - 21})`}>
              <rect width={w} height="42" rx="8" fill={active ? color : '#131e2b'} stroke="currentColor" strokeWidth="1.5"/>
              <text x="13" y="27" fill={active ? '#192411' : color} fontSize="17" fontWeight="700">{site.toUpperCase()}</text>
              <text x={w - 12} y="28" textAnchor="end" fill={active ? '#101808' : 'white'} fontWeight="700" fontSize="22">{Math.round(probabilities[site] * 100)}%</text>
            </g>
          </g>
        })}
        <g textAnchor="middle" fontSize="11" letterSpacing="1.6" fontWeight="700">
          <text x="320" y="14" fill="#68dfca">DEFENDER SPAWN</text>
          <text x="320" y="377" fill="#ff827f">ATTACKER SPAWN</text>
        </g>
        <path d="M311 29H329V37L320 43L311 37Z" fill="#68dfca"/>
        <path d="M320 316L333 338L320 333L307 338Z" fill="#ff827f" stroke="#1a2029" strokeWidth="2"/>
      </svg>
    </div>
    <div className="coach"><ShieldCheck/><div><strong>Defense call</strong><p>{holdAdvice(lead, history)}</p></div></div>
  </section>
}
