import { beforeEach, describe, expect, it } from 'vitest'
import { PERSONA } from '@/domain/personas'
import * as api from './api'
import { bloquearSessao, desbloquearSessao, entrarComCredenciais, listarAcessosDemo, listarCasos, obterCaso, obterSessao, sair } from './api'

describe('login fictício', () => {
  beforeEach(async () => {
    await sair()
  })

  it('cada acesso de demonstração entra com o próprio perfil', async () => {
    const acessos = await listarAcessosDemo()
    expect(new Set(acessos.map((a) => a.perfil))).toEqual(new Set(['equipe', 'gestao', 'admin']))
    for (const a of acessos) {
      const u = await entrarComCredenciais({ email: a.email, senha: a.senha })
      expect(u.perfil).toBe(a.perfil)
      expect((await obterSessao())?.usuario.id).toBe(a.id)
    }
  })

  it('aceita e-mail com maiúsculas e espaços', async () => {
    const u = await entrarComCredenciais({ email: '  Beatriz.Rocha@demo.poa ', senha: 'gestao123' })
    expect(u.perfil).toBe('gestao')
  })

  it('recusa senha errada ou e-mail desconhecido com a mesma mensagem', async () => {
    await expect(entrarComCredenciais({ email: 'ana.ribeiro@demo.poa', senha: 'errada' })).rejects.toThrow('E-mail ou senha incorretos')
    await expect(entrarComCredenciais({ email: 'ninguem@demo.poa', senha: 'equipe123' })).rejects.toThrow('E-mail ou senha incorretos')
    expect(await obterSessao()).toBeNull()
  })

  it('não há como abrir sessão sem senha (troca de perfil livre removida)', () => {
    expect('entrar' in api).toBe(false)
  })

  it('cada perfil de demonstração tem persona com o nome da conta e um motivo de uso', async () => {
    for (const a of await listarAcessosDemo()) {
      expect(PERSONA[a.perfil].nome).toBe(a.nome)
      expect(PERSONA[a.perfil].motivo.length).toBeGreaterThan(20)
    }
  })
})

describe('bloqueio da tela', () => {
  beforeEach(async () => {
    await sair()
    await entrarComCredenciais({ email: 'ana.ribeiro@demo.poa', senha: 'equipe123' })
  })

  it('bloqueada, a API não responde; só a senha da mesma conta desbloqueia', async () => {
    await bloquearSessao('manual')
    const s = await obterSessao()
    expect(s?.bloqueada).toBe(true)
    expect(s?.usuario.id).toBe('usr-ana')
    await expect(listarCasos()).rejects.toThrow('Sessão bloqueada')
    // A senha de outra conta não serve: quem continua é quem entrou.
    await expect(desbloquearSessao('gestao123')).rejects.toThrow('Senha incorreta')
    expect((await obterSessao())?.bloqueada).toBe(true)
    await desbloquearSessao('equipe123')
    expect((await obterSessao())?.bloqueada).toBe(false)
    expect((await listarCasos()).length).toBeGreaterThan(0)
  })

  it('abrir o caso registra o acesso, sem repetir em seguida', async () => {
    const [primeiro] = await listarCasos()
    const a = await obterCaso(primeiro.caso.id)
    const b = await obterCaso(primeiro.caso.id)
    const aberturas = (x: typeof a) => x.acessos.filter((e) => e.descricao.startsWith('Abriu a evolução clínica')).length
    expect(aberturas(a)).toBeGreaterThanOrEqual(1)
    expect(aberturas(b)).toBe(aberturas(a))
    expect(a.acessos[0].usuarioNome).toBe('Ana Paula Ribeiro')
  })
})

describe('busca ativa e sigilo', () => {
  it('agente comunitário vê a prioridade, sem agravo nem gestação; a gestante vem primeiro', async () => {
    await sair()
    await entrarComCredenciais({ email: 'joana.martins@demo.poa', senha: 'acs123' })
    const lista = await api.listarBuscaAtiva({ status: 'aberta' })
    expect(lista.length).toBeGreaterThan(0)
    for (const t of lista) {
      expect(t.agravo).toBeUndefined()
      expect(t.gestante).toBeUndefined()
    }
    const primeiraSemPrioridade = lista.findIndex((t) => !t.prioridade)
    if (primeiraSemPrioridade >= 0) expect(lista.slice(primeiraSemPrioridade).some((t) => t.prioridade)).toBe(false)

    await sair()
    await entrarComCredenciais({ email: 'ana.ribeiro@demo.poa', senha: 'equipe123' })
    const daEquipe = await api.listarBuscaAtiva({ status: 'aberta' })
    expect(daEquipe.every((t) => t.gestante === t.prioridade)).toBe(true)
    expect(daEquipe.some((t) => t.prioridade)).toBe(true)
  })
})
