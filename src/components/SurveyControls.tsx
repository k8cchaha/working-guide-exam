'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { setSurveyOpenAction } from '@/actions/survey'
import QRSection from '@/components/QRSection'

export default function SurveyControls({ surveyId, isOpen }: { surveyId: string; isOpen: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState('')
  const [url, setUrl] = useState('')

  useEffect(() => {
    setUrl(`${window.location.origin}/survey/${surveyId}`)
  }, [surveyId])

  function toggle() {
    setMessage('')
    startTransition(async () => {
      try {
        const result = await setSurveyOpenAction(surveyId, !isOpen)
        if (result.error) setMessage(result.error)
        else router.refresh()
      } catch { setMessage('操作失敗，請稍後再試') }
    })
  }

  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage('連結已複製') } catch { setMessage('請手動複製連結') }
  }

  const isLocal = url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)

  return <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
    <div className="bg-white rounded-2xl shadow-sm p-6 space-y-3">
      <h2 className="text-lg font-semibold">問卷資訊</h2>
      <p className="text-sm text-gray-600">狀態：{isOpen ? '收件中' : '已停止收件'}</p>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">填答連結</p>
        {url ? <code className="block bg-gray-100 rounded px-3 py-2 text-xs break-all select-all">{url}</code> : <p className="text-sm text-gray-500">正在產生連結…</p>}
      </div>
      {isLocal && <p className="text-xs text-amber-700">localhost 連結只能在本機使用；手機掃描時，請改用手機可連線的網站網址。</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={copy} disabled={!url} className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm hover:bg-indigo-700 disabled:opacity-50">複製填答連結</button>
        <button type="button" disabled={pending} onClick={toggle} className="border border-gray-300 rounded-lg px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">{isOpen ? '停止收件' : '重新開放'}</button>
      </div>
      {message && <p role="status" className="text-sm text-gray-600">{message}</p>}
    </div>
    {url ? <QRSection url={url} description="掃描後可直接進入問卷填答頁面" /> : <div className="bg-white rounded-2xl shadow-sm p-6 text-sm text-gray-500">正在產生 QR Code…</div>}
  </div>
}