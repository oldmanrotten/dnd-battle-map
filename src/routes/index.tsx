import { createFileRoute } from '@tanstack/react-router'
import { DungeonMap } from '../dungeon/DungeonMap'

export const Route = createFileRoute('/')({ component: DungeonMap })
