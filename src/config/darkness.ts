/**
 * Escuridão do Mundo 3 (F6d). Unidades: px. Pontos de partida, para afinar jogando.
 * Dentro de uma região `darkness` do Tiled, só aparece o que está perto de uma luz.
 */
export const DARKNESS = {
  /** Raio da luz em volta do centro do herói. */
  heroRadius: 40,
  /** Raio da luz do herói na forma elétrica (aprovado: o item elétrico ilumina mais). */
  electricRadius: 64,
  /** Raio da luz de cada faísca. */
  sparkRadius: 20,
  /** Raio da luz de uma lâmpada fixa (objeto `lamp` do Tiled). */
  lampRadius: 48,
  /** Largura da borda em degradê, dentro do raio: do claro ao escuro. */
  edge: 8,
  /** Tamanho da célula da máscara desenhada (px de lado). Múltiplo de 1, divisor de 16. */
  cell: 4,
  /** Quantos níveis de escuro a borda tem (além do claro e do escuro total). */
  steps: 3,
  /**
   * Inimigos que caem do teto (comportamento dropper) aparecem até esta distância além da borda da luz
   * (aprovado: a queda não pode ser uma surpresa injusta).
   */
  dropperReveal: 16,
} as const;

export type DarknessConfig = typeof DARKNESS;
