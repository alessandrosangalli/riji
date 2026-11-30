import type { AppData } from './schema'

const WEEKDAYS = [1, 2, 3, 4, 5]

/** Example routine shown in the no-login trial so the app opens in a working state. */
export const sampleData = (): AppData => ({
  v: 1,
  updatedAt: Date.now(),
  done: {},
  run: null,
  tasks: [
    {
      id: 'limpeza',
      title: 'Limpeza (aspirar / Furminator)',
      mode: 'timer',
      rules: [
        { days: WEEKDAYS, time: '12:00', min: 15 },
        { days: [6], time: '10:00', min: 15 },
      ],
    },
    {
      id: 'russo',
      title: 'Estudar russo',
      mode: 'timer',
      rules: [
        { days: WEEKDAYS, time: '12:30', min: 30 },
        { days: [6, 0], time: '09:00', min: 45 },
      ],
    },
    {
      id: 'musica',
      title: 'Estudar música',
      mode: 'timer',
      rules: [
        { days: [1, 3, 5], time: '18:15', min: 30 },
        { days: [2, 4], time: '20:30', min: 45 },
        { days: [6], time: '16:00', min: 60 },
      ],
    },
    {
      id: 'software',
      title: 'Estudar desenvolvimento de software',
      mode: 'timer',
      rules: [
        { days: WEEKDAYS, time: '18:45', min: 60 },
        { days: [0], time: '10:00', min: 90 },
      ],
    },
    { id: 'jiujitsu', title: 'Estudar jiu-jítsu', mode: 'timer', rules: [{ days: WEEKDAYS, time: '19:45', min: 30 }] },
    { id: 'leitura', title: 'Leitura', mode: 'check', rules: [{ days: [0, 1, 2, 3, 4, 5, 6], time: '21:45', min: 30 }] },
  ],
})
