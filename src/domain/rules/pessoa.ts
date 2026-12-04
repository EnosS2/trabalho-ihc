import type { Pessoa } from '../types'

type ComEndereco = Pick<Pessoa, 'endereco' | 'situacaoDeRua' | 'pontoReferencia'>

/**
 * Nome pelo qual a pessoa é chamada em toda a interface: o nome social, quando houver
 * (direito garantido no SUS pela Portaria nº 1.820/2009), senão o nome civil.
 * O nome civil só aparece onde é exigido: cadastro, ficha de notificação e documentos.
 */
export function nomeDeExibicao(p: Pick<Pessoa, 'nome' | 'nomeSocial'>): string {
  return p.nomeSocial?.trim() || p.nome
}

/** Texto usado nas buscas: encontra a pessoa tanto pelo nome civil quanto pelo social. */
export function nomesPesquisaveis(p: Pick<Pessoa, 'nome' | 'nomeSocial'>): string {
  return `${p.nome} ${p.nomeSocial ?? ''}`.trim()
}

/**
 * Endereço como texto. Para quem está em situação de rua, o endereço é dispensado
 * (Portaria GM/MS nº 940/2011) e o lugar onde a pessoa costuma ficar ocupa o lugar dele.
 */
export function enderecoDeExibicao(p: ComEndereco): string {
  if (p.situacaoDeRua) {
    const ponto = p.pontoReferencia?.trim()
    return ponto ? `Em situação de rua. Costuma ficar em: ${ponto}` : 'Em situação de rua, sem ponto de referência'
  }
  const e = p.endereco
  return `${e.logradouro}, ${e.numero}${e.complemento ? ` (${e.complemento})` : ''}, ${e.bairro}`
}

/** Texto para procurar no mapa; sem endereço nem ponto de referência, não há o que procurar. */
export function enderecoParaMapa(p: ComEndereco): string | undefined {
  if (p.situacaoDeRua) {
    const ponto = p.pontoReferencia?.trim()
    return ponto ? `${ponto}, Porto Alegre` : undefined
  }
  return `${p.endereco.logradouro}, ${p.endereco.numero}, ${p.endereco.bairro}, Porto Alegre`
}
