export type Mode = 'train' | 'mine'
export type RankingOrder = 'length' | 'mining'

export interface Player {
  id: string
  platform: string
  userId: string
  name: string
  length: number | null
  depth: number | null
  growthFactor: number | null
  depthFactor: number | null
  lastActionAt: number
}

export interface Group {
  id: string
  platform: string
  channelId: string
  name: string
  enabled: boolean
}

export interface Membership {
  id: string
  groupId: string
  playerId: string
  length: boolean
  depth: boolean
}

export interface Actor {
  platform: string
  channelId: string
  groupName: string
  userId: string
  name: string
}

export interface Target {
  userId: string
  name: string
}

export type PlayResult =
  | { kind: 'closed' }
  | { kind: 'initialized'; player: Player; mode: Mode }
  | { kind: 'cooldown'; userId: string; seconds: number }
  | { kind: 'changed'; player: Player; delta: number; success: boolean; mode: Mode }

export interface Ranking {
  group: Group
  order: RankingOrder
  allChannels: boolean
  players: Player[]
}
