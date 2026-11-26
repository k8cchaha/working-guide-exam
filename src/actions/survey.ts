'use server'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { auth } from '@/auth'
import { getManagementSession, validateManagementPassword } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { hashPassword, verifyPassword } from '@/lib/password'
import { readableBankWhere } from '@/lib/session-token'
import { validateSurveyAnswers, validateSurveySections, type SurveySection } from '@/lib/survey'

type MemberInput = { name: string; password?: string }
type SurveyInput = {
  bankId: string
  authMode: string
  members: MemberInput[]
}

type SurveyBankInput = {
  name: string
  description: string
  isShared: boolean
  sections: SurveySection[]
}

export async function saveSurveyBankAction(input: SurveyBankInput, bankId?: string) {
  const session = await getManagementSession()
  if (!session) return { error: '未授權' }
  if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 200 ||
      typeof input.description !== 'string' || input.description.length > 2000 ||
      typeof input.isShared !== 'boolean' || !validateSurveySections(input.sections) ||
      (bankId !== undefined && typeof bankId !== 'string')) return { error: '問卷庫資料不完整或格式錯誤' }

  const data = {
    name: input.name.trim(),
    description: input.description.trim(),
    isShared: input.isShared,
    sections: input.sections as unknown as Prisma.InputJsonValue,
  }
  try {
    if (bankId) {
      const result = await prisma.surveyBank.updateMany({ where: { id: bankId, ownerKey: session.ownerKey }, data })
      if (!result.count) return { error: '找不到問卷庫' }
    } else {
      await prisma.surveyBank.create({ data: { ...data, ownerKey: session.ownerKey, adminUsername: session.username } })
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return { error: '問卷庫名稱已存在' }
    throw error
  }
  revalidatePath('/admin/dashboard')
  return { ok: true }
}

export async function deleteSurveyBankAction(bankId: string, password: string) {
  const session = await getManagementSession()
  if (!session) return { error: '未授權' }
  if (typeof bankId !== 'string' || typeof password !== 'string') return { error: '問卷庫資料錯誤' }
  if (!(await validateManagementPassword(session, password))) return { error: '密碼錯誤' }
  const result = await prisma.surveyBank.deleteMany({ where: { id: bankId, ownerKey: session.ownerKey } })
  if (!result.count) return { error: '找不到問卷庫' }
  revalidatePath('/admin/dashboard')
  return { ok: true }
}

export async function deleteSurveyAction(surveyId: string, password: string) {
  const session = await getManagementSession()
  if (!session) return { error: '未授權' }
  if (typeof surveyId !== 'string' || !surveyId || typeof password !== 'string') return { error: '問卷資料錯誤' }
  if (!(await validateManagementPassword(session, password))) return { error: '密碼錯誤' }
  const result = await prisma.survey.deleteMany({ where: { id: surveyId, ownerKey: session.ownerKey } })
  if (!result.count) return { error: '找不到問卷' }
  revalidatePath('/admin/dashboard')
  revalidatePath(`/admin/dashboard/surveys/${surveyId}`)
  revalidatePath(`/survey/${surveyId}`)
  return { ok: true }
}

