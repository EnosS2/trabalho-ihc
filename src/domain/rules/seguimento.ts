import { diasEntre, somarDias } from '@/lib/datas'
import type {
  Agravo,
  Caso,
  Confirmatorio,
  Desfecho,
  ISODate,
  InterpretacaoAgravo,
  Notificacao,
  Parametros,
  ResultadoConfirmatorio,
  StatusCaso,
  Tratamento,
} from '../types'

export const ESQUEMA_SIFILIS =
  'Benzilpenicilina benzatina 2.400.000 UI IM, 3 doses semanais (total 7.200.000 UI)'

export function tratamentoPadrao(agravo: Agravo): Omit<Tratamento, 'doses'> {
  switch (agravo) {
    case 'sifilis':
      return { esquema: ESQUEMA_SIFILIS, local: 'ubs' }
    case 'hiv':
      return { esquema: 'TARV com vinculação ao SAE', local: 'servico_especializado' }
    case 'hepatite_b':
      return { esquema: 'Avaliação e tratamento no serviço especializado', local: 'servico_especializado' }
    case 'hepatite_c':
      return { esquema: 'Antivirais de ação direta no serviço especializado', local: 'servico_especializado' }
  }
}

/** PCDT IST: mais de 14 dias entre doses de benzilpenicilina benzatina exige reiniciar o esquema. */
export const INTERVALO_MAXIMO_DOSES_DIAS = 14

/** Esquema semanal: a dose seguinte só pode ser aplicada 7 dias depois da anterior (nunca no mesmo dia). */
export const INTERVALO_MINIMO_DOSES_DIAS = 7

/** Data da última dose aplicada do esquema atual (ou undefined). */
export function ultimaDoseAplicada(caso: Caso) {
  return caso.tratamento?.doses.filter((d) => d.aplicadaEm).at(-1)
}

/**
 * Esquema interrompido em `data`: a dose seguinte ainda não foi aplicada e já passaram mais de 14 dias
 * desde a anterior. Daí em diante a dose não vale mais: o esquema recomeça com uma nova 1ª dose.
 */
export function esquemaInterrompido(caso: Caso, data: ISODate): { ultimaDose: number; dias: number } | null {
  const t = caso.tratamento
  if (!t?.iniciadoEm || caso.desfecho || !t.doses.some((d) => !d.aplicadaEm)) return null
  const ultima = ultimaDoseAplicada(caso)
  if (!ultima?.aplicadaEm) return null
  const dias = diasEntre(ultima.aplicadaEm, data)
  return dias > INTERVALO_MAXIMO_DOSES_DIAS ? { ultimaDose: ultima.numero, dias } : null
}

export function programarDosesSifilis(inicio: ISODate, intervalo: number, aplicarPrimeira: boolean) {
  return [1, 2, 3].map((numero) => ({
    numero,
    previstaEm: somarDias(inicio, (numero - 1) * intervalo),
    aplicadaEm: numero === 1 && aplicarPrimeira ? inicio : undefined,
  }))
}

export interface NovoCasoInput {
  id: string
  pessoaId: string
  ubsId: string
  testagemId: string
  data: ISODate
  gestante: boolean
  responsavelId: string
  interpretacao: InterpretacaoAgravo
  /** Gestante com sífilis: executor confirma que aplicou a 1ª dose no ato. */
  primeiraDoseAplicada?: boolean
}

