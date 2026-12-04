import { describe, expect, it } from 'vitest'
import { gestante, HOJE, testagem } from '@/test/fixtures'
import { dumDaGestacao, situacaoPreNatal } from './prenatal'

const QUATRO_NR = { sifilis: 'nao_reagente', hiv: 'nao_reagente', hepatite_b: 'nao_reagente', hepatite_c: 'nao_reagente' } as const

describe('pré-natal: testes do 1º e do 3º trimestre (C3)', () => {
  // DUM em 2026-05-04: hoje (09/11) está com 27 semanas.
  const dum = '2026-05-04'

  it('não é pré-natal sem gestação, sem DUM nem idade gestacional, ou depois de 42 semanas', () => {
    expect(situacaoPreNatal(gestante({ gestante: false, dum }), [], HOJE)).toBeUndefined()
    expect(situacaoPreNatal(gestante(), [], HOJE)).toBeUndefined()
    expect(situacaoPreNatal(gestante({ dum: '2025-12-01' }), [], HOJE)).toBeUndefined()
  })

  it('os 4 testes até a 13ª semana completam o 1º trimestre; depois disso não contam', () => {
    const noPrazo = situacaoPreNatal(gestante({ dum }), [testagem('2026-07-27', QUATRO_NR)], HOJE)! // 12 semanas
    expect(noPrazo.semanas).toBe(27)
    expect(noPrazo.primeiroTrimestre.faltam).toEqual([])
    const atrasado = situacaoPreNatal(gestante({ dum }), [testagem('2026-08-10', QUATRO_NR)], HOJE)! // 14 semanas
    expect(atrasado.primeiroTrimestre.faltam).toEqual(['sifilis', 'hiv', 'hepatite_b', 'hepatite_c'])
  })

  it('teste inválido não vale como registro', () => {
    const s = situacaoPreNatal(gestante({ dum }), [testagem('2026-06-15', { ...QUATRO_NR, hepatite_c: 'invalido' })], HOJE)!
    expect(s.primeiroTrimestre.faltam).toEqual(['hepatite_c'])
  })

  it('na janela do 1º trimestre sem os testes, entra na lista a testar', () => {
    const s = situacaoPreNatal(gestante({ dum: '2026-09-07' }), [testagem('2026-10-05', { sifilis: 'nao_reagente', hiv: 'nao_reagente' })], HOJE)!
    expect(s.semanas).toBe(9)
    expect(s.janelaPendente).toBe('primeiro')
    expect(s.primeiroTrimestre.faltam).toEqual(['hepatite_b', 'hepatite_c'])
  })

  it('a partir da 28ª semana pede sífilis e HIV de novo; reagente antes na gestação não precisa repetir', () => {
    const dum28 = '2026-04-20' // 29 semanas hoje
    const sem = situacaoPreNatal(gestante({ dum: dum28 }), [testagem('2026-06-01', QUATRO_NR)], HOJE)!
    expect(sem.janelaPendente).toBe('terceiro')
    expect(sem.terceiroTrimestre.faltam).toEqual(['sifilis', 'hiv'])
    const repetiu = situacaoPreNatal(gestante({ dum: dum28 }), [testagem('2026-06-01', QUATRO_NR), testagem('2026-11-03', { sifilis: 'nao_reagente', hiv: 'nao_reagente' })], HOJE)!
    expect(repetiu.terceiroTrimestre.faltam).toEqual([])
    expect(repetiu.janelaPendente).toBeUndefined()
    const sifilisAntes = situacaoPreNatal(gestante({ dum: dum28 }), [testagem('2026-06-01', { ...QUATRO_NR, sifilis: 'reagente' })], HOJE)!
    expect(sifilisAntes.terceiroTrimestre.faltam).toEqual(['hiv'])
  })

  it('testes de antes da gestação não contam', () => {
    const s = situacaoPreNatal(gestante({ dum: '2026-09-07' }), [testagem('2026-08-01', QUATRO_NR)], HOJE)!
    expect(s.primeiroTrimestre.faltam).toHaveLength(4)
  })

  it('sem DUM, estima pela idade gestacional informada no teste', () => {
    const t = testagem('2026-10-05', QUATRO_NR, { idadeGestacionalSemanas: 10 })
    expect(dumDaGestacao(gestante(), [t])).toBe('2026-07-27')
    expect(situacaoPreNatal(gestante(), [t], HOJE)!.semanas).toBe(15)
  })
})
