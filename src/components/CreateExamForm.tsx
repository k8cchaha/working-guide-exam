'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createExamAction, saveListAction, deleteSavedListAction } from '@/actions/admin'
import { createSurveyAction } from '@/actions/survey'

type AuthMode = 'NAME_ONLY' | 'NAME_PASSWORD' | 'GOOGLE' | 'SAVED_LIST' | 'ANONYMOUS'
interface MemberRow { name: string; password: string }
export interface SavedListData {
  id: string
  name: string
  authMode: string
  members: { name: string; password: string | null }[]
}
export interface BankSummary {
  id: string
  name: string
  questionCount: number
  adminUsername: string
  totalScore: number
  hasBonus: boolean
  kind: 'question' | 'survey'
}

interface Props { savedLists: SavedListData[]; banks: BankSummary[] }

export default function CreateExamForm({ savedLists: initialLists, banks }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState('')

  const [mode, setMode] = useState<AuthMode>('NAME_ONLY')
  const [passingScore, setPassingScore] = useState<number | null>(null)

  // NAME_ONLY state
  const [nameText, setNameText] = useState('')

  // NAME_PASSWORD state
  const [rows, setRows] = useState<MemberRow[]>([{ name: '', password: '' }])

  // SAVED_LIST state
  const [lists, setLists] = useState<SavedListData[]>(initialLists)
  const [selectedListId, setSelectedListId] = useState('')
  const [deletingId, setDeletingId] = useState('')

  // Bank selection includes the kind because IDs belong to separate tables.
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null)
  const [questionOrder, setQuestionOrder] = useState<'sequential' | 'random'>('sequential')

  const selectedBank = banks.find((b) => `${b.kind}:${b.id}` === selectedBankId) ?? null

  function handleBankChange(id: string) {
    setSelectedBankId(id)
    const bank = banks.find((b) => `${b.kind}:${b.id}` === id)
    if (bank) {
      setPassingScore(bank.kind === 'survey' ? null : Math.floor(bank.totalScore * 0.7))
      if (bank.kind === 'question' && mode === 'ANONYMOUS') setMode('NAME_ONLY')
    }
  }

  // Save-to-list state
  const [showSave, setShowSave] = useState(false)
  const [listName, setListName] = useState('')
  const [saveMsg, setSaveMsg] = useState('')

  // ── helpers ────────────────────────────────────────────────────────────────

  function parsedMembers(): { name: string; password?: string }[] {
    if (mode === 'NAME_ONLY') {
      return nameText
        .split('\n')
        .map((n) => n.trim())
        .filter(Boolean)
        .map((name) => ({ name }))
    }
    return rows
      .filter((r) => r.name.trim())
      .map((r) => ({ name: r.name.trim(), password: r.password.trim() || undefined }))
  }

  function loadSavedList(list: SavedListData) {
    const newMode = list.authMode === 'NAME_PASSWORD' ? 'NAME_PASSWORD' : 'NAME_ONLY'
    if (newMode === 'NAME_ONLY') {
      setNameText(list.members.map((m) => m.name).join('\n'))
    } else {
      setRows(list.members.map((m) => ({ name: m.name, password: m.password ?? '' })))
    }
    setMode(newMode)
    setSelectedListId('')
  }

  // ── submit exam ────────────────────────────────────────────────────────────

  function handleCreate() {
    if (mode === 'SAVED_LIST') return
    if (selectedBankId === null) { setError('請選擇題庫'); return }
    if (!selectedBank) { setError('找不到題庫'); return }
    if (selectedBank.kind === 'question' && passingScore === null) { setError('請輸入合格分數'); return }
    const members = mode === 'GOOGLE' || mode === 'ANONYMOUS' ? [] : parsedMembers()
    if (mode !== 'GOOGLE' && mode !== 'ANONYMOUS' && members.length === 0) { setError('請至少輸入一位成員'); return }
    setError('')
    startTransition(async () => {
      if (selectedBank.kind === 'survey') {
        const result = await createSurveyAction({ bankId: selectedBank.id, authMode: mode, members })
        if (result.error) setError(result.error)
        else if (result.id) router.push(`/admin/dashboard/surveys/${result.id}`)
      } else if (passingScore !== null) {
        const result = await createExamAction(passingScore, mode, members, selectedBank.id, questionOrder)
        if (result?.error) setError(result.error)
      }
    })
  }

  // ── save list ──────────────────────────────────────────────────────────────

  async function handleSaveList() {
    if (!listName.trim()) { setSaveMsg('請輸入清單名稱'); return }
    const members = parsedMembers()
    if (members.length === 0) { setSaveMsg('成員清單不可為空'); return }
    setSaveMsg('')
    const result = await saveListAction(listName.trim(), mode, members)
    if (result?.error) { setSaveMsg(result.error); return }
    if (result?.list) {
      setLists((prev) => {
        const idx = prev.findIndex((l) => l.id === result.list!.id)
        return idx >= 0
          ? prev.map((l) => (l.id === result.list!.id ? result.list! : l))
          : [result.list!, ...prev]
      })
    }
    setSaveMsg('✓ 已儲存')
    setListName('')
    setTimeout(() => { setShowSave(false); setSaveMsg('') }, 1200)
  }

  // ── delete list ────────────────────────────────────────────────────────────

  async function handleDeleteList(id: string) {
    setDeletingId(id)
    const result = await deleteSavedListAction(id)
    if (result.error) { setError(result.error); setDeletingId(''); return }
    setLists((prev) => prev.filter((l) => l.id !== id))
    setDeletingId('')
    router.refresh()
  }

  // ── render helpers ─────────────────────────────────────────────────────────

  const canEdit = mode === 'NAME_ONLY' || mode === 'NAME_PASSWORD'

  // NAME_ONLY: at least one non-blank name
  // NAME_PASSWORD: at least one named row, and every named row has a password
  const canSaveList = (() => {
    if (mode === 'NAME_ONLY') {
      return nameText.split('\n').some((n) => n.trim())
    }
    if (mode === 'NAME_PASSWORD') {
      const namedRows = rows.filter((r) => r.name.trim())
      return namedRows.length > 0 && namedRows.every((r) => r.password.trim())
    }
    return false
  })()

  return (
    <div className="space-y-5">
      {/* 題庫選擇 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">題庫</label>
        {banks.length === 0 ? (
          <p className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            尚無可用題庫，請先至「題庫管理」建立題庫。
          </p>
        ) : (
          <>
            <select
              value={selectedBankId ?? ''}
              onChange={(e) => handleBankChange(e.target.value)}
              className={`border rounded-lg px-3 py-2 hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 transition cursor-pointer w-full ${
                selectedBankId === null ? 'border-amber-400 text-gray-400' : 'border-gray-300'
              }`}
            >
              <option value="" disabled>── 請選擇題庫 ──</option>
              {(['question', 'survey'] as const).map((kind) => <optgroup key={kind} label={kind === 'question' ? '題庫' : '問卷庫'}>
              {banks.filter((bank) => bank.kind === kind).map((bank) => (
                <option key={bank.id} value={`${bank.kind}:${bank.id}`}>
                  {bank.name}（{bank.questionCount} 題）
                </option>
              ))}
              </optgroup>)}
            </select>
            {selectedBankId === null && (
              <p className="text-xs text-amber-600 mt-1">請選擇題庫後才能建立測驗</p>
            )}
          </>
        )}
      </div>

      {/* 題目出現順序 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">題目出現順序</label>
        <div className="flex gap-3">
          {([
            { value: 'sequential', label: '📋 依序' },
            { value: 'random', label: '🔀 隨機' },
          ] as const).map(({ value, label }) => (
            <button
              key={value}
              type="button"
              disabled={selectedBank?.kind === 'survey'}
              onClick={() => setQuestionOrder(value)}
              className={`flex-1 py-2 rounded-lg text-sm font-medium border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                questionOrder === value
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 合格分數 */}
      <div className="flex items-center gap-4">
        <label className="text-sm font-medium text-gray-700 shrink-0">合格分數</label>
        <input
          type="number"
          value={passingScore ?? ''}
          min={0}
          disabled={selectedBankId === null || selectedBank?.kind === 'survey'}
          onChange={(e) => setPassingScore(e.target.value === '' ? null : Number(e.target.value))}
          className="w-28 border border-gray-300 rounded-lg px-3 py-2 hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 transition disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed"
        />
        {selectedBank && selectedBank.kind === 'question' && (
          <span className="text-xs text-gray-400">
            （滿分 {selectedBank.totalScore} 分{selectedBank.hasBonus ? '，加分題可超過' : ''}）
          </span>
        )}
      </div>

      {/* 模式選擇 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">成員登入方式</label>
        <select
          value={mode}
          onChange={(e) => { setMode(e.target.value as AuthMode); setError(''); setShowSave(false) }}
          className="border border-gray-300 rounded-lg px-3 py-2 hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 transition cursor-pointer"
        >
          <option value="NAME_ONLY">名稱清單</option>
          <option value="NAME_PASSWORD">名稱清單 + 密碼</option>
          <option value="GOOGLE">Google 帳號（開放登入）</option>
          <option value="SAVED_LIST">使用常用清單</option>
          {selectedBank?.kind === 'survey' && <option value="ANONYMOUS">匿名</option>}
        </select>
      </div>

      {/* ── NAME_ONLY ─────────────────────────────────────────────────────── */}
      {mode === 'NAME_ONLY' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            成員名單<span className="text-gray-400 font-normal ml-1">（每行一位）</span>
          </label>
          <textarea
            rows={7}
            value={nameText}
            onChange={(e) => setNameText(e.target.value)}
            placeholder={'Alice\nBob\nCharlie'}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
        </div>
      )}

      {/* ── NAME_PASSWORD ──────────────────────────────────────────────────── */}
      {mode === 'NAME_PASSWORD' && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-medium text-gray-700">成員名單 + 密碼</label>
            <button
              type="button"
              onClick={() => setRows((r) => [...r, { name: '', password: '' }])}
              className="text-xs text-indigo-600 hover:underline"
            >
              + 新增一行
            </button>
          </div>
          <div className="border rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="text-left px-3 py-2 font-medium text-gray-600 w-1/2">成員名稱</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600 w-1/2">密碼</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row, i) => (
                  <tr key={i}>
                    <td className="px-2 py-1.5">
                      <input
                        value={row.name}
                        onChange={(e) => setRows((r) => r.map((x, j) => j === i ? { ...x, name: e.target.value } : x))}
                        placeholder="姓名"
                        className="w-full border border-gray-200 rounded px-2 py-1 text-sm hover:border-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 transition"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={row.password}
                        onChange={(e) => setRows((r) => r.map((x, j) => j === i ? { ...x, password: e.target.value } : x))}
                        placeholder="密碼"
                        className="w-full border border-gray-200 rounded px-2 py-1 text-sm hover:border-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 transition"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => setRows((r) => r.filter((_, j) => j !== i))}
                        className="text-red-400 hover:text-red-600 text-base leading-none"
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── GOOGLE ─────────────────────────────────────────────────────────── */}
      {mode === 'GOOGLE' && (
        <div className="flex items-start gap-3 p-4 bg-blue-50 rounded-xl border border-blue-200 text-blue-700 text-sm">
          <span className="text-xl shrink-0">🔒</span>
          <div>
            <p className="font-medium mb-0.5">開放 Google 帳號登入</p>
            <p className="text-blue-600 text-xs">任何人點擊測驗連結後，使用 Google 帳號登入即可參加。無需預先設定成員名單。</p>
          </div>
        </div>
      )}
      {mode === 'ANONYMOUS' && <p className="text-sm text-gray-500">匿名填答不記錄身分，無法限制重複提交。</p>}

      {/* ── SAVED_LIST ─────────────────────────────────────────────────────── */}
      {mode === 'SAVED_LIST' && (
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">選擇常用清單</p>
          {lists.length === 0 ? (
            <p className="text-sm text-gray-400">尚無常用清單，請先在「名稱清單」或「名稱清單 + 密碼」模式下建立。</p>
          ) : (
            <div className="space-y-2">
              {lists.map((list) => (
                <div
                  key={list.id}
                  className="flex items-center justify-between p-3 border rounded-xl hover:bg-gray-50"
                >
                  <div>
                    <p className="font-medium text-sm">{list.name}</p>
                    <p className="text-xs text-gray-400">
                      {list.authMode === 'NAME_PASSWORD' ? '名稱 + 密碼' : '名稱清單'} ·{' '}
                      {list.members.length} 位成員
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => loadSavedList(list)}
                      className="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-lg hover:bg-indigo-700 transition"
                    >
                      載入
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteList(list.id)}
                      disabled={deletingId === list.id}
                      className="text-xs border border-red-200 text-red-400 px-3 py-1.5 rounded-lg hover:bg-red-50 transition disabled:opacity-50"
                    >
                      {deletingId === list.id ? '…' : '刪除'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── 儲存至常用清單 (只在 NAME_ONLY / NAME_PASSWORD 顯示) ─────────── */}
      {canEdit && (
        <div>
          {!showSave ? (
            <button
              type="button"
              onClick={() => setShowSave(true)}
              disabled={!canSaveList}
              className="text-sm text-indigo-600 hover:underline disabled:opacity-40 disabled:cursor-not-allowed disabled:no-underline"
            >
              📌 儲存至常用清單
            </button>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <input
                value={listName}
                onChange={(e) => { setListName(e.target.value); setSaveMsg('') }}
                placeholder="輸入清單名稱…"
                className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 transition"
              />
              <button
                type="button"
                onClick={handleSaveList}
                disabled={!canSaveList || !listName.trim()}
                className="text-sm bg-indigo-600 text-white px-4 py-1.5 rounded-lg hover:bg-indigo-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                確認儲存
              </button>
              <button
                type="button"
                onClick={() => { setShowSave(false); setSaveMsg(''); setListName('') }}
                className="text-sm text-gray-400 hover:text-gray-600"
              >
                取消
              </button>
              {saveMsg && (
                <span className={saveMsg.startsWith('✓') ? 'text-green-600 text-sm' : 'text-red-500 text-sm'}>
                  {saveMsg}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── 建立測驗按鈕 ──────────────────────────────────────────────────── */}
      {error && <p className="text-red-500 text-sm">{error}</p>}
      {(canEdit || mode === 'GOOGLE' || mode === 'ANONYMOUS') && (
        <button
          type="button"
          onClick={handleCreate}
          disabled={isPending || selectedBankId === null || banks.length === 0}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-6 py-2 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isPending ? '建立中…' : '建立測驗 →'}
        </button>
      )}
    </div>
  )
}