export async function createSurveyAction(input: SurveyInput) {
  const session = await getManagementSession()
  if (!session) return { error: '未授權' }
  if (!input || typeof input.bankId !== 'string' || !input.bankId ||
      !['ANONYMOUS', 'NAME_ONLY', 'NAME_PASSWORD', 'GOOGLE'].includes(input.authMode) ||
      !Array.isArray(input.members)) return { error: '問卷資料不完整或格式錯誤' }

  const bank = await prisma.surveyBank.findFirst({
    where: { id: input.bankId, ...readableBankWhere(session.ownerKey, session.role) },
  })
  if (!bank || !validateSurveySections(bank.sections)) return { error: '問卷庫不存在、未開放共用或題目格式錯誤' }

  const needsMembers = input.authMode === 'NAME_ONLY' || input.authMode === 'NAME_PASSWORD'
  if (needsMembers && (input.members.length === 0 || input.members.length > 500 ||
      input.members.some((member) => !member || typeof member.name !== 'string' || !member.name.trim() || member.name.trim().length > 100 ||
        (input.authMode === 'NAME_PASSWORD' && (typeof member.password !== 'string' || !member.password.trim() || member.password.trim().length > 128))) ||
      new Set(input.members.map((member) => member.name.trim())).size !== input.members.length)) {
    return { error: '請輸入不重複的成員名稱及所需密碼' }
  }

  const members: { name: string; passwordHash: string | null }[] = []
  if (needsMembers) {
    for (const member of input.members) {
      members.push({
        name: member.name.trim(),
        passwordHash: input.authMode === 'NAME_PASSWORD' ? await hashPassword(member.password!.trim()) : null,
      })
    }
  }

  const survey = await prisma.survey.create({
    data: {
      ownerKey: session.ownerKey,
      title: bank.name,
      description: bank.description,
      authMode: input.authMode,
      sections: bank.sections as Prisma.InputJsonValue,
      members: { create: members },
    },
  })
  revalidatePath('/admin/dashboard')
  return { ok: true, id: survey.id }
}

export async function submitSurveyAction(
  surveyId: string,
  answers: unknown,
  memberId?: string,
  password?: string,
) {
  if (typeof surveyId !== 'string') return { error: '問卷不存在' }
  const survey = await prisma.survey.findUnique({ where: { id: surveyId } })
  if (!survey || !survey.isOpen) return { error: '問卷不存在或已停止收件' }
  if (!validateSurveySections(survey.sections) || !validateSurveyAnswers(survey.sections, answers)) {
    return { error: '請完整填寫所有題目' }
  }

  let respondentKey: string | null = null
  let respondent: string | null = null
  if (survey.authMode === 'GOOGLE') {
    const session = await auth()
    if (!session?.user?.email) return { error: '請先使用 Google 帳號登入' }
    respondent = session.user.email
    respondentKey = `google:${respondent.toLowerCase()}`
  } else if (survey.authMode === 'NAME_ONLY' || survey.authMode === 'NAME_PASSWORD') {
    if (typeof memberId !== 'string') return { error: '請選擇成員' }
    const member = await prisma.surveyMember.findFirst({ where: { id: memberId, surveyId } })
    if (!member) return { error: '找不到成員' }
    if (survey.authMode === 'NAME_PASSWORD' &&
        (typeof password !== 'string' || !member.passwordHash || !(await verifyPassword(password.trim(), member.passwordHash)))) {
      return { error: '密碼錯誤' }
    }
    respondent = member.name
    respondentKey = `member:${member.id}`
  } else if (survey.authMode !== 'ANONYMOUS') {
    return { error: '問卷設定錯誤' }
  }

  try {
    const saved = await prisma.$transaction(async (transaction) => {
      const current = await transaction.$queryRaw<{ isOpen: boolean }[]>`SELECT "isOpen" FROM "Survey" WHERE "id" = ${surveyId} FOR UPDATE`
      if (!current[0]?.isOpen) return false
      await transaction.surveyResponse.create({
        data: { surveyId, respondentKey, respondent, answers: answers as Prisma.InputJsonValue },
      })
      return true
    })
    if (!saved) return { error: '問卷不存在或已停止收件' }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return { error: '此身分已提交問卷' }
    throw error
  }
  revalidatePath(`/admin/dashboard/surveys/${surveyId}`)
  return { ok: true }
}

export async function setSurveyOpenAction(surveyId: string, isOpen: boolean) {
  const session = await getManagementSession()
  if (!session) return { error: '未授權' }
  if (typeof surveyId !== 'string' || typeof isOpen !== 'boolean') return { error: '問卷設定錯誤' }
  const result = await prisma.survey.updateMany({ where: { id: surveyId, ownerKey: session.ownerKey }, data: { isOpen } })
  if (!result.count) return { error: '找不到問卷' }
  revalidatePath('/admin/dashboard')
  revalidatePath(`/admin/dashboard/surveys/${surveyId}`)
  revalidatePath(`/survey/${surveyId}`)
  return { ok: true }
}