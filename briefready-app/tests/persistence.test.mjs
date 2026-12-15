// Regression tests for project persistence: exact error reporting and
// serialization of new feature data (workspace_data, acceptance criteria).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
for (const f of ['util', 'dates', 'vocab', 'industry', 'extractor', 'checks', 'gate', 'scoring', 'brief', 'pipeline', 'sample']) {
  require(`../lib/engine/${f}.js`)
}
const { sample } = globalThis.BR

const { describePersistenceError, getPersistenceErrorInfo } = await import('../lib/persistence-error.ts')
const { projectToRow, rowToProject } = await import('../lib/supabase/project-repository.ts')

const WORKSPACE_ERROR = {
  code: '42703',
  details: null,
  hint: null,
  message: 'column projects.workspace_data does not exist',
}

function makeProject() {
  const analysis = sample.run()
  return {
    id: 'project-1',
    ownerId: 'user-1',
    name: 'Save test project',
    description: 'Project used by persistence tests.',
    projectType: analysis.primary_industry ?? 'General project',
    readinessLabel: 'Clarification required',
    createdAt: 'Dec 15, 2026',
    updatedAt: 'Dec 15, 2026',
    archivedAt: null,
    analysisVersion: 1,
    projectVersion: 1,
    originalRequest: analysis.original_text,
    analysisResult: analysis,
    originalBrief: analysis.brief,
    selectedQuestionIds: Object.fromEntries(analysis.questions.map((q) => [q.id, true])),
    deliverables: [
      {
        label: 'E-commerce store',
        checked: false,
        source: 'confirmed',
        clientAccepted: true,
        criteria: [
          {
            id: 'ac-1',
            text: 'Checkout loads in under 2 seconds.',
            satisfied: true,
            approved: true,
            source: 'manual',
            createdAt: '2026-12-15T00:00:00.000Z',
          },
        ],
      },
    ],
    clarificationLog: [],
    sources: [
      {
        id: 'src-1',
        name: 'client-brief.pdf',
        type: 'pdf',
        content: '[Page 1]\nBudget is $5,000.',
        createdAt: '2026-12-15T00:00:00.000Z',
        status: 'ready',
        sizeBytes: 26,
        linkedRequirementIds: ['i1'],
      },
    ],
    decisions: [
      {
        id: 'dec-1',
        title: 'Payment method',
        description: 'Client confirmed.',
        previousValue: 'Unclear',
        currentValue: 'Online payments only',
        requirementIds: ['i1'],
        author: 'Alex Morgan',
        authorRole: 'freelancer',
        approvalStatus: 'pending_approval',
        origin: 'manual',
        note: 'Added manually.',
        createdAt: '2026-12-15T00:00:00.000Z',
        updatedAt: '2026-12-15T00:00:00.000Z',
        history: [],
      },
    ],
    inReviewHistory: true,
    legacyId: null,
  }
}

function makeRow(project, ownerId = 'user-1') {
  const row = projectToRow(ownerId, project, false)
  return {
    ...row,
    version: 1,
    created_at: '2026-12-15T00:00:00.000Z',
    updated_at: '2026-12-15T00:00:00.000Z',
  }
}

test('describePersistenceError keeps the real PostgREST message and code', () => {
  const msg = describePersistenceError(WORKSPACE_ERROR)
  assert.match(msg, /column projects\.workspace_data does not exist/)
  assert.match(msg, /code 42703/)
  assert.match(msg, /20261215000100_workspace_data\.sql/)
  assert.notEqual(msg, 'Project save failed.')
})

test('describePersistenceError names the migration for the schema-cache error too', () => {
  const msg = describePersistenceError({
    code: 'PGRST204',
    message: "Could not find the 'workspace_data' column of 'projects' in the schema cache",
    details: null,
    hint: null,
  })
  assert.match(msg, /Could not find the 'workspace_data' column/)
  assert.match(msg, /code PGRST204/)
  assert.match(msg, /20261215000100_workspace_data\.sql/)
})

test('describePersistenceError handles Error, string, RLS and unknown errors', () => {
  assert.equal(describePersistenceError(new Error('Network request failed')), 'Network request failed')
  assert.equal(describePersistenceError('permission denied for table projects'), 'permission denied for table projects')
  assert.equal(
    describePersistenceError({
      code: '42501',
      message: 'new row violates row-level security policy for table "projects"',
      details: null,
      hint: null,
    }),
    'new row violates row-level security policy for table "projects" (code 42501)',
  )
  assert.equal(describePersistenceError(null), 'Project save failed.')
  assert.equal(describePersistenceError({}), 'Project save failed.')
  assert.equal(describePersistenceError({ message: 'down' }, 'Fallback'), 'down')
  assert.equal(getPersistenceErrorInfo(WORKSPACE_ERROR).code, '42703')
})

test('projectToRow stores sources and decisions in workspace_data and keeps criteria in deliverables', () => {
  const project = makeProject()
  const row = projectToRow('user-1', project, false)
  assert.equal(row.id, 'project-1')
  assert.equal(row.owner_id, 'user-1')
  assert.deepEqual(row.workspace_data, { sources: project.sources, decisions: project.decisions })
  assert.deepEqual(row.deliverables, project.deliverables)
  const legacyImportRow = projectToRow('user-1', project, true)
  assert.equal('workspace_data' in legacyImportRow, true)
  assert.equal('id' in legacyImportRow, false)
})

test('rowToProject restores workspace data, acceptance criteria and client acceptance', () => {
  const project = makeProject()
  const restored = rowToProject(makeRow(project))
  assert.equal(restored.id, 'project-1')
  assert.equal(restored.sources.length, 1)
  assert.equal(restored.sources[0].id, 'src-1')
  assert.equal(restored.sources[0].name, 'client-brief.pdf')
  assert.equal(restored.sources[0].type, 'pdf')
  assert.equal(restored.sources[0].content, project.sources[0].content)
  assert.equal(restored.sources[0].status, 'ready')
  assert.deepEqual(restored.sources[0].linkedRequirementIds, ['i1'])
  assert.equal(restored.decisions.length, 1)
  assert.equal(restored.decisions[0].title, 'Payment method')
  assert.equal(restored.decisions[0].currentValue, 'Online payments only')
  assert.equal(restored.decisions[0].approvalStatus, 'pending_approval')
  assert.equal(restored.deliverables[0].clientAccepted, true)
  assert.equal(restored.deliverables[0].criteria.length, 1)
  assert.equal(restored.deliverables[0].criteria[0].text, 'Checkout loads in under 2 seconds.')
})

test('rowToProject keeps rows saved before the feature expansion backward-compatible', () => {
  const project = makeProject()
  // Old row shape: no workspace_data column and deliverables without criteria or clientAccepted.
  const oldRow = makeRow(project)
  delete oldRow.workspace_data
  oldRow.deliverables = oldRow.deliverables.map((item) => ({
    label: item.label,
    checked: item.checked,
    source: item.source,
  }))
  const restored = rowToProject(oldRow)
  assert.deepEqual(restored.sources, [])
  assert.deepEqual(restored.decisions, [])
  assert.equal(restored.deliverables[0].label, 'E-commerce store')
  assert.equal(restored.deliverables[0].criteria, undefined)
  assert.equal(restored.deliverables[0].clientAccepted, undefined)
})
