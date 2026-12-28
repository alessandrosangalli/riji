// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./lib/reward', async (orig) => {
  const real = await orig<typeof import('./lib/reward')>()
  return { ...real, rewardTick: vi.fn(), rewardSeal: vi.fn() }
})

import { rewardSeal, rewardTick } from './lib/reward'
import { emptyData, type AppData, type Task } from './lib/schema'
import { actions, useStore } from './store'

const KEY = '2026-11-30'

const task = (id: string): Task => ({ id, title: id, mode: 'check', rules: [{ date: KEY, time: '', min: 0 }] })

beforeEach(() => {
  localStorage.clear()
  vi.mocked(rewardTick).mockClear()
  vi.mocked(rewardSeal).mockClear()
})

const load = (tasks: Task[]) => {
  const data: AppData = { ...emptyData(), tasks }
  useStore.setState({ data, day: KEY, sealing: null })
}

describe('completion rewards', () => {
  it('ticks each task, then stamps the day once when the last one is done', () => {
    load([task('a'), task('b')])
    actions.toggleDone('a', KEY)
    expect(rewardTick).toHaveBeenCalledTimes(1)
    expect(rewardSeal).not.toHaveBeenCalled()

    actions.toggleDone('b', KEY)
    expect(rewardSeal).toHaveBeenCalledTimes(1)
    expect(rewardTick).toHaveBeenCalledTimes(1)
    expect(useStore.getState().sealing).toBe(KEY)
  })

  it('does not reward unticking, nor replay the stamp for the same day', () => {
    load([task('a')])
    actions.toggleDone('a', KEY)
    expect(rewardSeal).toHaveBeenCalledTimes(1)
    actions.toggleDone('a', KEY)
    expect(rewardTick).not.toHaveBeenCalled()
    actions.toggleDone('a', KEY)
    expect(rewardSeal).toHaveBeenCalledTimes(1)
    expect(rewardTick).toHaveBeenCalledTimes(1)
  })
})
