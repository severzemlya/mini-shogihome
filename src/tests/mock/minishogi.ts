// 5五将棋のテスト用データ。
// ここに置く局面・手順はすべて src/tests/minishogi/fixtures.spec.ts で合法性を検証している。

/** 5五将棋の初期局面 */
export const STANDARD_SFEN = "rbsgk/4p/5/P4/KGSBR b - 1";

/**
 * 王手の無い普通の序盤の手順 (10手)
 * ▲４四金 △２二金 ▲３四銀 △１三歩 ▲１四角 △２三金 ▲５三歩 △５二飛 ▲４三金 △３二角
 */
export const LINE1 = [
  "4e4d",
  "2a2b",
  "3e3d",
  "1b1c",
  "2e1d",
  "2b2c",
  "5d5c",
  "5a5b",
  "4d4c",
  "4a3b",
];

/** LINE1 の各手数の局面 (LINE1_SFENS[0] が初期局面、LINE1_SFENS[n] が n 手目の局面) */
export const LINE1_SFENS = [
  "rbsgk/4p/5/P4/KGSBR b - 1",
  "rbsgk/4p/5/PG3/K1SBR w - 2",
  "rbs1k/3gp/5/PG3/K1SBR b - 3",
  "rbs1k/3gp/5/PGS2/K2BR w - 4",
  "rbs1k/3g1/4p/PGS2/K2BR b - 5",
  "rbs1k/3g1/4p/PGS1B/K3R w - 6",
  "rbs1k/5/3gp/PGS1B/K3R b - 7",
  "rbs1k/5/P2gp/1GS1B/K3R w - 8",
  "1bs1k/r4/P2gp/1GS1B/K3R b - 9",
  "1bs1k/r4/PG1gp/2S1B/K3R w - 10",
  "2s1k/r1b2/PG1gp/2S1B/K3R b - 11",
];

/** LINE1 の KIF 形式の指し手 */
export const LINE1_KIF = [
  "４四金(45)",
  "２二金(21)",
  "３四銀(35)",
  "１三歩(12)",
  "１四角(25)",
  "２三金(22)",
  "５三歩(54)",
  "５二飛(51)",
  "４三金(44)",
  "３二角(41)",
];

/** LINE1 の KI2 形式の指し手 */
export const LINE1_KI2 = [
  "▲４四金",
  "△２二金",
  "▲３四銀",
  "△１三歩",
  "▲１四角",
  "△２三金",
  "▲５三歩",
  "△５二飛",
  "▲４三金",
  "△３二角",
];

/**
 * 王手の無い普通の序盤の手順その2 (8手)
 * ▲５三歩 △１三歩 ▲４四金 △２二金 ▲３四銀 △３二角 ▲１四角 △４一角
 */
export const LINE2 = ["5d5c", "1b1c", "4e4d", "2a2b", "3e3d", "4a3b", "2e1d", "3b4a"];

/** LINE2 の CSA 形式の指し手 */
export const LINE2_CSA = [
  "+5453FU",
  "-1213FU",
  "+4544KI",
  "-2122KI",
  "+3534GI",
  "-4132KA",
  "+2514KA",
  "-3241KA",
];

/** 5五将棋の初期局面の CSA 形式 */
export const STANDARD_CSA_BOARD = [
  "P1-HI-KA-GI-KI-OU",
  "P2 *  *  *  * -FU",
  "P3 *  *  *  *  * ",
  "P4+FU *  *  *  * ",
  "P5+OU+KI+GI+KA+HI",
];

/** 異なる手順で同一局面に至る2つの手順 */
export const TRANSPOSITION = {
  line1: ["4e4d", "2a2b", "3e3d", "1b1c"],
  line2: ["3e3d", "2a2b", "4e4d", "1b1c"],
  sfen: "rbs1k/3g1/4p/PGS2/K2BR b - 5",
};

/** 王手が2回発生する手順 (4手目と6手目が王手、8手目は王手ではない) */
export const CHECK_LINE = {
  moves: ["5d5c", "5a5b", "5e4d", "5b4b", "4d5e", "4b4e+", "5e4e", "3a3b"],
  checkPlies: [4, 6],
};

/** 先手が1手で詰ませられる局面 (唯一の詰め手は G*2b) */
export const MATE_IN_1 = {
  sfen: "3k1/5/2G2/5/K4 b G 1",
  move: "G*2b",
  matedSFEN: "3k1/3G1/2G2/5/K4 w - 2",
};

/**
 * 先手の3手詰めの局面と詰み手順 (1手詰めは無く、後手の応手は 2a1b のみ)
 * ▲２二銀打 △１二玉 ▲２一銀打 まで
 */
export const MATE_IN_3 = {
  sfen: "3k1/5/2G2/5/K4 b 2S 1",
  moves: ["S*2b", "2a1b", "S*2a"],
};

/** 後手番で後手玉が詰んでいる (合法手が無い) 局面 */
export const WHITE_MATED_SFEN = "4k/3G1/4G/5/K4 w - 1";

/** 先手のトライ (先手玉が 1a に到達する) */
export const TRY_BLACK = {
  sfen: "k4/5/2K2/5/5 b - 1",
  moves: ["3c2b", "5a5b", "2b1a"],
};

/** 後手のトライ (後手玉が 5e に到達する) */
export const TRY_WHITE = {
  sfen: "5/5/2k2/5/4K w - 1",
  moves: ["3c4d", "1e1d", "4d5e"],
};

/**
 * 初期局面から飛車を往復させて同一局面が4回出現する手順 (千日手、12手)
 * 12手目の局面が初期局面と同一になる。
 */
export const REPETITION = [
  "1e1d",
  "5a5b",
  "1d1e",
  "5b5a",
  "1e1d",
  "5a5b",
  "1d1e",
  "5b5a",
  "1e1d",
  "5a5b",
  "1d1e",
  "5b5a",
];