/** Cria o caso de seguimento a partir da interpretação do fluxograma. */
export function criarCaso(input: NovoCasoInput, params: Parametros): Caso {
  const { interpretacao: i } = input
  let confirmatorio: Confirmatorio
  let tratamento: Tratamento | undefined

  switch (i.agravo) {
    case 'hiv':
      if (i.conclusao === 'reagente') {
        confirmatorio = {
          exame: 'Fluxograma com dois testes rápidos (TR1 + TR2)',
          dispensado: true,
          resultado: 'confirmado',
          resultadoEm: input.data,
        }
      } else {
        confirmatorio = { exame: 'Amostra venosa (imunoensaio laboratorial)' }
      }
      break
    case 'sifilis':
      confirmatorio = { exame: 'VDRL (não treponêmico)' }
      if (input.gestante) {
        tratamento = {
          ...tratamentoPadrao('sifilis'),
          iniciadoEm: input.primeiraDoseAplicada ? input.data : undefined,
          doses: programarDosesSifilis(
            input.data,
            params.intervaloDoseSifilisDias,
            Boolean(input.primeiraDoseAplicada),
          ),
        }
      }
      break
    case 'hepatite_b':
      confirmatorio = { exame: 'HBV-DNA / marcadores sorológicos' }
      break
    case 'hepatite_c':
      confirmatorio = { exame: 'HCV-RNA (carga viral)' }
      break
  }

  return {
    id: input.id,
    pessoaId: input.pessoaId,
    agravo: i.agravo,
    ubsId: input.ubsId,
    testagemId: input.testagemId,
    abertoEm: input.data,
    gestante: input.gestante,
    confirmatorio,
    tratamento,
    seguimento: [],
    parcerias: [],
    responsavelId: input.responsavelId,
    anotacoes: [],
  }
}

export function tratamentoIniciado(caso: Caso): boolean {
  return Boolean(caso.tratamento?.iniciadoEm)
}

export function dosesAplicadas(caso: Caso): number {
  return caso.tratamento?.doses.filter((d) => d.aplicadaEm).length ?? 0
}

export function tratamentoConcluido(caso: Caso): boolean {
  const t = caso.tratamento
  if (!t?.iniciadoEm) return false
  if (t.doses.length === 0) return true
  return t.doses.every((d) => d.aplicadaEm)
}

/** O status é derivado dos dados — nunca armazenado — para não ficar inconsistente. */
export function derivarStatus(caso: Caso): StatusCaso {
  if (caso.desfecho) return 'encerrado'
  if (tratamentoIniciado(caso)) {
    if (caso.agravo === 'sifilis' && tratamentoConcluido(caso)) return 'em_seguimento'
    return 'em_tratamento'
  }
  const c = caso.confirmatorio
  if (c.resultado === 'confirmado') return 'aguardando_tratamento'
  if (caso.tratamento && caso.gestante) return 'aguardando_tratamento'
  if (!c.coletadoEm) return 'aguardando_coleta'
  return 'aguardando_resultado'
}

/**
 * Trilha do caso, na ordem do cuidado: teste rápido → confirmação → tratamento → seguimento
 * sorológico (só sífilis) → desfecho. `atual` é o índice da etapa em andamento; num caso encerrado
 * é `etapas.length` (todas concluídas). O teste rápido já está feito quando o caso nasce.
 */
export function etapasDoCaso(agravo: Agravo, status: StatusCaso): { etapas: string[]; atual: number } {
  const etapas = ['Teste rápido', 'Confirmação', 'Tratamento', ...(agravo === 'sifilis' ? ['Seguimento sorológico'] : []), 'Desfecho']
  const atual =
    status === 'encerrado'
      ? etapas.length
      : status === 'aguardando_coleta' || status === 'aguardando_resultado'
        ? 1
        : status === 'aguardando_tratamento' || status === 'em_tratamento'
          ? 2
          : 3
  return { etapas, atual }
}

// ---------- Pendências e prazos ----------

export type TipoPendencia =
  | 'coleta'
  | 'resultado'
  | 'inicio_tratamento'
  | 'dose'
  | 'reinicio'
  | 'vdrl'
  | 'parceria'
  | 'notificacao'

export interface Pendencia {
  chave: string
  casoId: string
  tipo: TipoPendencia
  descricao: string
  prazo: ISODate
  diasRestantes: number
  vencida: boolean
  /** Exige que a pessoa compareça à UBS (candidata a busca ativa). */
  requerPresenca: boolean
}

