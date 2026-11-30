import type { AppData } from './schema'

const WEEKDAYS = [1, 2, 3, 4, 5]

/** Example routine for the no-account trial, so the app opens in a working state. */
export const sampleData = (): AppData => ({
  v: 1,
  updatedAt: Date.now(),
  done: {},
  run: null,
  tasks: [
    {
      id: 'cleaning',
      title: 'Cleaning (vacuum / Furminator)',
      mode: 'timer',
      rules: [
        { days: WEEKDAYS, time: '12:00', min: 15 },
        { days: [6], time: '10:00', min: 15 },
      ],
    },
    {
      id: 'russian',
      title: 'Study Russian',
      mode: 'timer',
      rules: [
        { days: WEEKDAYS, time: '12:30', min: 30 },
        { days: [6, 0], time: '09:00', min: 45 },
      ],
    },
    {
      id: 'music',
      title: 'Study music',
      mode: 'timer',
      rules: [
        { days: [1, 3, 5], time: '18:15', min: 30 },
        { days: [2, 4], time: '20:30', min: 45 },
        { days: [6], time: '16:00', min: 60 },
      ],
    },
    {
      id: 'software',
      title: 'Study software development',
      mode: 'timer',
      rules: [
        { days: WEEKDAYS, time: '18:45', min: 60 },
        { days: [0], time: '10:00', min: 90 },
      ],
    },
    { id: 'jiujitsu', title: 'Study jiu-jitsu', mode: 'timer', rules: [{ days: WEEKDAYS, time: '19:45', min: 30 }] },
    { id: 'reading', title: 'Reading', mode: 'check', rules: [{ days: [0, 1, 2, 3, 4, 5, 6], time: '21:45', min: 30 }] },
  ],
})
