import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import { Focus, Minus, Plus } from 'lucide-react'
import type { MapData, Token } from './session'

export function Portrait({ token }: { token: Token }) {
  return <img draggable={false} src={`/dungeon/portrait-${token.portrait}.webp`} alt="" />
}

type View = { x: number; y: number; scale: number }
type Drag = { pointer: number; x: number; y: number; view: View; token?: Token; moved: boolean }
type Props = {
  map: MapData; selected?: string; onSelect: (id?: string) => void
  onMove: (id: string, x: number, y: number) => void; children: ReactNode
}

export function MapCanvas({ map, selected, onSelect, onMove, children }: Props) {
  const viewport = useRef<HTMLElement>(null)
  const drag = useRef<Drag | null>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const [fit, setFit] = useState(1)
  const [preview, setPreview] = useState<Token>()
  const [panning, setPanning] = useState(false)
  const [image, setImage] = useState(typeof map.image === 'string' ? map.image : '')
  useEffect(() => {
    if (typeof map.image === 'string') {
      setImage(map.image)
      return
    }
    const url = URL.createObjectURL(map.image)
    setImage(url)
    return () => URL.revokeObjectURL(url)
  }, [map.image])

  useEffect(() => {
    const element = viewport.current!
    function resize() {
      setFit(Math.min(element.clientWidth / map.width, element.clientHeight / map.height) * 1.04)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [map.width, map.height])

  function zoom(factor: number, x = 0, y = 0) {
    setView(current => {
      const scale = Math.max(0.2, Math.min(6, current.scale * factor))
      const ratio = scale / current.scale
      return { scale, x: x - (x - current.x) * ratio, y: y - (y - current.y) * ratio }
    })
  }

  useEffect(() => {
    const element = viewport.current!
    function wheel(event: WheelEvent) {
      if ((event.target as Element).closest('[data-overlay]')) return
      if (drag.current) {
        event.preventDefault()
        return
      }
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1)
      zoom(Math.exp(-delta * 0.0015), event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  function start(event: PointerEvent, token?: Token) {
    if (event.button !== 0 || drag.current) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, view, token, moved: false }
    setPanning(!token)
  }

  function move(event: PointerEvent) {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId) return
    const dx = event.clientX - active.x
    const dy = event.clientY - active.y
    if (!active.moved && Math.hypot(dx, dy) < 4) return
    active.moved = true
    if (active.token) {
      const scale = fit * active.view.scale
      setPreview({
        ...active.token,
        x: Math.max(0, Math.min(map.width, active.token.x + dx / scale)),
        y: Math.max(0, Math.min(map.height, active.token.y + dy / scale)),
      })
    } else {
      setView({ ...active.view, x: active.view.x + dx, y: active.view.y + dy })
    }
  }

  function finish(event: PointerEvent) {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId) return
    drag.current = null
    setPanning(false)
    setPreview(undefined)
    if (event.type !== 'pointerup') return
    if (active.moved && active.token) {
      const scale = fit * active.view.scale
      const x = Math.max(0, Math.min(map.width, active.token.x + (event.clientX - active.x) / scale))
      const y = Math.max(0, Math.min(map.height, active.token.y + (event.clientY - active.y) / scale))
      onMove(active.token.id, x, y)
    }
    if (!active.moved) onSelect(active.token?.id)
  }

  return <section ref={viewport} className={`battlefield ${panning ? 'panning' : ''}`} aria-label="Battle map"
    onPointerDown={event => start(event)} onPointerMove={move} onPointerUp={finish}
    onPointerCancel={finish} onLostPointerCapture={finish}>
    <div className="map-world" style={{
      width: map.width, height: map.height,
      transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${fit * view.scale})`,
    }}>
      {image && <img className="map-image" src={image} alt={map.name} draggable={false} />}
      {map.grid && <div className="map-grid" style={{ backgroundSize: `${map.size}px ${map.size}px` }} />}
      {map.tokens.map(original => {
        const token = preview?.id === original.id ? preview : original
        return <button key={token.id} className="map-token" data-kind={token.kind} aria-label={token.name}
          aria-pressed={selected === token.id} title={token.name} style={{ left: token.x, top: token.y, width: map.width / 20, height: map.width / 20 }}
          onPointerDown={event => start(event, token)} onClick={event => { if (!event.detail) onSelect(token.id) }}>
          <Portrait token={token} />
        </button>
      })}
    </div>
    <div className="map-caption" data-overlay onPointerDown={event => event.stopPropagation()}>
      <span>ENCOUNTER MAP</span><strong>{map.name}</strong>
    </div>
    <div className="zoom-controls" data-overlay onPointerDown={event => event.stopPropagation()}>
      <button aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus /></button>
      <output aria-label="Zoom level">{Math.round(view.scale * 100)}%</output>
      <button aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus /></button>
      <button aria-label="Reset view" onClick={() => setView({ x: 0, y: 0, scale: 1 })}><Focus /></button>
    </div>
    {children}
  </section>
}