export function proximoVdrl(caso: Caso, params: Parametros): ISODate | undefined {
  if (caso.agravo !== 'sifilis' || !tratamentoConcluido(caso) || caso.desfecho) return undefined
  const ultimaDose = caso.tratamento!.doses.at(-1)?.aplicadaEm ?? caso.tratamento!.iniciadoEm!
  const ultimoExame = caso.seguimento.map((s) => s.data).sort().at(-1)
  const referencia = ultimoExame && ultimoExame > ultimaDose ? ultimoExame : ultimaDose
  const intervalo = caso.gestante ? params.seguimentoVdrlGestanteDias : params.seguimentoVdrlDias
  return somarDias(referencia, intervalo)
}

export function pendenciasDoCaso(
  caso: Caso,
  params: Parametros,
  hoje: ISODate,
  notificacao?: Notificacao,
): Pendencia[] {
  if (caso.desfecho) return []
  const lista: Omit<Pendencia, 'diasRestantes' | 'vencida' | 'casoId'>[] = []
  const c = caso.confirmatorio

  if (!c.dispensado && !c.coletadoEm) {
    lista.push({
      chave: 'coleta',
      tipo: 'coleta',
      descricao: `Coletar ${c.exame}`,
      prazo: somarDias(caso.abertoEm, params.prazoColetaConfirmatorioDias),
      requerPresenca: true,
    })
  }
  if (c.coletadoEm && !c.resultado) {
    lista.push({
      chave: 'resultado',
      tipo: 'resultado',
      descricao: `Registrar resultado: ${c.exame}`,
      prazo: somarDias(c.coletadoEm, params.prazoResultadoConfirmatorioDias),
      requerPresenca: false,
    })
  }

  const t = caso.tratamento
  const precisaTratar = c.resultado === 'confirmado' || (caso.agravo === 'sifilis' && caso.gestante)
  if (precisaTratar && !t?.iniciadoEm) {
    const imediato = caso.agravo === 'sifilis' && caso.gestante
    lista.push({
      chave: 'inicio_tratamento',
      tipo: 'inicio_tratamento',
      descricao:
        caso.agravo === 'sifilis'
          ? 'Aplicar 1ª dose de benzilpenicilina benzatina'
          : caso.agravo === 'hiv'
            ? 'Vincular ao SAE e iniciar TARV'
            : 'Encaminhar e confirmar início do tratamento',
      prazo: imediato
        ? caso.abertoEm
        : somarDias(c.resultadoEm ?? caso.abertoEm, params.prazoInicioTratamentoDias),
      requerPresenca: true,
    })
  }
  if (t?.iniciadoEm) {
    const proxima = t.doses.find((d) => !d.aplicadaEm)
    const interrompido = esquemaInterrompido(caso, hoje)
    if (proxima && interrompido) {
      lista.push({
        // Mesma chave da dose: a tarefa de busca ativa já aberta continua (com as tentativas) em vez de fechar e reabrir.
        chave: `dose-${proxima.numero}`,
        tipo: 'reinicio',
        descricao: `Reiniciar o esquema: ${interrompido.dias} dias desde a ${interrompido.ultimaDose}ª dose (máximo ${INTERVALO_MAXIMO_DOSES_DIAS})`,
        prazo: proxima.previstaEm,
        requerPresenca: true,
      })
    } else if (proxima) {
      lista.push({
        chave: `dose-${proxima.numero}`,
        tipo: 'dose',
        descricao: `Aplicar ${proxima.numero}ª dose de benzilpenicilina`,
        prazo: proxima.previstaEm,
        requerPresenca: true,
      })
    }
  }

  const vdrl = proximoVdrl(caso, params)
  if (vdrl) {
    lista.push({
      chave: `vdrl-${vdrl}`,
      tipo: 'vdrl',
      descricao: caso.gestante ? 'VDRL mensal de seguimento (gestante)' : 'VDRL trimestral de seguimento',
      prazo: vdrl,
      requerPresenca: true,
    })
  }

  if (caso.agravo === 'sifilis' && caso.gestante) {
    const semTratamento = caso.parcerias.filter((p) => !p.tratada)
    if (caso.parcerias.length === 0 || semTratamento.length > 0) {
      lista.push({
        chave: 'parceria',
        tipo: 'parceria',
        descricao:
          caso.parcerias.length === 0
            ? 'Registrar e convocar parceria sexual'
            : `Tratar parceria: ${semTratamento.map((p) => p.nome).join(', ')}`,
        prazo: somarDias(caso.abertoEm, params.prazoInicioTratamentoDias),
        requerPresenca: false,
      })
    }
  }

  if (notificacao && notificacao.status === 'pendente') {
    lista.push({
      chave: 'notificacao',
      tipo: 'notificacao',
      descricao: 'Enviar notificação compulsória',
      prazo: notificacao.prazo,
      requerPresenca: false,
    })
  }

  return lista
    .map((p) => {
      const diasRestantes = diasEntre(hoje, p.prazo)
      return { ...p, casoId: caso.id, diasRestantes, vencida: diasRestantes < 0 }
    })
    .sort((a, b) => compararUrgencia({ ...a, gestante: caso.gestante }, { ...b, gestante: caso.gestante }))
}

