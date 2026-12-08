import {
  Color,
  InitialPositionType,
  Move,
  RecordMetadataKey,
  reverseColor,
  SpecialMoveType,
} from "tsshogi";
import { Clock } from "@/renderer/game/clock.js";
import { GameManager } from "@/renderer/game/game.js";
import { GameResults } from "@/renderer/game/result.js";
import { RecordManager } from "@/renderer/record/manager.js";
import { playerURI01, playerURI02, gameSettings10m30s } from "@/tests/mock/game.js";
import { createMockPlayer, createMockPlayerBuilder, MoveWithOption } from "@/tests/mock/player.js";
import { REPETITION, TRY_BLACK, TRY_WHITE } from "@/tests/mock/minishogi.js";
import { GameSettings, JishogiRule } from "@/common/settings/game.js";
import { PlayerBuilder } from "@/renderer/players/builder.js";
import api, { API } from "@/renderer/ipc/api.js";
import { Mocked } from "vitest";

vi.mock("@/renderer/ipc/api.js");

const mockAPI = api as Mocked<API>;

export interface MockGameHandlers {
  onError(): void;
  onSaveRecord(): void;
  onGameNext(): void;
  onPieceBeat(): void;
  onBeepShort(): void;
  onBeepUnlimited(): void;
  onStopBeep(): void;
}

function createMockHandlers() {
  return {
    onError: vi.fn(),
    onSaveRecord: vi.fn(),
    onGameNext: vi.fn(),
    onPieceBeat: vi.fn(),
    onBeepShort: vi.fn(),
    onBeepUnlimited: vi.fn(),
    onStopBeep: vi.fn(),
  };
}

function invoke(
  recordManager: RecordManager,
  handlers: MockGameHandlers,
  gameSettings: GameSettings,
  playerBuilder: PlayerBuilder,
  assert: (gameResults: GameResults, specialMoveType: SpecialMoveType) => void,
  interrupt?: (manager: GameManager) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const manager = new GameManager(recordManager, new Clock(), new Clock())
      .on("closed", (gameResults, specialMoveType) => {
        try {
          assert(gameResults, specialMoveType);
          resolve();
        } catch (e) {
          reject(e);
        }
      })
      .on("error", handlers.onError)
      .on("saveRecord", handlers.onSaveRecord)
      .on("gameNext", handlers.onGameNext)
      .on("pieceBeat", handlers.onPieceBeat)
      .on("beepShort", handlers.onBeepShort)
      .on("beepUnlimited", handlers.onBeepUnlimited)
      .on("stopBeep", handlers.onStopBeep);
    manager
      .startLinear(gameSettings, playerBuilder)
      .then(() => {
        if (interrupt) {
          interrupt(manager);
        }
      })
      .catch(reject);
  });
}

