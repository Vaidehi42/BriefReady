import test from 'node:test'
import assert from 'node:assert/strict'
if (typeof globalThis.window === 'undefined') {
  globalThis.window = globalThis
}
import { analyzeDeterministic } from '../lib/deterministic-engine.ts'
import { compareScope, formatScopeChangeReport } from '../lib/scope-comparison.ts'

test('restaurant scenario: detects modified quantities, additions, explicit removal, unchanged constraints, and conflict', () => {
  const original =
    'Build a restaurant website with 10 pages, a contact form, a photo gallery and a menu section. The budget is ₹25,000 and the deadline is 30 days. Include two rounds of revisions.'
  const updated =
    'Increase the website from 10 pages to 15 pages. Add online payment integration and a table reservation system. Remove the photo gallery. Increase the revisions from two rounds to three rounds. Keep the original budget and deadline unchanged.'

  const baseline = analyzeDeterministic(original)
  const result = compareScope({
    baseline,
    baselineText: original,
    baselineVersion: 'v1',
    updateText: updated,
    mode: 'incremental',
  })

  const pageItem = result.items.find((i) => i.requirementName === 'Page count')
  assert.equal(pageItem?.classification, 'Modified')
  assert.equal(pageItem?.originalValue, '10 pages')
  assert.equal(pageItem?.updatedValue, '15 pages')

  const revItem = result.items.find((i) => i.requirementName === 'Revision rounds')
  assert.equal(revItem?.classification, 'Modified')
  assert.equal(revItem?.originalValue, '2 rounds')
  assert.equal(revItem?.updatedValue, '3 rounds')

  const budgetItem = result.items.find((i) => i.requirementName === 'Project budget')
  assert.equal(budgetItem?.classification, 'Unchanged')

  const deadlineItem = result.items.find((i) => i.requirementName === 'Delivery deadline')
  assert.equal(deadlineItem?.classification, 'Unchanged')

  const galleryItem = result.items.find((i) => i.requirementName.toLowerCase().includes('gallery'))
  assert.equal(galleryItem?.classification, 'Explicitly Removed')

  const paymentItem = result.items.find(
    (i) =>
      i.requirementName.toLowerCase().includes('payment') ||
      (i.updatedQuote ?? '').toLowerCase().includes('payment'),
  )
  assert.equal(paymentItem?.classification, 'Added')

  const reservationItem = result.items.find((i) => i.requirementName.toLowerCase().includes('reservation'))
  assert.equal(reservationItem?.classification, 'Added')

  assert.equal(result.summary.commercialOrScheduleConflict, true)
})

test('conversational page-count increase without verified baseline is classified as Requires Clarification', () => {
  const original = 'Build a bakery website with a contact form and photo gallery.'
  const updated = 'The client has asked me to increase the size of pages of website from 10 to 15.'

  const baseline = analyzeDeterministic(original)
  const result = compareScope({
    baseline,
    baselineText: original,
    baselineVersion: 'v1',
    updateText: updated,
    mode: 'incremental',
  })

  const pageItem = result.items.find((i) => i.requirementName === 'Page count')
  assert.equal(pageItem?.classification, 'Requires Clarification')
  assert.equal(pageItem?.updatedValue, '15 pages')
  assert.match(pageItem?.explanation ?? '', /could not be independently verified/i)
})

test('omission in replacement mode is Not Mentioned in Update, never Explicitly Removed', () => {
  const original = 'Build a portfolio website with a contact form and blog section.'
  const updated = 'Build a portfolio website with a dark mode toggle.'

  const baseline = analyzeDeterministic(original)
  const result = compareScope({
    baseline,
    baselineText: original,
    baselineVersion: 'v1',
    updateText: updated,
    mode: 'replacement',
  })

  const removed = result.items.filter((i) => i.classification === 'Explicitly Removed')
  assert.equal(removed.length, 0)
  assert.ok(result.items.some((i) => i.classification === 'Not Mentioned in Update'))
})

test('relative quantity addition calculates total only when baseline is verified', () => {
  const withBaseline = analyzeDeterministic('Build a mobile app with 8 screens.')
  const res1 = compareScope({
    baseline: withBaseline,
    baselineText: 'Build a mobile app with 8 screens.',
    baselineVersion: 'v1',
    updateText: 'Add five more screens.',
    mode: 'incremental',
  })
  const screens1 = res1.items.find((i) => i.requirementName === 'Screen count')
  assert.equal(screens1?.classification, 'Modified')
  assert.equal(screens1?.updatedValue, '13 screens')

  const withoutBaseline = analyzeDeterministic('Build a mobile app with login.')
  const res2 = compareScope({
    baseline: withoutBaseline,
    baselineText: 'Build a mobile app with login.',
    baselineVersion: 'v1',
    updateText: 'Add five more screens.',
    mode: 'incremental',
  })
  const screens2 = res2.items.find((i) => i.requirementName === 'Screen count')
  assert.equal(screens2?.classification, 'Requires Clarification')
})

test('copyable report excludes internal notes by default', () => {
  const baseline = analyzeDeterministic('Build a website with 5 pages.')
  const result = compareScope({
    baseline,
    baselineText: 'Build a website with 5 pages.',
    baselineVersion: 'v1',
    updateText: 'Increase from 5 pages to 8 pages.',
    mode: 'incremental',
  })
  result.items[0].reviewNote = 'Secret margin note'

  const clientReport = formatScopeChangeReport(result, 'Test Project', false)
  assert.equal(clientReport.includes('Secret margin note'), false)

  const internalReport = formatScopeChangeReport(result, 'Test Project', true)
  assert.equal(internalReport.includes('Secret margin note'), true)
})
