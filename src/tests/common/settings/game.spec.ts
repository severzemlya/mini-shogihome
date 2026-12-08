import {
  GameSettings,
  JishogiRule,
  normalizeGameSettings,
  defaultGameSettings,
  validateGameSettings,
} from "@/common/settings/game.js";
import { InitialPositionType } from "tsshogi";
import * as uri from "@/common/uri.js";
import { SearchCommentFormat } from "@/common/settings/comment.js";

function baseGameSettings(): GameSettings {
  return {
    ...defaultGameSettings(),
    black: {
      name: "先手番",
      uri: uri.ES_HUMAN,
    },
    white: {
      name: "後手番",
      uri: uri.ES_HUMAN,
    },
    timeLimit: {
      timeSeconds: 0,
      byoyomi: 10,
      increment: 0,
    },
    repeat: 1,
    parallelism: 1,
    sprtEnabled: false,
  };
}

describe("settings/game", () => {
  it("defaultGameSettings/withAutoSaveDirectory", () => {
    const result = defaultGameSettings({ autoSaveDirectory: "/path/to/autosave" });
    expect(result.enableAutoSave).toBe(true);
    expect(result.autoSaveDirectory).toBe("/path/to/autosave");
    expect(result.startPositionSFEN).toBe("");
  });

  it("defaultGameSettings/withoutAutoSaveDirectory", () => {
    const result = defaultGameSettings();
    expect(result.enableAutoSave).toBe(false);
    expect(result.autoSaveDirectory).toBe("");
    expect(result.startPositionSFEN).toBe("");
  });

  it("defaultGameSettings/withEmptyAutoSaveDirectory", () => {
    const result = defaultGameSettings({ autoSaveDirectory: "" });
    expect(result.enableAutoSave).toBe(false);
    expect(result.autoSaveDirectory).toBe("");
    expect(result.startPositionSFEN).toBe("");
  });

  it("normalize", () => {
    const settings: GameSettings = {
      black: {
        name: "先手番",
        uri: uri.ES_HUMAN,
      },
      white: {
        name: "後手番",
        uri: uri.ES_USI_ENGINE_PREFIX + "test-engine",
        usi: {
          uri: uri.ES_USI_ENGINE_PREFIX + "test-engine",
          name: "Test Engine",
          defaultName: "test engine",
          author: "test author",
          path: "/path/to/test-engine",
          options: {
            USI_Hash: { name: "USI_Hash", type: "spin", order: 1 },
          },
          labels: {},
          enableEarlyPonder: false,
        },
      },
      timeLimit: {
        timeSeconds: 1234,
        byoyomi: 10,
        increment: 0,
      },
      startPosition: InitialPositionType.HANDICAP_2PIECES,
      startPositionSFEN: "",
      startPositionListFile: "",
      startPositionListOrder: "sequential",
      enableEngineTimeout: true,
      restartEngineOnCrash: false,
      humanIsFront: false,
      enableComment: false,
      enableAutoSave: false,
      autoSaveDirectory: "/path/to/autosave",
      repeat: 3,
      swapPlayers: false,
      parallelism: 1,
      maxMoves: 80,
      jishogiRule: JishogiRule.NONE,
      searchCommentFormat: SearchCommentFormat.SHOGIHOME,
      sprtEnabled: false,
      sprt: { elo0: 0, elo1: 3, alpha: 0.05, beta: 0.05, maxGames: 10000 },
    };
    const result = normalizeGameSettings(settings, { autoSaveDirectory: "/path/to/autosave/old" });
    expect(result).toStrictEqual(settings);

    const result2 = normalizeGameSettings(
      {
        ...settings,
        startPosition: "current",
        autoSaveDirectory: "",
      },
      { autoSaveDirectory: "/path/to/autosave/old" },
    );
    expect(result2).toStrictEqual({
      ...settings,
      startPosition: "current",
      autoSaveDirectory: "/path/to/autosave/old",
    });
  });

  it("normalize/jishogiRule", () => {
    // 5五将棋では入玉宣言のルール (24点法・27点法) を使用できないため「なし」に変換する。
    const settings = defaultGameSettings();
    expect(
      normalizeGameSettings({ ...settings, jishogiRule: JishogiRule.GENERAL24 }),
    ).toStrictEqual({ ...settings, jishogiRule: JishogiRule.NONE });
    expect(
      normalizeGameSettings({ ...settings, jishogiRule: JishogiRule.GENERAL27 }),
    ).toStrictEqual({ ...settings, jishogiRule: JishogiRule.NONE });
    // 不明な値も「なし」に変換する。
    expect(
      normalizeGameSettings({ ...settings, jishogiRule: "unknown" as JishogiRule }).jishogiRule,
    ).toBe(JishogiRule.NONE);
    // トライルールはそのまま維持する。
    expect(normalizeGameSettings({ ...settings, jishogiRule: JishogiRule.TRY }).jishogiRule).toBe(
      JishogiRule.TRY,
    );
    expect(normalizeGameSettings({ ...settings, jishogiRule: JishogiRule.NONE }).jishogiRule).toBe(
      JishogiRule.NONE,
    );
  });

  it("validateGameSettings/sfen-empty", () => {
    const settings: GameSettings = {
      ...baseGameSettings(),
      startPosition: "sfen",
      startPositionSFEN: "",
    };
    const result = validateGameSettings(settings);
    expect(result?.message).toBe("SFEN is empty.");
  });

  it("validateGameSettings/sfen-valid-simple", () => {
    const settings: GameSettings = {
      ...baseGameSettings(),
      startPosition: "sfen",
      startPositionSFEN: "rbsgk/4p/5/P4/KGSBR b - 1",
    };
    expect(validateGameSettings(settings)).toBeUndefined();
  });

  it("validateGameSettings/sfen-valid-usi-position", () => {
    const settings: GameSettings = {
      ...baseGameSettings(),
      startPosition: "sfen",
      startPositionSFEN: "position sfen rbsgk/4p/5/P4/KGSBR b - 1",
    };
    expect(validateGameSettings(settings)).toBeUndefined();
  });

  it("validateGameSettings/startPositionListPly-valid", () => {
    expect(
      validateGameSettings({ ...baseGameSettings(), startPositionListPly: undefined }),
    ).toBeUndefined();
    expect(
      validateGameSettings({ ...baseGameSettings(), startPositionListPly: 1 }),
    ).toBeUndefined();
    expect(
      validateGameSettings({ ...baseGameSettings(), startPositionListPly: 100 }),
    ).toBeUndefined();
  });

  it("validateGameSettings/startPositionListPly-invalid", () => {
    const check = (ply: unknown) =>
      validateGameSettings({
        ...baseGameSettings(),
        startPositionListPly: ply as number,
      });
    expect(check(0)?.message).toBe("Start position list ply must be a positive integer.");
    expect(check(-1)?.message).toBe("Start position list ply must be a positive integer.");
    expect(check(0.5)?.message).toBe("Start position list ply must be a positive integer.");
    expect(check("")?.message).toBe("Start position list ply must be a positive integer.");
  });

  it("validateGameSettings/sfen-invalid", () => {
    const settings: GameSettings = {
      ...baseGameSettings(),
      startPosition: "sfen",
      startPositionSFEN: "invalid sfen",
    };
    const result = validateGameSettings(settings);
    expect(result).toBeInstanceOf(Error);
    expect(result?.message).toContain("Invalid USI");
  });
});
