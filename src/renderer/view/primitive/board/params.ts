import { BOARD_SIZE } from "tsshogi";

export const commonParams = {
  piece: {
    width: 88,
    height: 93,
  },
};

// mini-shogihome: 盤全体の大きさは本将棋と同じにして、マス目と駒を盤のマス数に応じて拡大する。
const boardScale = 9 / BOARD_SIZE;
const boardSquareWidth = 94.85 * boardScale;
const boardSquareHeight = 104 * boardScale;
const boardPieceWidth = commonParams.piece.width * boardScale;
const boardPieceHeight = commonParams.piece.height * boardScale;

export const boardParams = {
  width: 878,
  height: 960,
  squareWidth: boardSquareWidth,
  squareHeight: boardSquareHeight,
  leftSquarePadding: 12.6,
  topSquarePadding: 12.8,
  leftPiecePadding: 12.6 + (boardSquareWidth - boardPieceWidth) / 2,
  topPiecePadding: 12.8 + (boardSquareHeight - boardPieceHeight) / 2 + 0.2 * boardScale,
  // 盤上の駒の大きさ
  piece: {
    width: boardPieceWidth,
    height: boardPieceHeight,
  },
  // 段・筋の番号の配置に使用する余白。(マス目と駒の縦横比が異なるレイアウトでは駒の余白と一致しない。)
  leftLabelPadding: 16.0,
  movableMarker: {
    size: 20,
    // 周囲の白いぼかし
    glow: { blur: 6, spread: 1, color: "rgba(255, 255, 255, 0.6)" },
  },
  label: {
    fontSize: 24,
  },
};

// mini-shogihome: 5五将棋の持ち駒は飛・角・金・銀・歩の 5 種類だけなので、駒台は 3 段で構成する。
// (本将棋の 4 段構成から桂・香の段を除き、残りの段を駒台の高さいっぱいに広げる。)
export const handParams = {
  width: 288,
  height: 360,
  rows: 3,
  // 飛角・金銀のペアは HandPieceOrder.STRONGER_TO_LEFT の配置で定義し、
  // STRONGER_TO_RIGHT の場合は HandLayoutBuilder 側で列を反転する。
  // width が 0 の駒 (5五将棋に無い桂・香や、持ち駒にならない駒) は表示しない。
  black: {
    pawn: { row: 2, column: 0, width: 2 },
    lance: { row: 0, column: 0, width: 0 },
    knight: { row: 0, column: 0, width: 0 },
    silver: { row: 1, column: 1, width: 1 },
    gold: { row: 1, column: 0, width: 1 },
    bishop: { row: 0, column: 1, width: 1 },
    rook: { row: 0, column: 0, width: 1 },
    king: { row: 0, column: 0, width: 0 },
    promPawn: { row: 0, column: 0, width: 0 },
    promLance: { row: 0, column: 0, width: 0 },
    promKnight: { row: 0, column: 0, width: 0 },
    promSilver: { row: 0, column: 0, width: 0 },
    horse: { row: 0, column: 0, width: 0 },
    dragon: { row: 0, column: 0, width: 0 },
  },
  white: {
    pawn: { row: 0, column: 0, width: 2 },
    lance: { row: 0, column: 0, width: 0 },
    knight: { row: 0, column: 0, width: 0 },
    silver: { row: 1, column: 0, width: 1 },
    gold: { row: 1, column: 1, width: 1 },
    bishop: { row: 2, column: 0, width: 1 },
    rook: { row: 2, column: 1, width: 1 },
    king: { row: 0, column: 0, width: 0 },
    promPawn: { row: 0, column: 0, width: 0 },
    promLance: { row: 0, column: 0, width: 0 },
    promKnight: { row: 0, column: 0, width: 0 },
    promSilver: { row: 0, column: 0, width: 0 },
    horse: { row: 0, column: 0, width: 0 },
    dragon: { row: 0, column: 0, width: 0 },
  },
};

export const standardViewParams = {
  frame: {
    width: 1471,
    height: 959,
  },
  board: {
    x: 296.5,
    y: 0,
  },
  hand: {
    black: {
      x: 1184,
      y: 600,
    },
    white: {
      x: 0,
      y: 0,
    },
  },
  turn: {
    black: {
      x: 1184,
      y: 425,
      y2: 490,
    },
    white: {
      x: 0,
      y: 495,
      y2: 430,
    },
    width: 288,
    height: 45,
    fontSize: 32,
  },
  playerName: {
    black: {
      x: 1184,
      y: 480,
      y2: 545,
    },
    white: {
      x: 0,
      y: 370,
      y2: 370,
    },
    width: 288,
    height: 45,
    fontSize: 25,
  },
  clock: {
    black: {
      x: 1184,
      y: 535,
    },
    white: {
      x: 0,
      y: 425,
    },
    width: 288,
    height: 55,
    fontSize: 40,
  },
  control: {
    left: {
      x: 0,
      y: 547,
      width: 288,
      height: 412,
      fontSize: 32,
    },
    right: {
      x: 1184,
      y: 0,
      width: 288,
      height: 412,
      fontSize: 32,
    },
  },
};

// mini-shogihome: 5五将棋の持ち駒は 5 種類なので、駒台の大きさは本将棋と同じまま 5 マスに等分し、
// 駒をマスの中央に配置する。
const minishogiHandPieceKinds = 5;

const compactHandHeight = 728;
const compactHandSquareHeight = compactHandHeight / minishogiHandPieceKinds;

export const compactHandParams = {
  width: 95,
  height: compactHandHeight,
  squareWidth: 95,
  squareHeight: compactHandSquareHeight,
  leftPiecePadding: 3.4,
  topPiecePadding: (compactHandSquareHeight - commonParams.piece.height) / 2,
};

