'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { deleteSurveyAction } from '@/actions/survey'
import { formatTaipeiDateTime } from '@/lib/datetime'
import DeleteConfirmationModal from './DeleteConfirmationModal'

export interface SurveyData {
  id: string
  title: string
  isOpen: boolean
  createdAt: Date
  responseCount: number
}

export default function SurveyList({ surveys }: { surveys: SurveyData[] }) {
  const router = useRouter()
  const [deleteTarget, setDeleteTarget] = useState<SurveyData | null>(null)

  async function handleDelete(password: string): Promise<string | null> {
    if (!deleteTarget) return '找不到問卷'
    const result = await deleteSurveyAction(deleteTarget.id, password)
    if (result.error) return result.error
    setDeleteTarget(null)
    router.refresh()
    return null
  }

  if (surveys.length === 0) return <p className="text-sm text-gray-500">尚無問卷</p>

  return (
    <div className="space-y-3">
      {surveys.map((survey) => (
        <div key={survey.id} className="flex items-center justify-between p-4 border rounded-xl hover:bg-gray-50 transition">
          <Link href={`/admin/dashboard/surveys/${survey.id}`} className="flex-1 min-w-0">
            <p className="font-medium text-gray-800 break-words">問卷 — {survey.title}</p>
            <p className="text-sm text-gray-500">{formatTaipeiDateTime(survey.createdAt)}</p>
          </Link>
          <div className="flex items-center gap-4 shrink-0">
            <Link href={`/admin/dashboard/surveys/${survey.id}`} className="text-right">
              <span className={`inline-block text-xs px-2 py-1 rounded-full font-medium ${survey.isOpen ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'}`}>
                {survey.isOpen ? '收件中' : '已停止收件'}
              </span>
              <p className="text-sm text-gray-500 mt-1">{survey.responseCount} 份回覆</p>
            </Link>
            <button type="button" onClick={() => setDeleteTarget(survey)} title="刪除此問卷" aria-label={`刪除問卷 ${survey.title}`}
              className="text-gray-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition">🗑️</button>
          </div>
        </div>
      ))}
      {deleteTarget && (
        <DeleteConfirmationModal title="確認刪除問卷" onConfirm={handleDelete} onClose={() => setDeleteTarget(null)}>
          即將刪除問卷「{deleteTarget.title}」及其所有 <span className="font-semibold">{deleteTarget.responseCount}</span> 份回覆與成員資料，此操作無法復原。問卷庫不受影響。
        </DeleteConfirmationModal>
      )}
    </div>
  )
}
