import { getManagementSession } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { readableBankWhere } from '@/lib/session-token'
import { logoutAction } from '@/actions/admin'
import { SavedList, SavedListMember } from '@prisma/client'
import CreateExamForm from '@/components/CreateExamForm'
import BankManagerPanel from '@/components/BankManagerPanel'
import ExamList from '@/components/ExamList'
import SurveyList from '@/components/SurveyList'
import type { SavedListData, BankSummary } from '@/components/CreateExamForm'
import type { SurveyBankData } from '@/components/SurveyBuilder'
import { validateSurveySections } from '@/lib/survey'

export default async function DashboardPage() {
  const session = await getManagementSession()
  if (!session) redirect('/admin')

  const [exams, savedLists, banks, surveys, surveyBanks] = await Promise.all([
    prisma.exam.findMany({
      where: { ownerKey: session.ownerKey },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { members: true, submissions: true } } },
    }),
    prisma.savedList.findMany({
      where: { ownerKey: session.ownerKey },
      orderBy: { createdAt: 'desc' },
      include: { members: { select: { name: true, password: true } } },
    }),
    prisma.questionBank.findMany({
      where: readableBankWhere(session.ownerKey, session.role),
      orderBy: { createdAt: 'desc' },
      include: { questions: { orderBy: { sortOrder: 'asc' } } },
    }),
    prisma.survey.findMany({
      where: { ownerKey: session.ownerKey },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { responses: true } } },
    }),
    prisma.surveyBank.findMany({
      where: readableBankWhere(session.ownerKey, session.role),
      orderBy: { createdAt: 'desc' },
    }),
  ])

  type SavedListWithMembers = SavedList & { members: Pick<SavedListMember, 'name' | 'password'>[] }
  const savedListsData: SavedListData[] = savedLists.map((l: SavedListWithMembers) => ({
    id: l.id,
    name: l.name,
    authMode: l.authMode,
    members: l.members,
  }))

  const banksData: BankSummary[] = banks.map((b) => ({
    id: b.id,
    name: b.name,
    questionCount: b.questions.length,
    adminUsername: b.adminUsername,
    totalScore: b.questions.filter((q) => !q.isBonus).reduce((sum, q) => sum + q.points, 0),
    hasBonus: b.questions.some((q) => q.isBonus),
    kind: 'question',
  }))

  const surveyBankData: SurveyBankData[] = surveyBanks.map((bank) => {
    if (!validateSurveySections(bank.sections)) throw new Error('Invalid survey bank sections')
    return { ...bank, sections: bank.sections }
  })
  banksData.push(...surveyBankData.map((bank) => ({
    id: bank.id,
    name: bank.name,
    questionCount: bank.sections.reduce((sum, section) => sum + section.questions.length, 0),
    adminUsername: bank.adminUsername,
    totalScore: 0,
    hasBonus: false,
    kind: 'survey' as const,
  })))

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b px-6 py-3 flex items-center justify-between">
        <h1 className="text-lg font-bold text-indigo-700">測驗系統｜{session.role === 'admin' ? 'Admin' : '使用者'}</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500">👤 {session.username}</span>
          <form action={logoutAction}>
            <button className="text-sm text-red-500 hover:underline">登出</button>
          </form>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto p-6 space-y-8">

        {/* 並排：建立新測驗 + 建立新考題 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white rounded-2xl shadow-sm p-6">
            <h2 className="text-xl font-semibold mb-4">建立新測驗</h2>
            <CreateExamForm savedLists={savedListsData} banks={banksData} />
          </section>

          <section className="bg-white rounded-2xl shadow-sm p-6">
            <h2 className="text-xl font-semibold mb-4">題庫管理</h2>
            <BankManagerPanel banks={banks} surveyBanks={surveyBankData} currentOwnerKey={session.ownerKey} />
          </section>
        </div>

        <section className="bg-white rounded-2xl shadow-sm p-6 space-y-6">
          <div>
            <h2 className="text-xl font-semibold mb-4">我的測驗</h2>
            {exams.length > 0 ? <ExamList exams={exams} /> : <p className="text-sm text-gray-500">尚無測驗</p>}
          </div>
          <div className="border-t pt-6">
            <h2 className="text-xl font-semibold mb-4">我的問卷</h2>
            <SurveyList surveys={surveys.map((survey) => ({
              id: survey.id,
              title: survey.title,
              isOpen: survey.isOpen,
              createdAt: survey.createdAt,
              responseCount: survey._count.responses,
            }))} />
          </div>
        </section>
      </div>
    </div>
  )
}
