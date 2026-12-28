// Test support: a Ctx2D that records every call and property set in order.
// Usage in a later task's test:
//   const { ctx, calls, clear } = createStubContext()
//   drawGrid(ctx, transform)
//   expect(calls.filter((c) => c.op === 'fillText').map((c) => c.args[0])).toEqual([...])
// Property sets appear as { op: 'set', name, args: [value] }.
import type { Ctx2D } from './plot'

export interface Call {
  op: string
  /** Present only for property sets (op === 'set'). */
  name?: string
  args: unknown[]
}

const METHODS = [
  'setLineDash',
  'setTransform',
  'clearRect',
  'fillRect',
  'beginPath',
  'moveTo',
  'lineTo',
  'arc',
  'rect',
  'stroke',
  'fill',
  'fillText',
  'save',
  'restore',
] as const
const PROPS = [
  'strokeStyle',
  'fillStyle',
  'lineWidth',
  'font',
  'textAlign',
  'textBaseline',
  'globalAlpha',
] as const

export function createStubContext(): {
  ctx: Ctx2D
  calls: Call[]
  clear(): void
} {
  const calls: Call[] = []
  const values: Record<string, unknown> = {}
  const ctx: Record<string, unknown> = {}
  for (const m of METHODS) {
    ctx[m] = (...args: unknown[]) => {
      calls.push({ op: m, args })
    }
  }
  for (const name of PROPS) {
    Object.defineProperty(ctx, name, {
      get: () => values[name],
      set: (v: unknown) => {
        values[name] = v
        calls.push({ op: 'set', name, args: [v] })
      },
    })
  }
  return {
    ctx: ctx as unknown as Ctx2D,
    calls,
    clear: () => {
      calls.length = 0
    },
  }
}
