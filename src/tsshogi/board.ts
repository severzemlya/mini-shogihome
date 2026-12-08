import { Color, reverseColor } from "./color.js";
import { directions, MoveType, resolveMoveType, reverseDirection } from "./direction.js";
import { Piece, PieceType, isMinishogiPieceType } from "./piece.js";
import { Square } from "./square.js";
import { BOARD_SIZE, SQUARE_COUNT, STANDARD_BOARD_SFEN } from "./config.js";

function sfenCharToNumber(sfen: string): number | null {
  if (sfen >= "1" && sfen <= "9") {
    const n = Number(sfen);
    return n <= BOARD_SIZE ? n : null;
  }
  return null;
}

// mini-shogihome: 香・桂とその成駒は 5五将棋に存在しないため、SFEN の盤面では受け付けない。
function isMinishogiSFENPiece(sfen: string): boolean {
  const piece = Piece.newBySFEN(sfen);
  return !!piece && isMinishogiPieceType(piece.type);
}

type PowerDetectionOption = {
  filled?: Square;
  ignore?: Square;
};

/**
 * 盤面 (読み取り専用)
 */
export interface ImmutableBoard {
  /**
   * 指定したマスの駒を取得します。
   * @param square
   */
  at(square: Square): Piece | null;
  /**
   * 空ではないマスの一覧を取得します。
   */
  listNonEmptySquares(): Square[];
  /**
   * 指定した手番の玉のマスを返します。
   * @param color
   */
  findKing(color: Color): Square | undefined;
  /**
   * 指定したマスに指定した手番の駒の利きがあるかどうかを判定します。
   * @param target
   * @param color
   * @param option
   */
  hasPower(target: Square, color: Color, option?: PowerDetectionOption): boolean;
  /**
   * 指定した手番の玉に対して王手がかかっているかどうかを判定します。
   * @param kingColor
   * @param option
   */
  isChecked(kingColor: Color, option?: PowerDetectionOption): boolean;
  /**
   * SFEN形式の文字列を取得します。
   */
  readonly sfen: string;
}

/**
 * 盤面
 */
export class Board {
  private squares: Array<Piece | null>;

  constructor() {
    this.squares = new Array<Piece>();
    for (let i = 0; i < SQUARE_COUNT; i += 1) {
      this.squares.push(null);
    }
    this.resetBySFEN(STANDARD_BOARD_SFEN);
  }

  /**
   * 指定したマスの駒を取得します。
   * @param square
   */
  at(square: Square): Piece | null {
    return this.squares[square.index];
  }

  /**
   * 指定したマスに駒を配置します。
   * @param square
   * @param piece
   */
  set(square: Square, piece: Piece): void {
    this.squares[square.index] = piece;
  }

  /**
   * 指定した2マスの駒を入れ替えます。
   * @param square1
   * @param square2
   */
  swap(square1: Square, square2: Square): void {
    const tmp = this.squares[square1.index];
    this.squares[square1.index] = this.squares[square2.index];
    this.squares[square2.index] = tmp;
  }

  /**
   * 指定したマスの駒を取り除きます。
   * @param square
   */
  remove(square: Square): Piece | null {
    const removed = this.squares[square.index];
    this.squares[square.index] = null;
    return removed;
  }

  /**
   * 空ではないマスの一覧を取得します。
   */
  listNonEmptySquares(): Square[] {
    return Square.all.filter((square) => {
      return this.squares[square.index];
    });
  }

  /**
   * 指定した手番の駒があるマスの一覧を取得します。
   * @param color
   */
  listSquaresByColor(color: Color): Square[] {
    return Square.all.filter((square) => {
      const piece = this.squares[square.index];
      return piece && piece.color === color;
    });
  }

  /**
   * 指定した駒があるマスの一覧を取得します。
   * @param target
   */
  listSquaresByPiece(target: Piece): Square[] {
    return Square.all.filter((square) => {
      const piece = this.squares[square.index];
      return piece && target.equals(piece);
    });
  }

  /**
   * 全てのマスの駒を取り除きます。
   */
  clear(): void {
    Square.all.forEach((square) => {
      this.squares[square.index] = null;
    });
  }

