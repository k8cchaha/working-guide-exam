'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteBankAction, updateBankAction } from '@/actions/admin'
import { deleteSurveyBankAction } from '@/actions/survey'
import CreateBankModal from './CreateBankModal'
import ManageQuestionsModal from './ManageQuestionsModal'
import SurveyBuilder, { type SurveyBankData } from './SurveyBuilder'

export interface QuestionData {
  id: string
  type: string
  text: string
  points: number
  isBonus: boolean
  options: unknown
  gradingHint: string | null
  sortOrder: number
  createdAt: Date
}

export interface BankData {
  id: string
  adminUsername: string
  ownerKey: string
  name: string
  isShared: boolean
  createdAt: Date
  questions: QuestionData[]
}

interface Props {
  banks: BankData[]
  surveyBanks: SurveyBankData[]
  currentOwnerKey: string
}

const TYPE_LABEL: Record<string, string> = {
  single: '單選',
  multiple: '複選',
  true_false: '是非',
  short_answer: '問答',
}

// ── Settings modal (includes delete trigger) ──────────────────────────────────

function BankSettingsModal({
  bank,
  onSave,
  onDelete,
  onClose,
}: {
  bank: BankData
  onSave: (updated: Pick<BankData, 'id' | 'name' | 'isShared'>) => void
  onDelete: (bank: BankData) => void
  onClose: () => void
}) {
  const [name, setName] = useState(bank.name)
  const [isShared, setIsShared] = useState(bank.isShared)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    if (!name.trim()) { setError('請輸入題庫名稱'); return }
    setSaving(true)
    setError('')
    const result = await updateBankAction(bank.id, { name: name.trim(), isShared })
    if (result.error) { setError(result.error); setSaving(false); return }
    onSave({ id: bank.id, name: name.trim(), isShared })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b">
          <h2 className="text-lg font-semibold text-gray-800">題庫設定</h2>
          <button type="button" onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl leading-none px-1">×</button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">題庫名稱</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoFocus
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 transition" />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700 select-none">
            <input type="checkbox" checked={isShared} onChange={(e) => setIsShared(e.target.checked)}
              className="accent-indigo-600" />
            🌐 僅共用給相同身分的其他帳號
          </label>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          {/* Danger zone */}
          <div className="pt-2 border-t">
            <button type="button"
              onClick={() => { onClose(); onDelete(bank) }}
              className="text-sm text-red-500 hover:text-red-700 hover:underline">
              刪除此題庫…
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t">
          <button type="button" onClick={onClose}
            className="text-sm text-gray-500 hover:text-gray-700">取消</button>
          <button type="button" onClick={handleSave} disabled={saving || !name.trim()}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-6 py-2 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed">
            {saving ? '儲存中…' : '儲存'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Delete confirmation modal ─────────────────────────────────────────────────

function DeleteBankModal({
  bank,
  onConfirm,
  onClose,
}: {
  bank: BankData
  onConfirm: (bankId: string, password: string) => Promise<string | null>
  onClose: () => void
}) {
  const [password, setPassword] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    if (!password) { setError('請輸入密碼'); return }
    setDeleting(true)
    setError('')
    const err = await onConfirm(bank.id, password)
    if (err) { setError(err); setDeleting(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b">
          <h2 className="text-lg font-semibold text-gray-800">確認刪除題庫</h2>
          <button type="button" onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl leading-none px-1">×</button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-gray-600">
            即將刪除「<span className="font-semibold text-gray-800">{bank.name}</span>」
            及其所有 <span className="font-semibold">{bank.questions.length}</span> 道題目，此操作無法復原。
          </p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">請輸入你的登入密碼確認</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleDelete()}
              placeholder="登入密碼" autoFocus
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-red-400 transition" />
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t">
          <button type="button" onClick={onClose}
            className="text-sm text-gray-500 hover:text-gray-700">取消</button>
          <button type="button" onClick={handleDelete} disabled={deleting || !password}
            className="bg-red-600 hover:bg-red-700 text-white font-semibold px-6 py-2 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed">
            {deleting ? '刪除中…' : '確認刪除'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Bank card ─────────────────────────────────────────────────────────────────

function BankCard({
  bank, isOwn, onSettings, onCardClick,
}: {
  bank: BankData
  isOwn: boolean
  onSettings: (bank: BankData) => void
  onCardClick: (bank: BankData) => void
}) {
  const totalScore = bank.questions
    .filter((q) => !q.isBonus)
    .reduce((sum, q) => sum + q.points, 0)

  return (
    <div
      className="border rounded-xl p-3 bg-gray-50 hover:bg-gray-100 transition cursor-pointer"
      onClick={() => onCardClick(bank)}
    >
      {/* Row 1: name (left) + shared badge (right) */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium text-sm text-gray-800 truncate">{bank.name}</span>
          {!isOwn && <span className="text-xs text-gray-400 shrink-0">由 {bank.adminUsername} 提供</span>}
        </div>
        {bank.isShared
          ? <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full shrink-0">🌐 共用中</span>
          : isOwn && <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full shrink-0">🔒 未共用</span>
        }
      </div>

      {/* Row 2: stats + settings button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-gray-500 flex-wrap">
          <span>總分 <span className="font-medium text-gray-700">{totalScore}</span> 分</span>
          <span>{bank.questions.length} 題</span>
        </div>
        {isOwn && (
          <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => onSettings(bank)}
              className="text-xs text-indigo-600 hover:underline whitespace-nowrap">
              設定
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Panel ─────────────────────────────────────────────────────────────────────

export default function BankManagerPanel({ banks: initial, surveyBanks, currentOwnerKey }: Props) {
  const router = useRouter()
  const [banks, setBanks] = useState<BankData[]>(initial)
  const [createOpen, setCreateOpen] = useState(false)
  const [settingsBank, setSettingsBank] = useState<BankData | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<BankData | null>(null)
  const [managingBank, setManagingBank] = useState<BankData | null>(null)
  const [creatingSurvey, setCreatingSurvey] = useState(false)
  const [managingSurvey, setManagingSurvey] = useState<SurveyBankData | null>(null)
  const [deletingSurvey, setDeletingSurvey] = useState<SurveyBankData | null>(null)
  const [surveyPassword, setSurveyPassword] = useState('')
  const [surveyDeleteError, setSurveyDeleteError] = useState('')
  const [surveyDeleting, setSurveyDeleting] = useState(false)

  useEffect(() => {
    setBanks(initial)
  }, [initial])

  async function handleDeleteConfirm(bankId: string, password: string): Promise<string | null> {
    const result = await deleteBankAction(bankId, password)
    if (result.error) return result.error
    setBanks((prev) => prev.filter((b) => b.id !== bankId))
    setDeleteTarget(null)
    return null
  }

  function handleSettingsSave(updated: Pick<BankData, 'id' | 'name' | 'isShared'>) {
    setBanks((prev) => prev.map((b) => b.id === updated.id ? { ...b, ...updated } : b))
    setSettingsBank(null)
  }

  function handleManageClose(updatedQuestions: QuestionData[]) {
    if (managingBank) {
      setBanks((prev) => prev.map((b) =>
        b.id === managingBank.id ? { ...b, questions: updatedQuestions } : b
      ))
    }
    setManagingBank(null)
  }

  function handleCreateDone() {
    setCreateOpen(false)
    router.refresh()
  }

  const myBanks = banks.filter((b) => b.ownerKey === currentOwnerKey)
  const sharedBanks = banks.filter((b) => b.ownerKey !== currentOwnerKey)

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
      <button type="button" onClick={() => setCreateOpen(true)}
        className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2.5 rounded-xl transition">
        ＋ 建立新題庫
      </button>
      <button type="button" onClick={() => setCreatingSurvey(true)}
        className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2.5 rounded-xl transition">
        ＋ 建立新問卷庫
      </button>
      </div>

      {banks.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-8">尚未建立任何題庫</p>
      ) : (
        <>
          {myBanks.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">我建立的</p>
              <div className="space-y-2">
                {myBanks.map((bank) => (
                  <BankCard key={bank.id} bank={bank} isOwn
                    onSettings={setSettingsBank}
                    onCardClick={setManagingBank}
                  />
                ))}
              </div>
            </div>
          )}

          {sharedBanks.length > 0 && (
            <div className={myBanks.length > 0 ? 'mt-4' : ''}>
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">他人共用的</p>
              <div className="space-y-2">
                {sharedBanks.map((bank) => (
                  <BankCard key={bank.id} bank={bank} isOwn={false}
                    onSettings={setSettingsBank}
                    onCardClick={setManagingBank}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="border-t pt-4">
        <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">問卷</p>
        {surveyBanks.length === 0 ? <p className="text-sm text-gray-400 text-center py-4">尚無問卷庫</p> :
          <div className="space-y-2">{surveyBanks.map((bank) => {
            const isOwn = bank.ownerKey === currentOwnerKey
            const questionCount = bank.sections.reduce((sum, section) => sum + section.questions.length, 0)
            return <div key={bank.id} className="border rounded-xl p-3 bg-gray-50 hover:bg-gray-100 transition">
              <button type="button" onClick={() => setManagingSurvey(bank)} className="w-full text-left">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-medium text-sm text-gray-800 truncate">{bank.name}{!isOwn && <span className="text-xs text-gray-400 ml-2">由 {bank.adminUsername} 提供</span>}</span>
                  <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full shrink-0">{bank.isShared ? '🌐 共用中' : '🔒 未共用'}</span>
                </div>
              </button>
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => setManagingSurvey(bank)} className="text-xs text-gray-500">問卷 {questionCount} 題</button>
                {isOwn && <button type="button" onClick={() => { setDeletingSurvey(bank); setSurveyPassword(''); setSurveyDeleteError('') }} className="text-xs text-red-500 hover:underline">刪除</button>}
              </div>
            </div>
          })}</div>}
      </div>

      {(creatingSurvey || managingSurvey) && <SurveyBuilder
        bank={managingSurvey ?? undefined}
        readOnly={!!managingSurvey && managingSurvey.ownerKey !== currentOwnerKey}
        onClose={() => { setCreatingSurvey(false); setManagingSurvey(null) }}
        onDone={() => { setCreatingSurvey(false); setManagingSurvey(null); router.refresh() }}
      />}
      {deletingSurvey && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4 p-6 space-y-4">
          <h2 className="font-semibold">確認刪除問卷庫</h2>
          <p className="text-sm text-gray-600">刪除「{deletingSurvey.name}」不會影響已建立的問卷測驗。請輸入登入密碼確認。</p>
          <input type="password" value={surveyPassword} onChange={(event) => setSurveyPassword(event.target.value)} aria-label="登入密碼" className="w-full border rounded-lg px-3 py-2" />
          {surveyDeleteError && <p role="alert" className="text-sm text-red-500">{surveyDeleteError}</p>}
          <div className="flex justify-between">
            <button type="button" onClick={() => setDeletingSurvey(null)}>取消</button>
            <button type="button" disabled={!surveyPassword || surveyDeleting} className="bg-red-600 text-white px-4 py-2 rounded-lg disabled:opacity-50" onClick={async () => {
              setSurveyDeleting(true)
              try {
                const result = await deleteSurveyBankAction(deletingSurvey.id, surveyPassword)
                if (result.error) setSurveyDeleteError(result.error)
                else { setDeletingSurvey(null); router.refresh() }
              } finally { setSurveyDeleting(false) }
            }}>{surveyDeleting ? '刪除中…' : '確認刪除'}</button>
          </div>
        </div>
      </div>}

      {createOpen && (
        <CreateBankModal onDone={handleCreateDone} onClose={() => setCreateOpen(false)} />
      )}

      {settingsBank && (
        <BankSettingsModal
          bank={settingsBank}
          onSave={handleSettingsSave}
          onDelete={(bank) => { setSettingsBank(null); setDeleteTarget(bank) }}
          onClose={() => setSettingsBank(null)}
        />
      )}

      {deleteTarget && (
        <DeleteBankModal
          bank={deleteTarget}
          onConfirm={handleDeleteConfirm}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {managingBank && (
        <ManageQuestionsModal
          bank={managingBank}
          readOnly={managingBank.ownerKey !== currentOwnerKey}
          onClose={handleManageClose}
        />
      )}
    </div>
  )
}