/** Peso clínico do tipo de pendência: tratar vem antes de confirmar, que vem antes de parceria e notificação. */
const GRUPO_URGENCIA: Record<TipoPendencia, number> = {
  inicio_tratamento: 0,
  dose: 0,
  reinicio: 0,
  coleta: 1,
  resultado: 1,
  vdrl: 1,
  parceria: 2,
  notificacao: 3,
}

export interface ItemUrgencia {
  tipo: TipoPendencia
  prazo: ISODate
  vencida: boolean
  gestante?: boolean
}

/** Parceria de gestante sem tratamento sobe ao peso do diagnóstico: reinfecção da gestante leva à sífilis congênita. */
function grupoUrgencia(p: ItemUrgencia): number {
  return GRUPO_URGENCIA[p.tipo] - (p.tipo === 'parceria' && p.gestante ? 1 : 0)
}

/**
 * Ordem do que fazer primeiro (painel, caso, seguimento): vencidas antes das que ainda estão no prazo; tratamento
 * antes de diagnóstico, parceria e notificação; gestante antes; e, por último, o prazo mais antigo antes. Só a data
 * deixava a gestante sem penicilina atrás de um caso de 4 meses.
 */
export function compararUrgencia(a: ItemUrgencia, b: ItemUrgencia): number {
  return (
    Number(b.vencida) - Number(a.vencida) ||
    grupoUrgencia(a) - grupoUrgencia(b) ||
    Number(!a.gestante) - Number(!b.gestante) ||
    a.prazo.localeCompare(b.prazo)
  )
}

/** Pendências vencidas além da tolerância que exigem a presença da pessoa → busca ativa. */
export function pendenciasParaBuscaAtiva(pendencias: Pendencia[], params: Parametros): Pendencia[] {
  return pendencias.filter((p) => p.requerPresenca && p.diasRestantes < -params.toleranciaBuscaAtivaDias)
}

/**
 * Ordem da busca ativa: prioridade (gestante, pelo risco de transmissão vertical) primeiro e, depois, quem está há
 * mais tempo sem voltar. Só os dias em aberto deixavam a gestante com dose atrasada atrás de outros casos.
 */
export function compararBuscaAtiva(
  a: { prioridade: boolean; diasEmAberto: number },
  b: { prioridade: boolean; diasEmAberto: number },
): number {
  return Number(b.prioridade) - Number(a.prioridade) || b.diasEmAberto - a.diasEmAberto
}

// ---------- Ações sobre o caso (reducer puro) ----------

