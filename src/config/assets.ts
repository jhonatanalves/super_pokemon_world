/** Chaves e caminhos dos assets carregados pela BootScene (relativos a public/). */
export const ASSETS = {
  /**
   * Fases jogáveis, pela chave do cache do Phaser; os nós do worlds.json apontam para elas.
   * O Mundo 1 tem as 5 fases da F5d e o castelo com o chefe (F5e). As fases de teste (F2 a
   * F5a) continuam só nos testes automáticos.
   */
  levels: {
    'level-1-1': 'assets/levels/1-1.json',
    'level-1-2': 'assets/levels/1-2.json',
    'level-1-3': 'assets/levels/1-3.json',
    'level-1-4': 'assets/levels/1-4.json',
    'level-1-5': 'assets/levels/1-5.json',
    'level-castle-1': 'assets/levels/castle-1.json',
    /** Mundo 2 (F6b), geradas por scripts/gen-world2.mjs. */
    'level-2-1': 'assets/levels/2-1.json',
    'level-2-2': 'assets/levels/2-2.json',
    'level-2-3': 'assets/levels/2-3.json',
    'level-2-4': 'assets/levels/2-4.json',
    'level-2-5': 'assets/levels/2-5.json',
    'level-castle-2': 'assets/levels/castle-2.json',
    /** Mundo 3 (F6e), geradas por scripts/gen-world3.mjs. */
    'level-3-1': 'assets/levels/3-1.json',
    'level-3-2': 'assets/levels/3-2.json',
    'level-3-3': 'assets/levels/3-3.json',
    'level-3-4': 'assets/levels/3-4.json',
    'level-3-5': 'assets/levels/3-5.json',
    'level-castle-3': 'assets/levels/castle-3.json',
    'level-bonus': 'assets/levels/bonus.json',
    /** Fase de teste da água (F6a), aberta pelo título até as fases do Mundo 2 (F6b). */
    'level-test-f6a': 'assets/levels/test-f6a.json',
    /** Fase de teste da caverna (F6d), gerada por scripts/gen-world3.mjs; aberta pelo menu TESTES. */
    'level-test-f6d': 'assets/levels/test-f6d.json',
  },
  /** Fase que a opção "CAVERNA (F6D)" do menu de testes abre. */
  caveTestLevel: 'level-test-f6d',
  /** Fase que a opção "TESTE F6A" do título abre (provisória, F6a). */
  testLevel: 'level-test-f6a',
  /** Sala da roleta das 100 estrelas (F5c). */
  bonusLevel: 'level-bonus',
  testTiles: { key: 'tiles-test', url: 'assets/tiles/test-tiles.png' },
} as const;
