import { describe, expect, it } from 'vitest'
import { moneyInOut } from '../ledger'
import { pesos } from '../money'
import { account, tx } from './fixtures'

describe('moneyInOut', () => {
  const bank = account()

  it('counts income in, and expenses and transfer fees out', () => {
    const txs = [
      tx({ accountId: bank.id, type: 'income', amount: pesos(15_000) }),
      tx({ accountId: bank.id, amount: pesos(500) }),
      tx({ accountId: bank.id, amount: pesos(2_000), isOneTime: true }),
      tx({ accountId: bank.id, type: 'transfer', toAccountId: 'wallet', amount: pesos(1_000), fee: pesos(15) }),
    ]
    expect(moneyInOut(txs)).toEqual({ moneyIn: pesos(15_000), moneyOut: pesos(2_515) })
  })

  it('ignores transfer amounts and deleted transactions', () => {
    const txs = [
      tx({ accountId: bank.id, type: 'transfer', toAccountId: 'card', amount: pesos(3_000) }),
      tx({ accountId: bank.id, amount: pesos(400), deletedAt: '2026-11-02T00:00:00.000Z' }),
    ]
    expect(moneyInOut(txs)).toEqual({ moneyIn: 0, moneyOut: 0 })
  })
})
