export interface CsvRecord {
  /** Linha do arquivo onde o registro começa, contando o cabeçalho como 1. */
  line: number
  values: string[]
}

export interface CsvTable {
  header: string[]
  records: CsvRecord[]
}

const BOM = '﻿'

/**
 * A planilha da CAPES pode chegar em UTF-8 ou, quando passa pelo Excel no
 * Windows, em Windows-1252. Um decoder estrito acusa o segundo caso, e aí o
 * latin1 recupera os acentos em vez de trocá-los por `�`.
 */
export function decodeCsv(buffer: Buffer): string {
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    text = buffer.toString('latin1')
  }

  return text.startsWith(BOM) ? text.slice(1) : text
}

function detectDelimiter(text: string): string {
  let commas = 0
  let semicolons = 0
  let quoted = false

  for (const char of text) {
    if (char === '"') quoted = !quoted
    else if (!quoted && (char === '\n' || char === '\r')) break
    else if (!quoted && char === ',') commas += 1
    else if (!quoted && char === ';') semicolons += 1
  }

  return semicolons > commas ? ';' : ','
}

function isBlank(values: string[]): boolean {
  return values.every((value) => value.trim() === '')
}

export function parseCsv(text: string): CsvTable {
  const delimiter = detectDelimiter(text)
  const rows: CsvRecord[] = []

  let values: string[] = []
  let field = ''
  let quoted = false
  let line = 1
  let recordLine = 1

  const endField = () => {
    values.push(field)
    field = ''
  }

  const endRecord = () => {
    endField()
    if (!isBlank(values)) rows.push({ line: recordLine, values })
    values = []
    recordLine = line
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]

    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
      } else {
        if (char === '\n') line += 1
        field += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === delimiter) {
      endField()
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      line += 1
      endRecord()
    } else {
      field += char
    }
  }

  if (field !== '' || values.length > 0) endRecord()

  const [header, ...records] = rows

  return { header: header?.values ?? [], records }
}

/** `Número do Documento` e `numero_do_documento` viram a mesma chave. */
export function normalizeHeader(header: string): string {
  return header
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s/]+/g, '_')
}
