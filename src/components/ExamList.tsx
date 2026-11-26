'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ExamStatus } from '@prisma/client'
import { deleteExamAction } from '@/actions/admin'
import { formatTaipeiDateTime } from '@/lib/datetime'
import DeleteConfirmationModal from './DeleteConfirmationModal'

export interface ExamData {
  id: string
  passingScore: number
  authMode: string
  status: ExamStatus
  createdAt: Date
  _count: { members: number; submissions: number }
}

export default function ExamList({ exams: initial }: { exams: ExamData[] }) {
  const router = useRouter()
  const [exams, setExams] = useState<ExamData[]>(initial)
  const [deleteTarget, setDeleteTarget] = useState<ExamData | null>(null)

  async function handleDeleteConfirm(examId: string, password: string): Promise<string | null> {
    const result = await deleteExamAction(examId, password)
    if (result.error) return result.error
    setExams((prev) => prev.filter((e) => e.id !== examId))
    setDeleteTarget(null)
    router.refresh()
    return null
  }

  if (exams.length === 0) return null

  return (
    <div className="space-y-3">
      {exams.map((exam) => (
        <div
          key={exam.id}
          className="flex items-center justify-between p-4 border rounded-xl hover:bg-gray-50 transition"
        >
          <Link href={`/admin/dashboard/${exam.id}`} className="flex-1 min-w-0">
            <p className="font-medium text-gray-800">
              測驗 — 合格 {exam.passingScore} 分
              <span className="ml-2 text-xs text-gray-400">
                {exam.authMode === 'NAME_PASSWORD' ? '🔑 密碼驗證' : exam.authMode === 'GOOGLE' ? '🔒 Google' : ''}
              </span>
            </p>
            <p className="text-sm text-gray-500">
              {formatTaipeiDateTime(exam.createdAt)}
            </p>
          </Link>
          <div className="flex items-center gap-4 shrink-0">
            <Link href={`/admin/dashboard/${exam.id}`} className="text-right">
              <span
                className={`inline-block text-xs px-2 py-1 rounded-full font-medium ${
                  exam.status === ExamStatus.PUBLISHED
                    ? 'bg-green-100 text-green-700'
                    : 'bg-yellow-100 text-yellow-700'
                }`}
              >
                {exam.status === ExamStatus.PUBLISHED ? '已發佈' : '進行中'}
              </span>
              <p className="text-sm text-gray-500 mt-1">
                {exam._count.submissions} / {exam._count.members} 人已交卷
              </p>
            </Link>
            <button
              type="button"
              onClick={() => setDeleteTarget(exam)}
              title="刪除此測驗"
              className="text-gray-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition"
            >
              🗑️
            </button>
          </div>
        </div>
      ))}

      {deleteTarget && (
        <DeleteConfirmationModal
          title="確認刪除測驗"
          onConfirm={(password) => handleDeleteConfirm(deleteTarget.id, password)}
          onClose={() => setDeleteTarget(null)}
        >
          即將刪除此測驗（合格 {deleteTarget.passingScore} 分）
          及其所有 <span className="font-semibold">{deleteTarget._count.members}</span> 位成員與作答記錄，此操作無法復原。
        </DeleteConfirmationModal>
      )}
    </div>
  )
}
