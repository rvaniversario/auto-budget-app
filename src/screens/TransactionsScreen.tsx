import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import {
  addDays,
  alive,
  budgetPeriodFor,
  centavosToInput,
  formatDayHeading,
  formatMoney,
  formatPeriodDash,
  isInPeriod,
  moneyInOut,
  parseISODate,
  previousBudgetPeriod,
  weekdayOf,
  type BudgetPeriod,
  type Transaction,
} from '@/core'
import { useAppData } from '@/hooks/useAppData'
import { useIsLg, useIsMd } from '@/hooks/useMedia'
import { TabHeader } from '@/components/layout'
import { ChoiceChips, TextInput } from '@/components/inputs'
import { deleteWithUndo, EditTransactionHost } from '@/components/EditTransactionHost'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { amountSign, makeDescriber, type TransactionDescription } from '@/lib/describeTransaction'
import { cn } from '@/lib/utils'

const ALL = '__all__'
const INCOME = '__income__'
const TRANSFERS = '__transfers__'
const BILLS = '__bills__'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Income in the income colour, expenses in the danger colour, transfers muted. */
const amountTone = (t: Transaction) =>
  t.type === 'income' ? 'text-income' : t.type === 'expense' ? 'text-danger-text' : 'text-muted-foreground'

/** `showFee` adds a transfer's fee under the amount, for views without the meta line. */
export function AmountText({ t, className, showFee }: { t: Transaction; className?: string; showFee?: boolean }) {
  const amount = (
    <span className={cn('money font-semibold whitespace-nowrap', amountTone(t), className)}>
      {amountSign(t)}
      {formatMoney(t.amount)}
    </span>
  )
  if (!showFee || t.type !== 'transfer' || !t.fee) return amount
  return (
    <span className={cn('flex flex-col items-end', className)}>
      {amount}
      <span className="money text-xs whitespace-nowrap text-muted-foreground">+ {formatMoney(t.fee)} fee</span>
    </span>
  )
}

/** "16 [Mon] Nov 2026". */
function DayLabel({ date }: { date: string }) {
  const { year, month, day } = parseISODate(date)
  const weekday = weekdayOf(date)
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="money text-xl leading-none font-bold text-foreground">{day}</span>
      <span
        className={cn(
          'rounded-md px-1.5 py-0.5 text-[11px] leading-none font-semibold',
          weekday === 0 ? 'bg-danger-tint text-danger-text' : weekday === 6 ? 'bg-success-tint text-success-text' : 'bg-muted text-muted-foreground',
        )}
      >
        {WEEKDAYS[weekday]}
      </span>
      <span className="text-[12px] whitespace-nowrap text-muted-foreground">
        {MONTHS[month - 1]} {year}
      </span>
    </span>
  )
}

/** A day's money in (income) and out (expenses and transfer fees). */
function DayTotals({ items, className }: { items: readonly Transaction[]; className?: string }) {
  const { moneyIn, moneyOut } = moneyInOut(items)
  return (
    <span aria-label={`In ${formatMoney(moneyIn)}, out ${formatMoney(moneyOut)}`} className={cn('flex flex-none items-baseline gap-4', className)}>
      <span className="money whitespace-nowrap text-income">{formatMoney(moneyIn)}</span>
      <span className="money whitespace-nowrap text-danger-text">{formatMoney(moneyOut)}</span>
    </span>
  )
}

/** ‹ Nov 15 – Dec 14, 2026 › : steps through budget months. Tapping the dates returns to this month. */
function PeriodSwitcher({
  period,
  isCurrent,
  onPrev,
  onNext,
  onReset,
}: {
  period: BudgetPeriod
  isCurrent: boolean
  onPrev: () => void
  onNext: () => void
  onReset: () => void
}) {
  const ring = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="ghost" size="icon" aria-label="Previous budget month" onClick={onPrev}>
        <ChevronLeft />
      </Button>
      <button
        type="button"
        onClick={onReset}
        disabled={isCurrent}
        aria-label={isCurrent ? undefined : `${formatPeriodDash(period)}. Back to this budget month`}
        className={cn('flex flex-col items-center rounded-lg px-3 py-1 disabled:cursor-default', ring)}
      >
        <span className="money text-[15px] font-semibold">
          {formatPeriodDash(period)}, {parseISODate(period.end).year}
        </span>
        <span className="text-[11px] text-muted-foreground">{isCurrent ? 'This budget month' : 'Tap for this budget month'}</span>
      </button>
      <Button variant="ghost" size="icon" aria-label="Next budget month" onClick={onNext}>
        <ChevronRight />
      </Button>
    </div>
  )
}

