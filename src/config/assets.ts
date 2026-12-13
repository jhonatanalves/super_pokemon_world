/** Chaves e caminhos dos assets carregados pela BootScene (relativos a public/). */
export const ASSETS = {
  /**
   * Fases jogáveis, pela chave do cache do Phaser; os nós do worlds.json apontam para elas.
   * O Mundo 1 tem as 5 fases da F5d. Até o chefe (F5e), o castelo usa a fase de teste da F4.
   * As fases de teste da F2, F3 e F5a continuam só nos testes automáticos.
   */
  levels: {
    'level-1-1': 'assets/levels/1-1.json',
    'level-1-2': 'assets/levels/1-2.json',
    'level-1-3': 'assets/levels/1-3.json',
    'level-1-4': 'assets/levels/1-4.json',
    'level-1-5': 'assets/levels/1-5.json',
    'level-test-f4': 'assets/levels/test-f4.json',
    'level-bonus': 'assets/levels/bonus.json',
  },
  /** Sala da roleta das 100 estrelas (F5c). */
  bonusLevel: 'level-bonus',
  testTiles: { key: 'tiles-test', url: 'assets/tiles/test-tiles.png' },
} as const;