export type AcaoCaso =
  | { tipo: 'registrar_coleta'; data: ISODate }
  | { tipo: 'registrar_resultado'; data: ISODate; resultado: ResultadoConfirmatorio; titulo?: string }
  | { tipo: 'iniciar_tratamento'; data: ISODate; esquema?: string; local?: Tratamento['local'] }
  | { tipo: 'aplicar_dose'; numero: number; data: ISODate }
  /** Esquema interrompido: recomeça com uma nova 1ª dose aplicada em `data`. */
  | { tipo: 'reiniciar_esquema'; data: ISODate }
  | { tipo: 'registrar_seguimento'; id: string; data: ISODate; exame: string; resultado: string }
  | { tipo: 'adicionar_parceria'; id: string; nome: string }
  | { tipo: 'atualizar_parceria'; id: string; testada: boolean; tratada: boolean }
  | { tipo: 'encerrar'; desfecho: Desfecho }
  | { tipo: 'anotar'; id: string; data: ISODate; autorId: string; texto: string }
  | { tipo: 'desfazer'; registro: RegistroDesfazivel }

/**
 * Registro do caso que pode ser desfeito. Corrigir um registro errado = desfazer e registrar de
 * novo; a trilha de auditoria guarda as duas coisas. Anotações não se desfazem (são o próprio histórico).
 */
export type RegistroDesfazivel =
  | { tipo: 'coleta' }
  | { tipo: 'resultado' }
  /** Início de tratamento sem doses (HIV e hepatites). Na sífilis, o início é a 1ª dose. */
  | { tipo: 'tratamento' }
  | { tipo: 'dose'; numero: number }
  | { tipo: 'reinicio' }
  | { tipo: 'seguimento'; id: string }
  | { tipo: 'desfecho' }

export function descreverRegistro(r: RegistroDesfazivel): string {
  switch (r.tipo) {
    case 'coleta':
      return 'a coleta do confirmatório'
    case 'resultado':
      return 'o resultado do confirmatório'
    case 'tratamento':
      return 'o início do tratamento'
    case 'dose':
      return `a ${r.numero}ª dose`
    case 'reinicio':
      return 'o reinício do esquema'
    case 'seguimento':
      return 'o exame de seguimento'
    case 'desfecho':
      return 'o encerramento do caso'
  }
}

/** Por que o registro não pode ser desfeito agora (ou null se pode). Desfaz-se do fim para o começo. */
export function motivoParaNaoDesfazer(caso: Caso, r: RegistroDesfazivel): string | null {
  const c = caso.confirmatorio
  const t = caso.tratamento
  if (r.tipo === 'desfecho') {
    if (!caso.desfecho) return 'O caso não está encerrado.'
    if (caso.desfecho.tipo === 'descartado') return 'O caso foi encerrado pelo resultado descartado: desfaça o resultado.'
    return null
  }
  if (caso.desfecho && !(r.tipo === 'resultado' && caso.desfecho.tipo === 'descartado')) {
    return 'Reabra o caso antes de corrigir os registros.'
  }
  switch (r.tipo) {
    case 'coleta':
      if (!c.coletadoEm) return 'Não há coleta registrada.'
      if (c.resultado) return 'Desfaça o resultado antes da coleta.'
      return null
    case 'resultado':
      if (c.dispensado) return 'O diagnóstico veio de dois testes rápidos e não depende de resultado de laboratório.'
      if (!c.resultado) return 'Não há resultado registrado.'
      if (tratamentoIniciado(caso) && !(caso.agravo === 'sifilis' && caso.gestante)) {
        return 'Desfaça o início do tratamento antes do resultado.'
      }
      return null
    case 'tratamento':
      if (!t?.iniciadoEm || t.doses.length > 0) return 'Não há início de tratamento para desfazer.'
      return null
    case 'dose': {
      const dose = t?.doses.find((d) => d.numero === r.numero)
      if (!dose?.aplicadaEm) return 'Esta dose não foi aplicada.'
      if (t!.doses.some((d) => d.numero > r.numero && d.aplicadaEm)) return 'Desfaça antes a dose seguinte.'
      if (r.numero === 1 && t!.interrompidos?.length) return 'A 1ª dose do novo esquema sai junto com o reinício: desfaça o reinício.'
      return null
    }
    case 'reinicio':
      if (!t?.interrompidos?.length) return 'Não há reinício de esquema para desfazer.'
      if (t.doses.some((d) => d.numero > 1 && d.aplicadaEm)) return 'Desfaça antes as doses do novo esquema.'
      return null
    case 'seguimento':
      if (!caso.seguimento.some((s) => s.id === r.id && !s.id.endsWith('-base'))) return 'Exame não encontrado.'
      return null
  }
}

