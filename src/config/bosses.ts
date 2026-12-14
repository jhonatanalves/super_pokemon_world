/**
 * Números do chefe pesado (F5e). Unidades: px, segundos e px/s. Pontos de partida, para afinar
 * jogando. A queda usa a gravidade e a queda máxima do herói (physics.ts).
 */
export const BOSSES = {
  /** Acertos (pisões na cabeça) para vencer; cada acerto passa para a fase de ataque seguinte. */
  hits: 3,
  /** Depois de um acerto: pisca, parado, sem poder ser acertado nem machucar. */
  hurtTime: 1.5,
  /** Depois do último acerto, a fase acaba quando passar este tempo. */
  defeatTime: 2,
  heavy: {
    width: 32,
    height: 32,
    /** Fase 1 · passeio: anda devagar e, a cada `hopInterval`, pula e solta ondas ao cair. */
    walkSpeed: 24,
    hopInterval: 3,
    hopSpeed: 260,
    /** Fase 2 · rolada: anda mais rápido e, a cada `rollInterval`, rola até bater na parede. */
    walkSpeedFast: 40,
    rollInterval: 2.5,
    rollSpeed: 150,
    /** Tonto depois de bater na parede rolando: é a hora do pisão. */
    dizzyTime: 1,
    /** Fase 3 · pulos: pulos grandes mirando o herói; depois de `leapsBeforeRest`, descansa. */
    leapSpeed: 380,
    leapMaxSpeedX: 240,
    leapPause: 0.5,
    leapsBeforeRest: 3,
    restTime: 1.5,
  },
  /**
   * Serpente da piscina (F6c). Fica numa piscina no meio da arena e sobe por uma das bordas;
   * só o pisão na cabeça exposta conta.
   */
  serpent: {
    width: 24,
    height: 32,
    /** Quanto o corpo fica acima da superfície com a cabeça exposta. */
    headAbove: 24,
    /** Submerso, o topo fica esta distância abaixo da superfície. */
    underDepth: 8,
    riseSpeed: 96,
    diveSpeed: 96,
    /** Afundado do defeated: mais devagar. */
    sinkSpeed: 24,
    /** Submerso entre uma subida e a próxima. */
    underTime: 1.2,
    /** Fases 1 e 2: tempo com a cabeça exposta. Na fase 2, cospe o jato ao chegar em cima. */
    exposedTime: 2,
    /** Fase 3: cansado, exposto, depois do salto. */
    tiredTime: 1.5,
    /** Fase 3: salto de uma borda da piscina à outra. */
    leapSpeed: 360,
    gravity: 900,
    /** Distância das bordas da piscina em que ele sobe. */
    edgeGap: 2,
  },
  /** Onda de choque que corre pelo chão quando o chefe cai de um pulo. */
  wave: { width: 8, height: 8, speed: 90 },
} as const;

export type BossesConfig = typeof BOSSES;
