import api, { API } from "@/renderer/ipc/api.js";
import { CSAGameResult, CSASpecialMove } from "@/common/game/csa.js";
import { CSAProtocolVersion } from "@/common/settings/csa.js";
import {
  Color,
  InitialPositionSFEN,
  Move,
  PieceType,
  SpecialMoveType,
  Square,
  specialMove,
} from "tsshogi";
import { Clock } from "@/renderer/game/clock.js";
import {
  CSAGameManager,
  CSAGameState,
  onCSAGameResult,
  onCSAGameSummary,
  onCSAMove,
  onCSAStart,
} from "@/renderer/game/csa.js";
import { RecordManager } from "@/renderer/record/manager.js";
import {
  csaGameSettings,
  csaGameSummary,
  csaGameSummaryInvalidPosition,
  csaGameSummaryStandardShogiPosition,
  csaGameSummaryWithMsecTimeUnit,
  csaGameSummaryWithUnequalTimeConfig,
  playerURI,
} from "@/tests/mock/csa.js";
import {
  createErrorPlayerBuilder,
  createMockPlayer,
  createMockPlayerBuilder,
} from "@/tests/mock/player.js";
import { Mocked } from "vitest";
import { USIEngine } from "@/common/settings/usi.js";

vi.mock("@/renderer/ipc/api.js");

const mockAPI = api as Mocked<API>;

export function applyMockHandlers(manager: CSAGameManager) {
  const handlers = {
    onSaveRecord: vi.fn().mockReturnValue(Promise.resolve()),
    onGameNext: vi.fn(),
    onClosed: vi.fn(),
    onFlipBoard: vi.fn(),
    onPieceBeat: vi.fn(),
    onBeepShort: vi.fn(),
    onBeepUnlimited: vi.fn(),
    onStopBeep: vi.fn(),
    onError: vi.fn(),
  };
  manager
    .on("saveRecord", handlers.onSaveRecord)
    .on("gameNext", handlers.onGameNext)
    .on("closed", handlers.onClosed)
    .on("flipBoard", handlers.onFlipBoard)
    .on("pieceBeat", handlers.onPieceBeat)
    .on("beepShort", handlers.onBeepShort)
    .on("beepUnlimited", handlers.onBeepUnlimited)
    .on("stopBeep", handlers.onStopBeep)
    .on("error", handlers.onError);
  return handlers;
}

