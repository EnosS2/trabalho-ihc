import type { Agravo, ConclusaoAgravo, Pessoa, Testagem } from '@/domain/types'

/** Construtores mínimos para os testes das regras (pessoa gestante e testagem já interpretada). */

export const HOJE = '2026-11-09'

export function gestante(extra: Partial<Pessoa> = {}): Pessoa {
  return {
    id: 'p1',
    nome: 'Maria Teste',
    dataNascimento: '2000-01-01',
    sexo: 'F',
    racaCor: 'parda',
    escolaridade: 'medio_completo',
    endereco: { logradouro: 'Rua Um', numero: '1', bairro: 'Centro' },
    ubsId: 'ubs1',
    gestante: true,
    criadoEm: '2026-01-01',
    atualizadoEm: '2026-01-01',
    ...extra,
  }
}

export function testagem(data: string, resultados: Partial<Record<Agravo, ConclusaoAgravo>>, extra: Partial<Testagem> = {}): Testagem {
  const agravos = Object.keys(resultados) as Agravo[]
  return {
    id: `t-${data}-${agravos.join('-')}`,
    pessoaId: 'p1',
    ubsId: 'ubs1',
    executorId: 'u1',
    data,
    motivo: 'pre_natal',
    gestante: true,
    exposicaoRecente: false,
    agravos,
    testes: [],
    interpretacoes: agravos.map((agravo) => ({
      agravo,
      conclusao: resultados[agravo]!,
      titulo: '',
      mensagem: '',
      condutas: [],
      abreCaso: false,
      urgente: false,
    })),
    casoIds: [],
    ...extra,
  }
}
