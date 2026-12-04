import { describe, expect, it } from 'vitest'
import { gestante, HOJE, testagem } from '@/test/fixtures'
import type { Caso, Notificacao, Pessoa } from '../types'
import { calcularIndicadores, type EntradaIndicadores } from './indicadores'

function caso(id: string, extra: Partial<Caso>): Caso {
  return {
    id,
    pessoaId: 'p1',
    agravo: 'sifilis',
    ubsId: 'ubs1',
    testagemId: 't1',
    abertoEm: '2026-10-01',
    gestante: false,
    confirmatorio: { exame: 'VDRL' },
    seguimento: [],
    parcerias: [],
    responsavelId: 'u1',
    anotacoes: [],
    ...extra,
  }
}

function entrada(extra: Partial<EntradaIndicadores>): EntradaIndicadores {
  return {
    testagens: [],
    casos: [],
    notificacoes: [],
    pessoas: new Map(),
    inicio: '2026-08-01',
    fim: HOJE,
    hoje: HOJE,
    prazoColetaDias: 7,
    ubsIds: new Set(['ubs1']),
    ...extra,
  }
}

const QUATRO_NR = { sifilis: 'nao_reagente', hiv: 'nao_reagente', hepatite_b: 'nao_reagente', hepatite_c: 'nao_reagente' } as const

describe('indicadores: bloco federal (C3, pré-natal)', () => {
  it('1º trimestre conta só quem já passou da 13ª semana ou já fez os 4 testes; 3º, quem tem 28 semanas ou mais', () => {
    const pessoas: Pessoa[] = [
      gestante({ id: 'a', dum: '2026-05-04' }), // 27 sem., testou com 12 sem.: completo
      gestante({ id: 'b', dum: '2026-05-04' }), // 27 sem., testou com 14 sem.: perdeu o 1º trimestre
      gestante({ id: 'c', dum: '2026-09-07' }), // 9 sem., sem teste: ainda na janela (fora do denominador)
      gestante({ id: 'd', dum: '2026-04-20' }), // 29 sem., sem repetição: falta o 3º trimestre
      gestante({ id: 'e', dum: '2026-04-20', ubsId: 'outra' }), // outra UBS: fora
    ]
    const i = calcularIndicadores(
      entrada({
        pessoas: new Map(pessoas.map((p) => [p.id, p])),
        testagens: [
          testagem('2026-07-27', QUATRO_NR, { pessoaId: 'a' }),
          testagem('2026-08-10', QUATRO_NR, { pessoaId: 'b' }),
          testagem('2026-06-01', QUATRO_NR, { pessoaId: 'd' }),
        ],
      }),
    )
    expect(i.gestantesEmPreNatal).toBe(4)
    expect(i.preNatalPrimeiroTrimestre).toMatchObject({ num: 2, den: 3 }) // a e d (6 sem.) completos; b não
    expect(i.preNatalTerceiroTrimestre).toMatchObject({ num: 0, den: 1 })
    expect(i.gestantesATestar).toBe(2) // c (1º trimestre) e d (3º trimestre)
  })
})

describe('indicadores: bloco estadual (PIAPS, sífilis na gestação)', () => {
  it('positividade em gestantes, tratamento com notificação enviada e parceria testada', () => {
    const tratada = caso('c1', {
      gestante: true,
      tratamento: { esquema: 'Penicilina', iniciadoEm: '2026-10-01', doses: [], local: 'ubs' },
      parcerias: [{ id: 'x', nome: 'Parceria', testada: true, tratada: false }],
    })
    const semNotificacao = caso('c2', { gestante: true, tratamento: { esquema: 'Penicilina', iniciadoEm: '2026-10-01', doses: [], local: 'ubs' } })
    const descartada = caso('c3', { gestante: true, desfecho: { tipo: 'descartado', data: '2026-10-05' } })
    const notificacoes: Notificacao[] = [
      { id: 'n1', casoId: 'c1', ubsId: 'ubs1', agravoNotificacao: 'sifilis_gestante', destino: 'sentinela', criadaEm: '2026-10-01', prazo: '2026-10-08', status: 'enviada', enviadaEm: '2026-10-02' },
      { id: 'n2', casoId: 'c2', ubsId: 'ubs1', agravoNotificacao: 'sifilis_gestante', destino: 'sentinela', criadaEm: '2026-10-01', prazo: '2026-10-08', status: 'pendente' },
    ]
    const i = calcularIndicadores(
      entrada({
        casos: [tratada, semNotificacao, descartada],
        notificacoes,
        testagens: [
          testagem('2026-10-01', { sifilis: 'reagente' }),
          testagem('2026-10-02', { sifilis: 'nao_reagente' }),
          testagem('2026-10-03', { sifilis: 'nao_reagente' }),
          testagem('2026-10-04', { sifilis: 'reagente' }, { gestante: false }),
        ],
      }),
    )
    expect(i.positividadeSifilisGestante).toMatchObject({ num: 1, den: 3 })
    expect(i.sifilisGestanteTratadaENotificada).toMatchObject({ num: 1, den: 2 })
    expect(i.sifilisGestanteParceriaTestada).toMatchObject({ num: 1, den: 2 })
  })
})

