// Gera as fases do Mundo 3 (Caverna de Pedra): a fase de teste da caverna, test-f6d.json
// (F6d: trecho claro e trecho escuro, Geodudes e lâmpadas), as fases 3-1 a 3-5 (F6e) e o
// castelo com o chefe, castle-3.json (F6f).
// Uso, na raiz do projeto: node scripts/gen-world3.mjs
// Atenção: regrava os arquivos gerados. Mudanças feitas no Tiled nessas fases se perdem.
import { level, writeLevels } from './levelBuilder.mjs';

const SCRIPT = 'gen-world3.mjs';

// Caverna: teto nas linhas 0 e 1; o chão tem o topo na linha 11 (FLOOR). O Geodude fica
// pendurado logo abaixo do teto (objeto na linha 3).
const FLOOR = 11;
const HANG = 3;

const levels = {};

// Fase de teste da F6d (96 x 14 tiles = 6 telas). As 2 primeiras telas são claras: a Pedra do
// Trovão no bloco ? e 2 Geodudes para aprender a queda. Da coluna 32 em diante é escuro, com
// lâmpadas no começo do escuro, no checkpoint e na fita.
levels['test-f6d'] = level(96, 14, SCRIPT)
  .wall(0, 95, 0, 1)
  .ground(0, 47, FLOOR)
  .spawn(3, FLOOR)
  // Blocos a 3 tiles do chão: o item parado em cima deles se pega pulando do chão.
  .q(7, 8, 'thunder-stone')
  .q(10, 8, 'oran-berry')
  .enemies('geodude', HANG + 1, 18, 25)
  .coins(17, 19, 9)
  .pokeball(14, 8)
  .pokeball(28, 9)
  // Escuro daqui até o fim.
  .obj('darkness', 32, 0, 64, 14)
  .obj('lamp', 33, 7)
  .enemies('geodude', HANG + 1, 40)
  .enemies('zubat', 8, 44)
  .pokeball(38, 9)
  // Buraco de 3 tiles.
  .ground(51, 63, FLOOR)
  .checkpoint(56, FLOOR)
  .obj('lamp', 56, 6)
  .enemies('geodude', HANG + 1, 61)
  .oneWay(52, 55, 8)
  .pokeball(53, 6)
  // Buraco de 3 tiles, com plataforma por cima.
  .ground(67, 95, FLOOR)
  .oneWay(64, 66, 8)
  .enemies('geodude', HANG + 1, 74, 80)
  .enemies('zubat', 7, 78)
  .enemies('rattata', FLOOR, 86)
  .pokeball(84, 9)
  .obj('lamp', 89, 6)
  .goal(91, FLOOR);

// ---- Mundo 3 (F6e) ----------------------------------------------------------------------
// Todas com teto nas linhas 0 e 1, 5 Moedas Pokébola, Fruta Oran, checkpoint com lâmpada perto
// do meio e a fita com lâmpada no fim. Blocos ? a 3 tiles do chão (o item parado em cima
// deles se pega pulando do chão). Nas fases com lago, a terra tem o topo na linha 9 (LAND) e
// as piscinas vão da 9 à 12, como no Mundo 2.
const LAND = 9;
const SEA = [LAND, 12];
/** Geodude sob o teto rebaixado dos túneis (teto até a linha 5). */
const TUNNEL_HANG = 8;

// 3-1 · Entrada da caverna (200 tiles = 12,5 telas). A primeira metade é clara e apresenta o
// Geodude em lugar seguro; a escuridão começa na coluna 100, com lâmpadas.
levels['3-1'] = level(200, 14, SCRIPT)
  .wall(0, 199, 0, 1)
  .ground(0, 59, FLOOR)
  .spawn(3, FLOOR)
  .q(8, 8, 'oran-berry')
  .enemies('geodude', HANG + 1, 16, 24)
  .coins(14, 18, 9)
  .pokeball(20, 9)
  .enemies('rattata', FLOOR, 30)
  .pokeball(40, 9)
  .q(44, 8)
  .enemies('rattata', FLOOR, 50)
  // Buraco de 3 tiles.
  .ground(63, 119, FLOOR)
  .enemies('geodude', HANG + 1, 80)
  .obj('darkness', 100, 0, 100, 14)
  .obj('lamp', 101, 7)
  .checkpoint(104, FLOOR)
  .obj('lamp', 104, 6)
  .pokeball(108, 9)
  .enemies('geodude', HANG + 1, 112)
  // Buraco de 3 tiles.
  .ground(123, 159, FLOOR)
  .oneWay(128, 131, 8)
  .pokeball(129, 6)
  .enemies('geodude', HANG + 1, 138, 146)
  .enemies('zubat', 8, 142)
  // Buraco de 3 tiles.
  .ground(163, 199, FLOOR)
  .enemies('geodude', HANG + 1, 170)
  .enemies('rattata', FLOOR, 178)
  .pokeball(175, 9)
  .obj('lamp', 189, 6)
  .goal(192, FLOOR);

