// Calculadora de folhas de papel.
// Medidas da folha em centímetros. O peso da folha vem de UMA destas fontes:
//   - folhasPorTonelada (como o fornecedor informa para cada espessura), ou
//   - gramatura em g/m².
// Espessura (mm) é informativa (identifica o papel).

import { div } from './numeros.js'

/** Área de uma folha (retangular) ou de um disco (pelo diâmetro), em m². */
export function areaFolhaM2({ larguraCm, alturaCm, diametroCm }) {
  if (Number(diametroCm) > 0) return (Math.PI * (Number(diametroCm) / 2) ** 2) / 10000
  return (Number(larguraCm) * Number(alturaCm)) / 10000
}

/** Folhas/discos por tonelada: informado direto ou pacotes por tonelada × unidades por pacote. */
export function unidadesPorToneladaInformadas(p) {
  const pac = Number(p.pacotesPorTonelada)
  const upp = Number(p.unidadesPorPacote)
  if (pac > 0 && upp > 0) return pac * upp
  return Number(p.folhasPorTonelada) || 0
}

/**
 * Peso de uma folha em kg.
 *  - com folhas por tonelada: 1000 kg ÷ folhas por tonelada
 *  - com gramatura:           área (m²) × gramatura (g/m²) ÷ 1000
 */
export function pesoFolhaKg(papel) {
  const fpt = Number(papel.folhasPorTonelada)
  if (fpt > 0) return 1000 / fpt
  return (areaFolhaM2(papel) * Number(papel.gramatura)) / 1000
}

/** Folhas em 1 tonelada (1000 kg). */
export function folhasPorTonelada(papel) {
  return div(1000, pesoFolhaKg(papel))
}

/** Gramatura equivalente (g/m²) = peso da folha ÷ área. */
export function gramaturaEquivalente(papel) {
  return div(pesoFolhaKg(papel) * 1000, areaFolhaM2(papel))
}

/** Papel tem dados suficientes para calcular o peso da folha/disco? */
export function papelValido(p) {
  if (Number(p.folhasPorTonelada) > 0) return true
  return areaFolhaM2(p) > 0 && Number(p.gramatura) > 0
}

/** Quantas folhas existem em 1 kg. */
export function folhasPorKg(papel) {
  return div(1, pesoFolhaKg(papel))
}

/** Converte kg em folhas. `inteiras` = folhas completas (arredonda para baixo). */
export function kgParaFolhas(kg, papel) {
  const exato = kg / pesoFolhaKg(papel)
  return { exato, inteiras: Math.floor(exato + 1e-9) }
}

export function folhasParaKg(folhas, papel) {
  return folhas * pesoFolhaKg(papel)
}

/** Custo de 1 folha a partir do custo por kg. */
export function custoFolhaDeKg(custoKg, papel) {
  return custoKg * pesoFolhaKg(papel)
}

/** Custo de 1 kg a partir do custo por folha. */
export function custoKgDeFolha(custoFolha, papel) {
  return custoFolha / pesoFolhaKg(papel)
}

/**
 * Quantas peças cabem em uma folha (corte em grade, testa as duas orientações).
 * `refileCm` = margem perdida em cada borda da folha.
 */
export function pecasPorFolha({ folhaL, folhaA, pecaL, pecaA, refileCm = 0 }) {
  const L = folhaL - 2 * refileCm
  const A = folhaA - 2 * refileCm
  if (L <= 0 || A <= 0 || pecaL <= 0 || pecaA <= 0) return { quantidade: 0, orientacao: null, aproveitamentoPct: 0 }
  const normal = Math.floor(L / pecaL) * Math.floor(A / pecaA)
  const girada = Math.floor(L / pecaA) * Math.floor(A / pecaL)
  const quantidade = Math.max(normal, girada)
  const areaPecas = quantidade * pecaL * pecaA
  return {
    quantidade,
    orientacao: girada > normal ? 'girada' : 'normal',
    aproveitamentoPct: (areaPecas / (folhaL * folhaA)) * 100,
  }
}

/**
 * Folhas necessárias para N pacotes.
 * desperdicioPct é aplicado SOBRE o consumo líquido: total = líquido × (1 + d%).
 */
export function folhasParaPacotes({ pacotes, unidadesPorPacote, pecasPorUnidade = 1, pecasPorFolha, desperdicioPct = 0 }) {
  const liquidas = (pacotes * unidadesPorPacote * pecasPorUnidade) / pecasPorFolha
  const desperdicio = liquidas * (desperdicioPct / 100)
  const total = liquidas + desperdicio
  return { liquidas, desperdicio, total, comprar: Math.ceil(total - 1e-9) }
}
