// mini-shogihome: 5五将棋用の組み込み思考ルーチン
//
// αβ探索 (反復深化) と簡単な評価関数による軽量な思考ルーチン。
// 外部の USI エンジンが無い環境 (Web 版など) でも対局できるようにするためのもの。

import {
  Color,
  handPieceTypes,
  ImmutablePosition,
  isPromotable,
  isPromotableRank,
  Move,
  movableDirections,
  MoveType,
  Piece,
  PieceType,
  Position,
  resolveMoveType,
  reverseColor,
  Square,
} from "tsshogi";

const pieceValues: { [key in PieceType]: number } = {
  [PieceType.PAWN]: 100,
  [PieceType.LANCE]: 300,
  [PieceType.KNIGHT]: 350,
  [PieceType.SILVER]: 450,
  [PieceType.GOLD]: 500,
  [PieceType.BISHOP]: 600,
  [PieceType.ROOK]: 700,
  [PieceType.KING]: 0,
  [PieceType.PROM_PAWN]: 500,
  [PieceType.PROM_LANCE]: 500,
  [PieceType.PROM_KNIGHT]: 500,
  [PieceType.PROM_SILVER]: 500,
  [PieceType.HORSE]: 850,
  [PieceType.DRAGON]: 950,
};

// 持ち駒は打つ場所を選べるので盤上の駒より少し高く評価する。
const handBonusRate = 1.15;

const MATE_SCORE = 100000;

/**
 * 疑似合法手 (自玉を取られる手などを含む) を列挙します。
 * 呼び出し側で Position.isValidMove による合法性の確認が必要です。
 */
export function listPseudoLegalMoves(position: ImmutablePosition, prune = false): Move[] {
  const moves: Move[] = [];
  const color = position.color;

  function addMove(from: Square, to: Square, pieceType: PieceType): void {
    const captured = position.board.at(to);
    if (captured?.color === color) {
      return;
    }
    const move = new Move(from, to, false, color, pieceType, captured?.type || null);
    if (
      isPromotable(pieceType) &&
      (isPromotableRank(color, from.rank) || isPromotableRank(color, to.rank))
    ) {
      moves.push(move.withPromote());
      // 枝刈りする場合、歩・角・飛は成れるなら必ず成る。(銀は成らない手も考える)
      if (prune && pieceType !== PieceType.SILVER) {
        return;
      }
    }
    moves.push(move);
  }

  for (const from of position.board.listNonEmptySquares()) {
    const piece = position.board.at(from) as Piece;
    if (piece.color !== color) {
      continue;
    }
    for (const direction of movableDirections(piece)) {
      switch (resolveMoveType(piece, direction)) {
        case MoveType.SHORT: {
          const to = from.neighbor(direction);
          if (to.valid) {
            addMove(from, to, piece.type);
          }
          break;
        }
        case MoveType.LONG:
          for (let to = from.neighbor(direction); to.valid; to = to.neighbor(direction)) {
            addMove(from, to, piece.type);
            if (position.board.at(to)) {
              break;
            }
          }
          break;
      }
    }
  }

  const hand = position.hand(color);
  for (const pieceType of handPieceTypes) {
    if (hand.count(pieceType)) {
      for (const to of Square.all) {
        if (!position.board.at(to)) {
          moves.push(new Move(pieceType, to, false, color, pieceType, null));
        }
      }
    }
  }
  return moves;
}

/**
 * 合法手を列挙します。
 */
export function listLegalMoves(position: ImmutablePosition): Move[] {
  return listPseudoLegalMoves(position).filter((move) => position.isValidMove(move));
}

/**
 * 手番側から見た局面の評価値を返します。
 */
export function evaluate(position: ImmutablePosition): number {
  let score = 0;
  for (const square of position.board.listNonEmptySquares()) {
    const piece = position.board.at(square) as Piece;
    const sign = piece.color === position.color ? 1 : -1;
    let value = pieceValues[piece.type];
    // 前進している駒を少し高く評価する。(敵陣に近いほど高い)
    if (piece.type !== PieceType.KING) {
      const advance = piece.color === Color.BLACK ? 5 - square.rank : square.rank - 1;
      value += advance * 8;
    }
    score += sign * value;
  }
  for (const color of [Color.BLACK, Color.WHITE]) {
    const sign = color === position.color ? 1 : -1;
    position.hand(color).forEach((pieceType, n) => {
      score += sign * n * pieceValues[pieceType] * handBonusRate;
    });
  }
  // 玉の周囲の安全度
  for (const color of [Color.BLACK, Color.WHITE]) {
    const sign = color === position.color ? 1 : -1;
    const king = position.board.findKing(color);
    if (!king) {
      continue;
    }
    let safety = 0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) {
          continue;
        }
        const square = king.neighbor(dx, dy);
        if (!square.valid) {
          continue;
        }
        const piece = position.board.at(square);
        if (piece?.color === color) {
          safety += 12; // 玉の周りの味方の駒
        }
        if (position.board.hasPower(square, reverseColor(color))) {
          safety -= 25; // 玉の周りに相手の利きがある
        }
      }
    }
    score += sign * safety;
  }
  return score;
}