// 3-2 · Túneis (208 tiles = 13 telas). Escura desde a coluna 24. Túneis de teto baixo com
// Geodudes em sequência, Zubats e a Pedra do Trovão no primeiro bloco ?.
levels['3-2'] = level(208, 14, SCRIPT)
  .wall(0, 207, 0, 1)
  .ground(0, 51, FLOOR)
  .spawn(3, FLOOR)
  .q(7, 8, 'thunder-stone')
  .q(11, 8, 'oran-berry')
  .pokeball(16, 9)
  .obj('darkness', 24, 0, 184, 14)
  .obj('lamp', 25, 7)
  .wall(28, 47, 2, 5)
  .enemies('geodude', TUNNEL_HANG, 32, 38, 44)
  .pokeball(41, 9)
  // Buraco de 3 tiles.
  .ground(55, 103, FLOOR)
  .enemies('zubat', 8, 60)
  .wall(64, 83, 2, 5)
  .enemies('geodude', TUNNEL_HANG, 68, 74, 80)
  .pokeball(90, 9)
  .checkpoint(100, FLOOR)
  .obj('lamp', 100, 6)
  // Buraco de 3 tiles.
  .ground(107, 155, FLOOR)
  .oneWay(112, 115, 8)
  .pokeball(113, 6)
  .enemies('geodude', HANG + 1, 120, 126)
  .enemies('zubat', 8, 132)
  .wall(136, 151, 2, 5)
  .enemies('geodude', TUNNEL_HANG, 140, 146)
  // Buraco de 3 tiles.
  .ground(159, 207, FLOOR)
  .enemies('rattata', FLOOR, 166)
  .pokeball(172, 9)
  .enemies('geodude', HANG + 1, 182)
  .obj('lamp', 197, 6)
  .goal(200, FLOOR);

// 3-3 · Galeria escura (208 tiles = 13 telas). Quase toda escura, com plataformas de mão única
// e buracos de 3 tiles. Saída secreta: a chave fica numa galeria no alto, fora do caminho
// (2 plataformas acima da coluna 74), e a fechadura fica antes da fita.
levels['3-3'] = level(208, 14, SCRIPT)
  .wall(0, 207, 0, 1)
  .ground(0, 15, FLOOR)
  .spawn(3, FLOOR)
  .q(6, 8, 'oran-berry')
  .obj('darkness', 12, 0, 196, 14)
  .obj('lamp', 13, 7)
  // Buraco de 3 tiles.
  .ground(19, 39, FLOOR)
  .oneWay(24, 28, 8)
  .pokeball(26, 6)
  .enemies('geodude', HANG + 1, 32)
  // Buraco de 3 tiles.
  .ground(43, 63, FLOOR)
  .enemies('zubat', 8, 50)
  .enemies('rattata', FLOOR, 58)
  // Buraco de 3 tiles.
  .ground(67, 99, FLOOR)
  .oneWay(74, 77, 8)
  .oneWay(78, 82, 5)
  .obj('key', 79, 4)
  .pokeball(81, 4)
  .checkpoint(94, FLOOR)
  .obj('lamp', 94, 6)
  // Buraco de 3 tiles.
  .ground(103, 131, FLOOR)
  .enemies('geodude', HANG + 1, 110, 118)
  .pokeball(114, 9)
  .enemies('zubat', 8, 124)
  // Buraco de 3 tiles.
  .ground(135, 159, FLOOR)
  .oneWay(140, 144, 8)
  .pokeball(142, 6)
  .enemies('geodude', HANG + 1, 150)
  // Buraco de 3 tiles.
  .ground(163, 207, FLOOR)
  .enemies('rattata', FLOOR, 172)
  .enemies('geodude', HANG + 1, 180)
  .pokeball(186, 9)
  .obj('keyhole', 194, FLOOR - 2, 1, 2)
  .obj('lamp', 197, 6)
  .goal(200, FLOOR);