function desfazerRegistro(caso: Caso, r: RegistroDesfazivel, params: Parametros): Caso {
  const motivo = motivoParaNaoDesfazer(caso, r)
  if (motivo) throw new AcaoInvalidaError(motivo)
  const novo: Caso = structuredClone(caso)
  const c = novo.confirmatorio
  switch (r.tipo) {
    case 'desfecho':
      novo.desfecho = undefined
      break
    case 'coleta':
      c.coletadoEm = undefined
      break
    case 'resultado':
      c.resultado = undefined
      c.resultadoEm = undefined
      c.titulo = undefined
      novo.seguimento = novo.seguimento.filter((s) => s.id !== `${caso.id}-base`)
      if (novo.desfecho?.tipo === 'descartado') novo.desfecho = undefined
      break
    case 'tratamento':
      novo.tratamento = undefined
      break
    case 'dose': {
      const t = novo.tratamento!
      // Gestante com sífilis: as doses já nascem programadas na abertura do caso; nos demais, a 1ª dose É o início.
      if (r.numero === 1 && !(caso.agravo === 'sifilis' && caso.gestante)) {
        novo.tratamento = undefined
        break
      }
      const dose = t.doses.find((d) => d.numero === r.numero)!
      dose.aplicadaEm = undefined
      const anterior = t.doses.find((d) => d.numero === r.numero - 1)
      if (r.numero === 1) t.iniciadoEm = undefined
      if (anterior?.aplicadaEm) dose.previstaEm = somarDias(anterior.aplicadaEm, params.intervaloDoseSifilisDias)
      for (const d of t.doses) {
        if (d.numero > r.numero) d.previstaEm = somarDias(dose.previstaEm, (d.numero - r.numero) * params.intervaloDoseSifilisDias)
      }
      break
    }
    case 'reinicio': {
      const t = novo.tratamento!
      t.doses = t.interrompidos!.pop()!.doses
      if (t.interrompidos!.length === 0) t.interrompidos = undefined
      break
    }
    case 'seguimento':
      novo.seguimento = novo.seguimento.filter((s) => s.id !== r.id)
      break
  }
  return novo
}

/** Registro criado por uma ação, para oferecer "Desfazer" logo depois de salvar. */
export function registroDaAcao(caso: Caso, acao: AcaoCaso): RegistroDesfazivel | null {
  switch (acao.tipo) {
    case 'registrar_coleta':
      return { tipo: 'coleta' }
    case 'registrar_resultado':
      return { tipo: 'resultado' }
    case 'iniciar_tratamento':
      return caso.agravo === 'sifilis' ? { tipo: 'dose', numero: 1 } : { tipo: 'tratamento' }
    case 'aplicar_dose':
      return { tipo: 'dose', numero: acao.numero }
    case 'reiniciar_esquema':
      return { tipo: 'reinicio' }
    case 'registrar_seguimento':
      return { tipo: 'seguimento', id: acao.id }
    case 'encerrar':
      return { tipo: 'desfecho' }
    default:
      return null
  }
}

export class AcaoInvalidaError extends Error {}

