import { describe, expect, it } from 'vitest'
import { decodeCsv, normalizeHeader, parseCsv } from './csv.util'

describe('decodeCsv', () => {
  it('quando o arquivo está em UTF-8 com BOM, tira o BOM e mantém os acentos', () => {
    const buffer = Buffer.from('﻿Nível;Período', 'utf-8')

    expect(decodeCsv(buffer)).toBe('Nível;Período')
  })

  it('quando o arquivo vem do Excel em Windows-1252, recupera os acentos', () => {
    const buffer = Buffer.from('Número do Documento', 'latin1')

    expect(decodeCsv(buffer)).toBe('Número do Documento')
  })
})

describe('parseCsv', () => {
  it('quando o separador é vírgula, separa cabeçalho e registros', () => {
    const table = parseCsv('Nome,IES\nAna,UFBA\nBia,UFRB\n')

    expect(table.header).toEqual(['Nome', 'IES'])
    expect(table.records).toEqual([
      { line: 2, values: ['Ana', 'UFBA'] },
      { line: 3, values: ['Bia', 'UFRB'] }
    ])
  })

  it('quando o separador é ponto e vírgula, detecta pelo cabeçalho', () => {
    const table = parseCsv('Nome;IES\r\nAna, Souza;UFBA')

    expect(table.records).toEqual([{ line: 2, values: ['Ana, Souza', 'UFBA'] }])
  })

  it('quando um campo tem aspas, vírgula e quebra de linha, mantém o campo inteiro e conta a linha certa', () => {
    const table = parseCsv(
      'Nome,Obs\n"Souza, Ana","disse ""oi""\nem duas linhas"\nBia,ok'
    )

    expect(table.records).toEqual([
      { line: 2, values: ['Souza, Ana', 'disse "oi"\nem duas linhas'] },
      { line: 4, values: ['Bia', 'ok'] }
    ])
  })

  it('quando há linhas em branco no meio, pula as linhas sem contar como registro', () => {
    const table = parseCsv('Nome,IES\n\nAna,UFBA\n,\n')

    expect(table.records).toEqual([{ line: 3, values: ['Ana', 'UFBA'] }])
  })

  it('quando o arquivo está vazio, devolve cabeçalho e registros vazios', () => {
    expect(parseCsv('')).toEqual({ header: [], records: [] })
  })
})

describe('normalizeHeader', () => {
  it('quando o cabeçalho tem acento, espaço e barra, vira snake_case sem acento', () => {
    expect(normalizeHeader(' Número do Documento ')).toBe('numero_do_documento')
    expect(normalizeHeader('Nome/Sigla do Programa')).toBe(
      'nome_sigla_do_programa'
    )
  })
})
