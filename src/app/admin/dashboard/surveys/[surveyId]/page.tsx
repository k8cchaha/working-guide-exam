import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { getManagementSession } from '@/lib/auth'
import { formatTaipeiDateTime } from '@/lib/datetime'
import { validateSurveySections, type SurveyAnswers } from '@/lib/survey'
import SurveyControls from '@/components/SurveyControls'

export default async function SurveyDetailPage({ params }: { params: Promise<{ surveyId: string }> }) {
  const session = await getManagementSession()
  if (!session) redirect('/admin')
  const { surveyId } = await params
  const survey = await prisma.survey.findFirst({
    where: { id: surveyId, ownerKey: session.ownerKey },
    include: { responses: { orderBy: { submittedAt: 'desc' } } },
  })
  if (!survey || !validateSurveySections(survey.sections)) notFound()
  const sections = survey.sections
  const answers = survey.responses.map((response) => response.answers as SurveyAnswers)

  return <main className="max-w-4xl mx-auto px-4 py-8 space-y-8">
    <Link href="/admin/dashboard" className="text-sm text-indigo-700 hover:underline">返回管理頁</Link>
    <header className="space-y-3"><h1 className="text-2xl font-bold break-words">{survey.title}</h1>{survey.description && <p className="text-sm text-gray-600 whitespace-pre-wrap">{survey.description}</p>}
      <p className="text-sm text-gray-600">{survey.isOpen ? '收件中' : '已停止收件'} · {survey.authMode === 'ANONYMOUS' ? '匿名' : '具名'} · {survey.responses.length} 份回覆</p>
    </header>
    <SurveyControls surveyId={survey.id} isOpen={survey.isOpen} />
    <section className="space-y-5"><h2 className="text-xl font-semibold">填答統計</h2>
      {sections.map((section) => <div key={section.id} className="border-t border-gray-200 pt-4 space-y-4"><h3 className="font-semibold">{section.title}</h3>
        {section.questions.map((question) => <div key={question.id}><p className="font-medium text-sm break-words">{question.text}</p>
          {question.type === 'short_answer' ? <p className="text-sm text-gray-500 mt-1">{answers.filter((answer) => typeof answer[question.id] === 'string' && (answer[question.id] as string).trim()).length} 則文字回覆，請見個別回覆。</p> : <ul className="mt-2 space-y-1">{question.options.map((option) => {
            const count = answers.filter((answer) => Array.isArray(answer[question.id]) ? (answer[question.id] as string[]).includes(option) : answer[question.id] === option).length
            const percent = answers.length ? Math.round(count / answers.length * 100) : 0
            return <li key={option} className="text-sm flex justify-between gap-4"><span className="break-words min-w-0">{option}</span><span className="text-gray-500 shrink-0">{count}（{percent}%）</span></li>
          })}</ul>}
        </div>)}
      </div>)}
    </section>
    <section className="space-y-4"><h2 className="text-xl font-semibold">個別回覆</h2>
      {survey.responses.length === 0 && <p className="text-sm text-gray-500">尚無回覆</p>}
      {survey.responses.map((response, index) => {
        const responseAnswers = response.answers as SurveyAnswers
        return <details key={response.id} className="bg-white border border-gray-200 rounded-lg p-4"><summary className="cursor-pointer text-sm font-medium">{response.respondent ?? `匿名回覆 ${survey.responses.length - index}`} <span className="text-gray-500 font-normal">· {formatTaipeiDateTime(response.submittedAt)}</span></summary>
          <div className="mt-4 space-y-4">{sections.map((section) => <div key={section.id} className="space-y-2"><h3 className="font-semibold text-sm">{section.title}</h3>{section.questions.map((question) => <div key={question.id} className="text-sm"><p className="text-gray-600 break-words">{question.text}</p><p className="whitespace-pre-wrap break-words">{Array.isArray(responseAnswers[question.id]) ? (responseAnswers[question.id] as string[]).join('、') : responseAnswers[question.id]}</p></div>)}</div>)}</div>
        </details>
      })}
    </section>
  </main>
}