/** Income, expenses and the difference for everything shown. */
function PeriodSummary({ items }: { items: readonly Transaction[] }) {
  const { moneyIn, moneyOut } = moneyInOut(items)
  const net = moneyIn - moneyOut
  const cell = 'flex flex-col items-center gap-0.5'
  const label = 'text-[12px] text-muted-foreground'
  return (
    <dl aria-label="Totals for this budget month" className="m-0 grid grid-cols-3 rounded-card bg-card px-2 py-3">
      <div className={cell}>
        <dt className={label}>Income</dt>
        <dd className="money m-0 text-base font-semibold text-income">{formatMoney(moneyIn)}</dd>
      </div>
      <div className={cell}>
        <dt className={label}>Expenses</dt>
        <dd className="money m-0 text-base font-semibold text-danger-text">{formatMoney(moneyOut)}</dd>
      </div>
      <div className={cell}>
        <dt className={label}>Total</dt>
        <dd className="money m-0 text-base font-semibold">
          {net < 0 ? '−' : ''}
          {formatMoney(Math.abs(net))}
        </dd>
      </div>
    </dl>
  )
}

function OneTimeTag() {
  return <span className="rounded-[10px] bg-warning-tint px-2 py-0.5 text-[10px] font-bold text-warning-text">One-time</span>
}

