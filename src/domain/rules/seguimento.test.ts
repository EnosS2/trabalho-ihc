import { describe, expect, it } from 'vitest'
import { PARAMETROS_PADRAO as P } from '../parametros'
import { interpretarAgravo } from './fluxograma'
import {
  aplicarAcao,
  compararUrgencia,
  avaliarRespostaSorologica,
  curvaSorologica,
  criarCaso,
  derivarStatus,
  etapasDoCaso,
  motivoParaNaoDesfazer,
  pendenciasDoCaso,
  registroDaAcao,
  pendenciasParaBuscaAtiva,
} from './seguimento'

const base = { id: 'c1', pessoaId: 'p1', ubsId: 'u1', testagemId: 't1', data: '2026-01-10', responsavelId: 'x' }

function casoSifilis(gestante: boolean, primeiraDoseAplicada = false) {
  const interpretacao = interpretarAgravo('sifilis', [{ tipo: 'sifilis_tr', resultado: 'reagente', ordem: 1 }], {
    gestante,
    exposicaoRecente: false,
  })
  return criarCaso({ ...base, gestante, interpretacao, primeiraDoseAplicada }, P)
}

describe('ciclo do caso de sífilis adquirida', () => {
  it('percorre coleta → resultado → tratamento → seguimento → encerramento', () => {
    let c = casoSifilis(false)
    expect(derivarStatus(c)).toBe('aguardando_coleta')

    c = aplicarAcao(c, { tipo: 'registrar_coleta', data: '2026-01-12' }, P)
    expect(derivarStatus(c)).toBe('aguardando_resultado')

    c = aplicarAcao(c, { tipo: 'registrar_resultado', data: '2026-01-20', resultado: 'confirmado', titulo: '1:32' }, P)
    expect(derivarStatus(c)).toBe('aguardando_tratamento')
    expect(c.seguimento).toHaveLength(1)

    c = aplicarAcao(c, { tipo: 'iniciar_tratamento', data: '2026-01-21' }, P)
    expect(derivarStatus(c)).toBe('em_tratamento')
    expect(c.tratamento!.doses.map((d) => d.previstaEm)).toEqual(['2026-01-21', '2026-01-28', '2026-02-04'])

    c = aplicarAcao(c, { tipo: 'aplicar_dose', numero: 2, data: '2026-01-29' }, P)
    expect(c.tratamento!.doses[2].previstaEm).toBe('2026-02-05')
    c = aplicarAcao(c, { tipo: 'aplicar_dose', numero: 3, data: '2026-02-05' }, P)
    expect(derivarStatus(c)).toBe('em_seguimento')

    const vdrl = pendenciasDoCaso(c, P, '2026-02-06').find((p) => p.tipo === 'vdrl')
    expect(vdrl?.prazo).toBe('2026-05-06')

    c = aplicarAcao(c, { tipo: 'encerrar', desfecho: { tipo: 'tratamento_concluido', data: '2026-06-01' } }, P)
    expect(derivarStatus(c)).toBe('encerrado')
    expect(pendenciasDoCaso(c, P, '2026-06-02')).toEqual([])
  })

  it('confirmatório descartado encerra o caso', () => {
    let c = casoSifilis(false)
    c = aplicarAcao(c, { tipo: 'registrar_coleta', data: '2026-01-11' }, P)
    c = aplicarAcao(c, { tipo: 'registrar_resultado', data: '2026-01-15', resultado: 'descartado' }, P)
    expect(c.desfecho?.tipo).toBe('descartado')
  })

  it('impede resultado antes da coleta e doses fora de ordem', () => {
    const c = casoSifilis(false)
    expect(() =>
      aplicarAcao(c, { tipo: 'registrar_resultado', data: '2026-01-15', resultado: 'confirmado' }, P),
    ).toThrow(/coleta/)
    const t = aplicarAcao(c, { tipo: 'iniciar_tratamento', data: '2026-01-10' }, P)
    expect(() => aplicarAcao(t, { tipo: 'aplicar_dose', numero: 3, data: '2026-01-17' }, P)).toThrow(/ordem/)
  })

  it('exige reinício do esquema se intervalo entre doses > 14 dias', () => {
    const c = aplicarAcao(casoSifilis(false), { tipo: 'iniciar_tratamento', data: '2026-01-10' }, P)
    expect(() => aplicarAcao(c, { tipo: 'aplicar_dose', numero: 2, data: '2026-01-30' }, P)).toThrow(/reiniciado/)
  })
})

