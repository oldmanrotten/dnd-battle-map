import type { FogSettings } from './fog'

export const abilities = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'] as const
export type Kind = 'Player' | 'Monster'
export type Token = {
  id: string; kind: Kind; name: string; role: string; portrait: number
  x: number; y: number; hp: number; maxHp: number; ac: number
  fogVisibilityRadius?: number
  speed: string; challenge: string; scores: number[]; actions: string
}
export type MapData = {
  id: string; name: string; image: string | Blob; width: number; height: number
  grid: boolean; size: number; tokens: Token[]
  fog?: FogSettings; fogMask?: Uint8ClampedArray
}
export type Session = { active: string; maps: MapData[]; theme?: 'light' | 'dark' }

export function makeToken(kind: Kind, x: number, y: number): Token {
  const monster = kind === 'Monster'
  return {
    id: crypto.randomUUID(), kind, x, y, name: monster ? 'Crypt Sentinel' : 'New Adventurer',
    role: monster ? 'Undead' : 'Adventurer', portrait: monster ? 2 : 0,
    hp: monster ? 22 : 18, maxHp: monster ? 22 : 18, ac: monster ? 13 : 15,
    speed: '30 ft.', challenge: monster ? '1/2' : '—',
    scores: monster ? [14, 10, 15, 6, 10, 5] : [14, 12, 13, 10, 11, 10],
    actions: monster ? 'Rusty blade. Melee weapon attack, +4 to hit, reach 5 ft. Hit: 6 slashing damage.' : '',
  }
}

export function starterSession(): Session {
  const tokens = [
    { ...makeToken('Player', 518, 293), name: 'Aric', role: 'Fighter' },
    { ...makeToken('Player', 557, 394), name: 'Lyra', role: 'Wizard', portrait: 1, hp: 12, maxHp: 12, ac: 12 },
    { ...makeToken('Monster', 516, 475), name: 'Crypt Sentinel' },
    { ...makeToken('Player', 566, 549), name: 'Thalia', role: 'Rogue', portrait: 3 },
  ]
  return { active: 'ruins', maps: [
    { id: 'ruins', name: 'Ancient Ruins', image: '/dungeon/ruins.webp', width: 993, height: 894, grid: true, size: 45, tokens },
    { id: 'vault', name: 'The Sunken Vault', image: '/dungeon/vault.webp', width: 800, height: 640, grid: true, size: 45, tokens: [] },
  ] }
}

function openSession(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('dungeon-map', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('session')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function accessSession(value?: Session): Promise<Session | undefined> {
  const db = await openSession()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('session', value ? 'readwrite' : 'readonly')
      const store = transaction.objectStore('session')
      const request = value ? store.put(value, 'current') : store.get('current')
      transaction.oncomplete = () => resolve(value ? undefined : request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}
