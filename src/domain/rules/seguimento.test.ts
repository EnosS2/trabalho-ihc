import { describe, expect, it } from 'vitest'
import { PARAMETROS_PADRAO as P } from '../parametros'
import { interpretarAgravo } from './fluxograma'
import {
  aplicarAcao,
  compararUrgencia,
  compararBuscaAtiva,
  avaliarRespostaSorologica,
  curvaSorologica,
  criarCaso,
  derivarStatus,
  esquemaInterrompido,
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

  it('não aceita a dose seguinte antes de 7 dias da anterior (nem no mesmo dia)', () => {
    const c = aplicarAcao(casoSifilis(false), { tipo: 'iniciar_tratamento', data: '2026-01-10' }, P)
    expect(() => aplicarAcao(c, { tipo: 'aplicar_dose', numero: 2, data: '2026-01-10' }, P)).toThrow(/a partir de 17\/01\/2026/)
    expect(() => aplicarAcao(c, { tipo: 'aplicar_dose', numero: 2, data: '2026-01-16' }, P)).toThrow(/7 dias depois da 1ª/)
    expect(() => aplicarAcao(c, { tipo: 'aplicar_dose', numero: 2, data: '2026-01-05' }, P)).toThrow(/7 dias/)
    expect(aplicarAcao(c, { tipo: 'aplicar_dose', numero: 2, data: '2026-01-17' }, P).tratamento!.doses[1].aplicadaEm).toBe('2026-01-17')
  })

  it('exige reinício do esquema se intervalo entre doses > 14 dias', () => {
    const c = aplicarAcao(casoSifilis(false), { tipo: 'iniciar_tratamento', data: '2026-01-10' }, P)
    expect(() => aplicarAcao(c, { tipo: 'aplicar_dose', numero: 2, data: '2026-01-30' }, P)).toThrow(/Reiniciar esquema/)
  })

  it('com mais de 14 dias, a pendência vira "Reiniciar o esquema" no lugar da dose', () => {
    const c = aplicarAcao(casoSifilis(false), { tipo: 'iniciar_tratamento', data: '2026-01-10' }, P)
    expect(esquemaInterrompido(c, '2026-01-24')).toBeNull()
    expect(esquemaInterrompido(c, '2026-01-26')).toEqual({ ultimaDose: 1, dias: 16 })
    const pend = pendenciasDoCaso(c, P, '2026-01-26')
    expect(pend.some((p) => p.tipo === 'dose')).toBe(false)
    expect(pend.find((p) => p.tipo === 'reinicio')?.descricao).toMatch(/16 dias desde a 1ª dose/)
    // mesma chave da dose: a busca ativa já aberta para a dose continua
    expect(pend.find((p) => p.tipo === 'reinicio')?.chave).toBe('dose-2')
  })

  it('reiniciar o esquema guarda as doses antigas e programa 3 novas a partir da nova 1ª dose', () => {
    const c = aplicarAcao(casoSifilis(false), { tipo: 'iniciar_tratamento', data: '2026-01-10' }, P)
    expect(() => aplicarAcao(c, { tipo: 'reiniciar_esquema', data: '2026-01-20' }, P)).toThrow(/dentro de 14 dias/)
    const r = aplicarAcao(c, { tipo: 'reiniciar_esquema', data: '2026-01-26' }, P)
    expect(r.tratamento!.interrompidos).toHaveLength(1)
    expect(r.tratamento!.interrompidos![0].doses[0].aplicadaEm).toBe('2026-01-10')
    expect(r.tratamento!.doses.map((d) => [d.previstaEm, d.aplicadaEm])).toEqual([
      ['2026-01-26', '2026-01-26'],
      ['2026-02-02', undefined],
      ['2026-02-09', undefined],
    ])
    expect(pendenciasDoCaso(r, P, '2026-01-27').find((p) => p.tipo === 'dose')?.descricao).toMatch(/2ª dose/)
    expect(registroDaAcao(c, { tipo: 'reiniciar_esquema', data: '2026-01-26' })).toEqual({ tipo: 'reinicio' })
  })

  it('desfazer o reinício devolve o esquema anterior; a 1ª dose nova não se desfaz sozinha', () => {
    const c = aplicarAcao(casoSifilis(false), { tipo: 'iniciar_tratamento', data: '2026-01-10' }, P)
    let r = aplicarAcao(c, { tipo: 'reiniciar_esquema', data: '2026-01-26' }, P)
    expect(motivoParaNaoDesfazer(r, { tipo: 'dose', numero: 1 })).toMatch(/reinício/)
    r = aplicarAcao(r, { tipo: 'aplicar_dose', numero: 2, data: '2026-02-02' }, P)
    expect(motivoParaNaoDesfazer(r, { tipo: 'reinicio' })).toMatch(/doses do novo esquema/)
    r = aplicarAcao(r, { tipo: 'desfazer', registro: { tipo: 'dose', numero: 2 } }, P)
    const volta = aplicarAcao(r, { tipo: 'desfazer', registro: { tipo: 'reinicio' } }, P)
    expect(volta.tratamento!.doses).toEqual(c.tratamento!.doses)
    expect(volta.tratamento!.interrompidos).toBeUndefined()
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

describe('ordem da busca ativa', () => {
  it('gestante primeiro, depois quem está há mais tempo sem voltar', () => {
    const lista = [
      { id: 'a', prioridade: false, diasEmAberto: 30 },
      { id: 'b', prioridade: true, diasEmAberto: 5 },
      { id: 'c', prioridade: false, diasEmAberto: 40 },
      { id: 'd', prioridade: true, diasEmAberto: 9 },
    ].sort(compararBuscaAtiva)
    expect(lista.map((x) => x.id)).toEqual(['d', 'b', 'c', 'a'])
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

  it('parceria de gestante sobe ao nível do diagnóstico e passa à frente da coleta de quem não é gestante', () => {
    const lista = [
      item('coleta', '2026-06-30', { gestante: false }),
      item('parceria', '2026-09-16', { gestante: true }),
      item('parceria', '2026-05-01', { gestante: false }),
    ].sort(compararUrgencia)
    expect(lista.map((p) => [p.tipo, p.gestante])).toEqual([['parceria', true], ['coleta', false], ['parceria', false]])
  })

  it('vencida antes de no prazo, mesmo de tipo menos urgente', () => {
    const lista = [item('dose', '2026-11-12', { vencida: false }), item('notificacao', '2026-11-07')].sort(compararUrgencia)
    expect(lista.map((p) => p.tipo)).toEqual(['notificacao', 'dose'])
  })
})