describe('gestante com sífilis', () => {
  it('com 1ª dose no ato, fica em tratamento e com doses programadas', () => {
    const c = casoSifilis(true, true)
    expect(derivarStatus(c)).toBe('em_tratamento')
    expect(c.tratamento!.iniciadoEm).toBe('2026-01-10')
    const tipos = pendenciasDoCaso(c, P, '2026-01-10').map((p) => p.tipo)
    expect(tipos).toEqual(expect.arrayContaining(['coleta', 'dose', 'parceria']))
  })

  it('sem dose no ato, pendência de tratamento vence no mesmo dia', () => {
    const c = casoSifilis(true, false)
    expect(derivarStatus(c)).toBe('aguardando_tratamento')
    const p = pendenciasDoCaso(c, P, '2026-01-15').find((x) => x.tipo === 'inicio_tratamento')!
    expect(p.prazo).toBe('2026-01-10')
    expect(p.vencida).toBe(true)
  })

  it('gera busca ativa só após a tolerância', () => {
    const c = casoSifilis(true, true)
    const dose2 = (hoje: string) =>
      pendenciasParaBuscaAtiva(pendenciasDoCaso(c, P, hoje), P).filter((p) => p.tipo === 'dose')
    expect(dose2('2026-01-19')).toHaveLength(0)
    expect(dose2('2026-01-21')).toHaveLength(1)
  })
})

describe('HIV', () => {
  it('reagente por dois TR já nasce confirmado e aguarda vinculação', () => {
    const interpretacao = interpretarAgravo(
      'hiv',
      [
        { tipo: 'hiv_tr1', resultado: 'reagente', ordem: 1 },
        { tipo: 'hiv_tr2', resultado: 'reagente', ordem: 2 },
      ],
      { gestante: false, exposicaoRecente: false },
    )
    const c = criarCaso({ ...base, gestante: false, interpretacao }, P)
    expect(c.confirmatorio.dispensado).toBe(true)
    expect(derivarStatus(c)).toBe('aguardando_tratamento')
    expect(pendenciasDoCaso(c, P, '2026-01-10').map((p) => p.tipo)).toEqual(['inicio_tratamento'])
  })
})

describe('resposta sorológica', () => {
  it('queda de 2 diluições é adequada', () => {
    let c = casoSifilis(false)
    c = aplicarAcao(c, { tipo: 'registrar_coleta', data: '2026-01-10' }, P)
    c = aplicarAcao(c, { tipo: 'registrar_resultado', data: '2026-01-12', resultado: 'confirmado', titulo: '1:32' }, P)
    c = aplicarAcao(c, { tipo: 'iniciar_tratamento', data: '2026-01-12' }, P)
    expect(avaliarRespostaSorologica(c)).toBe('aguardando')
    c = aplicarAcao(
      c,
      { tipo: 'registrar_seguimento', id: 's', data: '2026-04-12', exame: 'VDRL', resultado: '1:8' },
      P,
    )
    expect(avaliarRespostaSorologica(c)).toBe('adequada')
  })
})

describe('etapasDoCaso', () => {
  it('sífilis tem seguimento sorológico; os demais agravos não', () => {
    expect(etapasDoCaso('sifilis', 'aguardando_coleta').etapas).toEqual([
      'Teste rápido',
      'Confirmação',
      'Tratamento',
      'Seguimento sorológico',
      'Desfecho',
    ])
    expect(etapasDoCaso('hiv', 'aguardando_coleta').etapas).toHaveLength(4)
  })

  it('posiciona a etapa atual pelo status', () => {
    expect(etapasDoCaso('sifilis', 'aguardando_resultado').atual).toBe(1)
    expect(etapasDoCaso('sifilis', 'aguardando_tratamento').atual).toBe(2)
    expect(etapasDoCaso('sifilis', 'em_tratamento').atual).toBe(2)
    expect(etapasDoCaso('sifilis', 'em_seguimento').atual).toBe(3)
  })

  it('caso encerrado tem todas as etapas concluídas', () => {
    expect(etapasDoCaso('hepatite_c', 'encerrado').atual).toBe(4)
    expect(etapasDoCaso('sifilis', 'encerrado').atual).toBe(5)
  })
})

