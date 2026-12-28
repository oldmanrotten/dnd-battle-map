import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import { Focus, Minus, Plus } from 'lucide-react'
import { createFog, defaultFog, tokenDiameter } from './fog'
import type { Point } from './fog'
import type { MapData, Token } from './session'

export function Portrait({ token }: { token: Token }) {
  return <img draggable={false} src={`/dungeon/portrait-${token.portrait}.webp`} alt="" />
}

type View = { x: number; y: number; scale: number }
type Drag = { pointer: number; x: number; y: number; view: View; token?: Token; moved: boolean; brush?: Point; position?: Point; grab?: Point }
type Props = {
  map: MapData; selected?: string; onSelect: (id?: string) => void
  onMove: (id: string, x: number, y: number, mask?: Uint8ClampedArray) => void
  onFog: (mask: Uint8ClampedArray) => void; painting: boolean; ready: boolean; children: ReactNode
}

export function MapCanvas({ map, selected, onSelect, onMove, onFog, painting, ready, children }: Props) {
  const viewport = useRef<HTMLElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const fogCanvas = useRef<HTMLCanvasElement>(null)
  const brushOutline = useRef<HTMLDivElement>(null)
  const fog = useRef<ReturnType<typeof createFog> | null>(null)
  const frame = useRef(0)
  const pending = useRef<Point[]>([])
  const hover = useRef<Point | null>(null)
  const settings = map.fog ?? defaultFog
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

  useEffect(() => {
    if (!ready || !settings.enabled) {
      fog.current = null
      return
    }
    const engine = fog.current ??= createFog(fogCanvas.current!, map)
    engine.load(map.fogMask)
    engine.render(map.tokens, undefined, true)
  }, [map.fogMask, map.tokens, ready, settings.enabled])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function mapPoint(point: Point): Point {
    const rect = world.current!.getBoundingClientRect()
    return { x: (point.x - rect.left) * map.width / rect.width, y: (point.y - rect.top) * map.height / rect.height }
  }

  function updateOutline() {
    const outline = brushOutline.current
    if (!outline) return
    const point = hover.current && mapPoint(hover.current)
    if (!point || point.x < 0 || point.y < 0 || point.x > map.width || point.y > map.height) {
      outline.hidden = true
      return
    }
    outline.style.left = `${point.x}px`
    outline.style.top = `${point.y}px`
    outline.hidden = false
  }

  useEffect(updateOutline, [view, fit, painting])

  function applyPointer(point: Point) {
    const active = drag.current
    if (!active) return
    if (active.brush) {
      const position = mapPoint(point)
      fog.current?.paint(active.brush, position, settings)
      active.brush = position
      return
    }
    const dx = point.x - active.x
    const dy = point.y - active.y
    if (!active.moved && Math.hypot(dx, dy) < (active.token ? 1 : 4)) return
    active.moved = true
    if (active.token && active.grab) {
      const pointer = mapPoint(point)
      const position = {
        x: Math.max(0, Math.min(map.width, pointer.x - active.grab.x)),
        y: Math.max(0, Math.min(map.height, pointer.y - active.grab.y)),
      }
      fog.current?.explore(active.token, active.position ?? active.token, position)
      active.position = position
      setPreview({ ...active.token, ...position })
    } else {
      setView({ ...active.view, x: active.view.x + dx, y: active.view.y + dy })
    }
  }

  function flush() {
    if (frame.current) cancelAnimationFrame(frame.current)
    frame.current = 0
    for (const point of pending.current) applyPointer(point)
    pending.current.length = 0
    const active = drag.current
    const moving = active?.token && active.position ? { ...active.token, ...active.position } : undefined
    fog.current?.render(map.tokens, moving)
    updateOutline()
  }

  function start(event: PointerEvent, token?: Token) {
    if (!ready || event.button !== 0 || drag.current) return
    event.stopPropagation()
    const point = { x: event.clientX, y: event.clientY }
    const pointer = mapPoint(point)
    const position = painting ? pointer : undefined
    if (position && (position.x < 0 || position.y < 0 || position.x > map.width || position.y > map.height || !fog.current)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId, ...point, view, token, moved: false,
      brush: position, grab: token && { x: pointer.x - token.x, y: pointer.y - token.y },
    }
    hover.current = point
    if (position) {
      pending.current.push(point)
      flush()
    } else {
      setPanning(!token)
    }
  }

  function move(event: PointerEvent) {
    const active = drag.current
    if (active && active.pointer !== event.pointerId) return
    const point = { x: event.clientX, y: event.clientY }
    hover.current = (event.target as Element).closest('[data-overlay]') ? null : point
    if (active) {
      if (!active.brush) pending.current.length = 0
      pending.current.push(point)
    }
    if (!frame.current && (active || painting)) frame.current = requestAnimationFrame(flush)
  }

  function finish(event: PointerEvent) {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId) return
    if (event.type === 'pointerup') pending.current.push({ x: event.clientX, y: event.clientY })
    flush()
    drag.current = null
    setPanning(false)
    setPreview(undefined)
    if (active.brush) {
      if (fog.current) onFog(fog.current.snapshot())
    } else if (active.position && active.token) {
      onMove(active.token.id, active.position.x, active.position.y, fog.current?.snapshot())
    } else if (event.type === 'pointerup' && !active.moved) {
      onSelect(active.token?.id)
    }
  }

  return <section ref={viewport} className={`battlefield ${painting ? 'painting' : panning ? 'panning' : ''}`} aria-label="Battle map"
    onPointerDown={event => start(event)} onPointerMove={move} onPointerUp={finish}
    onPointerLeave={() => { hover.current = null; updateOutline() }} onPointerCancel={finish} onLostPointerCapture={finish}>
    <div ref={world} className="map-world" style={{
      width: map.width, height: map.height,
      transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${fit * view.scale})`,
    }}>
      {image && <img className="map-image" src={image} alt={map.name} draggable={false} />}
      {map.grid && <div className="map-grid" style={{ backgroundSize: `${map.size}px ${map.size}px` }} />}
      {settings.enabled && <>
        <svg className="fog-filter" aria-hidden="true" width="0" height="0">
          <filter id="fog-opacity" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.8 0 0 0 0.8" />
          </filter>
        </svg>
        <canvas ref={fogCanvas} className="map-fog" aria-hidden="true" />
      </>}
      {map.tokens.map(original => {
        const token = preview?.id === original.id ? preview : original
        return <button key={token.id} className="map-token" data-kind={token.kind} aria-label={token.name}
          aria-pressed={selected === token.id} title={token.name} style={{ left: token.x, top: token.y, width: tokenDiameter(map), height: tokenDiameter(map) }}
          onPointerDown={event => start(event, token)} onClick={event => { if (!event.detail) onSelect(token.id) }}>
          <Portrait token={token} />
        </button>
      })}
      {painting && <div className="fog-clip"><div className="brush-outline" ref={brushOutline} hidden
        style={{ width: settings.size, height: settings.size, borderWidth: 1 / (fit * view.scale) }} /></div>}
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
