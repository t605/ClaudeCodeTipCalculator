// Saved bills: each user (admin or demo) keeps their own. The server always calculates the amounts.
import { Hono, type Context } from 'hono'
import type { AppEnv } from '../env'
import { requireRole } from '../lib/auth'
import { readJsonObject } from '../lib/body'
import { requireDb } from '../lib/db'
import { ApiError } from '../lib/errors'
import { checkTipRules, computeTip, currencyFormat } from '../lib/tip'
import { readCurrencyCode, readInteger, readNumber, rejectUnknownFields, throwIfIssues, type Issue } from '../lib/validate'
import {
  countBills,
  deleteBill,
  findBill,
  insertBill,
  listBills,
  updateBill,
  MAX_BILLS_PER_USER,
  type Bill,
  type BillAmounts,
  type BillInput,
} from '../lib/bills'

const FIELDS = ['bill', 'tipPercent', 'people', 'currency', 'note'] as const
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_NOTE = 200
const round2 = (n: number) => Math.round(n * 100) / 100

function billId(c: Context<AppEnv>): string {
  const id = c.req.param('id') ?? ''
  if (!UUID.test(id)) {
    throw new ApiError(400, 'FIELD_TYPE', 'Bad request', 'A bill id is a UUID, for example 3f2b8c1e-…', [{ field: 'id', message: 'must be a UUID' }])
  }
  return id.toLowerCase()
}

async function ownBill(db: D1Database, owner: string, id: string): Promise<Bill> {
  const bill = await findBill(db, owner, id)
  // Another user's bill gives the same 404, so nobody learns that the id exists.
  if (!bill) throw new ApiError(404, 'BILL_NOT_FOUND', 'Not found', `There is no bill ${id}`)
  return bill
}

function readNote(body: Record<string, unknown>, issues: Issue[]): string | null | undefined {
  if (!('note' in body)) return undefined
  const note = body.note
  if (note === null) return null
  if (typeof note !== 'string' || note.length > MAX_NOTE) {
    issues.push({ field: 'note', code: 'FIELD_TYPE', status: 400, message: `note must be text of at most ${MAX_NOTE} characters` })
    return undefined
  }
  return note.trim() === '' ? null : note
}

function amountsFor(input: BillInput): BillAmounts {
  const r = computeTip(input.bill, input.tipPercent, input.people)
  return { tipAmount: round2(r.tipAmount), total: round2(r.total), tipPerPerson: round2(r.tipPerPerson), totalPerPerson: round2(r.totalPerPerson) }
}

/** Reads a full bill (POST, PUT). Amounts sent by the client are refused with 400 FIELD_NOT_ALLOWED. */
async function readFullBill(c: Context<AppEnv>, db: D1Database): Promise<BillInput> {
  const body = await readJsonObject(c)
  const issues: Issue[] = []
  rejectUnknownFields(body, FIELDS, issues)
  const bill = readNumber(body, 'bill', issues)
  const tipPercent = readNumber(body, 'tipPercent', issues)
  const people = readInteger(body, 'people', issues)
  const currency = readCurrencyCode(body, 'currency', issues)
  const note = readNote(body, issues)
  checkTipRules(bill, tipPercent, people, issues)
  await currencyFormat(db, currency, 'currency', issues)
  throwIfIssues(issues)
  return { bill: bill as number, tipPercent: tipPercent as number, people: people as number, currency: currency as string, note: note ?? null }
}

export const billRoutes = new Hono<AppEnv>()

billRoutes.use('/v1/bills', requireRole('admin', 'user'))
billRoutes.use('/v1/bills/*', requireRole('admin', 'user'))

billRoutes.get('/v1/bills', async (c) => {
  const db = requireDb(c)
  const issues: Issue[] = []
  const limit = queryInt(c.req.query('limit'), 'limit', 20, 1, 50, issues)
  const offset = queryInt(c.req.query('offset'), 'offset', 0, 0, Number.MAX_SAFE_INTEGER, issues)
  throwIfIssues(issues)
  const { items, total } = await listBills(db, c.get('user').username, limit, offset)
  return c.json({ items, total, limit, offset })
})

billRoutes.post('/v1/bills', async (c) => {
  const db = requireDb(c)
  const owner = c.get('user').username
  const input = await readFullBill(c, db)
  if ((await countBills(db, owner)) >= MAX_BILLS_PER_USER) {
    throw new ApiError(422, 'LIMIT_REACHED', 'Unprocessable request', `One user may keep at most ${MAX_BILLS_PER_USER} bills`)
  }
  const id = crypto.randomUUID()
  await insertBill(db, id, owner, input, amountsFor(input))
  c.header('Location', `/v1/bills/${id}`)
  return c.json(await ownBill(db, owner, id), 201)
})

billRoutes.get('/v1/bills/:id', async (c) => {
  const db = requireDb(c)
  return c.json(await ownBill(db, c.get('user').username, billId(c)))
})

billRoutes.put('/v1/bills/:id', async (c) => {
  const db = requireDb(c)
  const owner = c.get('user').username
  const id = billId(c)
  const input = await readFullBill(c, db)
  await ownBill(db, owner, id)
  await updateBill(db, id, owner, input, amountsFor(input))
  return c.json(await ownBill(db, owner, id))
})

billRoutes.patch('/v1/bills/:id', async (c) => {
  const db = requireDb(c)
  const owner = c.get('user').username
  const id = billId(c)
  const body = await readJsonObject(c)
  const issues: Issue[] = []
  rejectUnknownFields(body, FIELDS, issues)
  if (Object.keys(body).length === 0) {
    issues.push({ field: 'body', code: 'FIELD_REQUIRED', status: 400, message: `Send at least one of ${FIELDS.join(', ')}` })
  }
  const bill = readNumber(body, 'bill', issues, false)
  const tipPercent = readNumber(body, 'tipPercent', issues, false)
  const people = readInteger(body, 'people', issues, false)
  const currency = readCurrencyCode(body, 'currency', issues, false)
  const note = readNote(body, issues)
  checkTipRules(bill, tipPercent, people, issues)
  await currencyFormat(db, currency, 'currency', issues)
  throwIfIssues(issues)
  const current = await ownBill(db, owner, id)
  const next: BillInput = {
    bill: bill ?? current.bill,
    tipPercent: tipPercent ?? current.tipPercent,
    people: people ?? current.people,
    currency: currency ?? current.currency,
    note: note === undefined ? current.note : note,
  }
  await updateBill(db, id, owner, next, amountsFor(next))
  return c.json(await ownBill(db, owner, id))
})

billRoutes.delete('/v1/bills/:id', async (c) => {
  const db = requireDb(c)
  const owner = c.get('user').username
  const id = billId(c)
  await ownBill(db, owner, id)
  await deleteBill(db, id, owner)
  return c.body(null, 204)
})

function queryInt(raw: string | undefined, field: string, fallback: number, min: number, max: number, issues: Issue[]): number {
  if (raw === undefined || raw === '') return fallback
  const n = Number(raw)
  if (!/^\d+$/.test(raw) || n < min || n > max) {
    issues.push({ field, code: 'FIELD_TYPE', status: 400, message: `${field} must be a whole number from ${min}${max < Number.MAX_SAFE_INTEGER ? ` to ${max}` : ' up'}` })
    return fallback
  }
  return n
}
