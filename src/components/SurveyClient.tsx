'use client'

import { useState, useTransition } from 'react'
import { signIn, useSession } from 'next-auth/react'
import { submitSurveyAction } from '@/actions/survey'
import type { SurveyAnswers, SurveySection } from '@/lib/survey'

type Props = {
  surveyId: string
  title: string
  description: string
  authMode: string
  members: { id: string; name: string }[]
  sections: SurveySection[]
}

function SurveySubmitted({ title }: { title: string }) {
  return (
    <main className="relative flex min-h-[100svh] items-center justify-center overflow-hidden bg-gradient-to-br from-[#fafbff] via-[#f5f6ff] to-[#eef2ff] px-4 py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-indigo-200/40 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-violet-200/40 blur-3xl" />
      <div role="status" aria-live="polite" className="relative w-full max-w-md motion-safe:animate-[survey-success-enter_600ms_ease-out_both]">
        <div className="overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-[0_24px_70px_-20px_rgba(67,56,202,0.22)]">
          <div className="h-1.5 bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-400" />
          <div className="px-6 pb-9 pt-10 text-center sm:px-10 sm:pb-10 sm:pt-12">
            <div aria-hidden="true" className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-indigo-50 ring-8 ring-indigo-50/60">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-200">
                <svg viewBox="0 0 24 24" fill="none" className="h-8 w-8 text-white">
                  <path d="M5 12.5 9.5 17 19 7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="32" className="motion-safe:animate-[survey-check-draw_650ms_ease-out_250ms_both]" />
                </svg>
              </div>
              <span className="absolute right-0 top-1 h-3 w-3 rounded-full bg-violet-300" />
              <span className="absolute bottom-1 left-0 h-2 w-2 rounded-full bg-indigo-300" />
            </div>
            <p className="mt-8 text-xs font-semibold tracking-[0.18em] text-indigo-600">填答完成</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-900">已提交問卷</h1>
            <p className="mt-4 text-base leading-7 text-gray-600">感謝你的填答。<br />你的回覆已成功送出。</p>
            <div className="mt-8 rounded-2xl border border-indigo-100 bg-indigo-50/60 px-5 py-4">
              <p className="text-xs font-medium text-indigo-500">已完成的問卷</p>
              <p className="mt-1 break-words text-sm font-semibold text-gray-700">{title}</p>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}

export default function SurveyClient({ surveyId, title, description, authMode, members, sections }: Props) {
  const { data: session, status } = useSession()
  const [answers, setAnswers] = useState<SurveyAnswers>({})
  const [memberId, setMemberId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [pending, startTransition] = useTransition()
  const questions = sections.flatMap((section) => section.questions)
  const answered = questions.filter((question) => {
    const answer = answers[question.id]
    return Array.isArray(answer) ? answer.length > 0 : typeof answer === 'string' && !!answer.trim()
  }).length

  function submit() {
    setError('')
    startTransition(async () => {
      try {
        const result = await submitSurveyAction(surveyId, answers, memberId, password)
        if (result.error) setError(result.error)
        else setSubmitted(true)
      } catch {
        setError('提交失敗，請稍後再試')
      }
    })
  }

  if (submitted) return <SurveySubmitted title={title} />

  return <main className="max-w-2xl mx-auto px-4 py-8 space-y-6">
    <header className="border-b border-gray-200 pb-5">
      <p className="text-sm font-medium text-indigo-700 mb-2">問卷調查</p>
      <h1 className="text-2xl font-bold text-gray-900 break-words">{title}</h1>
      {description && <p className="text-sm text-gray-600 whitespace-pre-wrap mt-3">{description}</p>}
      <p className="text-sm text-gray-500 mt-4">已填答 {answered} / {questions.length} 題</p>
    </header>
    {authMode === 'ANONYMOUS' && <p className="text-sm text-gray-600">此問卷為匿名填答，不記錄姓名。</p>}
    {(authMode === 'NAME_ONLY' || authMode === 'NAME_PASSWORD') && <div className="space-y-3">
      <div><label htmlFor="survey-member" className="block text-sm font-medium mb-1">填答者</label><select id="survey-member" className="w-full border border-gray-300 rounded-lg px-3 py-2" value={memberId} onChange={(event) => setMemberId(event.target.value)}><option value="">請選擇名稱</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></div>
      {authMode === 'NAME_PASSWORD' && <div><label htmlFor="survey-password" className="block text-sm font-medium mb-1">密碼</label><input id="survey-password" type="password" className="w-full border border-gray-300 rounded-lg px-3 py-2" value={password} onChange={(event) => setPassword(event.target.value)} /></div>}
    </div>}
    {authMode === 'GOOGLE' && <div className="text-sm">{status === 'loading' ? '載入中…' : session?.user?.email ? <p>填答帳號：{session.user.email}</p> : <button type="button" className="border border-gray-300 rounded-lg px-4 py-2 hover:bg-gray-100" onClick={() => signIn('google', { callbackUrl: window.location.href })}>使用 Google 帳號登入</button>}</div>}
    {sections.map((section, sectionIndex) => <section key={section.id} className="space-y-4">
      <div className="border-l-4 border-indigo-500 pl-4"><h2 className="text-lg font-semibold break-words">{sectionIndex + 1}. {section.title}</h2>{section.description && <p className="text-sm text-gray-600 whitespace-pre-wrap mt-1">{section.description}</p>}</div>
      {section.questions.map((question, questionIndex) => <fieldset key={question.id} className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
        <legend className="sr-only">{question.text}</legend>
        <p className="font-medium text-sm break-words">{questionIndex + 1}. {question.text} <span className="text-red-600">*</span></p>
        {question.type === 'short_answer' ? <textarea aria-label={question.text} rows={4} maxLength={10000} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" value={typeof answers[question.id] === 'string' ? answers[question.id] as string : ''} onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))} /> : <div className="space-y-2">
          {question.options.map((option) => {
            const selected = question.type === 'multiple' ? Array.isArray(answers[question.id]) && (answers[question.id] as string[]).includes(option) : answers[question.id] === option
            return <label key={option} className={`flex items-start gap-3 border rounded-lg p-3 text-sm cursor-pointer ${selected ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200'}`}>
              <input type={question.type === 'multiple' ? 'checkbox' : 'radio'} name={question.id} checked={selected} className="mt-0.5 accent-indigo-600" onChange={() => setAnswers((current) => {
                if (question.type !== 'multiple') return { ...current, [question.id]: option }
                const currentAnswers = Array.isArray(current[question.id]) ? current[question.id] as string[] : []
                return { ...current, [question.id]: currentAnswers.includes(option) ? currentAnswers.filter((item) => item !== option) : [...currentAnswers, option] }
              })} /><span className="break-words min-w-0">{option}</span>
            </label>
          })}
        </div>}
      </fieldset>)}
    </section>)}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <button type="button" disabled={pending || answered !== questions.length || ((authMode === 'NAME_ONLY' || authMode === 'NAME_PASSWORD') && !memberId) || (authMode === 'NAME_PASSWORD' && !password.trim()) || (authMode === 'GOOGLE' && !session?.user?.email)} onClick={submit} className="w-full bg-indigo-600 text-white rounded-lg px-4 py-3 font-medium hover:bg-indigo-700 disabled:opacity-50">{pending ? '提交中…' : '提交問卷'}</button>
  </main>
}