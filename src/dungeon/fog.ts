import type { MapData, Token } from './session'

export type FogSettings = { enabled: boolean; size: number; mode: 'Reveal' | 'Cover' }
export const defaultFog: FogSettings = { enabled: true, size: 80, mode: 'Reveal' }
export const defaultPlayerFogRadius = 3
export type Point = { x: number; y: number }

export function tokenDiameter(map: MapData) {
  return map.width / 20
}

/** White represents full visibility. Opaque grayscale makes lighten a per-pixel maximum. */
export function createFog(canvas: HTMLCanvasElement, map: MapData) {
  const scale = Math.min(1, 1600 / Math.max(map.width, map.height))
  const width = Math.max(1, Math.ceil(map.width * scale))
  const height = Math.max(1, Math.ceil(map.height * scale))
  const mask = document.createElement('canvas')
  mask.width = canvas.width = width
  mask.height = canvas.height = height
  const memory = mask.getContext('2d', { alpha: false, willReadFrequently: true })!
  const display = canvas.getContext('2d', { alpha: false })!

  const radius = 15 * tokenDiameter(map) * scale
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = Math.ceil(2 * radius)
  const stampContext = stamp.getContext('2d', { alpha: false })!
  const gradient = stampContext.createRadialGradient(radius, radius, radius * 0.6, radius, radius, radius)
  for (let step = 0; step <= 16; step++) {
    const t = step / 16
    const gray = Math.round(255 * (1 - t * t * (3 - 2 * t)))
    gradient.addColorStop(t, `rgb(${gray}, ${gray}, ${gray})`)
  }
  stampContext.fillStyle = gradient
  stampContext.fillRect(0, 0, stamp.width, stamp.height)

  let loaded = false
  let saved: Uint8ClampedArray | undefined
  let dirty: { left: number; top: number; right: number; bottom: number } | undefined

  function invalidate(x: number, y: number, right: number, bottom: number) {
    const rect = {
      left: Math.max(0, Math.floor(x)), top: Math.max(0, Math.floor(y)),
      right: Math.min(width, Math.ceil(right)), bottom: Math.min(height, Math.ceil(bottom)),
    }
    if (rect.right <= rect.left || rect.bottom <= rect.top) return
    dirty = dirty ? {
      left: Math.min(dirty.left, rect.left), top: Math.min(dirty.top, rect.top),
      right: Math.max(dirty.right, rect.right), bottom: Math.max(dirty.bottom, rect.bottom),
    } : rect
  }

  function visibilityRadius(token: Token) {
    const multiplier = token.kind === 'Player' ? token.fogVisibilityRadius ?? defaultPlayerFogRadius : 15
    return multiplier * tokenDiameter(map) * scale
  }

  function reveal(context: CanvasRenderingContext2D, point: Point, size: number) {
    context.globalCompositeOperation = 'lighten'
    const stampSize = stamp.width * size / radius
    context.drawImage(stamp, point.x * scale - size, point.y * scale - size, stampSize, stampSize)
  }

  return {
    load(data?: Uint8ClampedArray) {
      if (loaded && saved === data) return false
      loaded = true
      saved = data
      const image = memory.createImageData(width, height)
      if (data?.length === width * height) {
        for (let i = 0; i < data.length; i++) {
          image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = data[i]
          image.data[i * 4 + 3] = 255
        }
      }
      memory.putImageData(image, 0, 0)
      invalidate(0, 0, width, height)
      return true
    },
    explore(token: Token, from: Point, to: Point) {
      const size = visibilityRadius(token)
      invalidate(Math.min(from.x, to.x) * scale - size, Math.min(from.y, to.y) * scale - size,
        Math.max(from.x, to.x) * scale + size + 1, Math.max(from.y, to.y) * scale + size + 1)
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (tokenDiameter(map) / 2)))
      for (let step = 0; step < steps; step++) {
        const t = step / steps
        reveal(memory, { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, size)
      }
    },
    paint(from: Point, to: Point, { size, mode }: FogSettings) {
      const brushRadius = size * scale / 2
      const left = Math.min(from.x, to.x) * scale - brushRadius - 1
      const top = Math.min(from.y, to.y) * scale - brushRadius - 1
      const right = Math.max(from.x, to.x) * scale + brushRadius + 1
      const bottom = Math.max(from.y, to.y) * scale + brushRadius + 1
      memory.save()
      memory.beginPath()
      memory.rect(Math.floor(left), Math.floor(top), Math.ceil(right) - Math.floor(left), Math.ceil(bottom) - Math.floor(top))
      memory.clip()
      memory.globalCompositeOperation = 'source-over'
      memory.fillStyle = memory.strokeStyle = mode === 'Reveal' ? 'white' : 'black'
      memory.beginPath()
      if (from.x === to.x && from.y === to.y) {
        memory.arc(to.x * scale, to.y * scale, brushRadius, 0, 2 * Math.PI)
        memory.fill()
      } else {
        memory.lineWidth = 2 * brushRadius
        memory.lineCap = 'round'
        memory.moveTo(from.x * scale, from.y * scale)
        memory.lineTo(to.x * scale, to.y * scale)
        memory.stroke()
      }
      memory.restore()
      invalidate(left, top, right, bottom)
    },
    render(tokens: Token[], moving?: Token, refresh = false) {
      if (refresh) invalidate(0, 0, width, height)
      if (!dirty) return
      const { left, top, right, bottom } = dirty
      const w = right - left
      const h = bottom - top
      display.save()
      display.beginPath()
      display.rect(left, top, w, h)
      display.clip()
      display.drawImage(mask, left, top, w, h, left, top, w, h)
      for (const token of tokens) {
        const visible = moving?.id === token.id ? moving : token
        reveal(display, visible, visibilityRadius(visible))
      }
      display.restore()
      dirty = undefined
    },
    snapshot() {
      const rgba = memory.getImageData(0, 0, width, height).data
      saved = new Uint8ClampedArray(width * height)
      for (let i = 0; i < saved.length; i++) saved[i] = rgba[i * 4]
      return saved
    },
  }
}
