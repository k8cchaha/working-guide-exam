export type SurveyQuestionType = 'single' | 'multiple' | 'true_false' | 'short_answer'

export type SurveyQuestion = {
  id: string
  type: SurveyQuestionType
  text: string
  options: string[]
}

export type SurveySection = {
  id: string
  title: string
  description: string
  questions: SurveyQuestion[]
}

export type SurveyAnswers = Record<string, string | string[]>

export function validateSurveySections(value: unknown): value is SurveySection[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) return false
  const ids = new Set<string>()
  let count = 0
  for (const section of value) {
    if (!section || typeof section.id !== 'string' || !section.id || ids.has(section.id) ||
        typeof section.title !== 'string' || !section.title.trim() || section.title.length > 200 ||
        typeof section.description !== 'string' || section.description.length > 2000 ||
        !Array.isArray(section.questions) || section.questions.length === 0) return false
    ids.add(section.id)
    for (const question of section.questions) {
      if (!question || typeof question.id !== 'string' || !question.id || ids.has(question.id) ||
          typeof question.text !== 'string' || !question.text.trim() || question.text.length > 2000 ||
          !['single', 'multiple', 'true_false', 'short_answer'].includes(question.type) ||
          !Array.isArray(question.options)) return false
      ids.add(question.id)
      count++
      if (count > 200) return false
      if (question.type === 'short_answer' && question.options.length !== 0) return false
      if (question.type === 'true_false' &&
          (question.options.length !== 2 || question.options[0] !== '是' || question.options[1] !== '否')) return false
      if (question.type === 'single' || question.type === 'multiple') {
        if (question.options.length < 2 || question.options.length > 30 ||
            question.options.some((option: unknown) => typeof option !== 'string' || !option.trim() || option.length > 500) ||
            new Set(question.options).size !== question.options.length) return false
      }
    }
  }
  return true
}

export function validateSurveyAnswers(sections: SurveySection[], value: unknown): value is SurveyAnswers {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const answers = value as Record<string, unknown>
  const questions = sections.flatMap((section) => section.questions)
  if (Object.keys(answers).length !== questions.length) return false
  return questions.every((question) => {
    const answer = answers[question.id]
    if (question.type === 'short_answer') return typeof answer === 'string' && !!answer.trim() && answer.length <= 10000
    if (question.type === 'multiple') {
      return Array.isArray(answer) && answer.length > 0 && new Set(answer).size === answer.length &&
        answer.every((option) => typeof option === 'string' && question.options.includes(option))
    }
    return typeof answer === 'string' && question.options.includes(answer)
  })
}