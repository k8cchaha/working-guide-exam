'use client'

import { useState, useTransition } from 'react'
import { saveSurveyBankAction } from '@/actions/survey'
import type { SurveyQuestion, SurveyQuestionType, SurveySection } from '@/lib/survey'

export interface SurveyBankData {
  id: string
  adminUsername: string
  ownerKey: string
  name: string
  description: string
  isShared: boolean
  sections: SurveySection[]
}

const fieldClass = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400'
const buttonClass = 'text-sm text-indigo-700 hover:underline disabled:opacity-40'
const typeLabels: Record<SurveyQuestionType, string> = {
  single: '單選題',
  multiple: '複選題',
  true_false: '是非題',
  short_answer: '問答題',
}

function newQuestion(): SurveyQuestion {
  return { id: crypto.randomUUID(), type: 'single', text: '', options: ['', ''] }
}

function newSection(): SurveySection {
  return { id: crypto.randomUUID(), title: '', description: '', questions: [newQuestion()] }
}

export default function SurveyBuilder({ bank, readOnly = false, onClose, onDone }: {
  bank?: SurveyBankData
  readOnly?: boolean
  onClose: () => void
  onDone: () => void
}) {
  const [pending, startTransition] = useTransition()
  const [step, setStep] = useState<1 | 2>(1)
  const [title, setTitle] = useState(bank?.name ?? '')
  const [description, setDescription] = useState(bank?.description ?? '')
  const [isShared, setIsShared] = useState(bank?.isShared ?? false)
  const [sections, setSections] = useState<SurveySection[]>(bank?.sections ?? [])
  const [error, setError] = useState('')

  function updateSection(index: number, patch: Partial<SurveySection>) {
    setSections((current) => current.map((section, sectionIndex) => sectionIndex === index ? { ...section, ...patch } : section))
  }

  function updateQuestion(sectionIndex: number, questionIndex: number, patch: Partial<SurveyQuestion>) {
    setSections((current) => current.map((section, index) => index !== sectionIndex ? section : {
      ...section,
      questions: section.questions.map((question, itemIndex) => itemIndex === questionIndex ? { ...question, ...patch } : question),
    }))
  }

  function moveSection(index: number, delta: number) {
    setSections((current) => {
      const next = [...current]
      const target = index + delta
      if (target < 0 || target >= next.length) return current
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  function moveQuestion(sectionIndex: number, index: number, delta: number) {
    const questions = [...sections[sectionIndex].questions]
    const target = index + delta
    if (target < 0 || target >= questions.length) return
    ;[questions[index], questions[target]] = [questions[target], questions[index]]
    updateSection(sectionIndex, { questions })
  }

  function changeType(sectionIndex: number, questionIndex: number, type: SurveyQuestionType) {
    const question = sections[sectionIndex].questions[questionIndex]
    if (question.type === type) return
    const hasOptions = question.type === 'single' || question.type === 'multiple'
    updateQuestion(sectionIndex, questionIndex, {
      type,
      options: type === 'true_false' ? ['是', '否'] : type === 'short_answer' ? [] : hasOptions ? question.options : ['', ''],
    })
  }

  function submit() {
    setError('')
    startTransition(async () => {
      const result = await saveSurveyBankAction({ name: title, description, isShared, sections }, bank?.id)
      if (result.error) setError(result.error)
      else onDone()
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
    <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4 flex flex-col max-h-[90vh]">
      <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b shrink-0">
        <div><h2 className="text-lg font-semibold">{bank ? (readOnly ? '檢視問卷庫' : '編輯問卷庫') : '建立新問卷庫'}</h2><p className="text-xs text-gray-400">步驟 {step} / 2</p></div>
        <button type="button" onClick={onClose} aria-label="關閉" className="text-gray-400 text-2xl">×</button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
      <fieldset disabled={readOnly} className="min-w-0 px-6 py-5 space-y-6">
      {step === 1 && <div className="space-y-4">
        <div><label className="block text-sm font-medium mb-1" htmlFor="survey-title">問卷庫名稱</label><input id="survey-title" className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} /></div>
        <div><label className="block text-sm font-medium mb-1" htmlFor="survey-description">問卷說明</label><textarea id="survey-description" className={fieldClass} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isShared} onChange={(event) => setIsShared(event.target.checked)} />🌐 僅共用給相同身分的其他帳號</label>
      </div>}

      {step === 2 && <>{sections.map((section, sectionIndex) => <section key={section.id} className="bg-white rounded-lg shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2"><h2 className="font-semibold">章節 {sectionIndex + 1}</h2><div className="flex gap-3">
          <button type="button" className={buttonClass} disabled={sectionIndex === 0} onClick={() => moveSection(sectionIndex, -1)}>上移</button>
          <button type="button" className={buttonClass} disabled={sectionIndex === sections.length - 1} onClick={() => moveSection(sectionIndex, 1)}>下移</button>
          <button type="button" className="text-sm text-red-600 hover:underline" onClick={() => setSections((current) => current.filter((item) => item.id !== section.id))}>刪除章節</button>
        </div></div>
        <input aria-label={`章節 ${sectionIndex + 1} 標題`} placeholder="章節標題" className={fieldClass} value={section.title} onChange={(event) => updateSection(sectionIndex, { title: event.target.value })} maxLength={200} />
        <textarea aria-label={`章節 ${sectionIndex + 1} 說明`} placeholder="章節說明（選填）" className={fieldClass} rows={2} value={section.description} onChange={(event) => updateSection(sectionIndex, { description: event.target.value })} maxLength={2000} />
        {section.questions.map((question, questionIndex) => <div key={question.id} className="border-t border-gray-200 pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">題目 {questionIndex + 1}</h3><div className="flex gap-3">
            <button type="button" className={buttonClass} disabled={questionIndex === 0} onClick={() => moveQuestion(sectionIndex, questionIndex, -1)}>上移</button>
            <button type="button" className={buttonClass} disabled={questionIndex === section.questions.length - 1} onClick={() => moveQuestion(sectionIndex, questionIndex, 1)}>下移</button>
            <button type="button" className="text-sm text-red-600 hover:underline" onClick={() => updateSection(sectionIndex, { questions: section.questions.filter((item) => item.id !== question.id) })}>刪除題目</button>
          </div></div>
          <div>
            <p className="block text-sm font-medium text-gray-700 mb-1">題型</p>
            <div role="group" aria-label={`章節 ${sectionIndex + 1} 題目 ${questionIndex + 1} 題型`} className="flex gap-2 flex-wrap">
              {(Object.keys(typeLabels) as SurveyQuestionType[]).map((type) => <button
                key={type}
                type="button"
                aria-pressed={question.type === type}
                onClick={() => changeType(sectionIndex, questionIndex, type)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition ${question.type === type ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'}`}
              >{typeLabels[type]}</button>)}
            </div>
          </div>
          <div>
            <label htmlFor={`question-${question.id}`} className="block text-sm font-medium text-gray-700 mb-1">題目內容</label>
            <textarea id={`question-${question.id}`} rows={3} placeholder="輸入題目文字…" className={`${fieldClass} resize-none`} value={question.text} onChange={(event) => updateQuestion(sectionIndex, questionIndex, { text: event.target.value })} maxLength={2000} />
          </div>
          {(question.type === 'single' || question.type === 'multiple') && <div>
            <div className="flex items-center justify-between mb-1">
              <p className="text-sm font-medium text-gray-700">選項</p>
              <button type="button" disabled={question.options.length >= 30} onClick={() => updateQuestion(sectionIndex, questionIndex, { options: [...question.options, ''] })} className={buttonClass}>＋ 新增選項</button>
            </div>
            <div className="space-y-2">{question.options.map((option, optionIndex) => {
              const label = optionIndex < 26 ? String.fromCharCode(65 + optionIndex) : String(optionIndex + 1)
              return <div key={optionIndex} className="flex items-center gap-2">
                <span className="text-xs text-gray-400 shrink-0 w-5 text-center">{label}.</span>
                <input type="text" aria-label={`章節 ${sectionIndex + 1} 題目 ${questionIndex + 1} 選項 ${label}`} value={option} maxLength={500}
                  onChange={(event) => updateQuestion(sectionIndex, questionIndex, { options: question.options.map((item, index) => index === optionIndex ? event.target.value : item) })}
                  placeholder={`選項 ${label}`} className="flex-1 border border-gray-200 rounded px-2 py-1 text-sm hover:border-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 transition" />
                {question.options.length > 2 && <button type="button" aria-label={`刪除選項 ${label}`}
                  onClick={() => updateQuestion(sectionIndex, questionIndex, { options: question.options.filter((_, index) => index !== optionIndex) })}
                  className="text-red-400 hover:text-red-600 text-base leading-none shrink-0">×</button>}
              </div>
            })}</div>
            <p className="text-xs text-gray-400 mt-1">至少兩個不重複的選項，最多 30 個。</p>
          </div>}
          {question.type === 'true_false' && <p className="text-sm text-gray-500">選項：是、否</p>}
        </div>)}
        <button type="button" className={buttonClass} onClick={() => updateSection(sectionIndex, { questions: [...section.questions, newQuestion()] })}>＋ 新增題目</button>
      </section>)}
      <button type="button" className="border border-indigo-300 text-indigo-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-50" onClick={() => setSections((current) => [...current, newSection()])}>＋ 新增章節</button>
      </>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </fieldset>
      </div>
      <div className="flex justify-between px-6 py-4 border-t shrink-0">
        <button type="button" onClick={() => step === 1 ? onClose() : setStep(1)} className="text-sm text-gray-500">{step === 1 ? '取消' : '← 上一步'}</button>
        {step === 1 ? <button type="button" disabled={!title.trim()} onClick={() => setStep(2)} className="bg-indigo-600 text-white px-6 py-2 rounded-lg disabled:opacity-50">下一步 →</button>
          : readOnly ? <button type="button" onClick={onClose} className="text-indigo-600">關閉</button>
          : <button type="button" disabled={pending} onClick={submit} className="bg-indigo-600 text-white px-6 py-2 rounded-lg disabled:opacity-50">{pending ? '儲存中…' : '完成'}</button>}
      </div>
    </div>
    </div>
  )
}