// 3-4 · Lago subterrâneo (216 tiles = 13,5 telas). Escuro, com o Lapras na primeira piscina,
// Magikarps, uma ilha e Geodudes nos trechos de terra.
levels['3-4'] = level(216, 14, SCRIPT)
  .wall(0, 215, 0, 1)
  .ground(0, 15, LAND)
  .spawn(3, LAND)
  .q(7, 6, 'oran-berry')
  .obj('darkness', 16, 0, 200, 14)
  .obj('lamp', 17, 5)
  .pool(16, 47, ...SEA)
  .obj('lapras', 18, LAND - 1)
  .enemies('magikarp', 12, 26, 40)
  .pokeball(32, 12)
  .ground(48, 71, LAND)
  .enemies('geodude', HANG + 1, 54, 62)
  .pokeball(58, 7)
  .pool(72, 103, ...SEA)
  .ground(86, 88, 8)
  .enemies('magikarp', 12, 80, 96)
  .pokeball(87, 6)
  .ground(104, 123, LAND)
  .checkpoint(108, LAND)
  .obj('lamp', 108, 5)
  .enemies('rattata', LAND, 118)
  .pool(124, 163, ...SEA)
  .enemies('magikarp', 12, 132, 146, 156)
  .pokeball(140, 12)
  .ground(164, 215, LAND)
  .enemies('geodude', HANG + 1, 172, 180)
  .pokeball(176, 7)
  .obj('lamp', 205, 4)
  .goal(208, LAND);

// 3-5 · Tudo junto (240 tiles = 15 telas). Escura desde a coluna 20: Geodudes, buracos,
// plataformas, Zubats, uma piscina com correnteza, o Lapras e o Doce Raro.
levels['3-5'] = level(240, 14, SCRIPT)
  .wall(0, 239, 0, 1)
  .ground(0, 43, LAND)
  .spawn(3, LAND)
  .q(7, 6, 'oran-berry')
  .q(11, 6, 'thunder-stone')
  .obj('darkness', 20, 0, 220, 14)
  .obj('lamp', 21, 5)
  .enemies('geodude', HANG + 1, 28, 36)
  .pokeball(32, 7)
  // Buraco de 3 tiles.
  .ground(47, 63, LAND)
  .oneWay(52, 55, 6)
  .pokeball(53, 4)
  .enemies('zubat', 6, 58)
  .pool(64, 91, ...SEA, 'right')
  .enemies('magikarp', 12, 72, 84)
  .pokeball(78, 12)
  .ground(92, 123, LAND)
  .q(98, 6, 'rare-candy')
  .enemies('geodude', HANG + 1, 104)
  .enemies('rattata', LAND, 110)
  .checkpoint(116, LAND)
  .obj('lamp', 116, 5)
  // Buraco de 3 tiles.
  .ground(127, 147, LAND)
  .enemies('shellder', LAND, 134)
  .enemies('geodude', HANG + 1, 142)
  .pool(148, 179, ...SEA)
  .obj('lapras', 150, LAND - 1)
  .enemies('magikarp', 12, 160, 172)
  .pokeball(165, 12)
  .ground(180, 239, LAND)
  .enemies('geodude', HANG + 1, 188, 196)
  .enemies('zubat', 6, 204)
  .pokeball(200, 7)
  .enemies('rattata', LAND, 214)
  .obj('lamp', 229, 4)
  .goal(232, LAND);

// Castelo do Mundo 3 (F6f · 80 tiles = 5 telas): corredor escuro de 4 telas com Geodudes,
// lâmpadas, 2 blocos ? com Fruta Oran e o checkpoint antes da arena. A arena (colunas 64 a 79)
// é clara: o retângulo do chefe é a área dele, da linha 2 (teto, de onde caem as pedras) até o
// chão. Sem fita e sem Moedas Pokébola: a fase acaba ao vencer o chefe.
levels['castle-3'] = level(80, 14, SCRIPT)
  .wall(0, 79, 0, 1)
  .ground(0, 79, FLOOR)
  .spawn(3, FLOOR)
  .q(8, 8, 'oran-berry')
  .obj('darkness', 12, 0, 50, 14)
  .obj('lamp', 13, 7)
  .enemies('geodude', HANG + 1, 18, 26)
  .enemies('rattata', FLOOR, 22)
  .wall(30, 31, FLOOR - 2, FLOOR - 1)
  .obj('lamp', 36, 6)
  .enemies('geodude', HANG + 1, 40, 44, 48)
  .q(52, 8, 'oran-berry')
  .enemies('zubat', 7, 55)
  .obj('lamp', 60, 6)
  .checkpoint(60, FLOOR)
  // Arena.
  .wall(79, 79, 2, FLOOR - 1)
  .obj('boss-arena', 64, 0, 16, 14)
  .obj('onix', 65, 2, 14, FLOOR - 2);

writeLevels(levels);
