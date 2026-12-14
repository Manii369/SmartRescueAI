import assert from 'node:assert/strict'
import test from 'node:test'
import { getSupportedAudioType } from './audioValidation.js'
import { extractEmergencyDetails } from './transcriptAnalysis.js'

test('accepts supported audio containers only when their signatures match', () => {
  const wave = Buffer.alloc(12)
  wave.write('RIFF', 0)
  wave.write('WAVE', 8)
  const m4a = Buffer.alloc(8)
  m4a.write('ftyp', 4)

  assert.equal(getSupportedAudioType('report.wav', wave)?.mime, 'audio/wav')
  assert.equal(getSupportedAudioType('report.mp3', Buffer.from('ID3audio'))?.mime, 'audio/mpeg')
  assert.equal(getSupportedAudioType('report.m4a', m4a)?.mime, 'audio/mp4')
  assert.equal(getSupportedAudioType('report.mp4', m4a)?.mime, 'audio/mp4')
  assert.equal(getSupportedAudioType('report.webm', Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))?.mime, 'audio/webm')
  assert.equal(getSupportedAudioType('report.ogg', Buffer.from('OggSdata'))?.mime, 'audio/ogg')
  assert.equal(getSupportedAudioType('report.flac', Buffer.from('fLaCdata'))?.mime, 'audio/flac')
  assert.equal(getSupportedAudioType('report.wav', Buffer.from('not audio')), null)
  assert.equal(getSupportedAudioType('report.txt', Buffer.from('RIFFxxxxWAVE')), null)
})

test('extracts caller-reported emergency details without changing unknown values', () => {
  const details = extractEmergencyDetails(
    'Flooding near Riverside Park. Two people are trapped and 3 people are injured.',
  )

  assert.equal(details.emergencyCategory, 'Flood')
  assert.equal(details.reportedLocation, 'Riverside Park')
  assert.equal(details.peopleAffected, 2)
  assert.equal(details.peopleInjured, 3)
  assert.equal(details.assistanceRequired, 'Search and rescue')
  assert.equal(details.severity, 'Critical')
  assert.deepEqual(details.keywords, ['trapped', 'injured', 'flood'])
  assert.match(details.classificationBasis, /verify all caller-reported details/)
})

test('returns unknown fields rather than inventing emergency details', () => {
  const details = extractEmergencyDetails('Power is out.')

  assert.equal(details.emergencyCategory, 'Unknown')
  assert.equal(details.reportedLocation, 'Unknown')
  assert.equal(details.peopleAffected, null)
  assert.equal(details.peopleInjured, null)
  assert.equal(details.assistanceRequired, 'Unknown')
  assert.equal(details.severity, 'Low')
  assert.deepEqual(details.keywords, [])
})

test('classifies a fire report and extracts an explicit location', () => {
  const details = extractEmergencyDetails('Fire reported at North Warehouse. Fire response needed.')

  assert.equal(details.emergencyCategory, 'Fire')
  assert.equal(details.reportedLocation, 'North Warehouse')
  assert.equal(details.assistanceRequired, 'Fire response')
  assert.equal(details.severity, 'High')
  assert.equal(details.recommendedPriority, 'Urgent response recommended')
})