describe('desfazer registros do caso', () => {
  const desfazer = (c: ReturnType<typeof casoSifilis>, registro: Parameters<typeof motivoParaNaoDesfazer>[1]) =>
    aplicarAcao(c, { tipo: 'desfazer', registro }, P)

  it('desfaz do fim para o começo: resultado antes da coleta', () => {
    let c = casoSifilis(false)
    c = aplicarAcao(c, { tipo: 'registrar_coleta', data: '2026-01-12' }, P)
    c = aplicarAcao(c, { tipo: 'registrar_resultado', data: '2026-01-20', resultado: 'confirmado', titulo: '1:32' }, P)
    expect(motivoParaNaoDesfazer(c, { tipo: 'coleta' })).toMatch(/resultado/)
    c = desfazer(c, { tipo: 'resultado' })
    expect(derivarStatus(c)).toBe('aguardando_resultado')
    expect(c.seguimento).toHaveLength(0)
    c = desfazer(c, { tipo: 'coleta' })
    expect(derivarStatus(c)).toBe('aguardando_coleta')
  })

  it('desfazer resultado descartado reabre o caso encerrado automaticamente', () => {
    let c = casoSifilis(false)
    c = aplicarAcao(c, { tipo: 'registrar_coleta', data: '2026-01-11' }, P)
    c = aplicarAcao(c, { tipo: 'registrar_resultado', data: '2026-01-15', resultado: 'descartado' }, P)
    expect(motivoParaNaoDesfazer(c, { tipo: 'desfecho' })).toMatch(/descartado/)
    c = desfazer(c, { tipo: 'resultado' })
    expect(c.desfecho).toBeUndefined()
    expect(derivarStatus(c)).toBe('aguardando_resultado')
  })

  it('1ª dose fora da gestação desfaz o tratamento inteiro; doses seguem a ordem inversa', () => {
    let c = casoSifilis(false)
    c = aplicarAcao(c, { tipo: 'registrar_coleta', data: '2026-01-12' }, P)
    c = aplicarAcao(c, { tipo: 'registrar_resultado', data: '2026-01-20', resultado: 'confirmado', titulo: '1:8' }, P)
    c = aplicarAcao(c, { tipo: 'iniciar_tratamento', data: '2026-01-21' }, P)
    c = aplicarAcao(c, { tipo: 'aplicar_dose', numero: 2, data: '2026-01-29' }, P)
    expect(motivoParaNaoDesfazer(c, { tipo: 'dose', numero: 1 })).toMatch(/seguinte/)
    expect(motivoParaNaoDesfazer(c, { tipo: 'resultado' })).toMatch(/tratamento/)
    c = desfazer(c, { tipo: 'dose', numero: 2 })
    expect(c.tratamento!.doses[1]).toMatchObject({ aplicadaEm: undefined, previstaEm: '2026-01-28' })
    expect(c.tratamento!.doses[2].previstaEm).toBe('2026-02-04')
    c = desfazer(c, { tipo: 'dose', numero: 1 })
    expect(c.tratamento).toBeUndefined()
    expect(derivarStatus(c)).toBe('aguardando_tratamento')
  })

  it('gestante com sífilis: desfazer a 1ª dose mantém o esquema programado', () => {
    let c = casoSifilis(true, true)
    c = desfazer(c, { tipo: 'dose', numero: 1 })
    expect(c.tratamento!.iniciadoEm).toBeUndefined()
    expect(c.tratamento!.doses).toHaveLength(3)
    expect(derivarStatus(c)).toBe('aguardando_tratamento')
  })

  it('caso encerrado precisa ser reaberto antes de corrigir', () => {
    let c = casoSifilis(false)
    c = aplicarAcao(c, { tipo: 'registrar_coleta', data: '2026-01-12' }, P)
    c = aplicarAcao(c, { tipo: 'encerrar', desfecho: { tipo: 'obito', data: '2026-01-13' } }, P)
    expect(() => desfazer(c, { tipo: 'coleta' })).toThrow(/Reabra/)
    c = desfazer(c, { tipo: 'desfecho' })
    expect(derivarStatus(c)).toBe('aguardando_resultado')
  })

  it('HIV com dois TR: o diagnóstico não é desfazível', () => {
    const interpretacao = interpretarAgravo(
      'hiv',
      [
        { tipo: 'hiv_tr1', resultado: 'reagente', ordem: 1 },
        { tipo: 'hiv_tr2', resultado: 'reagente', ordem: 2 },
      ],
      { gestante: false, exposicaoRecente: false },
    )
    const c = criarCaso({ ...base, gestante: false, interpretacao }, P)
    expect(motivoParaNaoDesfazer(c, { tipo: 'resultado' })).toMatch(/dois testes/)
  })

  it('associa cada ação ao registro que ela criou', () => {
    const c = casoSifilis(false)
    expect(registroDaAcao(c, { tipo: 'iniciar_tratamento', data: '2026-01-21' })).toEqual({ tipo: 'dose', numero: 1 })
    expect(registroDaAcao(c, { tipo: 'anotar', id: 'a', data: '2026-01-21', autorId: 'x', texto: 'oi' })).toBeNull()
  })
})

