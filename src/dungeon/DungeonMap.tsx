import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { ChevronDown, Dices, Grid2X2, ImagePlus, Layers3, Skull, UserRoundPlus } from 'lucide-react'
import { MapCanvas, Portrait } from './MapCanvas'
import { defaultFog } from './fog'
import type { FogSettings } from './fog'
import { TokenPanel } from './TokenPanel'
import { accessSession, makeToken, starterSession } from './session'
import type { Kind, MapData, Token } from './session'
import './dungeon.css'

export function DungeonMap() {
  const [session, setSession] = useState(starterSession)
  const [ready, setReady] = useState(false)
  const [saveState, setSaveState] = useState('Opening session')
  const [selected, setSelected] = useState<string>()
  const [notice, setNotice] = useState('')
  const [brushMap, setBrushMap] = useState<string>()
  const resetDialog = useRef<HTMLDialogElement>(null)
  const upload = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    accessSession().then(restored => {
      if (!active) return
      if (restored?.maps.length) setSession(restored)
      setReady(true)
    }).catch(() => {
      if (active) setReady(true)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!ready) return
    let active = true
    setSaveState('Saving locally')
    accessSession(session).then(() => {
      if (active) setSaveState('Saved locally')
    }).catch(() => {
      if (active) setSaveState('Local save failed')
    })
    return () => { active = false }
  }, [ready, session])

  const map = session.maps.find(entry => entry.id === session.active) ?? session.maps[0]
  const fog = map.fog ?? defaultFog
  const painting = ready && fog.enabled && brushMap === map.id
  const theme = session.theme ?? 'dark'
  const token = map.tokens.find(entry => entry.id === selected)

  function updateMap(update: (entry: MapData) => MapData) {
    setSession(current => ({ ...current, maps: current.maps.map(entry => entry.id === map.id ? update(entry) : entry) }))
  }

  function updateFog(settings: Partial<FogSettings>) {
    updateMap(entry => ({ ...entry, fog: { ...defaultFog, ...entry.fog, ...settings } }))
  }

  function updateToken(id: string, update: (entry: Token) => Token) {
    updateMap(entry => ({ ...entry, tokens: entry.tokens.map(item => item.id === id ? update(item) : item) }))
  }

  function add(kind: Kind) {
    const offset = (map.tokens.length % 5) * 18
    const created = makeToken(kind, map.width / 2 + offset, map.height / 2 + offset)
    updateMap(entry => ({ ...entry, tokens: [...entry.tokens, created] }))
    setSelected(created.id)
  }

  function duplicate(source: Token) {
    const copy = {
      ...source, id: crypto.randomUUID(), name: `${source.name} copy`,
      x: Math.max(0, Math.min(map.width, source.x + 30)),
      y: Math.max(0, Math.min(map.height, source.y + 30)),
    }
    updateMap(entry => ({ ...entry, tokens: [...entry.tokens, copy] }))
    setSelected(copy.id)
  }

  async function importImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setNotice('')
    if (!file.type.startsWith('image/')) {
      setNotice('Choose an image file for your map.')
      return
    }
    const url = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      const imported: MapData = {
        id: crypto.randomUUID(), image: file, name: file.name.replace(/\.[^.]+$/, '') || 'Custom map',
        width: image.naturalWidth, height: image.naturalHeight, tokens: [], grid: true,
        size: Math.max(20, Math.round(image.naturalWidth / 22)),
      }
      setSession(current => ({ ...current, active: imported.id, maps: [...current.maps, imported] }))
      setSelected(undefined)
    } catch {
      setNotice('This image could not be opened. Try a PNG, JPEG, or WebP file.')
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  return <main className="dungeon" data-theme={theme}>
    <header className="toolbar">
      <div className="brand"><span className="brand-mark"><Dices /></span><h1>Dungeon Map</h1></div>
      <div className="map-picker">
        <Layers3 />
        <select aria-label="Select map" value={map.id} disabled={!ready} onChange={event => {
          const active = event.target.value
          setSession(current => ({ ...current, active }))
          setSelected(undefined)
          setBrushMap(undefined)
        }}>{session.maps.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select>
        <ChevronDown className="chevron" />
      </div>
      <button disabled={!ready} onClick={() => upload.current?.click()}><ImagePlus /> Upload map</button>
      <input ref={upload} type="file" accept="image/*" hidden onChange={importImage} />
      <button type="button" disabled={!ready} aria-pressed={theme === 'light'}
        onClick={() => setSession(current => ({ ...current, theme: current.theme === 'light' ? 'dark' : 'light' }))}>
        Light / Dark <span className="theme-value">{theme === 'light' ? 'Light' : 'Dark'}</span>
      </button>
      <div className="toolbar-actions">
        <button disabled={!ready} onClick={() => add('Player')}><UserRoundPlus /> Add Player</button>
        <button disabled={!ready} className="accent" onClick={() => add('Monster')}><Skull /> Add Monster</button>
      </div>
    </header>
    <div className="workspace">
      <aside className="sidebar" aria-label="Encounter controls">
        <section>
          <div className="side-heading"><h2>Encounter tokens</h2><span>{map.tokens.length}</span></div>
          <div className="roster">
            {map.tokens.length === 0 && <p>Add a player or monster to this map.</p>}
            {map.tokens.map(entry => <button key={entry.id} className="roster-token" aria-pressed={entry.id === selected}
              onClick={() => setSelected(entry.id === selected ? undefined : entry.id)}>
              <span className="portrait" data-kind={entry.kind}><Portrait token={entry} /></span>
              <span className="roster-name"><strong>{entry.name}</strong><small>{entry.role || entry.kind}</small></span>
              <span className="kind-dot" data-kind={entry.kind} />
            </button>)}
          </div>
        </section>
        <section className="map-settings">
          <div className="side-heading"><h2>Map settings</h2><Grid2X2 /></div>
          <label className="grid-toggle">Show grid<input type="checkbox" checked={map.grid} disabled={!ready}
            onChange={event => {
              const grid = event.target.checked
              updateMap(entry => ({ ...entry, grid }))
            }} /></label>
          <label className="grid-size">Grid size <output>{map.size} px</output>
            <input type="range" min="10" max={Math.max(150, Math.ceil(map.width / 12))} value={map.size} disabled={!ready}
              onChange={event => {
                const size = Number(event.target.value)
                updateMap(entry => ({ ...entry, size }))
              }} />
          </label>
        </section>
        <section className="map-settings fog-settings">
          <div className="side-heading"><h2>Fog of War</h2></div>
          <label className="grid-toggle">Enable fog<input type="checkbox" checked={fog.enabled} disabled={!ready}
            onChange={event => {
              updateFog({ enabled: event.target.checked })
              if (!event.target.checked) setBrushMap(undefined)
            }} /></label>
          <label className="grid-size">Brush size <output>{fog.size} px</output>
            <input type="range" min="10" max={Math.max(250, Math.ceil(map.width / 4))} value={fog.size} disabled={!ready || !fog.enabled}
              onChange={event => updateFog({ size: Number(event.target.value) })} />
          </label>
          <label>Brush mode
            <select value={fog.mode} disabled={!ready || !fog.enabled}
              onChange={event => updateFog({ mode: event.target.value === 'Cover' ? 'Cover' : 'Reveal' })}>
              <option>Reveal</option><option>Cover</option>
            </select>
          </label>
          <div className="fog-actions">
            <button disabled={!ready || !fog.enabled} aria-pressed={painting}
              onClick={() => setBrushMap(painting ? undefined : map.id)}>Paint fog</button>
            <button disabled={!ready} onClick={() => resetDialog.current?.showModal()}>Reset Fog</button>
          </div>
        </section>
      </aside>
      <MapCanvas key={map.id} map={map} selected={selected} onSelect={setSelected}
        ready={ready} painting={painting} onFog={fogMask => updateMap(entry => ({ ...entry, fogMask }))}
        onMove={(id, x, y, fogMask) => updateMap(entry => ({
          ...entry, fogMask: fogMask ?? entry.fogMask,
          tokens: entry.tokens.map(item => item.id === id ? { ...item, x, y } : item),
        }))}>
        {notice && <div className="notice" role="alert" data-overlay onPointerDown={event => event.stopPropagation()}>
          {notice} <button onClick={() => setNotice('')}>Dismiss</button>
        </div>}
        {token && <TokenPanel key={token.id} token={token} close={() => setSelected(undefined)}
          setFogVisibilityRadius={fogVisibilityRadius => updateToken(token.id, entry => ({ ...entry, fogVisibilityRadius }))}
          save={edited => updateToken(token.id, entry => ({ ...edited, x: entry.x, y: entry.y }))}
          duplicate={() => duplicate(token)} remove={() => {
            updateMap(entry => ({ ...entry, tokens: entry.tokens.filter(item => item.id !== token.id) }))
            setSelected(undefined)
          }} />}
      </MapCanvas>
    </div>
    <dialog ref={resetDialog} className="fog-dialog" aria-labelledby="reset-fog-title">
      <h2 id="reset-fog-title">Reset Fog</h2>
      <p>Clear painted and explored areas on {map.name}? Current token visibility still applies.</p>
      <form method="dialog" className="fog-actions">
        <button autoFocus>Cancel</button>
        <button className="accent" onClick={() => updateMap(entry => ({ ...entry, fogMask: undefined }))}>Reset Fog</button>
      </form>
    </dialog>
    <footer className="statusbar">
      <span className="save-status" role="status"><i data-state={saveState} />{saveState}</span>
      <span className="map-hints">{painting ? `Drag to ${fog.mode.toLowerCase()} fog` : 'Drag to pan'} <b>·</b> Scroll to zoom</span>
      <span><Grid2X2 /> {map.grid ? `Grid ${map.size} px` : 'Grid hidden'}</span>
    </footer>
  </main>
}
