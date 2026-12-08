import { ImmutablePosition, Move, Color, Record } from "tsshogi";
import { Player, SearchHandler } from "./player.js";
import { listPseudoLegalMoves, searchBestMove } from "./minishogi_ai.js";
import { TimeStates } from "@/common/game/time.js";
import * as uri from "@/common/uri.js";

export class BasicPlayer implements Player {
  private timer?: NodeJS.Timeout;

  constructor(private uri: string) {}

  isEngine(): boolean {
    return true;
  }

  async readyNewGame(): Promise<void> {
    // noop
  }

  async startSearch(
    position: ImmutablePosition,
    usi: string,
    timeStates: TimeStates,
    handler: SearchHandler,
  ): Promise<void> {
    this.timer = setTimeout(() => {
      let move: Move | null;
      if (this.uri === uri.ES_BASIC_ENGINE_RANDOM) {
        move = this.searchRandom(position);
      } else {
        // mini-shogihome: 5五将棋用の思考ルーチンで探索する。
        const record = Record.newByUSI(usi);
        // 5五将棋の千日手は先手の負けなので、先手番では一度でも出現した局面を避ける。
        const avoid =
          record instanceof Record && position.color === Color.BLACK
            ? (p: ImmutablePosition) => record.getRepetitionCount(p) >= 1
            : undefined;
        const strong = this.uri === uri.ES_BASIC_ENGINE_STATIC_ROOK_V1;
        move = searchBestMove(position, {
          timeLimitMs: strong ? 1500 : 500,
          maxDepth: strong ? 8 : 2,
          randomness: strong ? 5 : 80,
          avoid,
        }).move;
      }
      if (move === null) {
        handler.onResign();
      } else {
        handler.onMove(move);
      }
    }, 500);
  }

  async startPonder(): Promise<void> {
    // ponder is not supported
  }

  async startMateSearch(): Promise<void> {
    // mate search is not supported
  }

  async stop(): Promise<void> {
    clearTimeout(this.timer);
  }

  async gameover(): Promise<void> {
    // noop
  }

  async close(): Promise<void> {
    clearTimeout(this.timer);
  }

  private searchRandom(position: ImmutablePosition): Move | null {
    const moves = listPseudoLegalMoves(position);
    for (let range = moves.length; range > 0; range--) {
      const index = Math.floor(Math.random() * range);
      const move = moves[index];
      if (position.isValidMove(move)) {
        return move;
      }
      moves[index] = moves[range - 1];
    }
    return null;
  }
}
