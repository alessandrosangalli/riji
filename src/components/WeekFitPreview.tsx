import { useMemo, useState } from 'react'
import { MONTHS } from '../lib/date'
import { computeWeekFit, formatTimeMin, type WeekFitDraft } from '../lib/weekFit'
import { useStore } from '../store'

const shortLabel = (title: string, fallback: string) => {
  const clean = title.trim()
  if (!clean) return fallback
  const first = clean.split(/\s+/)[0] ?? clean
  return first.slice(0, 7)
}

const formatWeekSpan = (dates: Date[]) => {
  const first = dates[0]!
  const last = dates[6]!
  const m1 = MONTHS[first.getMonth()]!.slice(0, 3)
  const m2 = MONTHS[last.getMonth()]!.slice(0, 3)
  return first.getMonth() === last.getMonth()
    ? `${m1} ${first.getDate()}–${last.getDate()}`
    : `${m1} ${first.getDate()}–${m2} ${last.getDate()}`
}

/**
 * Collapsible, read-only 7-day timetable inside the task editor showing where the
 * draft fits in the week and highlighting any time overlaps with existing tasks.
 */
export const WeekFitPreview = ({ draft }: { draft: WeekFitDraft }) => {
  const data = useStore((s) => s.data)
  const [open, setOpen] = useState(false)

  const fit = useMemo(() => computeWeekFit(data, draft), [data, draft])
  const { columns, conflicts, conflictGroups, hasTimedDraft, startHour, endHour, isOnce, weekDates } = fit

  const spanHours = endHour - startHour
  const totalMins = spanHours * 60
  const gridHeight = Math.min(252, Math.max(168, spanHours * 18))
  const step = spanHours <= 6 ? 1 : 2

  const yOf = (m: number) => ((m - startHour * 60) / totalMins) * 100
  const hOf = (s: number, e: number) => Math.max(2.2, ((e - s) / totalMins) * 100)

  const badgeText = !hasTimedDraft
    ? 'No time set'
    : conflicts.length > 0
      ? `${conflicts.length} ${conflicts.length === 1 ? 'conflict' : 'conflicts'}`
      : 'Fits cleanly'

  const badgeCls = !hasTimedDraft
    ? 'bg-wash text-mute'
    : conflicts.length > 0
      ? 'bg-danger text-paper'
      : 'bg-wash text-ink'

  const hours = Array.from({ length: spanHours + 1 }, (_, i) => startHour + i)

  return (
    <div className="mt-5 border border-rule">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="week-fit-panel"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left transition-colors hover:bg-wash"
      >
        <span className="flex items-center gap-2 font-mono text-[12px] tracking-wide text-ink uppercase">
          <span aria-hidden className="text-mute">
            {open ? '▾' : '▸'}
          </span>
          Week fit
        </span>
        <span className={`tabular px-2 py-0.5 font-mono text-[12px] ${badgeCls}`}>{badgeText}</span>
      </button>

      {open && (
        <div id="week-fit-panel" className="border-t border-rule px-2.5 pt-2.5 pb-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-mute">
            <span>{isOnce && weekDates ? `Week of ${formatWeekSpan(weekDates)}` : 'Weekly routine'}</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <i className="inline-block size-2.5 border border-rule bg-wash" />
                Existing
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="inline-block size-2.5 border border-ink bg-marker" />
                This task
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="conflict-hatch inline-block size-2.5" />
                Conflict
              </span>
            </div>
          </div>

          <div
            role="img"
            aria-label={
              !hasTimedDraft
                ? 'Weekly schedule preview without a set time for this task'
                : conflicts.length > 0
                  ? `Weekly schedule preview with ${conflicts.length} ${conflicts.length === 1 ? 'conflict' : 'conflicts'}`
                  : 'Weekly schedule preview with no conflicts'
            }
            className="pointer-events-none border border-rule bg-paper select-none"
          >
            {/* Day headers */}
            <div className="grid grid-cols-[38px_repeat(7,minmax(0,1fr))] border-b border-rule">
              <div className="border-r border-margin" />
              {columns.map((col) => {
                const hasDraft = col.draft.length > 0
                const hasConflict = col.conflicts.length > 0
                return (
                  <div
                    key={col.dateKey ?? col.dow}
                    className={`border-r border-rule py-1 text-center font-mono text-[11px] last:border-r-0 ${
                      hasConflict
                        ? 'bg-danger/10 font-medium text-danger'
                        : hasDraft
                          ? 'bg-wash font-medium text-ink'
                          : 'text-mute'
                    }`}
                  >
                    <div>{col.label}</div>
                    {col.date && <div className="tabular text-[10px] opacity-75">{col.date.getDate()}</div>}
                  </div>
                )
              })}
            </div>

            {/* Time grid */}
            <div className="relative grid grid-cols-[38px_minmax(0,1fr)]" style={{ height: `${gridHeight}px` }}>
              <div className="relative border-r border-margin">
                {hours.map((h) => {
                  if ((h - startHour) % step !== 0 || h >= endHour) return null
                  const top = ((h - startHour) / spanHours) * 100
                  return (
                    <span
                      key={h}
                      className="tabular absolute right-1.5 font-mono text-[10px] text-mute"
                      style={{ top: `${top}%`, transform: 'translateY(-35%)' }}
                    >
                      {String(h).padStart(2, '0')}:00
                    </span>
                  )
                })}
              </div>

              <div className="relative grid grid-cols-7">
                {/* Horizontal ruled lines */}
                {hours.map((h) => {
                  if (h <= startHour || h >= endHour) return null
                  const top = ((h - startHour) / spanHours) * 100
                  return <div key={h} className="absolute inset-x-0 h-px bg-rule" style={{ top: `${top}%` }} />
                })}

                {columns.map((col) => (
                  <div key={col.dateKey ?? col.dow} className="relative border-r border-rule last:border-r-0">
                    {col.existing.map((ex, idx) => (
                      <div
                        key={`ex-${ex.task?.id ?? idx}-${ex.start}`}
                        className="absolute inset-x-px overflow-hidden border border-rule bg-wash px-0.5"
                        style={{ top: `${yOf(ex.start)}%`, height: `${hOf(ex.start, ex.end)}%` }}
                      >
                        <span className="block truncate font-mono text-[9px] leading-tight text-mute">
                          {shortLabel(ex.task?.title ?? '', 'Task')}
                        </span>
                      </div>
                    ))}

                    {col.draft.map((d, idx) => (
                      <div
                        key={`dr-${idx}-${d.start}`}
                        className="absolute inset-x-px z-[2] overflow-hidden border-[1.5px] border-ink bg-marker px-0.5"
                        style={{ top: `${yOf(d.start)}%`, height: `${hOf(d.start, d.end)}%` }}
                      >
                        <span className="block truncate font-mono text-[9px] leading-tight font-semibold text-on-marker">
                          {shortLabel(draft.title, 'New')}
                        </span>
                      </div>
                    ))}

                    {col.conflicts.map((ov, idx) => (
                      <div
                        key={`ov-${ov.task.id}-${idx}-${ov.start}`}
                        className="conflict-hatch absolute inset-x-px z-[3]"
                        style={{ top: `${yOf(ov.start)}%`, height: `${hOf(ov.start, ov.end)}%` }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-2.5">
            {!hasTimedDraft ? (
              <p className="font-mono text-[12px] text-mute">Untimed tasks don’t occupy a slot on the timetable.</p>
            ) : conflictGroups.length === 0 ? (
              <p className="font-mono text-[12px] text-mute">No overlaps with your existing schedule.</p>
            ) : (
              <div className="space-y-1 border border-rule border-l-[3px] border-l-danger bg-paper px-3 py-2">
                {conflictGroups.map((g) => (
                  <p key={`${g.task.id}-${g.start}-${g.end}`} className="tabular font-mono text-[12px] leading-snug text-ink">
                    <span className="font-medium text-danger">{g.days.join(', ')}</span>
                    <span className="text-mute">
                      {' '}
                      · {formatTimeMin(g.start)}–{formatTimeMin(g.end)}
                    </span>{' '}
                    overlaps <span className="font-medium">{g.task.title}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
