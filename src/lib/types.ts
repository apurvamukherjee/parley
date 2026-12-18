export type Msg = {
  id: string
  name: string
  mine: boolean
  at: string
  text: string
  ts: number
  seq: number
}

export type Overrides = ReadonlyMap<string, string>
