// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isDone, isSubDone } from '../lib/schedule'
import { emptyData, type Task } from '../lib/schema'
import { actions, useStore } from '../store'
import { FocusScreen } from './FocusScreen'
import { TaskRow } from './TaskRow'
import { TaskSheet } from './TaskSheet'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const MON = '2026-11-30'
const workout: Task = {
  id: 'w',
  title: 'Workout',
  mode: 'check',
  rules: [{ days: [1], time: '07:00', min: 45 }],
  subtasks: [
    { id: 'warm', title: 'Warm up', mode: 'timer', min: 5, sec: 30 },
    { id: 'hiit', title: 'HIIT', mode: 'rounds', interval: { workSec: 40, restSec: 20, rounds: 8, prepSec: 10, warnSec: 10 } },
    { id: 'shower', title: 'Shower' },
  ],
}

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  useStore.setState({ data: { ...emptyData(), tasks: [workout] }, day: MON, editing: null, focusOpen: false, finished: null, toast: null })
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const render = async (el: React.ReactNode) => act(async () => root.render(el))
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy()
  await act(async () => {
    el!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}
const type = async (input: Element | null, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(input, value)
    input!.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const enter = async (input: Element | null) =>
  act(async () => {
    input!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
const q = (sel: string, scope: ParentNode = host) => scope.querySelector(sel)
const byText = (text: string, scope: ParentNode = host) =>
  Array.from(scope.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)
const save = () =>
  act(async () => {
    q('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
const saved = (title: string) => useStore.getState().data.tasks.find((t) => t.title === title)!
const sub = (n: number) => q(`[data-subtask="${n}"]`)!

describe('subtask editor', () => {
  const newTaskWith = async (...titles: string[]) => {
    useStore.setState({ editing: 'new' })
    await render(<TaskSheet />)
    await type(q('#task-title'), 'Routine')
    for (const t of titles) {
      await type(q('input[aria-label="New subtask"]'), t)
      await enter(q('input[aria-label="New subtask"]'))
    }
  }

  it('new subtasks start as checkboxes and save with only id and title', async () => {
    await newTaskWith('Stretch')
    expect(byText('Check', sub(1))!.getAttribute('aria-pressed')).toBe('true')
    await save()
    const [s] = saved('Routine').subtasks!
    expect(Object.keys(s!).sort()).toEqual(['id', 'title'])
  })

  it('saves a timer subtask with minutes and seconds', async () => {
    await newTaskWith('Plank')
    await click(byText('Timer', sub(1)))
    await type(q('input[aria-label="Plank minutes"]'), '2')
    await type(q('input[aria-label="Plank seconds"]'), '45')
    await save()
    expect(saved('Routine').subtasks![0]).toMatchObject({ title: 'Plank', mode: 'timer', min: 2, sec: 45 })
  })

  it('saves a rounds subtask from a preset and a pomodoro with edited cycles', async () => {
    await newTaskWith('Bag work', 'Study')
    await click(byText('Rounds', sub(1)))
    await click(byText('Boxing 3m/1m', sub(1)))
    await click(byText('Pomo', sub(2)))
    await type(q('input[aria-label="Cycles count"]', sub(2)), '3')
    await save()
    const [rounds, pomo] = saved('Routine').subtasks!
    expect(rounds).toMatchObject({ mode: 'rounds', interval: { workSec: 180, restSec: 60, rounds: 5, prepSec: 10, warnSec: 10 } })
    expect(pomo).toMatchObject({ mode: 'pomodoro', interval: { workSec: 1500, restSec: 300, rounds: 3 } })
  })

  it('keeps subtask settings apart from the task’s own rounds settings', async () => {
    await newTaskWith('Jump rope')
    // the task's own mode picker, outside the subtask list
    await click(Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Rounds' && !b.closest('[data-subtask]')))
    await click(byText('Pomo', sub(1)))
    await type(q('input[aria-label="Cycles count"]', sub(1)), '6')
    await save()
    const t = saved('Routine')
    expect(t.mode).toBe('rounds')
    expect(t.interval?.rounds).not.toBe(6)
    expect(t.subtasks![0]!.interval?.rounds).toBe(6)
  })

  it('switching a subtask back to checkbox drops its timer settings', async () => {
    await newTaskWith('Plank')
    await click(byText('Timer', sub(1)))
    await click(byText('Check', sub(1)))
    await save()
    expect(saved('Routine').subtasks![0]).toEqual({ id: expect.any(String), title: 'Plank' })
  })

  it('reorders, renames and removes subtasks', async () => {
    await newTaskWith('A', 'B', 'C')
    await click(q('button[aria-label="Move C up"]'))
    await click(q('button[aria-label="Remove subtask A"]'))
    await type(q('input[aria-label="Subtask 2"]'), 'B2')
    expect(q('button[aria-label="Move C up"]')!.hasAttribute('disabled')).toBe(true)
    await save()
    expect(saved('Routine').subtasks!.map((s) => s.title)).toEqual(['C', 'B2'])
  })

  it('saves a subtask typed but not yet added, and drops blank ones', async () => {
    await newTaskWith('A', 'B')
    await type(q('input[aria-label="Subtask 2"]'), '   ')
    await type(q('input[aria-label="New subtask"]'), 'Pending')
    await save()
    expect(saved('Routine').subtasks!.map((s) => s.title)).toEqual(['A', 'Pending'])
  })

  it('editing keeps subtask ids, so today’s ticks survive a save', async () => {
    actions.toggleSubtask('w', 'shower', MON)
    useStore.setState({ editing: workout })
    await render(<TaskSheet />)
    expect(byText('Timer', sub(1))!.getAttribute('aria-pressed')).toBe('true')
    expect((q('input[aria-label="Warm up seconds"]') as HTMLInputElement).value).toBe('30')
    expect(byText('Rounds', sub(2))!.getAttribute('aria-pressed')).toBe('true')
    await save()
    expect(saved('Workout').subtasks).toEqual(workout.subtasks)
    expect(isSubDone(useStore.getState().data, 'w', 'shower', MON)).toBe(true)
  })
})

describe('subtasks in the day list', () => {
  const row = () => render(<TaskRow task={useStore.getState().data.tasks[0]!} rule={workout.rules[0]!} dateKey={MON} done={isDone(useStore.getState().data, 'w', MON)} />)

  it('shows ▶ for timed subtasks, a checkbox for the rest, and their lengths', async () => {
    await row()
    expect(q('button[aria-label="Start Warm up"]')).toBeTruthy()
    expect(q('button[aria-label="Start HIIT"]')).toBeTruthy()
    expect(q('button[role="checkbox"][aria-label="Shower"]')).toBeTruthy()
    expect(host.textContent).toContain('5m 30s')
    expect(host.textContent).toContain('8×')
    expect(host.textContent).toContain('0/3 subtasks')
  })

  it('starting a subtask runs its timer and shows its countdown, not the task’s', async () => {
    await row()
    await click(q('button[aria-label="Start Warm up"]'))
    expect(useStore.getState().data.run).toMatchObject({ taskId: 'w', subId: 'warm' })
    await row()
    expect(q('button[aria-label="Open timer for Warm up"]')!.textContent).toBe('05:30')
    expect(q('button[aria-label="Open timer"]')).toBeNull() // the task row itself is not live
  })

  it('a finished timed subtask turns into a ticked checkbox', async () => {
    actions.startTimer('w', MON, 'warm')
    actions.finishTimer()
    await row()
    expect(q('button[aria-label="Start Warm up"]')).toBeNull()
    expect(q('button[role="checkbox"][aria-label="Warm up"]')!.getAttribute('aria-checked')).toBe('true')
    expect(host.textContent).toContain('1/3 subtasks')
  })
})

describe('focus screen for a subtask', () => {
  it('shows the subtask as the title, the task above it, and the step list', async () => {
    actions.startTimer('w', MON, 'hiit')
    await render(<FocusScreen />)
    expect(q('h2')!.textContent).toBe('HIIT')
    expect(host.textContent).toContain('Workout ›')
    expect(q('ul[aria-label="Subtasks of Workout"]')).toBeTruthy()
    await click(byText('Finish'))
    expect(host.textContent).toContain('Done.')
    expect(q('h2')!.textContent).toBe('HIIT')
  })
})
