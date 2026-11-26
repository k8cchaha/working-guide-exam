import { notFound } from 'next/navigation'
import { prisma } from '@/lib/db'
import { validateSurveySections } from '@/lib/survey'
import SurveyClient from '@/components/SurveyClient'

export default async function SurveyPage({ params }: { params: Promise<{ surveyId: string }> }) {
  const { surveyId } = await params
  const survey = await prisma.survey.findUnique({
    where: { id: surveyId },
    include: { members: { select: { id: true, name: true }, orderBy: { name: 'asc' } } },
  })
  if (!survey || !validateSurveySections(survey.sections)) notFound()
  if (!survey.isOpen) return <main className="max-w-2xl mx-auto p-6"><h1 className="text-2xl font-bold">{survey.title}</h1><p className="mt-4 text-gray-600">問卷已停止收件。</p></main>
  return <SurveyClient surveyId={survey.id} title={survey.title} description={survey.description} authMode={survey.authMode} members={survey.members} sections={survey.sections} />
}