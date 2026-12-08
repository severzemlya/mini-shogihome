import { Color, Piece, PieceType, pieceTypeToSFEN, Square } from "tsshogi";

const pieceIndexMap = {
  [PieceType.PAWN]: 1,
  [PieceType.LANCE]: 2,
  [PieceType.KNIGHT]: 3,
  [PieceType.SILVER]: 4,
  [PieceType.BISHOP]: 5,
  [PieceType.ROOK]: 6,
  [PieceType.GOLD]: 7,
  [PieceType.KING]: 8,
  [PieceType.PROM_PAWN]: 9,
  [PieceType.PROM_LANCE]: 10,
  [PieceType.PROM_KNIGHT]: 11,
  [PieceType.PROM_SILVER]: 12,
  [PieceType.HORSE]: 13,
  [PieceType.DRAGON]: 14,
};

const pieceTypeMap: { [index: number]: PieceType } = {
  1: PieceType.PAWN,
  2: PieceType.LANCE,
  3: PieceType.KNIGHT,
  4: PieceType.SILVER,
  5: PieceType.BISHOP,
  6: PieceType.ROOK,
  7: PieceType.GOLD,
  8: PieceType.KING,
  9: PieceType.PROM_PAWN,
  10: PieceType.PROM_LANCE,
  11: PieceType.PROM_KNIGHT,
  12: PieceType.PROM_SILVER,
  13: PieceType.HORSE,
  14: PieceType.DRAGON,
};

export function toAperyPiece(piece: Piece): number {
  return pieceIndexMap[piece.type] + (piece.color === Color.BLACK ? 0 : 16);
}

function toAperyHand(piece: PieceType): number {
  return pieceIndexMap[piece];
}

function fromAperyHand(value: number): PieceType {
  return pieceTypeMap[value];
}

// Apery (と やねうら王の Move16) のマス番号は 9x9 の盤の番号 ((筋 - 1) * 9 + (段 - 1)) である。
// 5x5 の盤は 9x9 の盤の 1〜5 筋・一〜五段に置く (マスの USI 表記が一致する)。
// 盤 (BOARD_SIZE x BOARD_SIZE) の外のマスは不正として扱う。

export function toAperySquare(square: Square): number {
  return square.file * 9 + square.rank - 10;
}

/** マス番号を tsshogi のマスに変換する。盤の外のマスの場合は例外を投げる。 */
export function fromAperySquare(value: number): Square {
  const square = new Square(Math.floor(value / 9) + 1, (value % 9) + 1);
  if (!square.valid) {
    throw new Error(`Invalid square number: ${value}`);
  }
  return square;
}

/** USI のマス (例: "1a") を変換する。盤の外のマスや不正な表記の場合は例外を投げる。 */
export function parseUSISquare(usi: string, move: string): Square {
  const square = Square.newByUSI(usi);
  if (!square) {
    throw new Error(`Invalid USI move: ${move}`);
  }
  return square;
}

export function toAperyMove(usi: string): number {
  const from = usi.slice(0, 2);
  const to = usi.slice(2, 4);
  const promote = usi.length === 5 ? 1 : 0;
  let apFrom: number;
  if (from[1] === "*") {
    const piece = Piece.newBySFEN(from[0]);
    if (!piece) {
      throw new Error(`Invalid USI move: ${usi}`);
    }
    apFrom = toAperyHand(piece.type) + 81 - 1;
  } else {
    apFrom = toAperySquare(parseUSISquare(from, usi));
  }
  const apTo = toAperySquare(parseUSISquare(to, usi));
  return (promote << 14) | (apFrom << 7) | apTo;
}

export function fromAperyMove(value: number): string {
  const to = fromAperySquare(value & 0x7f).usi;
  const apFrom = (value >> 7) & 0x7f;
  const from =
    apFrom < 81
      ? fromAperySquare(apFrom).usi
      : pieceTypeToSFEN(fromAperyHand(apFrom - 81 + 1)) + "*";
  const promote = ((value >> 14) & 1) === 1 ? "+" : "";
  return from + to + promote;
}
