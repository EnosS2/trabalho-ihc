import { describe, expect, it } from 'vitest'
import {
  emailValido,
  identificacaoValida,
  inteiroEntre,
  loteValido,
  mascararCns,
  mascararCpf,
  mascararTelefone,
  nomeDePessoaValido,
  numeroDeEnderecoValido,
  protocoloValido,
} from './campos'

describe('nomeDePessoaValido', () => {
  it('aceita acentos, apóstrofo e hífen', () => {
    expect(nomeDePessoaValido('Ana Paula Ribeiro')).toBe(true)
    expect(nomeDePessoaValido("João D'Ávila")).toBe(true)
    expect(nomeDePessoaValido('Maria-Clara Conceição')).toBe(true)
  })
  it('recusa números e símbolos', () => {
    expect(nomeDePessoaValido('Ana 123')).toBe(false)
    expect(nomeDePessoaValido('Ana@Silva')).toBe(false)
    expect(nomeDePessoaValido('-Ana')).toBe(false)
  })
})

describe('identificacaoValida', () => {
  it('aceita nome ou apelido com número', () => {
    expect(identificacaoValida('Parceiro 2')).toBe(true)
    expect(identificacaoValida('Zé da Silva')).toBe(true)
  })
  it('recusa símbolos', () => {
    expect(identificacaoValida('<b>x</b>')).toBe(false)
  })
})

describe('numeroDeEnderecoValido', () => {
  it('aceita número, número com letra e s/n', () => {
    for (const v of ['120', '45B', '45 b', 's/n', 'SN']) expect(numeroDeEnderecoValido(v)).toBe(true)
  })
  it('recusa texto solto', () => {
    for (const v of ['casa', '12-34', '1234567']) expect(numeroDeEnderecoValido(v)).toBe(false)
  })
})

describe('formatos', () => {
  it('e-mail', () => {
    expect(emailValido('ana@demo.poa')).toBe(true)
    expect(emailValido('ana@demo')).toBe(false)
    expect(emailValido('ana demo@poa.br')).toBe(false)
  })
  it('lote e protocolo', () => {
    expect(loteValido('TR-2026/01.A')).toBe(true)
    expect(loteValido('lote #1')).toBe(false)
    expect(protocoloValido('SEN-2026-273873')).toBe(true)
    expect(protocoloValido('abc 123')).toBe(false)
  })
})

describe('inteiroEntre', () => {
  it('aceita inteiro no intervalo', () => {
    expect(inteiroEntre(' 25 ', 1, 100)).toBe(25)
    expect(inteiroEntre('-3', -10, 10)).toBe(-3)
  })
  it('recusa decimal, texto e fora do intervalo', () => {
    expect(inteiroEntre('1.5', 1, 100)).toBeNull()
    expect(inteiroEntre('1e3', 1, 10000)).toBeNull()
    expect(inteiroEntre('', 0, 10)).toBeNull()
    expect(inteiroEntre('101', 1, 100)).toBeNull()
  })
})

describe('máscaras', () => {
  it('CPF descarta letras e formata', () => {
    expect(mascararCpf('529a982b247c25999')).toBe('529.982.247-25')
    expect(mascararCpf('5299')).toBe('529.9')
  })
  it('CNS em blocos de 3-4-4-4', () => {
    expect(mascararCns('898001160626868')).toBe('898 0011 6062 6868')
  })
  it('telefone fixo e celular', () => {
    expect(mascararTelefone('5133334444')).toBe('(51) 3333-4444')
    expect(mascararTelefone('51999998888')).toBe('(51) 99999-8888')
    expect(mascararTelefone('51abc9')).toBe('(51) 9')
    expect(mascararTelefone('')).toBe('')
  })
})
