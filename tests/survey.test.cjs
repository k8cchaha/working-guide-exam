const { test } = require('node:test')
const assert = require('node:assert/strict')
const { validateSurveySections, validateSurveyAnswers } = require('../.test-build/lib/survey.js')

const sections = [{
  id: 'section', title: 'Section', description: '', questions: [
    { id: 'single', type: 'single', text: 'Single', options: ['A', 'B'] },
    { id: 'multiple', type: 'multiple', text: 'Multiple', options: ['A', 'B'] },
    { id: 'boolean', type: 'true_false', text: 'Boolean', options: ['是', '否'] },
    { id: 'text', type: 'short_answer', text: 'Text', options: [] },
  ],
}]

test('survey definition validates question types and unique IDs', () => {
  assert.equal(validateSurveySections(sections), true)
  assert.equal(validateSurveySections([]), false)
  assert.equal(validateSurveySections([{ ...sections[0], questions: [sections[0].questions[0], sections[0].questions[0]] }]), false)
  assert.equal(validateSurveySections([{ ...sections[0], questions: [{ ...sections[0].questions[2], options: ['yes', 'no'] }] }]), false)
})

test('survey answers require one valid answer per question', () => {
  const answers = { single: 'A', multiple: ['A', 'B'], boolean: '是', text: 'answer' }
  assert.equal(validateSurveyAnswers(sections, answers), true)
  assert.equal(validateSurveyAnswers(sections, { ...answers, single: 'invalid' }), false)
  assert.equal(validateSurveyAnswers(sections, { ...answers, multiple: ['A', 'A'] }), false)
  assert.equal(validateSurveyAnswers(sections, { ...answers, text: ' ' }), false)
  assert.equal(validateSurveyAnswers(sections, { ...answers, extra: 'A' }), false)
})

const { readFileSync } = require('node:fs')
const path = require('node:path')
const { Script } = require('node:vm')
const ts = require('typescript')
const filename = path.resolve(__dirname, '../src/actions/survey.ts')
const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
  fileName: filename,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
})
const instantiate = new Script(`(function(require, module, exports) {\n${outputText}\n})`, { filename }).runInThisContext()