export function TransactionsScreen() {
  const { snapshot, model } = useAppData()
  const isMd = useIsMd()
  const isLg = useIsLg()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>(ALL)
  const [account, setAccount] = useState<string>(ALL)
  /** A date inside the budget month being shown; null for the current one. */
  const [periodDate, setPeriodDate] = useState<string | null>(null)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const describe = useMemo(() => makeDescriber(snapshot), [snapshot])
  const accounts = alive(snapshot.accounts)
  const categories = snapshot.categories.filter((c) => !c.deletedAt && !c.archived)
  const settings = snapshot.settings
  const period = useMemo(() => (periodDate ? budgetPeriodFor(settings, periodDate) : model.period), [periodDate, settings, model.period])
  const isCurrent = period.start === model.period.start

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return snapshot.transactions.filter((t) => {
      if (t.deletedAt) return false
      if (!isInPeriod(t.date, period)) return false
      if (category === INCOME && t.type !== 'income') return false
      if (category === TRANSFERS && t.type !== 'transfer') return false
      if (category === BILLS && !(t.type === 'expense' && !t.categoryId)) return false
      if (![ALL, INCOME, TRANSFERS, BILLS].includes(category) && t.categoryId !== category) return false
      if (account !== ALL && t.accountId !== account && t.toAccountId !== account) return false
      if (!q) return true
      const d = describe(t)
      return (
        d.title.toLowerCase().includes(q) ||
        d.meta.toLowerCase().includes(q) ||
        centavosToInput(t.amount).includes(q.replace(/[₱,]/g, ''))
      )
    })
  }, [snapshot, query, category, account, period, describe])

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const t of filtered) map.set(t.date, [...(map.get(t.date) ?? []), t])
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [filtered])

  const anyAtAll = snapshot.transactions.some((t) => !t.deletedAt)
  const anyThisPeriod = snapshot.transactions.some((t) => !t.deletedAt && isInPeriod(t.date, period))
  const selected = filtered.find((t) => t.id === selectedId) ?? null
  const dayLabel = (date: string) => <DayLabel date={date} />

  const goPrev = () => setPeriodDate(previousBudgetPeriod(settings, period).start)
  const goNext = () => setPeriodDate(addDays(period.end, 1))

  const categoryOptions = [
    { value: ALL, label: isMd ? 'All categories' : 'All' },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
    { value: BILLS, label: 'Bills' },
    { value: TRANSFERS, label: 'Transfers' },
    { value: INCOME, label: 'Income' },
  ]

  const count = `${filtered.length} transaction${filtered.length === 1 ? '' : 's'}`

  const empty = (
    <p className="rounded-card bg-card p-5 text-center text-[13px] text-muted-foreground">
      {!anyAtAll
        ? 'No transactions yet. Add one to see it here.'
        : anyThisPeriod
          ? 'Nothing matches these filters.'
          : 'No transactions in this budget month.'}
    </p>
  )

  return (
    <>
      <TabHeader title="Transactions" eyebrow={isMd ? count : undefined} />

      {isMd ? (
        <div role="search" className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-0 flex-[2_1_240px] flex-col gap-1">
            <Label htmlFor="tx-search" className="text-xs font-semibold text-muted-foreground">
              Search <span className="font-normal">(press /)</span>
            </Label>
            <TextInput
              id="tx-search"
              data-search
              type="search"
              placeholder="Notes or amounts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 text-[13px]"
            />
          </div>
          <FilterSelect id="tx-cat" label="Category" value={category} onChange={setCategory} options={categoryOptions} />
          <FilterSelect
            id="tx-acct"
            label="Account"
            value={account}
            onChange={setAccount}
            options={[{ value: ALL, label: 'All accounts' }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]}
          />
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <TextInput
              type="search"
              data-search
              aria-label="Search transactions"
              placeholder="Search notes or amounts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 pl-10 text-[13px]"
            />
          </div>
          <ChoiceChips label="Filter by category" shape="pill" scroll value={category} onChange={setCategory} options={categoryOptions} />
        </>
      )}

      <PeriodSwitcher period={period} isCurrent={isCurrent} onPrev={goPrev} onNext={goNext} onReset={() => setPeriodDate(null)} />
      <PeriodSummary items={filtered} />

      {groups.length === 0 ? (
        empty
      ) : isLg ? (
        <div className="flex items-start gap-5">
          <TransactionTable
            groups={groups}
            dayLabel={dayLabel}
            describe={describe}
            selectedId={selected?.id ?? null}
            onSelect={(t) => setSelectedId(t.id)}
          />
          <DetailsPanel
            transaction={selected}
            describe={describe}
            onClose={() => setSelectedId(null)}
            onEdit={setEditing}
            onDelete={async (t) => {
              await deleteWithUndo(t)
              setSelectedId(null)
            }}
          />
        </div>
      ) : (
        <div aria-label="Transactions by day" role="region" className="flex flex-col gap-3">
          {groups.map(([date, items]) => (
            <section key={date} aria-label={formatDayHeading(date)} className="overflow-hidden rounded-card bg-card">
              <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5 md:px-5">
                <h2 className="min-w-0 font-sans">{dayLabel(date)}</h2>
                <DayTotals items={items} className="text-[13px] font-semibold" />
              </div>
              <ul className="px-2 py-1 md:px-3">
                {items.map((t) => {
                  const d = describe(t)
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => setEditing(t)}
                        aria-label={`${d.title}, ${d.category}, ${d.account}, ${formatMoney(t.amount)}${t.type === 'transfer' && t.fee ? ` plus ${formatMoney(t.fee)} fee` : ''}. Edit`}
                        className="grid min-h-[52px] w-full grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto]"
                      >
                        <span className="truncate text-[12px] text-muted-foreground">{d.category}</span>
                        <span className="flex min-w-0 flex-col gap-0.5">
                          {/* Without a note the title is just the category again: show only the account. */}
                          {(d.title !== d.category || t.isOneTime) && (
                            <span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold">
                              {d.title !== d.category && <span className="truncate">{d.title}</span>}
                              {t.isOneTime && <OneTimeTag />}
                            </span>
                          )}
                          <span className={cn('truncate', d.title === d.category ? 'text-[13px]' : 'text-[12px] text-muted-foreground')}>
                            {d.account}
                            {t.type === 'transfer' && t.fee ? ` · ${formatMoney(t.fee)} fee` : ''}
                          </span>
                        </span>
                        <AmountText t={t} className="text-right text-[14px]" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <EditTransactionHost transaction={editing} onClose={() => setEditing(null)} />
    </>
  )
}

// ---------------------------------------------------------------------------

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div className="flex min-w-0 flex-[1_1_150px] flex-col gap-1">
      <Label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-11 w-full rounded-lg bg-card text-[13px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

const th = 'px-4 py-3 text-left text-xs font-semibold text-muted-foreground'
const td = 'border-t border-border px-4'

function TransactionTable({
  groups,
  dayLabel,
  describe,
  selectedId,
  onSelect,
}: {
  /** Transactions by date, newest first. */
  groups: [string, Transaction[]][]
  dayLabel: (date: string) => React.ReactNode
  describe: (t: Transaction) => TransactionDescription
  selectedId: string | null
  onSelect: (t: Transaction) => void
}) {
  return (
    <div className="min-w-0 flex-1 overflow-x-auto rounded-card bg-card">
      <table className="w-full min-w-[480px] border-collapse">
        <thead>
          <tr>
            <th scope="col" className={th}>Note</th>
            <th scope="col" className={th}>Category</th>
            <th scope="col" className={th}>Account</th>
            <th scope="col" className={cn(th, 'text-right')}>Amount</th>
          </tr>
        </thead>
        {groups.map(([date, items]) => (
          <tbody key={date}>
            <tr className="bg-muted/40">
              <th scope="colgroup" colSpan={3} className={cn(td, 'h-9 text-left text-xs font-bold text-muted-foreground')}>
                {dayLabel(date)}
              </th>
              <td className={cn(td, 'text-right')}>
                <DayTotals items={items} className="justify-end text-xs font-semibold" />
              </td>
            </tr>
            {items.map((t) => {
              const d = describe(t)
              const isSelected = t.id === selectedId
              return (
              <tr
                key={t.id}
                aria-selected={isSelected}
                onClick={() => onSelect(t)}
                className={cn('cursor-pointer', isSelected ? 'bg-success-tint' : 'hover:bg-muted/60')}
              >
                <td className={cn(td, 'h-[52px] text-[13px] font-semibold whitespace-nowrap')}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelect(t)
                    }}
                    className="flex items-center gap-2 rounded text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {d.title}
                    {t.isOneTime && <OneTimeTag />}
                  </button>
                </td>
                <td className={cn(td, 'text-sm')}>{d.category}</td>
                <td className={cn(td, 'text-sm')}>{d.account}</td>
                <td className={cn(td, 'text-right')}>
                  <AmountText t={t} className="text-[13px]" showFee />
                </td>
              </tr>
              )
            })}
          </tbody>
        ))}
      </table>
    </div>
  )
}

function DetailsPanel({
  transaction: t,
  describe,
  onClose,
  onEdit,
  onDelete,
}: {
  transaction: Transaction | null
  describe: (t: Transaction) => TransactionDescription
  onClose: () => void
  onEdit: (t: Transaction) => void
  onDelete: (t: Transaction) => void
}) {
  if (!t) return null
  const d = describe(t)
  const typeLabel = t.type === 'expense' ? 'Expense' : t.type === 'income' ? 'Income' : 'Transfer'
  const rows: [string, string][] = [
    ['Note', t.note || 'None'],
    ['Category', d.category],
    [t.type === 'expense' ? 'Paid with' : t.type === 'income' ? 'Received in' : 'Accounts', d.account],
    ['Date', formatDayHeading(t.date)],
  ]
  if (t.type === 'expense') rows.push(['One-time expense', t.isOneTime ? 'Yes' : 'No'])
  if (t.type === 'transfer') rows.push(['Transfer fee', t.fee ? formatMoney(t.fee) : 'None'])

  return (
    <aside
      aria-label="Transaction details"
      className="sticky top-8 flex w-[300px] flex-none flex-col gap-4 rounded-card bg-card p-5 xl:w-[340px]"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-sans text-base font-bold">Transaction details</h2>
        <Button variant="ghost" size="icon" aria-label="Close details" onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[12px] text-muted-foreground">{typeLabel}</span>
        <AmountText t={t} className="text-4xl leading-tight font-bold" />
      </div>
      <dl className="m-0 flex flex-col">
        {rows.map(([k, v]) => (
          <div key={k} className="flex min-h-11 items-center justify-between gap-3 border-t border-border">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="m-0 text-right text-[13px] font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-2 gap-2.5">
        <Button variant="outline" className="h-12 bg-card text-[13px] text-danger-bar" onClick={() => onDelete(t)}>
          Delete
        </Button>
        <Button className="h-12 text-[13px]" onClick={() => onEdit(t)}>
          Edit
        </Button>
      </div>
    </aside>
  )
}