export function aplicarAcao(caso: Caso, acao: AcaoCaso, params: Parametros): Caso {
  if (acao.tipo === 'desfazer') return desfazerRegistro(caso, acao.registro, params)
  if (caso.desfecho && acao.tipo !== 'anotar') {
    throw new AcaoInvalidaError('Caso encerrado não pode ser alterado.')
  }
  const novo: Caso = structuredClone(caso)

  switch (acao.tipo) {
    case 'registrar_coleta':
      if (acao.data < caso.abertoEm) throw new AcaoInvalidaError('A coleta não pode ser anterior à abertura do caso.')
      novo.confirmatorio.coletadoEm = acao.data
      break

    case 'registrar_resultado':
      if (!caso.confirmatorio.coletadoEm) throw new AcaoInvalidaError('Registre a coleta antes do resultado.')
      if (acao.data < caso.confirmatorio.coletadoEm) {
        throw new AcaoInvalidaError('O resultado não pode ser anterior à coleta.')
      }
      novo.confirmatorio.resultado = acao.resultado
      novo.confirmatorio.resultadoEm = acao.data
      novo.confirmatorio.titulo = acao.titulo || undefined
      if (acao.titulo && caso.agravo === 'sifilis') {
        novo.seguimento.push({ id: `${caso.id}-base`, data: acao.data, exame: 'VDRL', resultado: acao.titulo })
      }
      // Descartado sem tratamento em curso encerra o caso automaticamente.
      if (acao.resultado === 'descartado' && !tratamentoIniciado(caso)) {
        novo.desfecho = { tipo: 'descartado', data: acao.data }
      }
      break

    case 'iniciar_tratamento': {
      const padrao = tratamentoPadrao(caso.agravo)
      const esquema = acao.esquema || novo.tratamento?.esquema || padrao.esquema
      const local = acao.local ?? novo.tratamento?.local ?? padrao.local
      const doses =
        caso.agravo === 'sifilis'
          ? programarDosesSifilis(acao.data, params.intervaloDoseSifilisDias, true)
          : []
      novo.tratamento = { esquema, local, iniciadoEm: acao.data, doses }
      break
    }

    case 'aplicar_dose': {
      const dose = novo.tratamento?.doses.find((d) => d.numero === acao.numero)
      if (!dose) throw new AcaoInvalidaError('Dose não programada.')
      const anterior = novo.tratamento!.doses.find((d) => d.numero === acao.numero - 1)
      if (anterior && !anterior.aplicadaEm) throw new AcaoInvalidaError('Aplique as doses na ordem.')
      // Intervalo > 14 dias entre doses exige reiniciar o esquema (PCDT IST).
      if (anterior?.aplicadaEm && diasEntre(anterior.aplicadaEm, acao.data) > INTERVALO_MAXIMO_DOSES_DIAS) {
        throw new AcaoInvalidaError(
          `${diasEntre(anterior.aplicadaEm, acao.data)} dias desde a ${anterior.numero}ª dose (máximo ${INTERVALO_MAXIMO_DOSES_DIAS}): use "Reiniciar esquema".`,
        )
      }
      if (anterior?.aplicadaEm && diasEntre(anterior.aplicadaEm, acao.data) < INTERVALO_MINIMO_DOSES_DIAS) {
        const aPartirDe = somarDias(anterior.aplicadaEm, INTERVALO_MINIMO_DOSES_DIAS).split('-').reverse().join('/')
        throw new AcaoInvalidaError(
          `A ${acao.numero}ª dose só pode ser aplicada ${INTERVALO_MINIMO_DOSES_DIAS} dias depois da ${anterior.numero}ª, a partir de ${aPartirDe}.`,
        )
      }
      dose.aplicadaEm = acao.data
      if (acao.numero === 1) novo.tratamento!.iniciadoEm = acao.data
      // Reprograma as próximas doses a partir da data real de aplicação.
      for (const d of novo.tratamento!.doses) {
        if (d.numero > acao.numero && !d.aplicadaEm) {
          d.previstaEm = somarDias(acao.data, (d.numero - acao.numero) * params.intervaloDoseSifilisDias)
        }
      }
      break
    }

    case 'reiniciar_esquema': {
      const t = novo.tratamento
      const ultima = ultimaDoseAplicada(caso)
      if (!t?.iniciadoEm || !ultima?.aplicadaEm) throw new AcaoInvalidaError('Não há esquema de doses para reiniciar.')
      if (!esquemaInterrompido(caso, acao.data)) {
        throw new AcaoInvalidaError(
          `O intervalo ainda está dentro de ${INTERVALO_MAXIMO_DOSES_DIAS} dias da ${ultima.numero}ª dose: aplique a dose seguinte.`,
        )
      }
      t.interrompidos = [...(t.interrompidos ?? []), { reiniciadoEm: acao.data, doses: t.doses }]
      t.doses = programarDosesSifilis(acao.data, params.intervaloDoseSifilisDias, true)
      break
    }

    case 'registrar_seguimento':
      novo.seguimento.push({ id: acao.id, data: acao.data, exame: acao.exame, resultado: acao.resultado })
      novo.seguimento.sort((a, b) => a.data.localeCompare(b.data))
      break

    case 'adicionar_parceria':
      novo.parcerias.push({ id: acao.id, nome: acao.nome, testada: false, tratada: false })
      break

    case 'atualizar_parceria': {
      const p = novo.parcerias.find((x) => x.id === acao.id)
      if (!p) throw new AcaoInvalidaError('Parceria não encontrada.')
      p.testada = acao.testada
      p.tratada = acao.tratada
      break
    }

    case 'encerrar':
      novo.desfecho = acao.desfecho
      break

    case 'anotar':
      novo.anotacoes.push({ id: acao.id, data: acao.data, autorId: acao.autorId, texto: acao.texto })
      break
  }
  return novo
}