describe('curvaSorologica', () => {
  it('converte títulos em diluições, ignora o que não é título e ordena por data', () => {
    const curva = curvaSorologica({
      seguimento: [
        { id: 'b', data: '2026-03-01', exame: 'VDRL', resultado: '1:8' },
        { id: 'a', data: '2026-01-01', exame: 'VDRL', resultado: '1:32' },
        { id: 'c', data: '2026-05-01', exame: 'VDRL', resultado: 'Não reagente' },
        { id: 'd', data: '2026-04-01', exame: 'VDRL', resultado: 'pendente' },
        { id: 'e', data: '2026-02-01', exame: 'VDRL', resultado: '1:1' },
      ],
    })
    expect(curva.map((p) => [p.data, p.diluicoes])).toEqual([
      ['2026-01-01', 6],
      ['2026-02-01', 1],
      ['2026-03-01', 4],
      ['2026-05-01', 0],
    ])
  })
})

describe('ordem de urgência das pendências', () => {
  const item = (tipo: Parameters<typeof compararUrgencia>[0]['tipo'], prazo: string, extra: Partial<Parameters<typeof compararUrgencia>[0]> = {}) => ({
    tipo,
    prazo,
    vencida: true,
    ...extra,
  })

  it('gestante sem penicilina vem antes de uma coleta vencida há meses', () => {
    const lista = [
      item('coleta', '2026-06-30', { gestante: false }),
      item('notificacao', '2026-08-14'),
      item('inicio_tratamento', '2026-11-04', { gestante: true }),
    ].sort(compararUrgencia)
    expect(lista.map((p) => p.tipo)).toEqual(['inicio_tratamento', 'coleta', 'notificacao'])
  })

  it('no mesmo tipo, gestante primeiro e depois o prazo mais antigo', () => {
    const lista = [item('dose', '2026-11-01'), item('dose', '2026-11-05', { gestante: true }), item('dose', '2026-10-01')].sort(compararUrgencia)
    expect(lista.map((p) => p.prazo)).toEqual(['2026-11-05', '2026-10-01', '2026-11-01'])
  })

  it('vencida antes de no prazo, mesmo de tipo menos urgente', () => {
    const lista = [item('dose', '2026-11-12', { vencida: false }), item('notificacao', '2026-11-07')].sort(compararUrgencia)
    expect(lista.map((p) => p.tipo)).toEqual(['notificacao', 'dose'])
  })
})