export const compactViewParams = {
  frame: {
    width: 1088,
    height: 1015,
  },
  board: {
    x: 105,
    y: 56,
  },
  hand: {
    black: {
      x: 993,
      y: 287,
    },
    white: {
      x: 0,
      y: 56,
    },
  },
  turn: {
    black: {
      x: 575,
      y: 3,
    },
    white: {
      x: 304,
      y: 3,
    },
    width: 214,
    height: 50,
    fontSize: 30,
  },
  playerName: {
    black: {
      x: 788,
      y: 0,
    },
    white: {
      x: 0,
      y: 0,
    },
    width: 300,
    height: 52,
    fontSize: 25,
  },
  clock: {
    black: {
      x: 575,
      y: 0,
    },
    white: {
      x: 300,
      y: 0,
    },
    width: 214,
    height: 52,
    fontSize: 30,
  },
};

const portraitHandWidth = 664;
const portraitHandSquareWidth = portraitHandWidth / minishogiHandPieceKinds;

export const portraitHandParams = {
  width: portraitHandWidth,
  height: 104,
  squareWidth: portraitHandSquareWidth,
  squareHeight: 104,
  leftPiecePadding: (portraitHandSquareWidth - commonParams.piece.width) / 2,
  topPiecePadding: 5.7,
};

export const portraitViewParams = {
  frame: {
    width: 878,
    height: 1168,
  },
  board: {
    x: 0,
    y: 104,
  },
  hand: {
    black: {
      x: 0,
      y: 1064,
    },
    white: {
      x: 214,
      y: 0,
    },
  },
  turn: {
    black: {
      x: 664,
      y: 1068,
    },
    white: {
      x: 0,
      y: 54,
    },
    width: 214,
    height: 50,
    fontSize: 30,
  },
  playerName: {
    black: {
      x: 664,
      y: 1116,
    },
    white: {
      x: 0,
      y: 0,
    },
    width: 214,
    height: 52,
    fontSize: 25,
  },
  clock: {
    black: {
      x: 664,
      y: 1064,
    },
    white: {
      x: 0,
      y: 50,
    },
    width: 214,
    height: 52,
    fontSize: 30,
  },
};

// ポートレイト(正方形マス)レイアウト用のパラメーター。
// マス目の縦幅を基準に X 方向のみを引き伸ばすことで、Y 座標の計算を変えずにマス目を正方形にする。
// (駒台の縦幅と盤の縦幅の対応関係を維持したまま、同じ横幅に対する表示倍率を下げて縦幅の消費を減らす。)
export const portraitSquareScaleX = boardParams.squareHeight / boardParams.squareWidth;

const stretchX = (value: number) => value * portraitSquareScaleX;

// 駒画像は縦横比を維持するため引き伸ばさず、広がったマス目の中央に配置する。
const centeredPiecePadding = (squareWidth: number, pieceWidth = commonParams.piece.width) =>
  (squareWidth - pieceWidth) / 2;

export const portraitSquareBoardParams = {
  ...boardParams,
  width: stretchX(boardParams.width),
  squareWidth: stretchX(boardParams.squareWidth), // === boardParams.squareHeight
  leftSquarePadding: stretchX(boardParams.leftSquarePadding),
  leftPiecePadding:
    stretchX(boardParams.leftSquarePadding) +
    centeredPiecePadding(stretchX(boardParams.squareWidth), boardParams.piece.width),
  leftLabelPadding: stretchX(boardParams.leftLabelPadding),
};

export const portraitSquareHandParams = {
  ...portraitHandParams,
  width: stretchX(portraitHandParams.width),
  squareWidth: stretchX(portraitHandParams.squareWidth),
  leftPiecePadding: centeredPiecePadding(stretchX(portraitHandParams.squareWidth)),
};

export const portraitSquareViewParams = {
  frame: {
    width: stretchX(portraitViewParams.frame.width),
    height: portraitViewParams.frame.height,
  },
  board: {
    x: stretchX(portraitViewParams.board.x),
    y: portraitViewParams.board.y,
  },
  hand: {
    black: {
      x: stretchX(portraitViewParams.hand.black.x),
      y: portraitViewParams.hand.black.y,
    },
    white: {
      x: stretchX(portraitViewParams.hand.white.x),
      y: portraitViewParams.hand.white.y,
    },
  },
  turn: {
    black: {
      x: stretchX(portraitViewParams.turn.black.x),
      y: portraitViewParams.turn.black.y,
    },
    white: {
      x: stretchX(portraitViewParams.turn.white.x),
      y: portraitViewParams.turn.white.y,
    },
    width: stretchX(portraitViewParams.turn.width),
    height: portraitViewParams.turn.height,
    fontSize: portraitViewParams.turn.fontSize,
  },
  playerName: {
    black: {
      x: stretchX(portraitViewParams.playerName.black.x),
      y: portraitViewParams.playerName.black.y,
    },
    white: {
      x: stretchX(portraitViewParams.playerName.white.x),
      y: portraitViewParams.playerName.white.y,
    },
    width: stretchX(portraitViewParams.playerName.width),
    height: portraitViewParams.playerName.height,
    fontSize: portraitViewParams.playerName.fontSize,
  },
  clock: {
    black: {
      x: stretchX(portraitViewParams.clock.black.x),
      y: portraitViewParams.clock.black.y,
    },
    white: {
      x: stretchX(portraitViewParams.clock.white.x),
      y: portraitViewParams.clock.white.y,
    },
    width: stretchX(portraitViewParams.clock.width),
    height: portraitViewParams.clock.height,
    fontSize: portraitViewParams.clock.fontSize,
  },
};

export type BoardParams = typeof boardParams;
export type PortraitHandParams = typeof portraitHandParams;
export type PortraitViewParams = typeof portraitViewParams;