/** Queda de títulos: "1:32" → 32. */
export function tituloParaNumero(titulo: string): number | undefined {
  const m = titulo.match(/1\s*:\s*(\d+)/)
  return m ? Number(m[1]) : undefined
}

/** Ponto da evolução sorológica: o título do VDRL numa data, em número de diluições (NR = 0, 1:1 = 1, 1:2 = 2...). */
export interface PontoSorologico {
  data: ISODate
  resultado: string
  diluicoes: number
}

/**
 * Evolução sorológica do caso (sífilis), em ordem de data, para o gráfico da evolução clínica.
 * Em diluições (escala log2) a queda esperada de 2 diluições aparece como 2 degraus, não como um tombo.
 */
export function curvaSorologica(caso: Pick<Caso, 'seguimento'>): PontoSorologico[] {
  return caso.seguimento
    .map((s) => {
      const n = tituloParaNumero(s.resultado)
      const diluicoes = n !== undefined ? Math.round(Math.log2(n)) + 1 : /n[ãa]o\s*reagente/i.test(s.resultado) ? 0 : undefined
      return diluicoes === undefined ? undefined : { data: s.data, resultado: s.resultado, diluicoes }
    })
    .filter((p): p is PontoSorologico => p !== undefined)
    .sort((x, y) => x.data.localeCompare(y.data))
}

/** Resposta ao tratamento: queda de 2 diluições (4×) em até 6 meses (PCDT IST). */
export function avaliarRespostaSorologica(caso: Caso): 'adequada' | 'aguardando' | 'atencao' | undefined {
  if (caso.agravo !== 'sifilis' || !caso.tratamento?.iniciadoEm) return undefined
  const titulos = caso.seguimento
    .map((s) => ({ data: s.data, valor: tituloParaNumero(s.resultado) }))
    .filter((s): s is { data: ISODate; valor: number } => s.valor !== undefined)
  if (titulos.length < 2) return 'aguardando'
  const inicial = titulos[0].valor
  const atual = titulos.at(-1)!
  if (atual.valor * 4 <= inicial || atual.valor <= 1) return 'adequada'
  if (atual.valor > inicial * 2) return 'atencao' // aumento de 2 diluições: reinfecção/falha
  if (diasEntre(caso.tratamento.iniciadoEm, atual.data) > 180) return 'atencao'
  return 'aguardando'
}