describe("game/csa", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("CSAGameManager/resign", async () => {
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValueOnce(sessionID);
    mockAPI.csaAgree.mockResolvedValueOnce();
    mockAPI.csaMove.mockResolvedValue();
    mockAPI.csaLogout.mockResolvedValueOnce();
    const mockPlayer = createMockPlayer({
      "position startpos": {
        usi: "5d5c",
        info: { score: 82, pv: ["1b1c", "4e4d", "2a2b"] },
      },
      "position startpos moves 5d5c 1b1c": {
        usi: "4e4d",
        info: { score: 78, pv: ["2a2b", "3e3d", "4a3b"] },
      },
      "position startpos moves 5d5c 1b1c 4e4d 2a2b": {
        usi: "resign",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI]: mockPlayer,
    });
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await manager.login(csaGameSettings, mockPlayerBuilder);
    expect(manager.state).toBe(CSAGameState.WAITING_LOGIN);
    expect(mockPlayerBuilder.build).toBeCalledTimes(1);
    expect(mockPlayer.readyNewGame).toBeCalledTimes(1);
    await vi.runAllTimersAsync();
    expect(manager.state).toBe(CSAGameState.READY);
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    expect(mockAPI.csaLogin.mock.calls[0][0]).toBe(csaGameSettings.server);
    expect(mockAPI.csaAgree).toBeCalledTimes(0);
    onCSAGameSummary(sessionID, csaGameSummary);
    expect(mockAPI.csaAgree).toBeCalledTimes(1);
    expect(mockAPI.csaMove).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(0);
    onCSAStart(sessionID, { black: { time: 600 }, white: { time: 600 } });
    expect(mockAPI.csaMove).toBeCalledTimes(1);
    expect(mockAPI.csaMove.mock.calls[0][0]).toBe(sessionID);
    expect(mockAPI.csaMove.mock.calls[0][1]).toBe("+5453FU");
    expect(mockPlayer.startSearch).toBeCalledTimes(1);
    expect(mockPlayer.startSearch.mock.calls[0][0].sfen).toBe(InitialPositionSFEN.STANDARD);
    expect(mockPlayer.startSearch.mock.calls[0][1]).toBe("position startpos");
    expect(mockPlayer.startSearch.mock.calls[0][2]).toEqual({
      black: { timeMs: 600e3, byoyomi: 30, increment: 0 },
      white: { timeMs: 600e3, byoyomi: 30, increment: 0 },
    });
    expect(mockPlayer.startPonder).toBeCalledTimes(0);
    onCSAMove(sessionID, "+5453FU", {
      black: { time: 590 },
      white: { time: 600 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(1);
    expect(mockPlayer.startSearch).toBeCalledTimes(1);
    expect(mockPlayer.startPonder).toBeCalledTimes(1);
    expect(mockPlayer.startPonder.mock.calls[0][0].sfen).toBe("rbsgk/4p/P4/5/KGSBR w - 1");
    expect(mockPlayer.startPonder.mock.calls[0][1]).toBe("position startpos moves 5d5c");
    expect(mockPlayer.startPonder.mock.calls[0][2]).toEqual({
      black: { timeMs: 590e3, byoyomi: 30, increment: 0 },
      white: { timeMs: 600e3, byoyomi: 30, increment: 0 },
    });
    onCSAMove(sessionID, "-1213FU", {
      black: { time: 590 },
      white: { time: 580 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaMove.mock.calls[1][0]).toBe(sessionID);
    expect(mockAPI.csaMove.mock.calls[1][1]).toBe("+4544KI");
    expect(mockPlayer.startSearch).toBeCalledTimes(2);
    expect(mockPlayer.startSearch.mock.calls[1][0].sfen).toBe("rbsgk/5/P3p/5/KGSBR b - 1");
    expect(mockPlayer.startSearch.mock.calls[1][1]).toBe("position startpos moves 5d5c 1b1c");
    expect(mockPlayer.startSearch.mock.calls[1][2]).toEqual({
      black: { timeMs: 590e3, byoyomi: 30, increment: 0 },
      white: { timeMs: 580e3, byoyomi: 30, increment: 0 },
    });
    expect(mockPlayer.startPonder).toBeCalledTimes(1);
    onCSAMove(sessionID, "+4544KI", {
      black: { time: 570 },
      white: { time: 580 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaResign).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(2);
    expect(mockPlayer.startPonder).toBeCalledTimes(2);
    expect(mockPlayer.startPonder.mock.calls[1][0].sfen).toBe("rbsgk/5/P3p/1G3/K1SBR w - 1");
    expect(mockPlayer.startPonder.mock.calls[1][1]).toBe("position startpos moves 5d5c 1b1c 4e4d");
    expect(mockPlayer.startPonder.mock.calls[1][2]).toEqual({
      black: { timeMs: 570e3, byoyomi: 30, increment: 0 },
      white: { timeMs: 580e3, byoyomi: 30, increment: 0 },
    });
    onCSAMove(sessionID, "-2122KI", {
      black: { time: 570 },
      white: { time: 560 },
    });
    expect(mockAPI.csaLogout).toBeCalledTimes(0);
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaResign).toBeCalledTimes(1);
    expect(mockPlayer.startSearch).toBeCalledTimes(3);
    expect(mockPlayer.startSearch.mock.calls[2][0].sfen).toBe("rbs1k/3g1/P3p/1G3/K1SBR b - 1");
    expect(mockPlayer.startSearch.mock.calls[2][1]).toBe(
      "position startpos moves 5d5c 1b1c 4e4d 2a2b",
    );
    expect(mockPlayer.startSearch.mock.calls[2][2]).toEqual({
      black: { timeMs: 570e3, byoyomi: 30, increment: 0 },
      white: { timeMs: 560e3, byoyomi: 30, increment: 0 },
    });
    expect(mockPlayer.startPonder).toBeCalledTimes(2);
    expect(mockPlayer.close).toBeCalledTimes(0);
    expect(mockHandlers.onClosed).toBeCalledTimes(0);
    onCSAGameResult(sessionID, CSASpecialMove.RESIGN, CSAGameResult.WIN);
    vi.runOnlyPendingTimers();
    expect(mockAPI.csaLogout).toBeCalledTimes(1);
    expect(mockAPI.csaLogout.mock.calls[0][0]).toBe(sessionID);
    expect(mockPlayerBuilder.build).toBeCalledTimes(1);
    expect(mockPlayer.readyNewGame).toBeCalledTimes(1);
    expect(mockPlayer.gameover).toBeCalledTimes(1);
    expect(mockPlayer.close).toBeCalledTimes(1);
    expect(mockHandlers.onClosed).toBeCalledTimes(1);
    expect(mockHandlers.onError).toBeCalledTimes(0);
    expect(recordManager.record.moves).toHaveLength(6);
    expect(recordManager.record.moves[1].comment).toBe(
      "互角\n*評価値=82\n*読み筋=△１三歩▲４四金△２二金\n*エンジン=me\n",
    );
    expect(recordManager.record.moves[2].comment).toBe("");
    expect(recordManager.record.moves[3].comment).toBe(
      "互角\n*評価値=78\n*読み筋=△２二金▲３四銀△３二角\n*エンジン=me\n",
    );
    expect(recordManager.record.moves[4].comment).toBe("");
    expect(recordManager.record.moves[5].move).toStrictEqual(specialMove(SpecialMoveType.RESIGN));
  });

  it("CSAGameManager/earlyPonder", async () => {
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValueOnce(sessionID);
    mockAPI.csaAgree.mockResolvedValueOnce();
    mockAPI.csaMove.mockResolvedValue();
    mockAPI.csaLogout.mockResolvedValueOnce();
    const mockPlayer = createMockPlayer({
      "position startpos": {
        usi: "5d5c",
        info: { score: 82, pv: ["1b1c", "4e4d", "2a2b"] },
      },
      "position startpos moves 5d5c 1b1c": {
        usi: "4e4d",
        info: { score: 78, pv: ["2a2b", "3e3d", "4a3b"] },
      },
      "position startpos moves 5d5c 1b1c 4e4d 2a2b": {
        usi: "resign",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI]: mockPlayer,
    });
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await manager.login(
      {
        ...csaGameSettings,
        player: {
          ...csaGameSettings.player,
          usi: {
            ...(csaGameSettings.player.usi as USIEngine),
            enableEarlyPonder: true,
          },
        },
      },
      mockPlayerBuilder,
    );
    expect(mockPlayerBuilder.build).toBeCalledTimes(1);
    expect(mockPlayer.readyNewGame).toBeCalledTimes(1);
    await vi.runAllTimersAsync();
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    expect(mockAPI.csaLogin.mock.calls[0][0]).toBe(csaGameSettings.server);
    expect(mockAPI.csaAgree).toBeCalledTimes(0);
    onCSAGameSummary(sessionID, csaGameSummary);
    expect(mockAPI.csaAgree).toBeCalledTimes(1);
    expect(mockAPI.csaMove).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(0);
    onCSAStart(sessionID, { black: { time: 600 }, white: { time: 600 } });
    expect(mockAPI.csaMove).toBeCalledTimes(1);
    expect(mockAPI.csaMove.mock.calls[0][0]).toBe(sessionID);
    expect(mockAPI.csaMove.mock.calls[0][1]).toBe("+5453FU");
    expect(mockPlayer.startSearch).toBeCalledTimes(1);
    expect(mockPlayer.startPonder).toBeCalledTimes(1); // start ponder immediately
    onCSAMove(sessionID, "+5453FU", {
      black: { time: 590 },
      white: { time: 600 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(1);
    expect(mockPlayer.startSearch).toBeCalledTimes(1);
    expect(mockPlayer.startPonder).toBeCalledTimes(2);
    onCSAMove(sessionID, "-1213FU", {
      black: { time: 590 },
      white: { time: 580 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaMove.mock.calls[1][0]).toBe(sessionID);
    expect(mockAPI.csaMove.mock.calls[1][1]).toBe("+4544KI");
    expect(mockPlayer.startSearch).toBeCalledTimes(2);
    expect(mockPlayer.startPonder).toBeCalledTimes(3); // start ponder immediately
    onCSAMove(sessionID, "+4544KI", {
      black: { time: 570 },
      white: { time: 580 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaResign).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(2);
    expect(mockPlayer.startPonder).toBeCalledTimes(4);
    onCSAMove(sessionID, "-2122KI", {
      black: { time: 570 },
      white: { time: 560 },
    });
    expect(mockAPI.csaLogout).toBeCalledTimes(0);
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaResign).toBeCalledTimes(1);
    expect(mockPlayer.startSearch).toBeCalledTimes(3);
    expect(mockPlayer.startPonder).toBeCalledTimes(4);
    expect(mockPlayer.close).toBeCalledTimes(0);
    expect(mockHandlers.onClosed).toBeCalledTimes(0);
    onCSAGameResult(sessionID, CSASpecialMove.RESIGN, CSAGameResult.WIN);
    vi.runOnlyPendingTimers();
    expect(mockAPI.csaLogout).toBeCalledTimes(1);
    expect(mockAPI.csaLogout.mock.calls[0][0]).toBe(sessionID);
    expect(mockPlayerBuilder.build).toBeCalledTimes(1);
    expect(mockPlayer.readyNewGame).toBeCalledTimes(1);
    expect(mockPlayer.gameover).toBeCalledTimes(1);
    expect(mockPlayer.close).toBeCalledTimes(1);
    expect(mockHandlers.onClosed).toBeCalledTimes(1);
    expect(mockHandlers.onError).toBeCalledTimes(0);
    expect(recordManager.record.moves).toHaveLength(6);
    expect(recordManager.record.moves[1].comment).toBe(
      "互角\n*評価値=82\n*読み筋=△１三歩▲４四金△２二金\n*エンジン=me\n",
    );
    expect(recordManager.record.moves[2].comment).toBe("");
    expect(recordManager.record.moves[3].comment).toBe(
      "互角\n*評価値=78\n*読み筋=△２二金▲３四銀△３二角\n*エンジン=me\n",
    );
    expect(recordManager.record.moves[4].comment).toBe("");
    expect(recordManager.record.moves[5].move).toStrictEqual(specialMove(SpecialMoveType.RESIGN));
  });

  it("CSAGameManager/resign/twice", async () => {
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValue(sessionID);
    mockAPI.csaAgree.mockResolvedValue();
    mockAPI.csaMove.mockResolvedValue();
    mockAPI.csaLogout.mockResolvedValue();
    const mockPlayer = createMockPlayer({
      "position startpos": {
        usi: "5d5c",
        info: { score: 82, pv: ["1b1c", "4e4d", "2a2b"] },
      },
      "position startpos moves 5d5c 1b1c": {
        usi: "4e4d",
        info: { score: 78, pv: ["2a2b", "3e3d", "4a3b"] },
      },
      "position startpos moves 5d5c 1b1c 4e4d 2a2b": {
        usi: "resign",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI]: mockPlayer,
    });
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await manager.login(
      {
        ...csaGameSettings,
        repeat: 2,
      },
      mockPlayerBuilder,
    );
    await vi.runAllTimersAsync();
    expect(mockHandlers.onGameNext).toBeCalledTimes(1);
    onCSAGameSummary(sessionID, csaGameSummary);
    onCSAStart(sessionID, { black: { time: 600 }, white: { time: 600 } });
    onCSAMove(sessionID, "+5453FU", {
      black: { time: 590 },
      white: { time: 600 },
    });
    onCSAMove(sessionID, "-1213FU", {
      black: { time: 590 },
      white: { time: 580 },
    });
    onCSAMove(sessionID, "+4544KI", {
      black: { time: 570 },
      white: { time: 580 },
    });
    onCSAMove(sessionID, "-2122KI", {
      black: { time: 570 },
      white: { time: 560 },
    });
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    onCSAGameResult(sessionID, CSASpecialMove.RESIGN, CSAGameResult.WIN);
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    await vi.runOnlyPendingTimersAsync();
    expect(mockHandlers.onGameNext).toBeCalledTimes(2);
    expect(mockHandlers.onClosed).toBeCalledTimes(0);
    expect(recordManager.record.moves).toHaveLength(6);
    expect(mockAPI.csaLogin).toBeCalledTimes(2);
    expect(mockAPI.csaAgree).toBeCalledTimes(1);
    onCSAGameSummary(sessionID, csaGameSummary);
    expect(mockAPI.csaAgree).toBeCalledTimes(2);
    onCSAStart(sessionID, { black: { time: 600 }, white: { time: 600 } });
    expect(recordManager.record.moves).toHaveLength(1);
    onCSAMove(sessionID, "+5453FU", {
      black: { time: 590 },
      white: { time: 600 },
    });
    onCSAMove(sessionID, "-1213FU", {
      black: { time: 590 },
      white: { time: 580 },
    });
    onCSAMove(sessionID, "+4544KI", {
      black: { time: 570 },
      white: { time: 580 },
    });
    onCSAMove(sessionID, "-2122KI", {
      black: { time: 570 },
      white: { time: 560 },
    });
    onCSAGameResult(sessionID, CSASpecialMove.RESIGN, CSAGameResult.WIN);
    vi.runOnlyPendingTimers();
    expect(mockAPI.csaLogout).toBeCalledTimes(2);
    expect(mockPlayerBuilder.build).toBeCalledTimes(1);
    expect(mockPlayer.readyNewGame).toBeCalledTimes(2);
    expect(mockPlayer.gameover).toBeCalledTimes(2);
    expect(mockPlayer.close).toBeCalledTimes(1);
    expect(mockHandlers.onGameNext).toBeCalledTimes(2);
    expect(mockHandlers.onClosed).toBeCalledTimes(1);
    expect(mockHandlers.onError).toBeCalledTimes(0);
    expect(recordManager.record.moves).toHaveLength(6);
  });

  it("CSAGameManager/resign/twice/restartEngineEveryGame", async () => {
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValue(sessionID);
    mockAPI.csaAgree.mockResolvedValue();
    mockAPI.csaMove.mockResolvedValue();
    mockAPI.csaLogout.mockResolvedValue();
    const mockPlayer = createMockPlayer({
      "position startpos": {
        usi: "5d5c",
        info: { score: 82, pv: ["1b1c", "4e4d", "2a2b"] },
      },
      "position startpos moves 5d5c 1b1c": {
        usi: "4e4d",
        info: { score: 78, pv: ["2a2b", "3e3d", "4a3b"] },
      },
      "position startpos moves 5d5c 1b1c 4e4d 2a2b": {
        usi: "resign",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI]: mockPlayer,
    });
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await manager.login(
      {
        ...csaGameSettings,
        repeat: 2,
        restartPlayerEveryGame: true,
        restartEngineOnCrash: false,
      },
      mockPlayerBuilder,
    );
    await vi.runAllTimersAsync();
    expect(mockPlayerBuilder.build).toBeCalledTimes(1);
    expect(mockHandlers.onGameNext).toBeCalledTimes(1);
    onCSAGameSummary(sessionID, csaGameSummary);
    onCSAStart(sessionID, { black: { time: 600 }, white: { time: 600 } });
    onCSAMove(sessionID, "+5453FU", {
      black: { time: 590 },
      white: { time: 600 },
    });
    onCSAMove(sessionID, "-1213FU", {
      black: { time: 590 },
      white: { time: 580 },
    });
    onCSAMove(sessionID, "+4544KI", {
      black: { time: 570 },
      white: { time: 580 },
    });
    onCSAMove(sessionID, "-2122KI", {
      black: { time: 570 },
      white: { time: 560 },
    });
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    onCSAGameResult(sessionID, CSASpecialMove.RESIGN, CSAGameResult.WIN);
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    await vi.runOnlyPendingTimersAsync();
    expect(mockPlayer.close).toBeCalledTimes(1); // 1局目終了後に close される。
    expect(mockPlayerBuilder.build).toBeCalledTimes(2); // 2局目開始時に build される。
    expect(mockHandlers.onGameNext).toBeCalledTimes(2);
    expect(mockHandlers.onClosed).toBeCalledTimes(0);
    expect(recordManager.record.moves).toHaveLength(6);
    expect(mockAPI.csaLogin).toBeCalledTimes(2);
    expect(mockAPI.csaAgree).toBeCalledTimes(1);
    onCSAGameSummary(sessionID, csaGameSummary);
    expect(mockAPI.csaAgree).toBeCalledTimes(2);
    onCSAStart(sessionID, { black: { time: 600 }, white: { time: 600 } });
    expect(recordManager.record.moves).toHaveLength(1);
    onCSAMove(sessionID, "+5453FU", {
      black: { time: 590 },
      white: { time: 600 },
    });
    onCSAMove(sessionID, "-1213FU", {
      black: { time: 590 },
      white: { time: 580 },
    });
    onCSAMove(sessionID, "+4544KI", {
      black: { time: 570 },
      white: { time: 580 },
    });
    onCSAMove(sessionID, "-2122KI", {
      black: { time: 570 },
      white: { time: 560 },
    });
    onCSAGameResult(sessionID, CSASpecialMove.RESIGN, CSAGameResult.WIN);
    vi.runOnlyPendingTimers();
    expect(mockAPI.csaLogout).toBeCalledTimes(2);
    expect(mockPlayerBuilder.build).toBeCalledTimes(2);
    expect(mockPlayer.readyNewGame).toBeCalledTimes(2);
    expect(mockPlayer.gameover).toBeCalledTimes(2);
    expect(mockPlayer.close).toBeCalledTimes(2);
    expect(mockHandlers.onGameNext).toBeCalledTimes(2);
    expect(mockHandlers.onClosed).toBeCalledTimes(1);
    expect(mockHandlers.onError).toBeCalledTimes(0);
    expect(recordManager.record.moves).toHaveLength(6);
  });

  it("CSAGameManager/unequal_time_config", async () => {
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValueOnce(sessionID);
    mockAPI.csaAgree.mockResolvedValueOnce();
    mockAPI.csaMove.mockResolvedValue();
    mockAPI.csaLogout.mockResolvedValueOnce();
    const mockPlayer = createMockPlayer({
      "position startpos": {
        usi: "5d5c",
        info: { score: 82, pv: ["1b1c", "4e4d", "2a2b"] },
      },
      "position startpos moves 5d5c 1b1c": {
        usi: "4e4d",
        info: { score: 78, pv: ["2a2b", "3e3d", "4a3b"] },
      },
      "position startpos moves 5d5c 1b1c 4e4d 2a2b": {
        usi: "resign",
      },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI]: mockPlayer,
    });
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await manager.login(csaGameSettings, mockPlayerBuilder);
    expect(mockPlayerBuilder.build).toBeCalledTimes(1);
    expect(mockPlayer.readyNewGame).toBeCalledTimes(1);
    await vi.runAllTimersAsync();
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    expect(mockAPI.csaLogin.mock.calls[0][0]).toBe(csaGameSettings.server);
    expect(mockAPI.csaAgree).toBeCalledTimes(0);
    onCSAGameSummary(sessionID, csaGameSummaryWithUnequalTimeConfig);
    expect(mockAPI.csaAgree).toBeCalledTimes(1);
    expect(mockAPI.csaMove).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(0);
    onCSAStart(sessionID, { black: { time: 305 }, white: { time: 610 } });
    expect(mockAPI.csaMove).toBeCalledTimes(1);
    expect(mockAPI.csaMove.mock.calls[0][0]).toBe(sessionID);
    expect(mockAPI.csaMove.mock.calls[0][1]).toBe("+5453FU");
    expect(mockPlayer.startSearch).toBeCalledTimes(1);
    expect(mockPlayer.startSearch.mock.calls[0][2]).toEqual({
      black: { timeMs: 305e3, byoyomi: 0, increment: 5 },
      white: { timeMs: 610e3, byoyomi: 0, increment: 10 },
    });
    expect(mockPlayer.startPonder).toBeCalledTimes(0);
    onCSAMove(sessionID, "+5453FU", {
      black: { time: 290 },
      white: { time: 600 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(1);
    expect(mockPlayer.startSearch).toBeCalledTimes(1);
    expect(mockPlayer.startPonder).toBeCalledTimes(1);
    expect(mockPlayer.startPonder.mock.calls[0][2]).toEqual({
      black: { timeMs: 290e3, byoyomi: 0, increment: 5 },
      white: { timeMs: 600e3, byoyomi: 0, increment: 10 },
    });
    onCSAMove(sessionID, "-1213FU", {
      black: { time: 290 },
      white: { time: 580 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaMove.mock.calls[1][0]).toBe(sessionID);
    expect(mockAPI.csaMove.mock.calls[1][1]).toBe("+4544KI");
    expect(mockPlayer.startSearch).toBeCalledTimes(2);
    expect(mockPlayer.startSearch.mock.calls[1][2]).toEqual({
      black: { timeMs: 290e3, byoyomi: 0, increment: 5 },
      white: { timeMs: 580e3, byoyomi: 0, increment: 10 },
    });
    expect(mockPlayer.startPonder).toBeCalledTimes(1);
    onCSAMove(sessionID, "+4544KI", {
      black: { time: 270 },
      white: { time: 580 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaResign).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(2);
    expect(mockPlayer.startPonder).toBeCalledTimes(2);
    expect(mockPlayer.startPonder.mock.calls[1][2]).toEqual({
      black: { timeMs: 270e3, byoyomi: 0, increment: 5 },
      white: { timeMs: 580e3, byoyomi: 0, increment: 10 },
    });
    onCSAMove(sessionID, "-2122KI", {
      black: { time: 270 },
      white: { time: 560 },
    });
    expect(mockAPI.csaLogout).toBeCalledTimes(0);
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaResign).toBeCalledTimes(1);
    expect(mockPlayer.startSearch).toBeCalledTimes(3);
    expect(mockPlayer.startSearch.mock.calls[2][2]).toEqual({
      black: { timeMs: 270e3, byoyomi: 0, increment: 5 },
      white: { timeMs: 560e3, byoyomi: 0, increment: 10 },
    });
    expect(mockPlayer.startPonder).toBeCalledTimes(2);
    expect(mockPlayer.close).toBeCalledTimes(0);
    expect(mockHandlers.onClosed).toBeCalledTimes(0);
    onCSAGameResult(sessionID, CSASpecialMove.RESIGN, CSAGameResult.WIN);
    vi.runOnlyPendingTimers();
    expect(mockAPI.csaLogout).toBeCalledTimes(1);
    expect(mockAPI.csaLogout.mock.calls[0][0]).toBe(sessionID);
    expect(mockPlayerBuilder.build).toBeCalledTimes(1);
    expect(mockPlayer.readyNewGame).toBeCalledTimes(1);
    expect(mockPlayer.gameover).toBeCalledTimes(1);
    expect(mockPlayer.close).toBeCalledTimes(1);
    expect(mockHandlers.onClosed).toBeCalledTimes(1);
    expect(mockHandlers.onError).toBeCalledTimes(0);
    expect(recordManager.record.moves).toHaveLength(6);
    expect(recordManager.record.moves[1].comment).toBe(
      "互角\n*評価値=82\n*読み筋=△１三歩▲４四金△２二金\n*エンジン=me\n",
    );
    expect(recordManager.record.moves[2].comment).toBe("");
    expect(recordManager.record.moves[3].comment).toBe(
      "互角\n*評価値=78\n*読み筋=△２二金▲３四銀△３二角\n*エンジン=me\n",
    );
    expect(recordManager.record.moves[4].comment).toBe("");
    expect(recordManager.record.moves[5].move).toStrictEqual(specialMove(SpecialMoveType.RESIGN));
  });

  describe("CSAGameManager/gameResult", () => {
    // 自分は先手 (csaGameSummary.myColor = BLACK)。
    // movesBeforeResult: 終局までに指された手数 (0: 先手番で終局, 1: 後手番で終局)
    const cases = [
      // 5五将棋では千日手は先手の負けとなる。
      // 先手番で千日手が成立し、先手 (自分) の負け。
      [CSASpecialMove.SENNICHITE, CSAGameResult.LOSE, 0, SpecialMoveType.FOUL_LOSE],
      // 後手番で千日手が成立し、先手 (自分) の負け。
      [CSASpecialMove.SENNICHITE, CSAGameResult.LOSE, 1, SpecialMoveType.FOUL_WIN],
      // 勝敗が逆の場合もサーバーの判定に従う。
      [CSASpecialMove.SENNICHITE, CSAGameResult.WIN, 0, SpecialMoveType.FOUL_WIN],
      [CSASpecialMove.SENNICHITE, CSAGameResult.WIN, 1, SpecialMoveType.FOUL_LOSE],
      // サーバーが引き分けを通知した場合は千日手として記録する。
      [CSASpecialMove.SENNICHITE, CSAGameResult.DRAW, 0, SpecialMoveType.REPETITION_DRAW],
      [CSASpecialMove.SENNICHITE, CSAGameResult.DRAW, 1, SpecialMoveType.REPETITION_DRAW],
      [CSASpecialMove.SENNICHITE, CSAGameResult.CHUDAN, 1, SpecialMoveType.REPETITION_DRAW],
      [CSASpecialMove.OUTE_SENNICHITE, CSAGameResult.WIN, 1, SpecialMoveType.FOUL_LOSE],
      [CSASpecialMove.OUTE_SENNICHITE, CSAGameResult.LOSE, 0, SpecialMoveType.FOUL_LOSE],
      [CSASpecialMove.ILLEGAL_MOVE, CSAGameResult.LOSE, 1, SpecialMoveType.FOUL_WIN],
      [CSASpecialMove.RESIGN, CSAGameResult.WIN, 1, SpecialMoveType.RESIGN],
      [CSASpecialMove.TIME_UP, CSAGameResult.LOSE, 0, SpecialMoveType.TIMEOUT],
    ] as const;

    it.each(cases)("%s/%s/moves=%d", async (move, gameResult, movesBeforeResult, expected) => {
      const sessionID = Math.floor(Math.random() * 1000) + 1;
      mockAPI.csaLogin.mockResolvedValueOnce(sessionID);
      mockAPI.csaAgree.mockResolvedValueOnce();
      mockAPI.csaMove.mockResolvedValue();
      mockAPI.csaLogout.mockResolvedValueOnce();
      const mockPlayer = createMockPlayer({
        "position startpos": { usi: "5d5c" },
      });
      const mockPlayerBuilder = createMockPlayerBuilder({
        [playerURI]: mockPlayer,
      });
      const recordManager = new RecordManager();
      const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
      const mockHandlers = applyMockHandlers(manager);
      await manager.login(csaGameSettings, mockPlayerBuilder);
      await vi.runAllTimersAsync();
      onCSAGameSummary(sessionID, csaGameSummary);
      onCSAStart(sessionID, { black: { time: 600 }, white: { time: 600 } });
      if (movesBeforeResult === 1) {
        onCSAMove(sessionID, "+5453FU", { black: { time: 590 }, white: { time: 600 } });
      }
      expect(recordManager.record.position.color).toBe(
        movesBeforeResult === 0 ? Color.BLACK : Color.WHITE,
      );
      onCSAGameResult(sessionID, move, gameResult);
      vi.runOnlyPendingTimers();
      expect(mockHandlers.onError).toBeCalledTimes(0);
      expect(recordManager.record.moves).toHaveLength(movesBeforeResult + 2);
      expect(recordManager.record.current.move).toStrictEqual(specialMove(expected));
      expect(mockPlayer.gameover).toBeCalledTimes(1);
      expect(mockAPI.csaLogout).toBeCalledTimes(1);
      expect(mockHandlers.onClosed).toBeCalledTimes(1);
    });
  });

  it("CSAGameManager/invalidPosition", async () => {
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValueOnce(sessionID);
    mockAPI.csaLogout.mockResolvedValueOnce();
    const mockPlayer = createMockPlayer({});
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI]: mockPlayer,
    });
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await manager.login(csaGameSettings, mockPlayerBuilder);
    await vi.runAllTimersAsync();
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    expect(mockAPI.csaLogin.mock.calls[0][0]).toBe(csaGameSettings.server);
    expect(mockAPI.csaAgree).toBeCalledTimes(0);
    onCSAGameSummary(sessionID, csaGameSummaryInvalidPosition);
    expect(mockAPI.csaAgree).toBeCalledTimes(0);
    expect(mockAPI.csaLogout).toBeCalledTimes(1);
    expect(mockHandlers.onError).toBeCalledTimes(1);
  });

  it("CSAGameManager/standardShogiPosition", async () => {
    // 9x9 の Game_Summary を受け取った場合は対局に同意せずにログアウトする。
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValueOnce(sessionID);
    mockAPI.csaLogout.mockResolvedValueOnce();
    const mockPlayer = createMockPlayer({});
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI]: mockPlayer,
    });
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await manager.login(csaGameSettings, mockPlayerBuilder);
    await vi.runAllTimersAsync();
    expect(mockAPI.csaAgree).toBeCalledTimes(0);
    onCSAGameSummary(sessionID, csaGameSummaryStandardShogiPosition);
    expect(mockAPI.csaAgree).toBeCalledTimes(0);
    expect(mockAPI.csaLogout).toBeCalledTimes(1);
    expect(mockHandlers.onError).toBeCalledTimes(1);
    expect(mockHandlers.onClosed).toBeCalledTimes(1);
    expect(manager.state).toBe(CSAGameState.OFFLINE);
  });

  it("CSAGameManager/initialMoves", async () => {
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValueOnce(sessionID);
    mockAPI.csaAgree.mockResolvedValueOnce();
    mockAPI.csaMove.mockResolvedValue();
    mockAPI.csaLogout.mockResolvedValueOnce();
    const mockPlayer = createMockPlayer({
      "position startpos moves 5d5c 1b1c 4e4d 2a2b": {
        usi: "3e3d",
      },
      "position startpos moves 5d5c 1b1c 4e4d 2a2b 3e3d 4a3b": { usi: "2e1d" },
      "position startpos moves 5d5c 1b1c 4e4d 2a2b 3e3d 4a3b 2e1d 3b4a": { usi: "resign" },
    });
    const mockPlayerBuilder = createMockPlayerBuilder({
      [playerURI]: mockPlayer,
    });
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await manager.login(csaGameSettings, mockPlayerBuilder);
    await vi.runAllTimersAsync();
    expect(mockAPI.csaLogin).toBeCalledTimes(1);
    expect(mockAPI.csaLogin.mock.calls[0][0]).toBe(csaGameSettings.server);
    expect(mockAPI.csaAgree).toBeCalledTimes(0);
    onCSAGameSummary(sessionID, {
      ...csaGameSummary,
      position: `\
P1-HI-KA-GI-KI-OU
P2 *  *  *  * -FU
P3 *  *  *  *  * 
P4+FU *  *  *  * 
P5+OU+KI+GI+KA+HI
P+
P-
+
+5453FU,T5
-1213FU,T5
+4544KI,T5
`,
    });
    expect(mockAPI.csaAgree).toBeCalledTimes(1);
    expect(mockAPI.csaMove).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(0);
    onCSAStart(sessionID, { black: { time: 590 }, white: { time: 595 } });
    expect(mockAPI.csaMove).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(0);
    expect(mockPlayer.startPonder).toBeCalledTimes(1);
    onCSAMove(sessionID, "-2122KI", {
      black: { time: 585 },
      white: { time: 588 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(1);
    expect(mockAPI.csaMove.mock.calls[0][0]).toBe(sessionID);
    expect(mockAPI.csaMove.mock.calls[0][1]).toBe("+3534GI");
    expect(mockPlayer.startSearch).toBeCalledTimes(1);
    expect(mockPlayer.startPonder).toBeCalledTimes(1);
    onCSAMove(sessionID, "+3534GI", {
      black: { time: 585 },
      white: { time: 588 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(1);
    expect(mockPlayer.startSearch).toBeCalledTimes(1);
    expect(mockPlayer.startPonder).toBeCalledTimes(2);
    onCSAMove(sessionID, "-4132KA", {
      black: { time: 585 },
      white: { time: 585 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaMove.mock.calls[1][0]).toBe(sessionID);
    expect(mockAPI.csaMove.mock.calls[1][1]).toBe("+2514KA");
    expect(mockPlayer.startSearch).toBeCalledTimes(2);
    expect(mockPlayer.startPonder).toBeCalledTimes(2);
    onCSAMove(sessionID, "+2514KA", {
      black: { time: 570 },
      white: { time: 585 },
    });
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaResign).toBeCalledTimes(0);
    expect(mockPlayer.startSearch).toBeCalledTimes(2);
    expect(mockPlayer.startPonder).toBeCalledTimes(3);
    onCSAMove(sessionID, "-3241KA", {
      black: { time: 570 },
      white: { time: 560 },
    });
    expect(mockAPI.csaLogout).toBeCalledTimes(0);
    expect(mockAPI.csaMove).toBeCalledTimes(2);
    expect(mockAPI.csaResign).toBeCalledTimes(1);
    expect(mockPlayer.startSearch).toBeCalledTimes(3);
    expect(mockPlayer.startPonder).toBeCalledTimes(3);
    expect(mockPlayer.close).toBeCalledTimes(0);
    expect(mockHandlers.onClosed).toBeCalledTimes(0);
    onCSAGameResult(sessionID, CSASpecialMove.RESIGN, CSAGameResult.WIN);
    vi.runOnlyPendingTimers();
    expect(mockAPI.csaLogout).toBeCalledTimes(1);
    expect(mockAPI.csaLogout.mock.calls[0][0]).toBe(sessionID);
    expect(mockPlayer.close).toBeCalledTimes(1);
    expect(mockHandlers.onClosed).toBeCalledTimes(1);
    expect(mockHandlers.onError).toBeCalledTimes(0);
    expect(recordManager.record.moves).toHaveLength(10);
    expect(recordManager.record.moves[9].move).toStrictEqual(specialMove(SpecialMoveType.RESIGN));
  });

  it("CSAGameManager/engineLaunchError", async () => {
    const sessionID = Math.floor(Math.random() * 1000) + 1;
    mockAPI.csaLogin.mockResolvedValueOnce(sessionID);
    mockAPI.csaAgree.mockResolvedValueOnce();
    mockAPI.csaMove.mockResolvedValue();
    mockAPI.csaLogout.mockResolvedValueOnce();
    const mockPlayerBuilder = createErrorPlayerBuilder();
    const recordManager = new RecordManager();
    const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
    const mockHandlers = applyMockHandlers(manager);
    await expect(manager.login(csaGameSettings, mockPlayerBuilder)).rejects.toThrow();
    expect(manager.state).toBe(CSAGameState.OFFLINE);
    expect(mockHandlers.onGameNext).toBeCalledTimes(0);
    expect(mockHandlers.onClosed).toBeCalledTimes(0);
  });

  describe("CSAGameManager/onPlayerMove", () => {
    mockAPI.csaMove.mockResolvedValue();
    const recordManager = new RecordManager();
    const move = new Move(
      new Square(5, 4),
      new Square(5, 3),
      false,
      Color.BLACK,
      PieceType.PAWN,
      null,
    );
    const info = {
      usi: "",
      score: 159,
      pv: [
        new Move(new Square(1, 2), new Square(1, 3), false, Color.WHITE, PieceType.PAWN, null),
        new Move(new Square(5, 3), new Square(5, 2), false, Color.BLACK, PieceType.PAWN, null),
        new Move(
          new Square(5, 1),
          new Square(5, 2),
          false,
          Color.WHITE,
          PieceType.ROOK,
          PieceType.PAWN,
        ),
      ],
    };

    it("standard", () => {
      const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
      manager["_settings"].server.protocolVersion = CSAProtocolVersion.V121;
      manager["onPlayerMove"](move, info);
      expect(mockAPI.csaMove).toBeCalledTimes(1);
      expect(mockAPI.csaMove).toBeCalledWith(0, "+5453FU", undefined, undefined);
    });

    it("floodgate", () => {
      const manager = new CSAGameManager(recordManager, new Clock(), new Clock());
      manager["_settings"].server.protocolVersion = CSAProtocolVersion.V121_FLOODGATE;
      manager["onPlayerMove"](move, info);
      expect(mockAPI.csaMove).toBeCalledTimes(1);
      expect(mockAPI.csaMove).toBeCalledWith(0, "+5453FU", 159, "-1213FU +5352FU -5152HI");
    });
  });

  describe("parseElapsedMs", () => {
    // 消費時間は CSA 棋譜形式に準拠するため常に秒であり、Time_Unit の影響を受けない。
    it.each([
      { summary: csaGameSummary, data: "+5453FU,T12", expected: 12e3 },
      { summary: csaGameSummary, data: "+5453FU,T0", expected: 0 },
      // CSA V3 の小数表記
      { summary: csaGameSummary, data: "+5453FU,T1.5", expected: 1500 },
      { summary: csaGameSummary, data: "-1213FU,T0.125", expected: 125 },
      // 小数点以下の桁は無くても良い。
      { summary: csaGameSummary, data: "+5453FU,T3.", expected: 3e3 },
      // 単位時間がミリ秒でも解釈は変わらない。
      { summary: csaGameSummaryWithMsecTimeUnit, data: "+5453FU,T12", expected: 12e3 },
      { summary: csaGameSummaryWithMsecTimeUnit, data: "+5453FU,T1.5", expected: 1500 },
      // 消費時間を伴わない場合
      { summary: csaGameSummary, data: "+5453FU", expected: 0 },
    ])(
      "$data (timeUnitMs=$summary.players.black.time.timeUnitMs)",
      ({ summary, data, expected }) => {
        const manager = new CSAGameManager(new RecordManager(), new Clock(), new Clock());
        manager["gameSummary"] = summary;
        expect(manager["parseElapsedMs"](data)).toBe(expected);
      },
    );
  });
});
