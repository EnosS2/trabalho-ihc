import { describe, expect, it } from 'vitest'
import { enderecoDeExibicao, enderecoParaMapa, nomeDeExibicao, nomesPesquisaveis } from './pessoa'

describe('nome de exibição', () => {
  it('usa o nome social quando houver', () => {
    expect(nomeDeExibicao({ nome: 'João Silva', nomeSocial: 'Joana Silva' })).toBe('Joana Silva')
  })

  it('usa o nome civil sem nome social ou com nome social em branco', () => {
    expect(nomeDeExibicao({ nome: 'João Silva' })).toBe('João Silva')
    expect(nomeDeExibicao({ nome: 'João Silva', nomeSocial: '  ' })).toBe('João Silva')
  })

  it('busca encontra pelos dois nomes', () => {
    expect(nomesPesquisaveis({ nome: 'João Silva', nomeSocial: 'Joana Silva' })).toBe('João Silva Joana Silva')
    expect(nomesPesquisaveis({ nome: 'João Silva' })).toBe('João Silva')
  })
})

describe('endereço', () => {
  const endereco = { logradouro: 'Rua A', numero: '10', bairro: 'Glória' }
  it('mostra logradouro, número, complemento e bairro', () => {
    expect(enderecoDeExibicao({ endereco: { ...endereco, complemento: 'casa 2' } })).toBe('Rua A, 10 (casa 2), Glória')
    expect(enderecoParaMapa({ endereco })).toBe('Rua A, 10, Glória, Porto Alegre')
  })

  it('pessoa em situação de rua: ponto de referência no lugar do endereço', () => {
    const vazio = { logradouro: '', numero: '', bairro: '' }
    expect(enderecoDeExibicao({ endereco: vazio, situacaoDeRua: true, pontoReferencia: 'Praça da Glória' })).toBe(
      'Em situação de rua. Costuma ficar em: Praça da Glória',
    )
    expect(enderecoParaMapa({ endereco: vazio, situacaoDeRua: true, pontoReferencia: 'Praça da Glória' })).toBe('Praça da Glória, Porto Alegre')
    expect(enderecoDeExibicao({ endereco: vazio, situacaoDeRua: true })).toBe('Em situação de rua, sem ponto de referência')
    expect(enderecoParaMapa({ endereco: vazio, situacaoDeRua: true, pontoReferencia: '  ' })).toBeUndefined()
  })
})
