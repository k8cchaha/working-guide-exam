'use client'

import { useId, useState, type ReactNode } from 'react'

export default function DeleteConfirmationModal({ title, children, onConfirm, onClose }: {
  title: string
  children: ReactNode
  onConfirm: (password: string) => Promise<string | null>
  onClose: () => void
}) {
  const [password, setPassword] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()

  async function handleDelete() {
    if (deleting) return
    if (!password) { setError('請輸入密碼'); return }
    setDeleting(true)
    setError('')
    try {
      const err = await onConfirm(password)
      if (err) setError(err)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b">
          <h2 id={titleId} className="text-lg font-semibold text-gray-800">{title}</h2>
          <button type="button" onClick={onClose} disabled={deleting} aria-label="關閉"
            className="text-gray-400 hover:text-gray-600 text-2xl leading-none px-1">×</button>
        </div>
        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-gray-600">{children}</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor={`${titleId}-password`}>請輸入你的登入密碼確認</label>
            <input id={`${titleId}-password`} type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleDelete()}
              placeholder="登入密碼" autoFocus
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-red-400 transition" />
          </div>
          {error && <p role="alert" className="text-red-500 text-sm">{error}</p>}
        </div>
        <div className="flex items-center justify-between px-6 py-4 border-t">
          <button type="button" onClick={onClose} disabled={deleting}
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
