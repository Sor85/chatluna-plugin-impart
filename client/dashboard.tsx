import { useLive, useTranslate, type WidgetSize } from '@chatluna/ui-client/client'
import { Badge, cn, ScrollArea } from '@chatluna/ui-kit'
import { InfoIcon, type LucideIcon, PickaxeIcon, RulerIcon, TrophyIcon, UsersIcon } from 'lucide-react'
import type { Board, Entry, GroupStats, Stats } from '../src/types'
import { formatLength } from '../src/utils'

type Mode = 'length' | 'depth'

const MODES: Record<Mode, { icon: LucideIcon; tone: string; bar: string }> = {
  length: { icon: RulerIcon, tone: 'text-chart-1', bar: 'bg-chart-1' },
  depth: { icon: PickaxeIcon, tone: 'text-chart-2', bar: 'bg-chart-2' }
}

// Top three get tinted medals; the tint repeats the rank number, so colour never carries meaning alone.
const MEDALS = ['bg-amber-500/15 text-amber-600 dark:text-amber-400', 'bg-slate-500/15 text-slate-600 dark:text-slate-300', 'bg-orange-700/15 text-orange-700 dark:text-orange-400']

/** The board draws the frame and title; this draws the body for the size the viewer picked. */
export function ImpartStatsWidget({ size }: { size: WidgetSize }) {
  const t = useTranslate('impart')
  const { data } = useLive('impart.stats')
  if (size === 'sm') {
    return (
      <div className="h-full text-sm leading-6">
        <Compact data={data} />
      </div>
    )
  }
  const groups = data?.ranked ?? []
  return (
    <div className="flex h-full flex-col gap-2.5 text-sm leading-6">
      {size === 'md' ? <Strip data={data} /> : <Totals data={data} />}
      {!groups.length ? (
        <p className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 text-center text-muted-foreground">
          <TrophyIcon className="size-5" />
          {t('empty')}
        </p>
      ) : size === 'md' ? (
        <Leaders groups={groups} />
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <div className={cn('grid content-start gap-2.5 pr-3', size === 'xl' && '@2xl:grid-cols-2 @5xl:grid-cols-3')}>
            {groups.map((group) => <GroupBlock key={group.id} group={group} />)}
          </div>
        </ScrollArea>
      )}
      {!!data?.hidden && (
        <p className="flex shrink-0 items-center gap-1 text-[11px] leading-4 text-muted-foreground">
          <InfoIcon className="size-3 shrink-0" />
          <span className="truncate">{t('hidden', { count: data.hidden })}</span>
        </p>
      )}
    </div>
  )
}

function useTotals(data: Stats | null | undefined) {
  const t = useTranslate('impart')
  return {
    modes: [
      { mode: 'length' as const, label: t('trainers'), value: data?.trainers ?? 0 },
      { mode: 'depth' as const, label: t('miners'), value: data?.miners ?? 0 }
    ],
    groups: { label: t('openGroups'), open: data?.openGroups ?? 0, total: data?.groups ?? 0 }
  }
}

/** Small tiles: the two player counts large, groups as a footer line. */
function Compact({ data }: { data: Stats | null | undefined }) {
  const { modes, groups } = useTotals(data)
  return (
    <div className="flex h-full flex-col">
      <dl className="grid grid-cols-2 gap-3">
        {modes.map(({ mode, label, value }) => <Total key={mode} mode={mode} label={label} value={value} />)}
      </dl>
      <p className="mt-auto flex items-center gap-1.5 text-xs text-muted-foreground">
        <UsersIcon className="size-3.5 shrink-0" />
        <span className="truncate">{groups.label}</span>
        <span className="ml-auto font-medium text-foreground tabular-nums">{groups.open}<span className="text-muted-foreground">/{groups.total}</span></span>
      </p>
    </div>
  )
}

/** Large tiles: three soft tiles above the group list. */
function Totals({ data }: { data: Stats | null | undefined }) {
  const { modes, groups } = useTotals(data)
  return (
    <dl className="grid shrink-0 grid-cols-3 gap-2">
      {modes.map(({ mode, label, value }) => (
        <div key={mode} className="min-w-0 rounded-lg bg-muted/50 px-3 py-2">
          <Total mode={mode} label={label} value={value} />
        </div>
      ))}
      <div className="min-w-0 rounded-lg bg-muted/50 px-3 py-2">
        <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <UsersIcon className="size-3.5 shrink-0" />
          <span className="truncate">{groups.label}</span>
        </dt>
        <dd className="text-xl leading-tight font-semibold tracking-tight tabular-nums">
          {groups.open}<span className="text-sm font-normal text-muted-foreground">/{groups.total}</span>
        </dd>
      </div>
    </dl>
  )
}

function Total({ mode, label, value }: { mode: Mode; label: string; value: number }) {
  const { icon: Icon, tone } = MODES[mode]
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className={cn('size-3.5 shrink-0', tone)} />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="text-xl leading-tight font-semibold tracking-tight tabular-nums">{value}</dd>
    </div>
  )
}

/** Medium tiles: one line of totals, so the leader rows keep most of the height. */
function Strip({ data }: { data: Stats | null | undefined }) {
  const { modes, groups } = useTotals(data)
  return (
    <dl className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
      {modes.map(({ mode, label, value }) => {
        const { icon: Icon, tone } = MODES[mode]
        return (
          <div key={mode} className="flex items-center gap-1.5">
            <dt className="flex items-center gap-1.5"><Icon className={cn('size-3.5', tone)} />{label}</dt>
            <dd className="font-semibold text-foreground tabular-nums">{value}</dd>
          </div>
        )
      })}
      <div className="flex items-center gap-1.5">
        <dt className="flex items-center gap-1.5"><UsersIcon className="size-3.5" />{groups.label}</dt>
        <dd className="font-semibold text-foreground tabular-nums">{groups.open}<span className="font-normal text-muted-foreground">/{groups.total}</span></dd>
      </div>
    </dl>
  )
}

