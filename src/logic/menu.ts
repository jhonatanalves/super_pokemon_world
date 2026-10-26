/**
 * Menu de opções (F5c), sem Phaser: título, menu do mapa e pausa. As setas para cima e para
 * baixo mudam a opção (dando a volta nas pontas); quem confirma é a cena.
 */
export interface Menu<T extends string> {
  readonly options: readonly T[];
  readonly index: number;
}

export function createMenu<T extends string>(options: readonly T[]): Menu<T> {
  if (options.length === 0) throw new Error('menu sem opções');
  return { options, index: 0 };
}

/** Anda `delta` opções, dando a volta nas pontas. */
export function moveMenu<T extends string>(menu: Menu<T>, delta: number): Menu<T> {
  const n = menu.options.length;
  return { ...menu, index: (((menu.index + delta) % n) + n) % n };
}

export function selectedOption<T extends string>(menu: Menu<T>): T {
  return menu.options[menu.index];
}
