import { describe, expect, it } from 'vitest'
import { menuDe } from './navegacao'

const rotas = (usuario: Parameters<typeof menuDe>[0]) => menuDe(usuario).flatMap((g) => g.itens.map((i) => i.para))

describe('menuDe', () => {
  it('gestão vê só a parte de gestão, sem o atendimento da equipe', () => {
    expect(menuDe({ perfil: 'gestao' }).map((g) => g.titulo)).toEqual(['Gestão', 'Sistema'])
    expect(rotas({ perfil: 'gestao' })).toEqual(['/', '/notificacoes', '/estoque', '/indicadores', '/auditoria', '/ajuda'])
  })

  it('equipe vê atendimento e acompanhamento', () => {
    const r = rotas({ perfil: 'equipe' })
    expect(r).toEqual(expect.arrayContaining(['/testagem/nova', '/testagens', '/pessoas', '/seguimento', '/busca-ativa', '/estoque']))
    expect(r).not.toContain('/indicadores')
  })

  it('agente comunitário vê só painel, busca ativa e ajuda', () => {
    expect(rotas({ perfil: 'equipe', microareaId: 'ma-1' })).toEqual(['/', '/busca-ativa', '/ajuda'])
  })

  it('grupo sem item que a conta pode abrir não aparece', () => {
    expect(menuDe({ perfil: 'admin' }).map((g) => g.titulo)).toEqual(['Atendimento', 'Sistema'])
  })
})
