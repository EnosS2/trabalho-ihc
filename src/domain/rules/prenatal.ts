import { diasEntre, somarDias } from '@/lib/datas'
import type { Agravo, ISODate, Pessoa, Testagem } from '../types'

/**
 * Boas práticas do pré-natal (Indicador C3 do cofinanciamento federal da APS): testes rápidos de sífilis,
 * HIV e hepatites B e C até a 13ª semana, e repetição de sífilis e HIV a partir da 28ª.
 */
export const SEMANA_FIM_PRIMEIRO_TRIMESTRE = 13
export const SEMANA_INICIO_TERCEIRO_TRIMESTRE = 28
export const AGRAVOS_PRIMEIRO_TRIMESTRE: Agravo[] = ['sifilis', 'hiv', 'hepatite_b', 'hepatite_c']
export const AGRAVOS_TERCEIRO_TRIMESTRE: Agravo[] = ['sifilis', 'hiv']
/** Depois disso a gestação já terminou, mesmo que o cadastro ainda diga "gestante". */
const SEMANAS_MAXIMAS = 42

export type JanelaPreNatal = 'primeiro' | 'terceiro'

export interface SituacaoPreNatal {
  pessoaId: string
  dum: ISODate
  /** Idade gestacional hoje, em semanas completas. */
  semanas: number
  primeiroTrimestre: { feitos: Agravo[]; faltam: Agravo[] }
  terceiroTrimestre: { feitos: Agravo[]; faltam: Agravo[] }
  /** Janela aberta hoje em que ainda falta teste: é o que entra na lista de gestantes a testar. */
  janelaPendente?: JanelaPreNatal
}

export const semanasDeGestacao = (dum: ISODate, data: ISODate) => Math.floor(diasEntre(dum, data) / 7)

/** DUM do cadastro; sem ela, estimada pela idade gestacional informada no teste mais recente desta gestação. */
export function dumDaGestacao(pessoa: Pessoa, testagens: Testagem[]): ISODate | undefined {
  if (pessoa.dum) return pessoa.dum
  const comIdade = testagens.filter((t) => t.gestante && t.idadeGestacionalSemanas !== undefined).sort((a, b) => b.data.localeCompare(a.data))[0]
  return comIdade ? somarDias(comIdade.data.slice(0, 10), -comIdade.idadeGestacionalSemanas! * 7) : undefined
}

/** Teste com resultado que vale como registro (inválido ou incompleto não conta). */
function agravosTestados(t: Testagem): Agravo[] {
  return t.interpretacoes.filter((i) => ['reagente', 'nao_reagente', 'discordante'].includes(i.conclusao)).map((i) => i.agravo)
}

/**
 * Situação do pré-natal de uma gestante hoje, ou `undefined` se ela não está em pré-natal
 * (não gestante, sem DUM nem idade gestacional, ou gestação já encerrada pelo tempo).
 */
export function situacaoPreNatal(pessoa: Pessoa, testagensDaPessoa: Testagem[], hoje: ISODate): SituacaoPreNatal | undefined {
  if (!pessoa.gestante) return undefined
  const dum = dumDaGestacao(pessoa, testagensDaPessoa)
  if (!dum) return undefined
  const semanas = semanasDeGestacao(dum, hoje)
  if (semanas < 0 || semanas > SEMANAS_MAXIMAS) return undefined

  const daGestacao = testagensDaPessoa.filter((t) => t.data.slice(0, 10) >= dum && t.data.slice(0, 10) <= hoje)
  const noPrimeiro = new Set(
    daGestacao.filter((t) => semanasDeGestacao(dum, t.data.slice(0, 10)) <= SEMANA_FIM_PRIMEIRO_TRIMESTRE).flatMap(agravosTestados),
  )
  const noTerceiro = new Set(
    daGestacao.filter((t) => semanasDeGestacao(dum, t.data.slice(0, 10)) >= SEMANA_INICIO_TERCEIRO_TRIMESTRE).flatMap(agravosTestados),
  )
  // Reagente antes nesta gestação: o diagnóstico já está feito e o acompanhamento segue no caso (sífilis pelo VDRL);
  // repetir o teste rápido não faz sentido, então não aparece como falta no 3º trimestre.
  const jaReagente = new Set(daGestacao.flatMap((t) => t.interpretacoes.filter((i) => i.conclusao === 'reagente').map((i) => i.agravo)))
  const separar = (exigidos: Agravo[], feitos: Set<Agravo>) => ({
    feitos: exigidos.filter((a) => feitos.has(a)),
    faltam: exigidos.filter((a) => !feitos.has(a)),
  })
  const primeiroTrimestre = separar(AGRAVOS_PRIMEIRO_TRIMESTRE, noPrimeiro)
  const terceiroTrimestre = separar(AGRAVOS_TERCEIRO_TRIMESTRE, new Set([...noTerceiro, ...jaReagente]))

  const janelaPendente: JanelaPreNatal | undefined =
    semanas <= SEMANA_FIM_PRIMEIRO_TRIMESTRE && primeiroTrimestre.faltam.length > 0
      ? 'primeiro'
      : semanas >= SEMANA_INICIO_TERCEIRO_TRIMESTRE && terceiroTrimestre.faltam.length > 0
        ? 'terceiro'
        : undefined
  return { pessoaId: pessoa.id, dum, semanas, primeiroTrimestre, terceiroTrimestre, janelaPendente }
}