function harness({ session = { ownerKey: 'user:owner', role: 'user', username: 'owner' }, google = null, db = {}, passwordValid = true, openAtCommit = true } = {}) {
  const calls = []
  const revalidated = []
  const passwordChecks = []
  const prisma = {}
  for (const model of ['survey', 'surveyBank', 'surveyMember', 'surveyResponse']) {
    prisma[model] = new Proxy({}, { get: (_, method) => async (args) => {
      calls.push({ name: `${model}.${method}`, args })
      assert.equal(typeof db[`${model}.${method}`], 'function', `Unexpected Prisma call: ${model}.${method}`)
      return db[`${model}.${method}`](args)
    } })
  }
  prisma.$transaction = async (callback) => callback({
    $queryRaw: async () => [{ isOpen: openAtCommit }],
    surveyResponse: prisma.surveyResponse,
  })
  const dependencies = {
    '@prisma/client': { Prisma: { PrismaClientKnownRequestError: class extends Error {} } },
    'next/cache': { revalidatePath: (path) => revalidated.push(path) },
    '@/auth': { auth: async () => google },
    '@/lib/auth': { getManagementSession: async () => session, validateManagementPassword: async (...args) => { passwordChecks.push(args); return passwordValid } },
    '@/lib/db': { prisma },
    '@/lib/password': { hashPassword: async (value) => `hash:${value}`, verifyPassword: async () => passwordValid },
    '@/lib/session-token': { readableBankWhere: (ownerKey, role) => ({ OR: [{ ownerKey }, { isShared: true, ownerKey: { startsWith: `${role}:` } }] }) },
    '@/lib/survey': { validateSurveySections, validateSurveyAnswers },
  }
  const module = { exports: {} }
  instantiate((name) => {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`)
    return dependencies[name]
  }, module, module.exports)
  return { actions: module.exports, calls, revalidated, passwordChecks }
}

const validAnswers = { single: 'A', multiple: ['A'], boolean: '是', text: 'answer' }
const survey = { id: 'survey', isOpen: true, authMode: 'ANONYMOUS', sections }

test('survey management requires a session and scopes state changes to the owner', async () => {
  const unauthorized = harness({ session: null })
  assert.deepEqual(await unauthorized.actions.createSurveyAction({}), { error: '未授權' })
  assert.deepEqual(await unauthorized.actions.setSurveyOpenAction('survey', false), { error: '未授權' })
  assert.deepEqual(unauthorized.calls, [])
  const owner = harness({ db: { 'survey.updateMany': () => ({ count: 0 }) } })
  assert.deepEqual(await owner.actions.setSurveyOpenAction('survey', false), { error: '找不到問卷' })
  assert.deepEqual(owner.calls[0].args, { where: { id: 'survey', ownerKey: 'user:owner' }, data: { isOpen: false } })
})

test('anonymous submissions never store respondent identity', async () => {
  const h = harness({ db: { 'survey.findUnique': () => survey, 'surveyResponse.create': () => ({}) } })
  assert.deepEqual(await h.actions.submitSurveyAction('survey', validAnswers, 'fake-member', 'fake-password'), { ok: true })
  assert.deepEqual(h.calls[1].args.data, { surveyId: 'survey', respondentKey: null, respondent: null, answers: validAnswers })
})

test('closed surveys and invalid answers cannot be submitted', async () => {
  for (const [fixture, answer] of [[{ ...survey, isOpen: false }, validAnswers], [survey, { ...validAnswers, single: 'invalid' }]]) {
    const h = harness({ db: { 'survey.findUnique': () => fixture } })
    assert.ok((await h.actions.submitSurveyAction('survey', answer)).error)
    assert.equal(h.calls.length, 1)
  }
  const racing = harness({ db: { 'survey.findUnique': () => survey }, openAtCommit: false })
  assert.deepEqual(await racing.actions.submitSurveyAction('survey', validAnswers), { error: '問卷不存在或已停止收件' })
  assert.equal(racing.calls.length, 1)
})

test('password submissions check survey membership and password before saving', async () => {
  const fixture = { ...survey, authMode: 'NAME_PASSWORD' }
  const db = { 'survey.findUnique': () => fixture, 'surveyMember.findFirst': () => ({ id: 'member', name: 'Alice', passwordHash: 'hash' }), 'surveyResponse.create': () => ({}) }
  const rejected = harness({ db, passwordValid: false })
  assert.deepEqual(await rejected.actions.submitSurveyAction('survey', validAnswers, 'member', 'wrong'), { error: '密碼錯誤' })
  assert.equal(rejected.calls.length, 2)
  const accepted = harness({ db })
  assert.deepEqual(await accepted.actions.submitSurveyAction('survey', validAnswers, 'member', 'correct'), { ok: true })
  assert.deepEqual(accepted.calls[1].args.where, { id: 'member', surveyId: 'survey' })
  assert.equal(accepted.calls[2].args.data.respondentKey, 'member:member')
  assert.equal(accepted.calls[2].args.data.respondent, 'Alice')
})

test('Google submissions require a server session and use its email', async () => {
  const db = { 'survey.findUnique': () => ({ ...survey, authMode: 'GOOGLE' }), 'surveyResponse.create': () => ({}) }
  const rejected = harness({ db })
  assert.deepEqual(await rejected.actions.submitSurveyAction('survey', validAnswers), { error: '請先使用 Google 帳號登入' })
  const accepted = harness({ db, google: { user: { email: 'Alice@Example.com' } } })
  assert.deepEqual(await accepted.actions.submitSurveyAction('survey', validAnswers), { ok: true })
  assert.equal(accepted.calls[1].args.data.respondentKey, 'google:alice@example.com')
  assert.equal(accepted.calls[1].args.data.respondent, 'Alice@Example.com')
})

test('creation hashes member passwords and records the owner', async () => {
  const bank = { name: 'Survey', description: '', sections }
  const h = harness({ db: { 'surveyBank.findFirst': () => bank, 'survey.create': () => ({ id: 'new' }) } })
  assert.deepEqual(await h.actions.createSurveyAction({ bankId: 'bank', authMode: 'NAME_PASSWORD', members: [{ name: ' Alice ', password: ' secret ' }] }), { ok: true, id: 'new' })
  assert.deepEqual(h.calls[0].args.where, { id: 'bank', OR: [{ ownerKey: 'user:owner' }, { isShared: true, ownerKey: { startsWith: 'user:' } }] })
  assert.equal(h.calls[1].args.data.ownerKey, 'user:owner')
  assert.deepEqual(h.calls[1].args.data.sections, sections)
  assert.deepEqual(h.calls[1].args.data.members.create, [{ name: 'Alice', passwordHash: 'hash:secret' }])
})

test('survey creation rejects inaccessible banks and anonymous creation needs no members', async () => {
  const denied = harness({ db: { 'surveyBank.findFirst': () => null } })
  assert.ok((await denied.actions.createSurveyAction({ bankId: 'private', authMode: 'ANONYMOUS', members: [] })).error)
  assert.equal(denied.calls.length, 1)
  let saved
  const bank = { name: 'Survey', description: '', sections: structuredClone(sections) }
  const allowed = harness({ db: {
    'surveyBank.findFirst': () => bank,
    'survey.create': ({ data }) => { saved = structuredClone(data); return { id: 'new' } },
  } })
  assert.deepEqual(await allowed.actions.createSurveyAction({ bankId: 'shared', authMode: 'ANONYMOUS', members: [] }), { ok: true, id: 'new' })
  bank.sections[0].questions[0].text = 'Changed later'
  assert.equal(saved.sections[0].questions[0].text, 'Single')
  assert.deepEqual(saved.members.create, [])
})

test('survey bank updates and deletions are owner scoped and deletion verifies password', async () => {
  const input = { name: 'Survey', description: '', isShared: true, sections }
  const h = harness({ db: {
    'surveyBank.updateMany': () => ({ count: 0 }),
    'surveyBank.deleteMany': () => ({ count: 0 }),
  } })
  assert.deepEqual(await h.actions.saveSurveyBankAction(input, 'foreign'), { error: '找不到問卷庫' })
  assert.deepEqual(h.calls[0].args.where, { id: 'foreign', ownerKey: 'user:owner' })
  assert.deepEqual(await h.actions.deleteSurveyBankAction('foreign', 'secret'), { error: '找不到問卷庫' })
  assert.deepEqual(h.calls[1].args.where, { id: 'foreign', ownerKey: 'user:owner' })
  const denied = harness({ passwordValid: false })
  assert.deepEqual(await denied.actions.deleteSurveyBankAction('bank', 'wrong'), { error: '密碼錯誤' })
  assert.deepEqual(denied.calls, [])
})

test('survey deletion requires authentication and the correct management password', async () => {
  const unauthorized = harness({ session: null })
  assert.deepEqual(await unauthorized.actions.deleteSurveyAction('survey', 'secret'), { error: '未授權' })
  assert.deepEqual(unauthorized.calls, [])
  assert.deepEqual(unauthorized.passwordChecks, [])

  const denied = harness({ passwordValid: false })
  assert.deepEqual(await denied.actions.deleteSurveyAction('survey', 'wrong'), { error: '密碼錯誤' })
  assert.equal(denied.passwordChecks[0][1], 'wrong')
  assert.deepEqual(denied.calls, [])

  const invalid = harness()
  assert.deepEqual(await invalid.actions.deleteSurveyAction('', 'secret'), { error: '問卷資料錯誤' })
  assert.deepEqual(invalid.passwordChecks, [])
})

test('survey deletion is owner scoped and revalidates the affected pages', async () => {
  const missing = harness({ db: { 'survey.deleteMany': () => ({ count: 0 }) } })
  assert.deepEqual(await missing.actions.deleteSurveyAction('foreign', 'secret'), { error: '找不到問卷' })
  assert.deepEqual(missing.calls[0].args, { where: { id: 'foreign', ownerKey: 'user:owner' } })
  assert.deepEqual(missing.revalidated, [])

  const owner = harness({ db: { 'survey.deleteMany': () => ({ count: 1 }) } })
  assert.deepEqual(await owner.actions.deleteSurveyAction('survey', 'secret'), { ok: true })
  assert.deepEqual(owner.calls[0].args, { where: { id: 'survey', ownerKey: 'user:owner' } })
  assert.deepEqual(owner.revalidated, ['/admin/dashboard', '/admin/dashboard/surveys/survey', '/survey/survey'])
})