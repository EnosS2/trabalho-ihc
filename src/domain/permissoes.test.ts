import { describe, expect, it } from 'vitest'
import { NIVEL_ACESSO, PERMISSOES, ehAgenteComunitario, pode } from './permissoes'

describe('perfis fundidos', () => {
  it('equipe de saúde (ACS + executor) testa, conduz o caso e registra busca ativa, sem gerenciar', () => {
    const equipe = { perfil: 'equipe' as const }
    expect(pode(equipe, 'testagem.registrar')).toBe(true)
    expect(pode(equipe, 'caso.editar')).toBe(true)
    expect(pode(equipe, 'busca.registrar')).toBe(true)
    expect(pode(equipe, 'estoque.ver')).toBe(true)
    expect(pode(equipe, 'estoque.gerir')).toBe(false)
    expect(pode(equipe, 'notificacao.enviar')).toBe(false)
    expect(pode(equipe, 'indicadores.ubs')).toBe(false)
  })

  it('gestão (RT + Gestão APS) gere a UBS e vê a rede, sem fazer o atendimento da equipe', () => {
    const gestao = { perfil: 'gestao' as const }
    for (const p of ['testagem.registrar', 'pessoa.editar', 'caso.editar', 'busca.registrar'] as const) expect(pode(gestao, p)).toBe(false)
    for (const p of ['testagem.ver', 'pessoa.ver', 'caso.ver', 'busca.ver'] as const) expect(pode(gestao, p)).toBe(true)
    expect(PERMISSOES.gestao).not.toContain('testagem.registrar')
    expect(pode(gestao, 'estoque.gerir')).toBe(true)
    expect(pode(gestao, 'notificacao.enviar')).toBe(true)
    expect(pode(gestao, 'indicadores.rede')).toBe(true)
    expect(pode(gestao, 'config.gerir')).toBe(false)
  })

  it('agente comunitário (equipe lotada numa microárea) não vê dado clínico', () => {
    const acs = { perfil: 'equipe' as const, microareaId: 'ubs-gloria-ma01' }
    expect(ehAgenteComunitario(acs)).toBe(true)
    expect(pode(acs, 'busca.ver')).toBe(true)
    expect(pode(acs, 'busca.registrar')).toBe(true)
    for (const p of ['caso.ver', 'testagem.ver', 'testagem.registrar', 'pessoa.ver', 'notificacao.ver'] as const) expect(pode(acs, p)).toBe(false)
    expect(ehAgenteComunitario({ perfil: 'gestao', microareaId: 'ubs-gloria-ma01' })).toBe(false)
    expect(ehAgenteComunitario({ perfil: 'equipe' })).toBe(false)
  })

  it('níveis em ordem: equipe < gestão < admin', () => {
    expect(NIVEL_ACESSO.equipe.nivel).toBeLessThan(NIVEL_ACESSO.gestao.nivel)
    expect(NIVEL_ACESSO.gestao.nivel).toBeLessThan(NIVEL_ACESSO.admin.nivel)
  })
})
