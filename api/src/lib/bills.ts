// Saved bills in the D1 database. Every query is limited to one owner, so a user never sees another's bill.
import { ApiError } from './errors'
import { formatAmount, type MoneyFormat } from '../../../src/money'

/** Most bills one user may keep, so the free database stays small. */
export const MAX_BILLS_PER_USER = 100

export interface BillInput {
  bill: number
  tipPercent: number
  people: number
  currency: string
  note: string | null
}

export interface BillAmounts {
  tipAmount: number
  total: number
  tipPerPerson: number
  totalPerPerson: number
}

interface BillRow {
  id: string
  owner: string
  bill: number
  tip_percent: number
  people: number
  currency: string
  note: string | null
  tip_amount: number
  total: number
  tip_per_person: number
  total_per_person: number
  created_at: string
  updated_at: string
  decimals: number
  decimal_separator: string
  group_separator: string
}

const SELECT = `SELECT b.*, c.decimals, c.decimal_separator, c.group_separator
  FROM bills b JOIN currencies c ON c.code = b.currency`

function toBill(row: BillRow) {
  const format: MoneyFormat = { decimal: row.decimal_separator, group: row.group_separator, decimals: row.decimals }
  return {
    id: row.id,
    owner: row.owner,
    bill: row.bill,
    tipPercent: row.tip_percent,
    people: row.people,
    currency: row.currency,
    note: row.note,
    tipAmount: row.tip_amount,
    total: row.total,
    tipPerPerson: row.tip_per_person,
    totalPerPerson: row.total_per_person,
    formatted: {
      tipAmount: formatAmount(row.tip_amount, format),
      total: formatAmount(row.total, format),
      tipPerPerson: formatAmount(row.tip_per_person, format),
      totalPerPerson: formatAmount(row.total_per_person, format),
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export type Bill = ReturnType<typeof toBill>

async function query<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (err) {
    console.error('D1 query failed', err)
    throw new ApiError(503, 'DB_UNAVAILABLE', 'Service unavailable', 'The database does not answer, try again later')
  }
}

export async function listBills(db: D1Database, owner: string, limit: number, offset: number): Promise<{ items: Bill[]; total: number }> {
  const [rows, total] = await Promise.all([
    query(() => db.prepare(`${SELECT} WHERE b.owner = ? ORDER BY b.created_at DESC, b.id LIMIT ? OFFSET ?`).bind(owner, limit, offset).all<BillRow>()),
    query(() => db.prepare('SELECT COUNT(*) AS n FROM bills WHERE owner = ?').bind(owner).first<number>('n')),
  ])
  return { items: rows.results.map(toBill), total: total ?? 0 }
}

export async function findBill(db: D1Database, owner: string, id: string): Promise<Bill | null> {
  const row = await query(() => db.prepare(`${SELECT} WHERE b.id = ? AND b.owner = ?`).bind(id, owner).first<BillRow>())
  return row ? toBill(row) : null
}

export async function countBills(db: D1Database, owner: string): Promise<number> {
  return (await query(() => db.prepare('SELECT COUNT(*) AS n FROM bills WHERE owner = ?').bind(owner).first<number>('n'))) ?? 0
}

export async function countBillsInCurrency(db: D1Database, currency: string): Promise<number> {
  return (await query(() => db.prepare('SELECT COUNT(*) AS n FROM bills WHERE currency = ?').bind(currency).first<number>('n'))) ?? 0
}

export async function insertBill(db: D1Database, id: string, owner: string, input: BillInput, a: BillAmounts): Promise<void> {
  await query(() =>
    db
      .prepare(
        `INSERT INTO bills (id, owner, bill, tip_percent, people, currency, note, tip_amount, total, tip_per_person, total_per_person)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, owner, input.bill, input.tipPercent, input.people, input.currency, input.note, a.tipAmount, a.total, a.tipPerPerson, a.totalPerPerson)
      .run(),
  )
}

export async function updateBill(db: D1Database, id: string, owner: string, input: BillInput, a: BillAmounts): Promise<void> {
  await query(() =>
    db
      .prepare(
        `UPDATE bills SET bill = ?, tip_percent = ?, people = ?, currency = ?, note = ?, tip_amount = ?, total = ?, tip_per_person = ?,
           total_per_person = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND owner = ?`,
      )
      .bind(input.bill, input.tipPercent, input.people, input.currency, input.note, a.tipAmount, a.total, a.tipPerPerson, a.totalPerPerson, id, owner)
      .run(),
  )
}

export async function deleteBill(db: D1Database, id: string, owner: string): Promise<void> {
  await query(() => db.prepare('DELETE FROM bills WHERE id = ? AND owner = ?').bind(id, owner).run())
}