class TimeoutError extends Error {}

type SearchContext = {
  deadline: number;
  nodes: number;
};

function orderMoves(moves: Move[], best?: Move | null): Move[] {
  const scoreOf = (move: Move) => {
    if (best && move.equals(best)) {
      return 1e9;
    }
    let s = 0;
    if (move.capturedPieceType) {
      s += pieceValues[move.capturedPieceType] * 10 - pieceValues[move.pieceType];
    }
    if (move.promote) {
      s += 300;
    }
    return s;
  };
  return moves
    .map((move) => ({ move, score: scoreOf(move) }))
    .sort((a, b) => b.score - a.score)
    .map((e) => e.move);
}

function alphaBeta(
  position: Position,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  ctx: SearchContext,
): number {
  ctx.nodes++;
  if ((ctx.nodes & 0xff) === 0 && Date.now() > ctx.deadline) {
    throw new TimeoutError();
  }
  if (depth <= 0) {
    return quiescence(position, alpha, beta, 0, ctx);
  }
  let hasLegalMove = false;
  for (const move of orderMoves(listPseudoLegalMoves(position, true))) {
    if (!position.isValidMove(move)) {
      continue;
    }
    hasLegalMove = true;
    position.doMove(move, { ignoreValidation: true });
    const score = -alphaBeta(position, depth - 1, -beta, -alpha, ply + 1, ctx);
    position.undoMove(move);
    if (score > alpha) {
      alpha = score;
      if (alpha >= beta) {
        return alpha;
      }
    }
  }
  if (!hasLegalMove) {
    // 合法手が無ければ負け (詰み)。早く詰ませる手を優先するため手数を加味する。
    return -MATE_SCORE + ply;
  }
  return alpha;
}

function quiescence(
  position: Position,
  alpha: number,
  beta: number,
  qply: number,
  ctx: SearchContext,
): number {
  ctx.nodes++;
  const standPat = evaluate(position);
  if (standPat >= beta || qply >= 4) {
    return standPat;
  }
  alpha = Math.max(alpha, standPat);
  const captures = listPseudoLegalMoves(position, true).filter((move) => move.capturedPieceType);
  for (const move of orderMoves(captures)) {
    if (move.capturedPieceType === PieceType.KING) {
      // 玉を取れる局面は直前の手が非合法なので大きな値を返す。
      return MATE_SCORE;
    }
    if (!position.isValidMove(move)) {
      continue;
    }
    position.doMove(move, { ignoreValidation: true });
    const score = -quiescence(position, -beta, -alpha, qply + 1, ctx);
    position.undoMove(move);
    if (score > alpha) {
      alpha = score;
      if (alpha >= beta) {
        break;
      }
    }
  }
  return alpha;
}

export type SearchOptions = {
  /** 思考時間の上限 (ミリ秒) */
  timeLimitMs: number;
  /** 探索深さの上限 */
  maxDepth: number;
  /** 評価値に加える乱数の幅 (同じ局面で毎回同じ手を指さないようにする) */
  randomness: number;
  /** 指した後の局面を避けるべきかどうか (千日手の回避など) */
  avoid?: (position: ImmutablePosition) => boolean;
};

export type SearchResult = {
  move: Move | null;
  score: number;
  depth: number;
};

/**
 * 最善手を探索します。
 */
export function searchBestMove(root: ImmutablePosition, options: SearchOptions): SearchResult {
  const position = root.clone();
  const ctx: SearchContext = { deadline: Date.now() + options.timeLimitMs, nodes: 0 };
  const rootMoves = listLegalMoves(position);
  if (rootMoves.length === 0) {
    return { move: null, score: -MATE_SCORE, depth: 0 };
  }
  const penalties = new Map<Move, number>();
  for (const move of rootMoves) {
    let penalty = Math.random() * options.randomness;
    if (options.avoid) {
      position.doMove(move, { ignoreValidation: true });
      if (options.avoid(position)) {
        penalty += 2000;
      }
      position.undoMove(move);
    }
    penalties.set(move, penalty);
  }

  let best: SearchResult = { move: rootMoves[0], score: -Infinity, depth: 0 };
  for (let depth = 1; depth <= options.maxDepth; depth++) {
    let alpha = -Infinity;
    let bestMove: Move | null = null;
    try {
      for (const move of orderMoves(rootMoves, best.move)) {
        position.doMove(move, { ignoreValidation: true });
        const score =
          -alphaBeta(position, depth - 1, -Infinity, -alpha, 1, ctx) -
          (penalties.get(move) as number);
        position.undoMove(move);
        if (score > alpha) {
          alpha = score;
          bestMove = move;
        }
      }
    } catch (e) {
      if (e instanceof TimeoutError) {
        break;
      }
      throw e;
    }
    if (bestMove) {
      best = { move: bestMove, score: alpha, depth };
    }
    if (alpha >= MATE_SCORE / 2 || alpha <= -MATE_SCORE / 2) {
      break; // 詰みを読み切った
    }
  }
  return best;
}