describe("game/game", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("GameManager/resign", () => {
    const mockBlackPlayer = createMockPlayer({
      "position startpos": {
        usi: "4e4d",
        info: { score: 82, pv: ["2a2b", "3e3d", "1b1c"] },
      },
      "position startpos moves 4e4d 2a2b": {
        usi: "3e3d",
        info: { score: 78, pv: ["1b1c", "2e1d", "2b2c"] },
      },
    });
    const mockWhitePlayer = createMockPlayer({
      "position startpos moves 4e4d": {
        usi: "2a2b",
        info: { score: 64, pv: ["3e3d", "1b1c"] },
      },
      "position startpos moves 4e4d 2a2b 3e3d": {
        usi: "resign",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();

    return invoke(
      recordManager,
      mockHandlers,
      gameSettings10m30s,
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 1, winBlack: 1, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 0,
          invalid: 0,
          total: 1,
        });
        expect(specialMoveType).toBe(SpecialMoveType.RESIGN);
        expect(mockBlackPlayer.readyNewGame).toBeCalledTimes(1);
        expect(mockBlackPlayer.startSearch).toBeCalledTimes(2);
        expect(mockBlackPlayer.startPonder).toBeCalledTimes(2);
        expect(mockBlackPlayer.gameover).toBeCalledTimes(1);
        expect(mockBlackPlayer.stop).toBeCalledTimes(0);
        expect(mockWhitePlayer.readyNewGame).toBeCalledTimes(1);
        expect(mockWhitePlayer.startSearch).toBeCalledTimes(2);
        expect(mockWhitePlayer.startPonder).toBeCalledTimes(2);
        expect(mockWhitePlayer.gameover).toBeCalledTimes(1);
        expect(mockWhitePlayer.stop).toBeCalledTimes(0);
        expect(mockBlackPlayer.close).toBeCalledTimes(1);
        expect(mockWhitePlayer.close).toBeCalledTimes(1);
        expect(mockHandlers.onBeepShort).toBeCalledTimes(0);
        expect(mockHandlers.onBeepUnlimited).toBeCalledTimes(0);
        expect(mockHandlers.onStopBeep).toBeCalledTimes(8);
        expect(recordManager.record.usi).toBe("position startpos moves 4e4d 2a2b 3e3d");
        expect(recordManager.record.moves[1].comment).toBe(
          "互角\n*評価値=82\n*読み筋=△２二金▲３四銀△１三歩\n*エンジン=USI Engine 01\n",
        );
        expect(recordManager.record.moves[2].comment).toBe(
          "互角\n*評価値=64\n*読み筋=▲３四銀△１三歩\n*エンジン=USI Engine 02\n",
        );
        expect(recordManager.record.moves[3].comment).toBe(
          "互角\n*評価値=78\n*読み筋=△１三歩▲１四角△２三金\n*エンジン=USI Engine 01\n",
        );
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/handicap-bishop", () => {
    const mockBlackPlayer = createMockPlayer({
      "position sfen r1sgk/4p/5/P4/KGSBR w - 1 moves 5a4a": {
        usi: "5d5c",
      },
      "position sfen r1sgk/4p/5/P4/KGSBR w - 1 moves 5a4a 5d5c 1b1c": {
        usi: "resign",
      },
    });
    const mockWhitePlayer = createMockPlayer({
      "position sfen r1sgk/4p/5/P4/KGSBR w - 1": {
        usi: "5a4a",
      },
      "position sfen r1sgk/4p/5/P4/KGSBR w - 1 moves 5a4a 5d5c": { usi: "1b1c" },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: InitialPositionType.HANDICAP_BISHOP,
      },
      mockPlayerBuilder,
      () => {
        expect(mockBlackPlayer.readyNewGame).toBeCalledTimes(1);
        expect(mockBlackPlayer.startSearch).toBeCalledTimes(2);
        expect(mockBlackPlayer.startPonder).toBeCalledTimes(2);
        expect(mockBlackPlayer.gameover).toBeCalledTimes(1);
        expect(mockBlackPlayer.stop).toBeCalledTimes(0);
        expect(mockBlackPlayer.close).toBeCalledTimes(1);
        expect(mockWhitePlayer.readyNewGame).toBeCalledTimes(1);
        expect(mockWhitePlayer.startSearch).toBeCalledTimes(2);
        expect(mockWhitePlayer.startPonder).toBeCalledTimes(2);
        expect(mockWhitePlayer.gameover).toBeCalledTimes(1);
        expect(mockWhitePlayer.stop).toBeCalledTimes(0);
        expect(mockWhitePlayer.close).toBeCalledTimes(1);
        expect(mockHandlers.onBeepShort).toBeCalledTimes(0);
        expect(mockHandlers.onBeepUnlimited).toBeCalledTimes(0);
        expect(mockHandlers.onStopBeep).toBeCalledTimes(8);
        expect(recordManager.record.usi).toBe(
          "position sfen r1sgk/4p/5/P4/KGSBR w - 1 moves 5a4a 5d5c 1b1c",
        );
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/endGame", () => {
    const mockBlackPlayer = createMockPlayer({
      "position startpos": {
        usi: "4e4d",
      },
      "position startpos moves 4e4d 2a2b": { usi: "3e3d" },
    });
    const mockWhitePlayer = createMockPlayer({
      "position startpos moves 4e4d": {
        usi: "2a2b",
      },
      "position startpos moves 4e4d 2a2b 3e3d": {
        usi: "no-reply",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();

    return invoke(
      recordManager,
      mockHandlers,
      gameSettings10m30s,
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 0, winBlack: 0, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 0,
          invalid: 1,
          total: 1,
        });
        expect(specialMoveType).toBe(SpecialMoveType.INTERRUPT);
        expect(mockBlackPlayer.readyNewGame).toBeCalledTimes(1);
        expect(mockBlackPlayer.startSearch).toBeCalledTimes(2);
        expect(mockBlackPlayer.startPonder).toBeCalledTimes(2);
        expect(mockBlackPlayer.gameover).toBeCalledTimes(0);
        expect(mockBlackPlayer.stop).toBeCalledTimes(0);
        expect(mockBlackPlayer.close).toBeCalledTimes(1);
        expect(mockWhitePlayer.readyNewGame).toBeCalledTimes(1);
        expect(mockWhitePlayer.startSearch).toBeCalledTimes(2);
        expect(mockWhitePlayer.startPonder).toBeCalledTimes(2);
        expect(mockWhitePlayer.gameover).toBeCalledTimes(0);
        expect(mockWhitePlayer.stop).toBeCalledTimes(0);
        expect(mockWhitePlayer.close).toBeCalledTimes(1);
        expect(mockHandlers.onBeepShort).toBeCalledTimes(0);
        expect(mockHandlers.onBeepUnlimited).toBeCalledTimes(0);
        expect(mockHandlers.onStopBeep).toBeCalledTimes(8);
        expect(recordManager.record.usi).toBe("position startpos moves 4e4d 2a2b 3e3d");
        expect(mockHandlers.onError).not.toBeCalled();
      },
      (manager) => {
        setTimeout(() => manager.stop(), 100);
      },
    );
  });

  it("GameManager/resign/twice", () => {
    const mockBlackPlayer = createMockPlayer({
      // 1st game
      "position startpos": {
        usi: "4e4d",
      },
      "position startpos moves 4e4d 2a2b": { usi: "3e3d" },
      // 2nd game
      "position startpos moves 4e4d": {
        usi: "2a2b",
      },
    });
    const mockWhitePlayer = createMockPlayer({
      // 1st game
      "position startpos moves 4e4d": {
        usi: "2a2b",
      },
      "position startpos moves 4e4d 2a2b 3e3d": {
        usi: "resign",
      },
      // 2nd game
      "position startpos": {
        usi: "4e4d",
      },
      "position startpos moves 4e4d 2a2b": {
        usi: "resign",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        repeat: 2,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 2, winBlack: 1, winWhite: 1 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 0,
          invalid: 0,
          total: 2,
        });
        expect(specialMoveType).toBe(SpecialMoveType.RESIGN);
        expect(recordManager.record.metadata.getStandardMetadata(RecordMetadataKey.TITLE)).toBe(
          "連続対局 2/2",
        );
        expect(mockBlackPlayer.readyNewGame).toBeCalledTimes(2);
        expect(mockBlackPlayer.startSearch).toBeCalledTimes(3);
        expect(mockBlackPlayer.startPonder).toBeCalledTimes(4);
        expect(mockBlackPlayer.gameover).toBeCalledTimes(2);
        expect(mockBlackPlayer.stop).toBeCalledTimes(0);
        expect(mockBlackPlayer.close).toBeCalledTimes(1);
        expect(mockWhitePlayer.readyNewGame).toBeCalledTimes(2);
        expect(mockWhitePlayer.startSearch).toBeCalledTimes(4);
        expect(mockWhitePlayer.startPonder).toBeCalledTimes(3);
        expect(mockWhitePlayer.gameover).toBeCalledTimes(2);
        expect(mockWhitePlayer.stop).toBeCalledTimes(0);
        expect(mockWhitePlayer.close).toBeCalledTimes(1);
        expect(mockHandlers.onBeepShort).toBeCalledTimes(0);
        expect(mockHandlers.onBeepUnlimited).toBeCalledTimes(0);
        expect(mockHandlers.onStopBeep).toBeCalledTimes(14);
        expect(recordManager.record.usi).toBe("position startpos moves 4e4d 2a2b");
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/noStartPosition/twice", () => {
    const mockBlackPlayer = createMockPlayer({
      "position startpos moves 4e4d 2a2b": { usi: "3e3d" },
    });
    const mockWhitePlayer = createMockPlayer({
      "position startpos moves 4e4d": {
        usi: "2a2b",
      },
      "position startpos moves 4e4d 2a2b 3e3d": {
        usi: "resign",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();
    recordManager.appendMove({
      move: recordManager.record.position.createMoveByUSI("4e4d") as Move,
    });

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: "current",
        repeat: 2,
        swapPlayers: false,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 2, winBlack: 2, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 0,
          invalid: 0,
          total: 2,
        });
        expect(specialMoveType).toBe(SpecialMoveType.RESIGN);
        expect(recordManager.record.metadata.getStandardMetadata(RecordMetadataKey.TITLE)).toBe(
          "連続対局 2/2",
        );
        expect(mockBlackPlayer.startSearch).toBeCalledTimes(2);
        expect(mockBlackPlayer.startPonder).toBeCalledTimes(4);
        expect(mockBlackPlayer.gameover).toBeCalledTimes(2);
        expect(mockBlackPlayer.stop).toBeCalledTimes(0);
        expect(mockBlackPlayer.close).toBeCalledTimes(1);
        expect(mockWhitePlayer.startSearch).toBeCalledTimes(4);
        expect(mockWhitePlayer.startPonder).toBeCalledTimes(2);
        expect(mockWhitePlayer.gameover).toBeCalledTimes(2);
        expect(mockWhitePlayer.stop).toBeCalledTimes(0);
        expect(mockWhitePlayer.close).toBeCalledTimes(1);
        expect(mockHandlers.onBeepShort).toBeCalledTimes(0);
        expect(mockHandlers.onBeepUnlimited).toBeCalledTimes(0);
        expect(mockHandlers.onStopBeep).toBeCalledTimes(12);
        expect(recordManager.record.usi).toBe("position startpos moves 4e4d 2a2b 3e3d");
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/maxMoves", () => {
    // 4手で maxMoves に到達して引き分け
    const mockBlackPlayer = createMockPlayer({
      "position startpos": { usi: "4e4d" },
      "position startpos moves 4e4d 2a2b": { usi: "3e3d" },
    });
    const mockWhitePlayer = createMockPlayer({
      "position startpos moves 4e4d": { usi: "2a2b" },
      "position startpos moves 4e4d 2a2b 3e3d": { usi: "1b1c" },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        maxMoves: 4,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 0, winBlack: 0, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 1,
          invalid: 0,
          total: 1,
        });
        expect(specialMoveType).toBe(SpecialMoveType.IMPASS);
        expect(mockBlackPlayer.startSearch).toBeCalledTimes(2);
        expect(mockBlackPlayer.startPonder).toBeCalledTimes(2);
        expect(mockBlackPlayer.gameover).toBeCalledTimes(1);
        expect(mockBlackPlayer.stop).toBeCalledTimes(0);
        expect(mockBlackPlayer.close).toBeCalledTimes(1);
        expect(mockWhitePlayer.startSearch).toBeCalledTimes(2);
        expect(mockWhitePlayer.startPonder).toBeCalledTimes(2);
        expect(mockWhitePlayer.gameover).toBeCalledTimes(1);
        expect(mockWhitePlayer.stop).toBeCalledTimes(0);
        expect(mockWhitePlayer.close).toBeCalledTimes(1);
        expect(mockHandlers.onBeepShort).toBeCalledTimes(0);
        expect(mockHandlers.onBeepUnlimited).toBeCalledTimes(0);
        expect(mockHandlers.onStopBeep).toBeCalledTimes(9);
        expect(recordManager.record.usi).toBe("position startpos moves 4e4d 2a2b 3e3d 1b1c");
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/maxMoves/extending", () => {
    // 4手で maxMoves に到達するが王手がかかっているため延長する。
    const mockBlackPlayer = createMockPlayer({
      "position startpos": { usi: "5d5c" },
      "position startpos moves 5d5c 5a5b": { usi: "5e4d" },
      "position startpos moves 5d5c 5a5b 5e4d 5b4b": { usi: "4d5e" },
      "position startpos moves 5d5c 5a5b 5e4d 5b4b 4d5e 4b4e+": { usi: "5e4e" },
    });
    const mockWhitePlayer = createMockPlayer({
      "position startpos moves 5d5c": { usi: "5a5b" },
      "position startpos moves 5d5c 5a5b 5e4d": { usi: "5b4b" }, // 王手
      "position startpos moves 5d5c 5a5b 5e4d 5b4b 4d5e": { usi: "4b4e+" }, // 王手
      "position startpos moves 5d5c 5a5b 5e4d 5b4b 4d5e 4b4e+ 5e4e": { usi: "3a3b" },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        maxMoves: 4,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 0, winBlack: 0, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 1,
          invalid: 0,
          total: 1,
        });
        expect(specialMoveType).toBe(SpecialMoveType.IMPASS);
        expect(mockBlackPlayer.startSearch).toBeCalledTimes(4);
        expect(mockBlackPlayer.startPonder).toBeCalledTimes(4);
        expect(mockBlackPlayer.gameover).toBeCalledTimes(1);
        expect(mockBlackPlayer.stop).toBeCalledTimes(0);
        expect(mockBlackPlayer.close).toBeCalledTimes(1);
        expect(mockWhitePlayer.startSearch).toBeCalledTimes(4);
        expect(mockWhitePlayer.startPonder).toBeCalledTimes(4);
        expect(mockWhitePlayer.gameover).toBeCalledTimes(1);
        expect(mockWhitePlayer.stop).toBeCalledTimes(0);
        expect(mockWhitePlayer.close).toBeCalledTimes(1);
        expect(mockHandlers.onBeepShort).toBeCalledTimes(0);
        expect(mockHandlers.onBeepUnlimited).toBeCalledTimes(0);
        expect(mockHandlers.onStopBeep).toBeCalledTimes(17);
        expect(recordManager.record.usi).toBe(
          "position startpos moves 5d5c 5a5b 5e4d 5b4b 4d5e 4b4e+ 5e4e 3a3b",
        );
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  // 5五将棋では敵陣が1段しかなく、入玉宣言の条件 (敵陣に10枚以上) を満たすことができない。
  // そのため宣言勝ちが成立するケースは存在せず、宣言はどのルールでも反則負けになる。
  for (const jishogiRule of [JishogiRule.NONE, JishogiRule.TRY, JishogiRule.GENERAL24]) {
    it(`GameManager/declaration/black/rejected/${jishogiRule}`, () => {
      const sfen = "2k2/5/5/5/K1G2 b - 1";
      const mockBlackPlayer = createMockPlayer({
        [`position sfen ${sfen}`]: { usi: "5e5d" },
        [`position sfen ${sfen} moves 5e5d 3a2a`]: { usi: "win" },
      });
      const mockWhitePlayer = createMockPlayer({
        [`position sfen ${sfen} moves 5e5d`]: { usi: "3a2a" },
      });
      const mockPlayerBuilder = createMockPlayerBuilder({
        [playerURI01]: mockBlackPlayer,
        [playerURI02]: mockWhitePlayer,
      });
      const mockHandlers = createMockHandlers();
      const recordManager = new RecordManager();
      recordManager.resetBySFEN(sfen);

      return invoke(
        recordManager,
        mockHandlers,
        {
          ...gameSettings10m30s,
          startPosition: "current",
          jishogiRule,
        },
        mockPlayerBuilder,
        (gameResults, specialMoveType) => {
          expect(gameResults).toStrictEqual({
            player1: { name: "USI Engine 01", win: 0, winBlack: 0, winWhite: 0 },
            player2: { name: "USI Engine 02", win: 1, winBlack: 0, winWhite: 1 },
            draw: 0,
            invalid: 0,
            total: 1,
          });
          expect(specialMoveType).toBe(SpecialMoveType.FOUL_LOSE);
          expect(recordManager.record.usi).toBe(`position sfen ${sfen} moves 5e5d 3a2a`);
          expect(mockHandlers.onError).not.toBeCalled();
        },
      );
    });
  }

  it("GameManager/declaration/white/rejected", () => {
    // 後手玉が敵陣 (5段目) に入っていても宣言勝ちにはならない。
    const sfen = "K4/5/5/1G3/3k1 w - 1";
    const mockWhitePlayer = createMockPlayer({
      [`position sfen ${sfen}`]: { usi: "win" },
    });
    const mockBlackPlayer = createMockPlayer({});
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();
    recordManager.resetBySFEN(sfen);

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: "current",
        jishogiRule: JishogiRule.GENERAL27,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 1, winBlack: 1, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 0,
          invalid: 0,
          total: 1,
        });
        expect(specialMoveType).toBe(SpecialMoveType.FOUL_LOSE);
        expect(recordManager.record.usi).toBe(`position sfen ${sfen}`);
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/try/black", () => {
    // 先手玉が 1一 (後手玉の初期位置) に到達するとトライ勝ち
    const sfen = TRY_BLACK.sfen;
    const [m1, m2, m3] = TRY_BLACK.moves;
    const mockBlackPlayer = createMockPlayer({
      [`position sfen ${sfen}`]: { usi: m1 },
      [`position sfen ${sfen} moves ${m1} ${m2}`]: { usi: m3 },
    });
    const mockWhitePlayer = createMockPlayer({
      [`position sfen ${sfen} moves ${m1}`]: { usi: m2 },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();
    recordManager.resetBySFEN(sfen);

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: "current",
        jishogiRule: JishogiRule.TRY,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 1, winBlack: 1, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 0,
          invalid: 0,
          total: 1,
        });
        expect(specialMoveType).toBe(SpecialMoveType.TRY);
        expect(recordManager.record.usi).toBe(`position sfen ${sfen} moves ${m1} ${m2} ${m3}`);
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/try/black/disabled", () => {
    // トライルールが無効の場合は 1一 に到達しても対局が続く。
    const sfen = TRY_BLACK.sfen;
    const [m1, m2, m3] = TRY_BLACK.moves;
    const mockBlackPlayer = createMockPlayer({
      [`position sfen ${sfen}`]: { usi: m1 },
      [`position sfen ${sfen} moves ${m1} ${m2}`]: { usi: m3 },
    });
    const mockWhitePlayer = createMockPlayer({
      [`position sfen ${sfen} moves ${m1}`]: { usi: m2 },
      [`position sfen ${sfen} moves ${m1} ${m2} ${m3}`]: { usi: "resign" },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();
    recordManager.resetBySFEN(sfen);

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: "current",
        jishogiRule: JishogiRule.NONE,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(specialMoveType).toBe(SpecialMoveType.RESIGN);
        expect(gameResults.player1.win).toBe(1);
        expect(mockWhitePlayer.startSearch).toBeCalledTimes(2);
        expect(recordManager.record.usi).toBe(`position sfen ${sfen} moves ${m1} ${m2} ${m3}`);
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/try/white", () => {
    // 後手玉が 5五 (先手玉の初期位置) に到達するとトライ勝ち
    const sfen = TRY_WHITE.sfen;
    const [m1, m2, m3] = TRY_WHITE.moves;
    const mockBlackPlayer = createMockPlayer({
      [`position sfen ${sfen} moves ${m1}`]: { usi: m2 },
    });
    const mockWhitePlayer = createMockPlayer({
      [`position sfen ${sfen}`]: { usi: m1 },
      [`position sfen ${sfen} moves ${m1} ${m2}`]: { usi: m3 },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();
    recordManager.resetBySFEN(sfen);

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: "current",
        jishogiRule: JishogiRule.TRY,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 0, winBlack: 0, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 1, winBlack: 0, winWhite: 1 },
          draw: 0,
          invalid: 0,
          total: 1,
        });
        expect(specialMoveType).toBe(SpecialMoveType.TRY);
        expect(recordManager.record.usi).toBe(`position sfen ${sfen} moves ${m1} ${m2} ${m3}`);
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/illegal-try/white", () => {
    // 5筋の飛車で王手されている後手玉が 5五 に移動する (王手放置)
    const sfen = "R3K/5/5/k4/5 w - 1";
    const mockBlackPlayer = createMockPlayer({});
    const mockWhitePlayer = createMockPlayer({
      [`position sfen ${sfen}`]: { usi: "5d5e" }, // 王手放置
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();
    recordManager.resetBySFEN(sfen);

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: "current",
        jishogiRule: JishogiRule.TRY,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 1, winBlack: 1, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 0, winBlack: 0, winWhite: 0 },
          draw: 0,
          invalid: 0,
          total: 1,
        });
        expect(specialMoveType).toBe(SpecialMoveType.FOUL_LOSE);
        expect(recordManager.record.usi).toBe(`position sfen ${sfen}`);
        expect(mockHandlers.onError).toBeCalledTimes(1);
      },
    );
  });

  // 5五将棋の千日手は先手の負け
  function createRepetitionPlayers(prefix: string, moves: string[], firstColor: Color) {
    const black: { [usi: string]: MoveWithOption } = {};
    const white: { [usi: string]: MoveWithOption } = {};
    moves.forEach((move, i) => {
      const usi = i === 0 ? prefix : `${prefix} moves ${moves.slice(0, i).join(" ")}`;
      const color = i % 2 === 0 ? firstColor : reverseColor(firstColor);
      (color === Color.BLACK ? black : white)[usi] = { usi: move };
    });
    return { black: createMockPlayer(black), white: createMockPlayer(white) };
  }

  it("GameManager/repetition/completedByWhite", () => {
    // 12手目 (後手の着手) で初期局面が4回目の出現となり千日手が成立する。
    const players = createRepetitionPlayers("position startpos", REPETITION, Color.BLACK);
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: players.black,
      [playerURI02]: players.white,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();

    return invoke(
      recordManager,
      mockHandlers,
      gameSettings10m30s,
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 0, winBlack: 0, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 1, winBlack: 0, winWhite: 1 },
          draw: 0,
          invalid: 0,
          total: 1,
        });
        // 手番の先手が反則負け
        expect(specialMoveType).toBe(SpecialMoveType.FOUL_LOSE);
        expect(recordManager.record.usi).toBe(`position startpos moves ${REPETITION.join(" ")}`);
        expect(players.black.startSearch).toBeCalledTimes(6);
        expect(players.white.startSearch).toBeCalledTimes(6);
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/repetition/completedByBlack", () => {
    // 後手番の局面から開始し、12手目 (先手の着手) で開始局面が4回目の出現となり千日手が成立する。
    const sfen = "rbsgk/4p/5/P3R/KGSB1 w - 1";
    const moves = REPETITION.slice(1).concat(REPETITION[0]);
    const players = createRepetitionPlayers(`position sfen ${sfen}`, moves, Color.WHITE);
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: players.black,
      [playerURI02]: players.white,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();
    recordManager.resetBySFEN(sfen);

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: "current",
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 0, winBlack: 0, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 1, winBlack: 0, winWhite: 1 },
          draw: 0,
          invalid: 0,
          total: 1,
        });
        // 手番の後手の反則勝ち (= 先手の負け)
        expect(specialMoveType).toBe(SpecialMoveType.FOUL_WIN);
        expect(recordManager.record.usi).toBe(`position sfen ${sfen} moves ${moves.join(" ")}`);
        expect(players.black.startSearch).toBeCalledTimes(6);
        expect(players.white.startSearch).toBeCalledTimes(6);
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });

  it("GameManager/startPositionList/valid", () => {
    mockAPI.loadSFENFile.mockResolvedValueOnce([
      "position startpos moves 4e4d 2a2b 3e3d 1b1c",
      "position startpos moves 5d5c 1b1c 4e4d 2a2b",
      "position startpos moves 3e3d 2a2b 4e4d 1b1c",
      "position startpos moves 1e1d 2a2b 1d1c 5a5b",
    ]);
    const mockBlackPlayer = createMockPlayer({
      // 1st game (black)
      "position startpos moves 4e4d 2a2b 3e3d 1b1c": { usi: "2e1d" },
      // 2nd game (white)
      "position startpos moves 4e4d 2a2b 3e3d 1b1c 5d5c": {
        usi: "resign",
      },
      // 3rd game (black)
      "position startpos moves 5d5c 1b1c 4e4d 2a2b": {
        usi: "3e3d",
      },
      // 4th game (white)
      "position startpos moves 5d5c 1b1c 4e4d 2a2b 2e1d": {
        usi: "resign",
      },
    });
    const mockWhitePlayer = createMockPlayer({
      // 1st game (white)
      "position startpos moves 4e4d 2a2b 3e3d 1b1c 2e1d": {
        usi: "resign",
      },
      // 2nd game (black)
      "position startpos moves 4e4d 2a2b 3e3d 1b1c": { usi: "5d5c" },
      // 3rd game (white)
      "position startpos moves 5d5c 1b1c 4e4d 2a2b 3e3d": {
        usi: "resign",
      },
      // 4th game (black)
      "position startpos moves 5d5c 1b1c 4e4d 2a2b": {
        usi: "2e1d",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI01]: mockBlackPlayer,
      [playerURI02]: mockWhitePlayer,
    });
    const mockHandlers = createMockHandlers();
    const recordManager = new RecordManager();

    return invoke(
      recordManager,
      mockHandlers,
      {
        ...gameSettings10m30s,
        startPosition: "list",
        startPositionListFile: "test.sfen",
        startPositionListOrder: "sequential",
        repeat: 4,
      },
      mockPlayerBuilder,
      (gameResults, specialMoveType) => {
        expect(gameResults).toStrictEqual({
          player1: { name: "USI Engine 01", win: 2, winBlack: 2, winWhite: 0 },
          player2: { name: "USI Engine 02", win: 2, winBlack: 2, winWhite: 0 },
          draw: 0,
          invalid: 0,
          total: 4,
        });
        expect(specialMoveType).toBe(SpecialMoveType.RESIGN);
        expect(recordManager.record.metadata.getStandardMetadata(RecordMetadataKey.TITLE)).toBe(
          "連続対局 4/4",
        );
        expect(mockHandlers.onError).not.toBeCalled();
      },
    );
  });
});
