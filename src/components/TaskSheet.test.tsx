// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sampleData } from '../lib/seed'
import { actions, useStore } from '../store'
import { TaskSheet } from './TaskSheet'

// Tell React we are in an act()-enabled test environment
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const MON = '2026-11-30' // Monday

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  useStore.setState({ data: sampleData(), day: MON, editing: null, focusOpen: false, finished: null })
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

const renderSheet = async () => {
  await act(async () => {
    root.render(<TaskSheet />)
  })
}

const setInputValue = async (input: HTMLInputElement, value: string) => {
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!
  await act(async () => {
    proto.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

const click = async (el: Element) => {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}

const findButton = (text: string) =>
  Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim().includes(text))

describe('TaskSheet + WeekFitPreview', () => {
  it('defaults duration to 15 minutes and keeps Minutes visible for Checkbox mode', async () => {
    useStore.setState({ editing: 'new' })
    await renderSheet()

    const minInput = host.querySelector('input[type="number"]') as HTMLInputElement | null
    expect(minInput).not.toBeNull()
    expect(minInput!.value).toBe('15')

    // Switch to Checkbox mode: Minutes input must remain visible and editable
    await click(findButton('Checkbox')!)
    const checkMinInput = host.querySelector('input[type="number"]') as HTMLInputElement | null
    expect(checkMinInput).not.toBeNull()
    expect(checkMinInput!.value).toBe('15')
  })

  it('starts collapsed, updates status badge live, and expands to show read-only conflicts', async () => {
    useStore.setState({ editing: 'new' })
    await renderSheet()

    const toggle = findButton('Week fit')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.textContent).toContain('No time set')
    expect(host.querySelector('#week-fit-panel')).toBeNull()

    // Pick a time that fits cleanly (07:00 on Monday)
    const timeInput = host.querySelector('input[type="time"]') as HTMLInputElement
    await setInputValue(timeInput, '07:00')
    expect(toggle.textContent).toContain('Fits cleanly')

    // Move to 18:30 for 45 min (Monday) -> conflicts with Study music (18:15–18:45) and Study software dev (18:45–19:45)
    const minInput = host.querySelector('input[type="number"]') as HTMLInputElement
    await setInputValue(timeInput, '18:30')
    await setInputValue(minInput, '45')
    expect(toggle.textContent).toContain('2 conflicts')

    // Expand Week fit panel
    await click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const panel = host.querySelector('#week-fit-panel')!
    expect(panel).not.toBeNull()
    expect(panel.textContent).toContain('Study music')
    expect(panel.textContent).toContain('Study software development')
    // Timetable grid is read-only (pointer-events-none)
    expect(panel.querySelector('[role="img"]')?.className).toContain('pointer-events-none')

    // Collapse again
    await click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(host.querySelector('#week-fit-panel')).toBeNull()
  })

  it('allows saving even when conflicts exist and persists Checkbox duration', async () => {
    useStore.setState({ editing: 'new' })
    await renderSheet()

    const titleInput = host.querySelector('#task-title') as HTMLInputElement
    const timeInput = host.querySelector('input[type="time"]') as HTMLInputElement
    const minInput = host.querySelector('input[type="number"]') as HTMLInputElement

    await click(findButton('Checkbox')!)
    await setInputValue(titleInput, 'Quick stretch')
    await setInputValue(timeInput, '18:30')
    await setInputValue(minInput, '20')

    expect(findButton('Week fit')!.textContent).toContain('2 conflicts')

    // Submit form: conflict must not block saving
    const form = host.querySelector('form')!
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    const saved = useStore.getState().data.tasks.find((t) => t.title === 'Quick stretch')
    expect(saved).toBeDefined()
    expect(saved!.mode).toBe('check')
    expect(saved!.rules[0]).toMatchObject({ time: '18:30', min: 20 })
    expect(useStore.getState().editing).toBeNull()
  })

  it('shows exact week dates in One day mode and excludes self when editing', async () => {
    const music = sampleData().tasks.find((t) => t.id === 'music')!
    useStore.setState({ editing: music })
    await renderSheet()

    // Editing "Study music" should fit cleanly without conflicting with itself
    expect(findButton('Week fit')!.textContent).toContain('Fits cleanly')

    // Switch to One day mode on a new task and expand
    await act(async () => {
      actions.openEditor('new')
    })
    await click(findButton('One day')!)
    const dateInput = host.querySelector('input[type="date"]') as HTMLInputElement
    const timeInput = host.querySelector('input[type="time"]') as HTMLInputElement
    await setInputValue(dateInput, '2026-12-03')
    await setInputValue(timeInput, '18:50')

    const toggle = findButton('Week fit')!
    expect(toggle.textContent).toContain('1 conflict')
    await click(toggle)

    const panel = host.querySelector('#week-fit-panel')!
    expect(panel.textContent).toContain('Week of Nov 30–Dec 6')
    expect(panel.textContent).toContain('Thu 3')
    expect(panel.textContent).toContain('Study software development')
  })

  it('saves a Rounds task with a preset and computes schedule minutes automatically', async () => {
    useStore.setState({ editing: 'new' })
    await renderSheet()

    await setInputValue(host.querySelector('#task-title') as HTMLInputElement, 'Shadow boxing')
    await click(findButton('Rounds')!)
    await click(findButton('HIIT 40s/20s')!)

    const form = host.querySelector('form')!
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    const saved = useStore.getState().data.tasks.find((t) => t.title === 'Shadow boxing')
    expect(saved).toBeDefined()
    expect(saved!.mode).toBe('rounds')
    expect(saved!.interval).toEqual({ workSec: 40, restSec: 20, rounds: 8, prepSec: 10, warnSec: 10 })
    // 10 + 8*40 + 7*20 = 470s -> ceil(470/60) = 8 min
    expect(saved!.rules[0]!.min).toBe(8)
  })

  it('saves a Pomodoro task with default preset and a Timer task with seconds', async () => {
    useStore.setState({ editing: 'new' })
    await renderSheet()

    await setInputValue(host.querySelector('#task-title') as HTMLInputElement, 'Write spec')
    await click(findButton('Pomodoro')!)

    const form = host.querySelector('form')!
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    const pomo = useStore.getState().data.tasks.find((t) => t.title === 'Write spec')
    expect(pomo?.mode).toBe('pomodoro')
    expect(pomo?.interval).toEqual({ workSec: 1500, restSec: 300, rounds: 4 })
    expect(pomo?.rules[0]!.min).toBe(115)

    // Standard timer with seconds
    await act(async () => {
      actions.openEditor('new')
    })
    await setInputValue(host.querySelector('#task-title') as HTMLInputElement, 'Plank')
    const numInputs = host.querySelectorAll('input[type="number"]')
    await setInputValue(numInputs[0] as HTMLInputElement, '1')
    await setInputValue(numInputs[1] as HTMLInputElement, '30')

    await act(async () => {
      host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    const plank = useStore.getState().data.tasks.find((t) => t.title === 'Plank')
    expect(plank?.mode).toBe('timer')
    expect(plank?.rules[0]).toMatchObject({ min: 1, sec: 30 })
  })
})

describe('TaskSheet subtasks', () => {
  it('adds subtasks with Enter and saves them on the task', async () => {
    useStore.setState({ editing: 'new' })
    await renderSheet()
    await setInputValue(host.querySelector('#task-title') as HTMLInputElement, 'Pack')
    const add = host.querySelector('input[aria-label="New subtask"]') as HTMLInputElement
    for (const t of ['Clothes', 'Charger']) {
      await setInputValue(add, t)
      await act(async () => {
        add.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      })
    }
    expect(host.querySelectorAll('input[aria-label^="Subtask "]')).toHaveLength(2)
    await act(async () => {
      host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    const saved = useStore.getState().data.tasks.find((t) => t.title === 'Pack')
    expect(saved?.subtasks?.map((s) => s.title)).toEqual(['Clothes', 'Charger'])
  })
})
