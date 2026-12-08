import { Color, ImmutablePosition, PieceType, Position, SQUARE_COUNT, Square } from "tsshogi";

// SBK 形式の On-the-fly モードで局面を探すための索引のキー (Mini ShogiHome の内部表現)。
// ファイルには書き出さない。WebAssembly 版 (wasm/book/src/sbk.rs の position_key) と同じ値になる。
//
// 256 bit (Uint32Array の 8 要素) に、下位ビットから順に次の値を詰める。
//   1. 盤上の各マス (tsshogi の Square.index の順): 5 bit。空きは 0、駒は (手番 << 4) | 駒の種類
//      (手番は先手 0・後手 1。駒の種類は歩 1・香 2・桂 3・銀 4・金 5・角 6・飛 7・玉 8・と 9・成香 10・
//      成桂 11・成銀 12・馬 13・龍 14)
//   2. 手番: 1 bit (先手 0・後手 1)
//   3. 持ち駒の枚数: 先手・後手の順に、歩・香・桂・銀・金・角・飛の順で各 8 bit
//   4. 最上位のビット (bit 255) は常に 1 (キーが全て 0 の行を「局面を特定できなかった State」として扱うため)
// 持ち駒が 256 枚以上の局面はキーにできないため例外を投げる。
// 5x5 の盤では 25 * 5 + 1 + 14 * 8 = 238 bit を使う。

export const SBK_KEY_WORDS = 8;

const PIECE_TYPE_CODE: Record<PieceType, number> = {
  [PieceType.PAWN]: 1,
  [PieceType.LANCE]: 2,
  [PieceType.KNIGHT]: 3,
  [PieceType.SILVER]: 4,
  [PieceType.GOLD]: 5,
  [PieceType.BISHOP]: 6,
  [PieceType.ROOK]: 7,
  [PieceType.KING]: 8,
  [PieceType.PROM_PAWN]: 9,
  [PieceType.PROM_LANCE]: 10,
  [PieceType.PROM_KNIGHT]: 11,
  [PieceType.PROM_SILVER]: 12,
  [PieceType.HORSE]: 13,
  [PieceType.DRAGON]: 14,
};

const HAND_PIECE_TYPES = [
  PieceType.PAWN,
  PieceType.LANCE,
  PieceType.KNIGHT,
  PieceType.SILVER,
  PieceType.GOLD,
  PieceType.BISHOP,
  PieceType.ROOK,
];

if (SQUARE_COUNT * 5 + 1 + HAND_PIECE_TYPES.length * 2 * 8 > 255) {
  throw new Error("SBK index key: the board is too large");
}

/** 局面を SBK の索引のキーに変換する。持ち駒の枚数が多すぎる場合は例外を投げる。 */
export function positionToSbkKey(position: ImmutablePosition): Uint32Array {
  const words = new Uint32Array(SBK_KEY_WORDS);
  let cursor = 0;
  const write = (value: number, bits: number) => {
    for (let i = 0; i < bits; i++, cursor++) {
      if ((value >>> i) & 1) {
        words[cursor >>> 5] |= 1 << (cursor & 31);
      }
    }
  };
  for (let index = 0; index < SQUARE_COUNT; index++) {
    const piece = position.board.at(Square.all[index]);
    write(
      piece ? ((piece.color === Color.BLACK ? 0 : 1) << 4) | PIECE_TYPE_CODE[piece.type] : 0,
      5,
    );
  }
  write(position.color === Color.BLACK ? 0 : 1, 1);
  for (const hand of [position.blackHand, position.whiteHand]) {
    for (const type of HAND_PIECE_TYPES) {
      const n = hand.count(type);
      if (n > 255) {
        throw new Error(`Too many pieces in hand: ${position.sfen}`);
      }
      write(n, 8);
    }
  }
  words[SBK_KEY_WORDS - 1] = (words[SBK_KEY_WORDS - 1] | 0x80000000) >>> 0;
  return words;
}

/** SFEN を SBK の索引のキーに変換する。キーにできない場合は undefined を返す。 */
export function sfenToSbkKey(sfen: string): Uint32Array | undefined {
  const position = Position.newBySFEN(sfen);
  if (!position) {
    return;
  }
  try {
    return positionToSbkKey(position);
  } catch {
    // キーにできない局面は SBK に存在しない
    return;
  }
}