/** Medium tiles only fit one row per group: the first place of each board. */
function Leaders({ groups }: { groups: GroupStats[] }) {
  const t = useTranslate('impart')
  return (
    <ScrollArea className="min-h-0 flex-1">
      <table className="w-full table-fixed text-xs leading-5">
        <thead className="text-muted-foreground">
          <tr>
            <th className="pb-1 font-normal" />
            {(['length', 'depth'] as const).map((mode) => {
              const { icon: Icon, tone } = MODES[mode]
              return (
                <th key={mode} className="w-[32%] pr-3 pb-1 text-right font-normal">
                  <span className="inline-flex items-center gap-1"><Icon className={cn('size-3', tone)} />{t(mode === 'length' ? 'topLength' : 'topDepth')}</span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {groups.map((group) => (
            <tr key={group.id}>
              <td className="py-1.5 pr-2" title={`${group.name} · ${group.platform} · ${group.channelId}`}>
                <span className="flex min-w-0 items-center gap-1.5">
                  <Status enabled={group.enabled} />
                  <span className="truncate font-medium">{group.name}</span>
                  {!group.enabled && <span className="shrink-0 text-muted-foreground">{t('disabled')}</span>}
                </span>
              </td>
              <Leader entry={group.length.entries[0]} />
              <Leader entry={group.depth.entries[0]} />
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  )
}

function Leader({ entry }: { entry: Entry | undefined }) {
  if (entry === undefined) return <td className="py-1.5 pr-3 text-right text-muted-foreground">—</td>
  return (
    <td className="py-1.5 pr-3 text-right tabular-nums" title={`${entry.name} · ${entry.userId}`}>
      <span className="block truncate"><span className="text-muted-foreground">{entry.name}</span> <span className="font-medium">{formatLength(entry.value)} cm</span></span>
    </td>
  )
}

function Status({ enabled }: { enabled: boolean }) {
  return <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', enabled ? 'bg-emerald-500' : 'bg-muted-foreground/40')} />
}

function GroupBlock({ group }: { group: GroupStats }) {
  const t = useTranslate('impart')
  return (
    <section className="@container min-w-0 rounded-lg border bg-card p-3">
      <header className="flex min-w-0 items-center gap-2">
        <Status enabled={group.enabled} />
        <h3 className="min-w-0 truncate font-medium" title={group.name}>{group.name}</h3>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{group.platform} · {group.channelId}</span>
        <Badge variant={group.enabled ? 'outline' : 'secondary'} className="text-muted-foreground">
          {group.enabled ? t('enabled') : t('disabled')}
        </Badge>
      </header>
      <div className="mt-2.5 grid gap-x-5 gap-y-3 @lg:grid-cols-2">
        <BoardList mode="length" title={t('length')} board={group.length} />
        <BoardList mode="depth" title={t('depth')} board={group.depth} />
      </div>
    </section>
  )
}

function BoardList({ mode, title, board }: { mode: Mode; title: string; board: Board }) {
  const t = useTranslate('impart')
  const { icon: Icon, tone } = MODES[mode]
  const scale = Math.max(1, ...board.entries.map((entry) => Math.abs(entry.value)))
  const rows: (Entry | number)[] = []
  for (const entry of board.entries) {
    const previous = rows.at(-1)
    if (typeof previous === 'object' && entry.rank - previous.rank > 1) rows.push(entry.rank - previous.rank - 1)
    rows.push(entry)
  }
  return (
    <div className="@container min-w-0">
      <h4 className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className={cn('size-3.5 shrink-0', tone)} />
        <span className="font-medium text-foreground">{title}</span>
        <span className="ml-auto shrink-0 tabular-nums">{t('groupPlayers', { count: board.players })}</span>
      </h4>
      {!rows.length ? (
        <p className="mt-1.5 rounded-md border border-dashed py-2 text-center text-xs text-muted-foreground">{t('boardEmpty')}</p>
      ) : (
        <ol className="mt-1 flex flex-col">
          {rows.map((row) => typeof row === 'number' ? (
            <li key={`gap-${row}`} className="flex items-center gap-2 py-0.5 text-[11px] leading-4 text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t('omitted', { count: row })}
              <span className="h-px flex-1 bg-border" />
            </li>
          ) : (
            <li key={row.userId} className="flex min-w-0 items-center gap-2 py-0.5">
              <Rank rank={row.rank} />
              <span className="min-w-0 flex-1 truncate" title={`${row.name} · ${row.userId}`}>{row.name}</span>
              <LengthBar mode={mode} length={row.value} scale={scale} />
              <span className="w-20 shrink-0 text-right font-medium tabular-nums">{formatLength(row.value)} cm</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function Rank({ rank }: { rank: number }) {
  const medal = MEDALS[rank - 1]
  return (
    <span className={cn('flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[11px] leading-none font-semibold tabular-nums', medal ?? 'text-muted-foreground')}>
      {rank}
    </span>
  )
}

function LengthBar({ mode, length, scale }: { mode: Mode; length: number; scale: number }) {
  const width = `${Math.abs(length) / scale * 50}%`
  return (
    <span aria-hidden className="relative hidden h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted @3xs:block">
      <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
      <span
        className={cn('absolute inset-y-0', MODES[mode].bar, length < 0 ? 'rounded-l-full opacity-60' : 'rounded-r-full')}
        style={length < 0 ? { right: '50%', width } : { left: '50%', width }}
      />
    </span>
  )
}