  /**
   * SFEN形式の文字列を取得します。
   */
  get sfen(): string {
    let ret = "";
    let empty = 0;
    for (let y = 0; y < BOARD_SIZE; y += 1) {
      for (let x = 0; x < BOARD_SIZE; x += 1) {
        const piece = this.at(Square.newByXY(x, y));
        if (piece) {
          if (empty) {
            ret += empty;
            empty = 0;
          }
          ret += piece.sfen;
        } else {
          empty += 1;
        }
      }
      if (empty) {
        ret += empty;
        empty = 0;
      }
      if (y !== BOARD_SIZE - 1) {
        ret += "/";
      }
    }
    return ret;
  }

  /**
   * SFENで盤面を初期化します。
   * @param sfen
   */
  resetBySFEN(sfen: string): boolean {
    if (!Board.isValidSFEN(sfen)) {
      return false;
    }
    this.clear();
    const rows = sfen.split("/");
    for (let y = 0; y < BOARD_SIZE; y += 1) {
      let x = 0;
      for (let i = 0; i < rows[y].length; i += 1) {
        let c = rows[y][i];
        if (c === "+") {
          i += 1;
          c += rows[y][i];
        }
        const n = sfenCharToNumber(c);
        if (n) {
          x += n;
        } else {
          this.set(Square.newByXY(x, y), Piece.newBySFEN(c) as Piece);
          x += 1;
        }
      }
    }
    return true;
  }

  /**
   * 指定した手番の玉のマスを返します。
   * @param color
   */
  findKing(color: Color): Square | undefined {
    const king = new Piece(color, PieceType.KING);
    return Square.all.find((square) => {
      const piece = this.at(square);
      if (piece && king.equals(piece)) {
        return true;
      }
      return;
    });
  }

  /**
   * 指定したマスに指定した手番の駒の利きがあるかどうかを判定します。
   * @param target
   * @param color
   * @param option
   */
  hasPower(target: Square, color: Color, option?: PowerDetectionOption): boolean {
    return !!directions.find((dir) => {
      let step = 0;
      for (let square = target.neighbor(dir); square.valid; square = square.neighbor(dir)) {
        step += 1;
        if (option && option.filled && square.equals(option.filled)) {
          break;
        }
        if (option && option.ignore && square.equals(option.ignore)) {
          continue;
        }
        const piece = this.at(square);
        if (piece) {
          if (piece.color !== color) {
            return false;
          }
          const rdir = reverseDirection(dir);
          const type = resolveMoveType(piece, rdir);
          return type === MoveType.LONG || (type === MoveType.SHORT && step === 1);
        }
      }
      return false;
    });
  }

  /**
   * 指定した手番の玉に対して王手がかかっているかどうかを判定します。
   * @param kingColor
   * @param option
   */
  isChecked(kingColor: Color, option?: PowerDetectionOption): boolean {
    const square = this.findKing(kingColor);
    if (!square) {
      return false;
    }
    return this.hasPower(square, reverseColor(kingColor), {
      filled: option && option.filled,
      ignore: option && option.ignore,
    });
  }

  /**
   * 文字列が正しいSFEN形式であるか判定します。
   * @param sfen
   */
  static isValidSFEN(sfen: string): boolean {
    const rows = sfen.split("/");
    if (rows.length !== BOARD_SIZE) {
      return false;
    }
    for (let y = 0; y < BOARD_SIZE; y += 1) {
      let x = 0;
      for (let i = 0; i < rows[y].length; i += 1) {
        let c = rows[y][i];
        if (c === "+") {
          i += 1;
          c += rows[y][i];
        }
        const n = sfenCharToNumber(c);
        if (n) {
          x += n;
        } else if (isMinishogiSFENPiece(c)) {
          x += 1;
        } else {
          return false;
        }
      }
      if (x !== BOARD_SIZE) {
        return false;
      }
    }
    return true;
  }

  /**
   * 別のオブジェクトから盤面をコピーします。
   * @param board
   */
  copyFrom(board: Board): void {
    Square.all.forEach((square) => {
      this.squares[square.index] = board.at(square);
    });
  }
}
