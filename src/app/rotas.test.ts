import { describe, expect, it } from 'vitest'
import { destinoAposEntrar } from './rotas'

const equipe = { perfil: 'equipe' as const }
const gestao = { perfil: 'gestao' as const }
const agente = { perfil: 'equipe' as const, microareaId: 'ma-1' }
const admin = { perfil: 'admin' as const }

describe('destinoAposEntrar', () => {
  it('sem página pedida, vai para o painel', () => {
    expect(destinoAposEntrar(undefined, equipe)).toBe('/')
    expect(destinoAposEntrar('/entrar', equipe)).toBe('/')
  })

  it('volta à página pedida quando a conta pode abri-la', () => {
    expect(destinoAposEntrar('/testagem/nova', equipe)).toBe('/testagem/nova')
    expect(destinoAposEntrar('/seguimento/caso-1?aba=historico', gestao)).toBe('/seguimento/caso-1?aba=historico')
    expect(destinoAposEntrar('/ajuda', admin)).toBe('/ajuda')
  })

  it('vai para o painel quando a página pedida é de outro perfil', () => {
    // Sessão da equipe caiu na nova testagem; quem entrou foi a gestão, que não registra testagem.
    expect(destinoAposEntrar('/testagem/nova', gestao)).toBe('/')
    expect(destinoAposEntrar('/pessoas/nova', gestao)).toBe('/')
    expect(destinoAposEntrar('/pessoas/p-1/editar', gestao)).toBe('/')
    expect(destinoAposEntrar('/seguimento', agente)).toBe('/')
    expect(destinoAposEntrar('/estoque', admin)).toBe('/')
  })

  it('não segue endereço externo', () => {
    expect(destinoAposEntrar('https://exemplo.com', equipe)).toBe('/')
    expect(destinoAposEntrar('//exemplo.com', equipe)).toBe('/')
  })
})