describe('indicadores: bloco municipal (vigilância)', () => {
  it('vinculação em 30 dias: HIV e hepatites fora da gestação, só os já vinculados ou com prazo vencido', () => {
    const i = calcularIndicadores(
      entrada({
        casos: [
          caso('h1', { agravo: 'hiv', abertoEm: '2026-09-01', tratamento: { esquema: 'TARV', iniciadoEm: '2026-09-20', doses: [], local: 'servico_especializado' } }),
          caso('h2', { agravo: 'hiv', abertoEm: '2026-09-01', tratamento: { esquema: 'TARV', iniciadoEm: '2026-10-15', doses: [], local: 'servico_especializado' } }),
          caso('h3', { agravo: 'hepatite_c', abertoEm: '2026-09-01', desfecho: { tipo: 'vinculado_servico', data: '2026-09-10' } }),
          caso('h4', { agravo: 'hepatite_b', abertoEm: '2026-08-15' }), // prazo vencido, sem vínculo
          caso('h5', { agravo: 'hiv', abertoEm: '2026-11-01' }), // ainda no prazo: fora
          caso('h6', { agravo: 'hiv', abertoEm: '2026-09-01', gestante: true }), // gestante: fora
          caso('h7', { agravo: 'hiv', abertoEm: '2026-09-01', confirmatorio: { exame: 'Carga viral', resultado: 'descartado' } }),
        ],
      }),
    )
    expect(i.vinculacao30Dias).toMatchObject({ num: 2, den: 4 })
    expect(i.porAgravo.find((a) => a.agravo === 'hiv')!.vinculacao30Dias).toMatchObject({ num: 1, den: 2 })
    expect(i.porAgravo.find((a) => a.agravo === 'sifilis')!.vinculacao30Dias).toBeUndefined()
  })

  it('produção conta cada kit aplicado, inclusive repetição por inválido', () => {
    const t = testagem('2026-10-01', { hiv: 'nao_reagente' }, {
      testes: [
        { id: '1', tipo: 'hiv_tr1', loteId: 'l', resultado: 'invalido', ordem: 1 },
        { id: '2', tipo: 'hiv_tr1', loteId: 'l', resultado: 'nao_reagente', ordem: 2 },
      ],
    })
    const hiv = calcularIndicadores(entrada({ testagens: [t] })).porAgravo.find((a) => a.agravo === 'hiv')!
    expect(hiv.testesAplicados).toBe(2)
    expect(hiv.testados).toBe(1)
  })

  it('equidade: testagens e positividade por raça/cor, faixa etária, sexo e situação de rua', () => {
    const pessoas = new Map<string, Pessoa>([
      ['p1', gestante({ id: 'p1', racaCor: 'preta', dataNascimento: '2010-01-01' })],
      ['p2', gestante({ id: 'p2', racaCor: 'branca', sexo: 'M', dataNascimento: '1980-01-01', situacaoDeRua: true })],
    ])
    const i = calcularIndicadores(
      entrada({
        pessoas,
        testagens: [
          testagem('2026-10-01', { sifilis: 'reagente' }, { pessoaId: 'p1' }),
          testagem('2026-10-02', { sifilis: 'nao_reagente' }, { pessoaId: 'p1' }),
          testagem('2026-10-03', { sifilis: 'nao_reagente' }, { pessoaId: 'p2' }),
        ],
      }),
    )
    expect(i.equidade.racaCor.map((e) => [e.rotulo, e.testagens, e.reagentes])).toEqual([
      ['Branca', 1, 0],
      ['Preta', 2, 1],
    ])
    expect(i.equidade.faixaEtaria.map((e) => e.chave)).toEqual(['ate19', '40a59'])
    expect(i.equidade.sexo.find((e) => e.chave === 'F')!.positividade.pct).toBe(50)
    expect(i.equidade.situacaoDeRua.map((e) => [e.chave, e.testagens])).toEqual([
      ['rua', 1],
      ['endereco', 2],
    ])
  })
})
