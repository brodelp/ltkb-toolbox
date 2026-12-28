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

// Every Ctx2D member, tagged. Typed as a Record so adding a member to Ctx2D
// without listing it here (or listing a non-member) is a compile error.
const MEMBERS: Record<keyof Ctx2D, 'method' | 'prop'> = {
  strokeStyle: 'prop',
  fillStyle: 'prop',
  lineWidth: 'prop',
  font: 'prop',
  textAlign: 'prop',
  textBaseline: 'prop',
  globalAlpha: 'prop',
  setLineDash: 'method',
  setTransform: 'method',
  clearRect: 'method',
  fillRect: 'method',
  beginPath: 'method',
  moveTo: 'method',
  lineTo: 'method',
  closePath: 'method',
  arc: 'method',
  rect: 'method',
  stroke: 'method',
  fill: 'method',
  fillText: 'method',
  save: 'method',
  restore: 'method',
  translate: 'method',
  rotate: 'method',
}

export function createStubContext(): {
  ctx: Ctx2D
  calls: Call[]
  clear(): void
} {
  const calls: Call[] = []
  const values: Record<string, unknown> = {}
  const ctx: Record<string, unknown> = {}
  for (const [name, kind] of Object.entries(MEMBERS)) {
    if (kind === 'prop') {
      Object.defineProperty(ctx, name, {
        get: () => values[name],
        set: (v: unknown) => {
          values[name] = v
          calls.push({ op: 'set', name, args: [v] })
        },
      })
      continue
    }
    ctx[name] = (...args: unknown[]) => {
      calls.push({ op: name, args })
    }
  }
  return {
    ctx: ctx as unknown as Ctx2D,
    calls,
    clear: () => {
      calls.length = 0
    },
  }
}
