/**
 * Tamanho e formato dos campos digitados. Os limites valem para o atributo `maxLength` (o campo
 * não aceita mais que isso) e para a validação ao salvar (texto colado, API).
 */
export const LIMITE = {
  nome: 100,
  email: 254,
  cargo: 60,
  logradouro: 100,
  numero: 10,
  complemento: 50,
  bairro: 60,
  pontoReferencia: 150,
  fabricante: 60,
  lote: 30,
  esquema: 120,
  protocolo: 30,
  /** Data e assunto do e-mail enviado à DVS, no lugar do protocolo. */
  assuntoEmail: 150,
  motivo: 300,
  observacao: 500,
  anotacao: 600,
  busca: 80,
} as const

/** Máximos dos campos numéricos. */
export const MAXIMO = {
  /** Quantidade de testes numa entrada ou baixa de lote. */
  quantidade: 10000,
  /** Prazos configuráveis, em dias. */
  prazoDias: 365,
  /** Estoque mínimo por tipo de teste. */
  estoqueMinimo: 9999,
} as const

const soDigitos = (v: string) => v.replace(/\D/g, '')

/** Nome de pessoa: letras (com acento), espaço, apóstrofo, hífen e ponto. Sem números ou símbolos. */
export function nomeDePessoaValido(v: string): boolean {
  return /^[\p{L}][\p{L}\p{M} .'’-]*$/u.test(v.trim())
}

/** Identificação de parceria: nome ou apelido, podendo ter número ("Parceiro 2"). Sem símbolos. */
export function identificacaoValida(v: string): boolean {
  return /^[\p{L}\d][\p{L}\p{M}\d .'’-]*$/u.test(v.trim())
}

/** Número do endereço: até 6 dígitos com letra opcional ("120", "45B") ou "s/n". */
export function numeroDeEnderecoValido(v: string): boolean {
  return /^(\d{1,6}\s?[a-z]?|s\/?n)$/i.test(v.trim())
}

export function emailValido(v: string): boolean {
  return v.length <= LIMITE.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
}

/** Lote do fabricante: letras, números, hífen, ponto e barra. */
export function loteValido(v: string): boolean {
  return /^[a-z0-9][a-z0-9./-]*$/i.test(v.trim())
}

/** Protocolo de envio (SINAN/e-SUS): letras, números e hífen. */
export function protocoloValido(v: string): boolean {
  return /^[a-z0-9][a-z0-9-]*$/i.test(v.trim())
}

/** Texto digitado vira inteiro entre `min` e `max`; null se não for um inteiro nesse intervalo. */
export function inteiroEntre(texto: string, min: number, max: number): number | null {
  const t = texto.trim()
  if (!/^-?\d+$/.test(t)) return null
  const n = Number(t)
  return n >= min && n <= max ? n : null
}

// ---------- Máscaras enquanto se digita: descartam o que não é dígito e param no tamanho certo ----------

export function mascararCpf(v: string): string {
  const d = soDigitos(v).slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

export function mascararCns(v: string): string {
  const d = soDigitos(v).slice(0, 15)
  return [d.slice(0, 3), d.slice(3, 7), d.slice(7, 11), d.slice(11)].filter(Boolean).join(' ')
}

/** Telefone com DDD: (51) 3333-4444 ou (51) 99999-8888. */
export function mascararTelefone(v: string): string {
  const d = soDigitos(v).slice(0, 11)
  if (d.length === 0) return ''
  if (d.length <= 2) return `(${d}`
  const resto = d.slice(2)
  const corte = d.length === 11 ? 5 : 4
  return resto.length <= corte ? `(${d.slice(0, 2)}) ${resto}` : `(${d.slice(0, 2)}) ${resto.slice(0, corte)}-${resto.slice(corte)}`
}
