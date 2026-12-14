const numberWords = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
}

const parseCount = (value) => {
  if (!value) return null
  return numberWords[value] ?? Number(value)
}

export const extractEmergencyDetails = (text) => {
  const normalizedText = text.toLowerCase()
  const keywordRules = [
    ['trapped', /\btrap(?:ped)?\b/],
    ['injured', /\binjur(?:ed|y|ies)\b/],
    ['fire', /\bfire\b|\bblaze\b|\bburning\b/],
    ['flood', /\bflood(?:ed|ing)?\b|\bwater rising\b/],
    ['collapse', /\bcollapse[ds]?\b|\bcaved in\b/],
    ['missing person', /\bmissing (?:person|people|child|children)|cannot find\b/],
    ['medical emergency', /\bmedical emergency|not breathing|unconscious|heart attack\b/],
  ]
  const keywords = keywordRules
    .filter(([, pattern]) => pattern.test(normalizedText))
    .map(([label]) => label)

  const categoryRules = [
    ['Fire', /\bfire\b|\bblaze\b|\bburning\b/],
    ['Flood', /\bflood(?:ed|ing)?\b|\bwater rising\b/],
    ['Collapse', /\bcollapse[ds]?\b|\bcaved in\b/],
    ['Medical emergency', /\bmedical emergency|not breathing|unconscious|heart attack|ambulance\b/],
    ['Road accident', /\bcrash|collision|road accident|vehicle accident\b/],
    ['Missing person', /\bmissing (?:person|people|child|children)|cannot find\b/],
  ]
  const emergencyCategory = categoryRules.find(([, pattern]) => pattern.test(normalizedText))?.[0] ?? 'Unknown'

  let severity = 'Low'
  if (/\btrap(?:ped)?\b|not breathing|unconscious|life[- ]threatening|building collapse|collapsed building\b/.test(normalizedText)) {
    severity = 'Critical'
  } else if (/\bfire\b|\bblaze\b|\bflood(?:ed|ing)?\b|\binjur(?:ed|y|ies)\b|\bmissing (?:person|people|child|children)\b|\bcollapse[ds]?\b|\bexplosion\b/.test(normalizedText)) {
    severity = 'High'
  } else if (/\bhelp|assistance|emergency|stranded|rescue|ambulance|medical\b/.test(normalizedText)) {
    severity = 'Medium'
  }

  const locationMatch =
    text.match(/\blocation\s*(?:is|:)\s*([^,.!?;\n]{2,60})/i) ??
    text.match(/\b(?:located at|near|at)\s+([A-Z][A-Za-z0-9' -]{1,50})/)
  const reportedLocation = locationMatch?.[1]?.trim().replace(/\s+(?:and|with|where)\b.*$/i, '').trim() || 'Unknown'

  const numberAlternatives = Object.keys(numberWords).join('|')
  const countMatch = normalizedText.match(new RegExp(`\\b(\\d{1,4}|${numberAlternatives})\\s+(?:people|persons|individuals|victims|residents|casualties)\\b`))
  const injuredMatch = normalizedText.match(new RegExp(`\\b(\\d{1,4}|${numberAlternatives})\\s+(?:people\\s+)?(?:are\\s+)?injured\\b`))
  const peopleAffected = parseCount(countMatch?.[1])
  const peopleInjured = parseCount(injuredMatch?.[1])

  const assistanceRules = [
    ['Search and rescue', /\btrap(?:ped)?\b|rescue|missing (?:person|people|child|children)\b/],
    ['Medical response', /\binjur(?:ed|y|ies)|medical|ambulance|not breathing|unconscious\b/],
    ['Fire response', /\bfire\b|\bblaze\b|\bburning\b/],
    ['Evacuation', /\bevacuate|evacuation\b/],
    ['Flood response', /\bflood|water rising\b/],
  ]
  const assistanceRequired = assistanceRules.find(([, pattern]) => pattern.test(normalizedText))?.[0] ?? 'Unknown'
  const priorityBySeverity = {
    Critical: 'Immediate response recommended',
    High: 'Urgent response recommended',
    Medium: 'Prompt assessment recommended',
    Low: 'Routine review recommended',
  }

  return {
    emergencyCategory,
    reportedLocation,
    peopleAffected,
    peopleInjured,
    assistanceRequired,
    severity,
    keywords,
    recommendedPriority: priorityBySeverity[severity],
    classificationBasis: 'Rule-based text matching; verify all caller-reported details before dispatch.',
  }
}

export const analyzeEmergencyTranscript = (text) => {
  const normalizedText = text.normalize('NFKC').replace(/\s+/gu, ' ').trim()
  const extracted = extractEmergencyDetails(normalizedText)
  const tokens = normalizedText.match(/[\p{L}\p{N}]+/gu) ?? []
  const evidence = {
    category: extracted.emergencyCategory === 'Unknown'
      ? []
      : [`Matched rule for ${extracted.emergencyCategory.toLowerCase()}.`],
    severity: extracted.keywords.length
      ? extracted.keywords.map((keyword) => `Matched emergency indicator: ${keyword}.`)
      : [`No configured severity trigger matched; assigned ${extracted.severity}.`],
    peopleAffected: extracted.peopleAffected === null
      ? []
      : [`Transcript explicitly states ${extracted.peopleAffected} people affected.`],
    location: extracted.reportedLocation === 'Unknown'
      ? []
      : [`Transcript explicitly mentions ${extracted.reportedLocation}.`],
    assistance: extracted.assistanceRequired === 'Unknown'
      ? []
      : [`Matched assistance rule: ${extracted.assistanceRequired}.`],
  }
  return {
    ...extracted,
    normalizedText,
    tokenCount: tokens.length,
    tokens,
    confidence: {
      category: extracted.emergencyCategory === 'Unknown' ? 0 : 0.8,
      severity: extracted.keywords.length ? 0.8 : 0.4,
      peopleAffected: extracted.peopleAffected === null ? 0 : 0.8,
      location: extracted.reportedLocation === 'Unknown' ? 0 : 0.7,
      assistance: extracted.assistanceRequired === 'Unknown' ? 0 : 0.7,
    },
    evidence,
    classificationBasis: 'Rule-based text matching; confidence is a heuristic, not a calibrated probability. Verify all caller-reported details before dispatch.',
  }
}
