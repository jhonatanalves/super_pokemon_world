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
    'level-bonus': 'assets/levels/bonus.json',
  },
  /** Sala da roleta das 100 estrelas (F5c). */
  bonusLevel: 'level-bonus',
  testTiles: { key: 'tiles-test', url: 'assets/tiles/test-tiles.png' },
} as const;
