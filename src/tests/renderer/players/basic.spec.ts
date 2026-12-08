import * as uri from "@/common/uri.js";
import { BasicPlayer } from "@/renderer/players/basic.js";
import { Move, Record } from "tsshogi";
import { MATE_IN_1, WHITE_MATED_SFEN } from "@/tests/mock/minishogi.js";

const timeStates = {
  black: {
    timeMs: 250,
    byoyomi: 30,
    increment: 0,
  },
  white: {
    timeMs: 160,
    byoyomi: 0,
    increment: 5,
  },
};

describe("players/basic", () => {
  beforeAll(() => {
    // 思考ルーチンは Date.now() で思考時間を計るため、Date はフェイクにしない。
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it("randomPlayer", () => {
    const player = new BasicPlayer(uri.ES_BASIC_ENGINE_RANDOM);
    const record = new Record();
    const handler = {
      onMove: vi.fn(),
      onResign: vi.fn(),
      onWin: vi.fn(),
      onError: vi.fn(),
    };
    player.startSearch(record.position, record.usi, timeStates, handler);
    vi.runOnlyPendingTimers();
    expect(handler.onMove).toHaveBeenCalled();
    expect(handler.onResign).not.toHaveBeenCalled();
    expect(handler.onWin).not.toHaveBeenCalled();
    expect(handler.onError).not.toHaveBeenCalled();
    const result = handler.onMove.mock.calls[0][0] as Move;
    expect(record.position.isValidMove(result)).toBeTruthy();
  });

  it("legalMoveFromInitialPosition", () => {
    // 5五将棋の初期局面から合法手を指す (Lv.2 は時間制限まで探索する)。
    for (const playerURI of [
      uri.ES_BASIC_ENGINE_STATIC_ROOK_V1,
      uri.ES_BASIC_ENGINE_RANGING_ROOK_V1,
    ]) {
      const player = new BasicPlayer(playerURI);
      const record = new Record();
      const handler = {
        onMove: vi.fn(),
        onResign: vi.fn(),
        onWin: vi.fn(),
        onError: vi.fn(),
      };
      player.startSearch(record.position, record.usi, timeStates, handler);
      vi.runOnlyPendingTimers();
      expect(handler.onMove).toHaveBeenCalled();
      expect(handler.onResign).not.toHaveBeenCalled();
      const result = handler.onMove.mock.calls[0][0] as Move;
      expect(record.position.isValidMove(result)).toBeTruthy();
    }
  });

  it("specificMoves", () => {
    // 1手詰めの局面では Lv.1 と Lv.2 のどちらも唯一の詰め手を指す。
    const testCases = [
      { uri: uri.ES_BASIC_ENGINE_STATIC_ROOK_V1, sfen: MATE_IN_1.sfen, want: MATE_IN_1.move },
      { uri: uri.ES_BASIC_ENGINE_RANGING_ROOK_V1, sfen: MATE_IN_1.sfen, want: MATE_IN_1.move },
    ];
    for (let i = 0; i < 10; i++) {
      for (const testCase of testCases) {
        const player = new BasicPlayer(testCase.uri);
        const record = Record.newByUSI(`position sfen ${testCase.sfen}`) as Record;
        const handler = {
          onMove: vi.fn(),
          onResign: vi.fn(),
          onWin: vi.fn(),
          onError: vi.fn(),
        };
        player.startSearch(record.position, record.usi, timeStates, handler);
        vi.runOnlyPendingTimers();
        expect(handler.onMove).toHaveBeenCalled();
        expect(handler.onResign).not.toHaveBeenCalled();
        expect(handler.onWin).not.toHaveBeenCalled();
        expect(handler.onError).not.toHaveBeenCalled();
        const result = handler.onMove.mock.calls[0][0] as Move;
        expect(result.usi).toBe(testCase.want);
      }
    }
  });

  it("resign", () => {
    // 後手玉が詰んでいて合法手が無い局面ではすべてのエンジンが投了する。
    for (const playerURI of uri.ES_BASIC_ENGINE_LIST) {
      const player = new BasicPlayer(playerURI);
      const record = Record.newByUSI(`position sfen ${WHITE_MATED_SFEN}`) as Record;
      const handler = {
        onMove: vi.fn(),
        onResign: vi.fn(),
        onWin: vi.fn(),
        onError: vi.fn(),
      };
      player.startSearch(record.position, record.usi, timeStates, handler);
      vi.runOnlyPendingTimers();
      expect(handler.onMove).not.toHaveBeenCalled();
      expect(handler.onResign).toHaveBeenCalled();
      expect(handler.onWin).not.toHaveBeenCalled();
      expect(handler.onError).not.toHaveBeenCalled();
    }
  });
});
