import { useState } from 'react'
import type { FormEvent } from 'react'
import { Copy, Heart, Pencil, Shield, Trash2, X } from 'lucide-react'
import { defaultPlayerFogRadius } from './fog'
import { Portrait } from './MapCanvas'
import { abilities } from './session'
import type { Token } from './session'

type Props = { token: Token; close: () => void; save: (token: Token) => void; setFogVisibilityRadius: (radius: number) => void; duplicate: () => void; remove: () => void }

export function TokenPanel({ token, close, save, setFogVisibilityRadius, duplicate, remove }: Props) {
  const [editing, setEditing] = useState(false)
  const fogVisibilityRadius = token.fogVisibilityRadius ?? defaultPlayerFogRadius

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const field = (key: string) => String(data.get(key) ?? '').trim()
    if (!field('name')) return
    const maxHp = Number(field('maxHp'))
    save({
      ...token, name: field('name'), role: field('role'), hp: Math.min(Number(field('hp')), maxHp), maxHp,
      ac: Number(field('ac')), speed: field('speed'), challenge: field('challenge'),
      scores: abilities.map(ability => Number(field(ability))), actions: field('actions'),
    })
    setEditing(false)
  }

  return <section className="stat-panel" data-overlay aria-label={`${token.name} statistics`} onPointerDown={event => event.stopPropagation()}>
    <header className="stat-heading">
      <span>{token.kind} details</span>
      <button aria-label="Close statistics" onClick={close}><X /></button>
    </header>
    <div className="stat-body">
      <div className="identity">
        <span className="portrait" data-kind={token.kind}><Portrait token={token} /></span>
        <div><h2>{token.name}</h2><span>{token.role}</span></div>
      </div>
      {token.kind === 'Player' && <label className="grid-size player-fog-radius">
        <span>Fog Visibility Radius</span><output>{fogVisibilityRadius}×</output>
        <input aria-label="Fog Visibility Radius" type="range" min="1" max="15" step="0.5"
          value={fogVisibilityRadius} onChange={event => setFogVisibilityRadius(event.currentTarget.valueAsNumber)} />
      </label>}
      {editing ? <form className="edit-form" onSubmit={submit}>
        <label>Name<input name="name" defaultValue={token.name} required maxLength={50} /></label>
        <label>Type<input name="role" defaultValue={token.role} maxLength={40} /></label>
        {([
          ['Current HP', 'hp'], ['Maximum HP', 'maxHp'], ['Armour class', 'ac'],
        ] as const).map(([label, key]) => <label key={key}>{label}
          <input type="number" name={key} min={key === 'maxHp' ? 1 : 0} defaultValue={token[key]} required />
        </label>)}
        <label>Movement speed<input name="speed" defaultValue={token.speed} /></label>
        <label>Challenge rating<input name="challenge" defaultValue={token.challenge} /></label>
        {abilities.map((ability, index) => <label key={ability}>{ability}
          <input type="number" min="0" max="99" name={ability} defaultValue={token.scores[index]} required />
        </label>)}
        <label className="wide">Actions &amp; abilities<textarea name="actions" defaultValue={token.actions} rows={4} /></label>
        <div className="stat-buttons wide"><button type="button" onClick={() => setEditing(false)}>Cancel</button><button className="accent">Save changes</button></div>
      </form> : <>
        <div className="vitals">
          <div><span><Heart /> Hit points</span><strong>{token.hp} <small>/ {token.maxHp}</small></strong></div>
          <div><span><Shield /> Armour class</span><strong>{token.ac}</strong></div>
        </div>
        <dl className="details"><div><dt>Movement speed</dt><dd>{token.speed || '—'}</dd></div>
          <div><dt>Challenge rating</dt><dd>{token.challenge || '—'}</dd></div></dl>
        <dl className="abilities">{abilities.map((ability, index) => <div key={ability}>
          <dt title={ability} aria-label={ability}>{ability.slice(0, 3)}</dt><dd>{token.scores[index]}</dd>
        </div>)}</dl>
        <h3>Actions &amp; abilities</h3>
        <p className="actions">{token.actions || 'No actions recorded.'}</p>
        <div className="stat-buttons">
          <button onClick={() => setEditing(true)}><Pencil /> Edit</button>
          <button onClick={duplicate}><Copy /> Duplicate</button>
          <button className="danger" aria-label="Delete token" onClick={remove}><Trash2 /></button>
        </div>
      </>}
    </div>
  </section>
}
