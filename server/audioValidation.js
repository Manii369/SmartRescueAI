import path from 'node:path'

const supportedTypes = {
  '.mp3': {
    mime: 'audio/mpeg',
    signature: (buffer) => buffer.subarray(0, 3).toString() === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0),
  },
  '.wav': {
    mime: 'audio/wav',
    signature: (buffer) => buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WAVE',
  },
  '.m4a': {
    mime: 'audio/mp4',
    signature: (buffer) => buffer.subarray(4, 8).toString() === 'ftyp',
  },
  '.mp4': {
    mime: 'audio/mp4',
    signature: (buffer) => buffer.subarray(4, 8).toString() === 'ftyp',
  },
  '.webm': {
    mime: 'audio/webm',
    signature: (buffer) => buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
  },
  '.ogg': {
    mime: 'audio/ogg',
    signature: (buffer) => buffer.subarray(0, 4).toString() === 'OggS',
  },
  '.flac': {
    mime: 'audio/flac',
    signature: (buffer) => buffer.subarray(0, 4).toString() === 'fLaC',
  },
}

export const getSupportedAudioType = (filename, buffer) => {
  const audioType = supportedTypes[path.extname(filename).toLowerCase()]
  return audioType?.signature(buffer) ? audioType : null
}
