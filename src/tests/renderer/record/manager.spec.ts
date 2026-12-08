import { CommentBehavior, SearchCommentFormat } from "@/common/settings/comment.js";
import {
  Color,
  importKIF,
  InitialPositionSFEN,
  InitialPositionType,
  Move,
  PieceType,
  Record,
  RecordFormatType,
  RecordMetadataKey,
  SpecialMoveType,
  Square,
  formatPV,
  specialMove,
} from "tsshogi";
import { SCORE_MATE_INFINITE } from "@/common/game/usi.js";
import { SearchInfoSenderType } from "@/common/record/types.js";
import { RecordManager } from "@/renderer/record/manager.js";

describe("record/manager", () => {
  it("new", () => {
    const recordManager = new RecordManager();
    expect(recordManager.unsaved).toBeFalsy();
    expect(recordManager.record.position.sfen).toBe(InitialPositionSFEN.STANDARD);
    expect(recordManager.record.moves).toHaveLength(1);
    expect(recordManager.positionCounts.size).toBe(1);
    expect(recordManager.positionCounts.get(InitialPositionSFEN.STANDARD)).toBe(1);
  });

  // Web 版はリロード時に localStorage から読んだ棋譜をコンストラクタへ渡す。
  // 評価値はコメントとして保存されているので、この経路でも customData の復元が要る。
  it("new/withRecord", () => {
    const record = importKIF(`手合割：5五将棋
手数----指手---------消費時間--
   1 ４四金(45)   ( 0:00/00:00:00)
**評価値=80
`) as Record;
    const recordManager = new RecordManager(record);
    recordManager.changePly(1);
    expect(recordManager.record.current.customData).toStrictEqual({
      playerSearchInfo: { score: 80 },
    });
  });

  it("reset", () => {
    const recordManager = new RecordManager();
    recordManager.appendMove({ move: specialMove(SpecialMoveType.RESIGN) });
    expect(recordManager.record.moves).toHaveLength(2);
    expect(recordManager.unsaved).toBeTruthy();

    // 指定した局面 (SFEN) で初期化する。
    recordManager.resetBySFEN(InitialPositionSFEN.HANDICAP_4PIECES);
    expect(recordManager.record.position.sfen).toBe(InitialPositionSFEN.HANDICAP_4PIECES);
    expect(recordManager.record.moves).toHaveLength(1);
    expect(recordManager.unsaved).toBeFalsy();
    expect(recordManager.positionCounts.size).toBe(1);
    expect(recordManager.positionCounts.get(InitialPositionSFEN.HANDICAP_4PIECES)).toBe(1);

    // 1 手追加する。
    recordManager.appendMove({ move: specialMove(SpecialMoveType.RESIGN) });
    expect(recordManager.record.moves).toHaveLength(2);
    expect(recordManager.unsaved).toBeTruthy();

    // 指定した局面で初期化する。
    recordManager.resetByInitialPositionType(InitialPositionType.HANDICAP_ROOK);
    expect(recordManager.record.position.sfen).toBe(InitialPositionSFEN.HANDICAP_ROOK);
    expect(recordManager.record.moves).toHaveLength(1);
    expect(recordManager.unsaved).toBeFalsy();
    expect(recordManager.positionCounts.size).toBe(1);
    expect(recordManager.positionCounts.get(InitialPositionSFEN.HANDICAP_ROOK)).toBe(1);

    // 1 手追加する。
    recordManager.appendMove({
      move: new Move(new Square(1, 2), new Square(1, 3), false, Color.WHITE, PieceType.PAWN, null),
    });
    expect(recordManager.record.moves).toHaveLength(2);
    expect(recordManager.record.current.ply).toBe(1);
    expect(recordManager.unsaved).toBeTruthy();

    // 指し手をすべて削除する。
    recordManager.reset();
    expect(recordManager.record.position.sfen).toBe(InitialPositionSFEN.HANDICAP_ROOK);
    expect(recordManager.record.moves).toHaveLength(1);
    expect(recordManager.unsaved).toBeFalsy();
    expect(recordManager.positionCounts.size).toBe(1);
    expect(recordManager.positionCounts.get(InitialPositionSFEN.HANDICAP_ROOK)).toBe(1);

    // 1 手追加する。
    recordManager.appendMove({
      move: new Move(new Square(1, 2), new Square(1, 3), false, Color.WHITE, PieceType.PAWN, null),
    });
    expect(recordManager.record.moves).toHaveLength(2);
    expect(recordManager.record.current.ply).toBe(1);
    expect(recordManager.unsaved).toBeTruthy();

    // 現在の局面で初期化する。
    recordManager.resetByPosition(recordManager.record.position);
    expect(recordManager.record.position.sfen).toBe("1bsgk/5/4p/P4/KGSBR b - 1");
    expect(recordManager.record.moves).toHaveLength(1);
    expect(recordManager.unsaved).toBeTruthy();
    expect(recordManager.positionCounts.size).toBe(1);
    expect(recordManager.positionCounts.get("1bsgk/5/4p/P4/KGSBR b - 1")).toBe(1);
  });

  it("appendComment", () => {
    const recordManager = new RecordManager();
    recordManager.appendComment("aaa", CommentBehavior.INSERT);
    expect(recordManager.record.current.comment).toBe("aaa");
    expect(recordManager.unsaved).toBeTruthy();
    recordManager.appendComment("aaa", CommentBehavior.NONE);
    expect(recordManager.record.current.comment).toBe("aaa");
    recordManager.appendComment("bbb", CommentBehavior.INSERT);
    expect(recordManager.record.current.comment).toBe("bbb\naaa");
    recordManager.appendComment("ccc", CommentBehavior.APPEND);
    expect(recordManager.record.current.comment).toBe("bbb\naaa\nccc");
    recordManager.appendComment("ddd", CommentBehavior.OVERWRITE);
    expect(recordManager.record.current.comment).toBe("ddd");
    recordManager.appendComment("", CommentBehavior.INSERT);
    expect(recordManager.record.current.comment).toBe("ddd");
  });

  it("appendSearchComment", () => {
    const recordManager = new RecordManager();
    recordManager.appendSearchComment(
      SearchInfoSenderType.RESEARCHER,
      SearchCommentFormat.SHOGIHOME,
      {
        depth: 8,
        score: 158,
        nodes: 123456,
        pv: [
          new Move(new Square(4, 5), new Square(4, 4), false, Color.BLACK, PieceType.GOLD, null),
          new Move(new Square(2, 1), new Square(2, 2), false, Color.WHITE, PieceType.GOLD, null),
        ],
      },
      CommentBehavior.INSERT,
      {
        engineName: "Engine01",
      },
    );
    recordManager.appendSearchComment(
      SearchInfoSenderType.PLAYER,
      SearchCommentFormat.SHOGIHOME,
      {
        depth: 10,
        score: 210,
        nodes: 12345678,
        pv: [
          new Move(new Square(3, 5), new Square(3, 4), false, Color.BLACK, PieceType.SILVER, null),
          new Move(new Square(2, 1), new Square(2, 2), false, Color.WHITE, PieceType.GOLD, null),
        ],
      },
      CommentBehavior.INSERT,
    );
    expect(recordManager.record.current.comment).toBe(
      "先手有望\n*評価値=210\n*読み筋=▲３四銀△２二金\n*深さ=10\n*ノード数=12345678\n\n互角\n#評価値=158\n#読み筋=▲４四金△２二金\n#深さ=8\n#ノード数=123456\n#エンジン=Engine01\n",
    );
    expect(recordManager.unsaved).toBeTruthy();
  });

  it("appendSearchComment/mate", () => {
    const recordManager = new RecordManager();
    recordManager.appendSearchComment(
      SearchInfoSenderType.PLAYER,
      SearchCommentFormat.SHOGIHOME,
      { mate: 15 },
      CommentBehavior.APPEND,
      { engineName: "Engine01" },
    );
    recordManager.appendSearchComment(
      SearchInfoSenderType.RESEARCHER,
      SearchCommentFormat.SHOGIHOME,
      { mate: -SCORE_MATE_INFINITE },
      CommentBehavior.APPEND,
      { engineName: "Engine02" },
    );
    expect(recordManager.record.current.comment).toBe(
      "*詰み=先手勝ち:15手\n*エンジン=Engine01\n\n#詰み=後手勝ち\n#エンジン=Engine02\n",
    );
    expect(recordManager.unsaved).toBeTruthy();
  });

  it("appendSearchComment/third-party", () => {
    const recordManager = new RecordManager();
    const pv1 = [
      new Move(new Square(1, 2), new Square(1, 3), false, Color.WHITE, PieceType.PAWN, null),
      new Move(new Square(5, 2), new Square(5, 1), true, Color.BLACK, PieceType.PAWN, null),
    ];
    const pv2 = [
      new Move(PieceType.GOLD, new Square(2, 2), false, Color.BLACK, PieceType.GOLD, null),
      new Move(new Square(1, 1), new Square(1, 2), false, Color.WHITE, PieceType.KING, null),
    ];
    const pv3 = [
      new Move(new Square(5, 1), new Square(5, 4), true, Color.WHITE, PieceType.ROOK, null),
      new Move(PieceType.PAWN, new Square(5, 3), false, Color.BLACK, PieceType.PAWN, null),
    ];
    const searchInfo1 = { depth: 10, score: 210, nodes: 12345678, pv: pv1 };
    const searchInfo2 = { depth: 15, mate: 22, pv: pv2 };
    const searchInfo3 = { mate: -16, nodes: 123456, pv: pv3 };
    const searchInfo4 = { pv: pv3 };
    for (const format of [
      SearchCommentFormat.FLOODGATE,
      SearchCommentFormat.CSA3,
      SearchCommentFormat.SHOGIGUI,
    ]) {
      for (const sender of [SearchInfoSenderType.PLAYER, SearchInfoSenderType.RESEARCHER]) {
        recordManager.appendSearchComment(sender, format, searchInfo1, CommentBehavior.APPEND);
        recordManager.appendSearchComment(sender, format, searchInfo2, CommentBehavior.APPEND);
        recordManager.appendSearchComment(sender, format, searchInfo3, CommentBehavior.APPEND);
        recordManager.appendSearchComment(sender, format, searchInfo4, CommentBehavior.APPEND);
      }
    }
    expect(recordManager.record.current.comment).toBe(
      // Floodgate
      "* 210 -1213FU +5251TO\n" +
        "* 30000 +0022KI -1112OU\n" +
        "* -30000 -5154RY +0053FU\n" +
        "* 0 -5154RY +0053FU\n" +
        "* 210 -1213FU +5251TO\n" +
        "* 30000 +0022KI -1112OU\n" +
        "* -30000 -5154RY +0053FU\n" +
        "* 0 -5154RY +0053FU\n" +
        // CSA V3
        "* 210 -1213FU +5251TO #12345678\n" +
        "* 30000 +0022KI -1112OU\n" +
        "* -30000 -5154RY +0053FU #123456\n" +
        "* 0 -5154RY +0053FU\n" +
        "* 210 -1213FU +5251TO #12345678\n" +
        "* 30000 +0022KI -1112OU\n" +
        "* -30000 -5154RY +0053FU #123456\n" +
        "* 0 -5154RY +0053FU\n" +
        // ShogiGUI
        "*対局 深さ 10 ノード数 12345678 評価値 210 読み筋 △１三歩(12) ▲５一歩成(52)\n" +
        "*対局 深さ 15 評価値 30000 読み筋 ▲２二金打 △１二玉(11)\n" +
        "*対局 ノード数 123456 評価値 -30000 読み筋 △５四飛成(51) ▲５三歩打\n" +
        "*対局 読み筋 △５四飛成(51) ▲５三歩打\n" +
        "*解析 深さ 10 ノード数 12345678 評価値 210 読み筋 △１三歩(12) ▲５一歩成(52)\n" +
        "*解析 深さ 15 評価値 30000 読み筋 ▲２二金打 △１二玉(11)\n" +
        "*解析 ノード数 123456 評価値 -30000 読み筋 △５四飛成(51) ▲５三歩打\n" +
        "*解析 読み筋 △５四飛成(51) ▲５三歩打",
    );
  });

  describe("inCommentPVs", () => {
    // 4手目 (△１三歩) まで進めた先手番の局面
    const sfenBlack = "rbs1k/3g1/4p/PGS2/K2BR b - 5";
    // 5手目 (▲１四角) まで進めた後手番の局面
    const sfenWhite = "rbs1k/3g1/4p/PGS1B/K3R w - 6";

    it("standard", () => {
      const recordManager = new RecordManager();
      recordManager.importRecord(sfenBlack);
      recordManager.updateComment(`
#読み筋=▲２三銀△同　金▲１四角△２二金▲５三歩
*読み筋=▲５三歩△５二飛▲１四角`);
      const pvs = recordManager.inCommentPVs;
      expect(pvs).toHaveLength(2);
      expect(formatPV(recordManager.record.position, pvs[0])).toBe(
        "▲２三銀△同　金▲１四角△２二金▲５三歩",
      );
      expect(formatPV(recordManager.record.position, pvs[1])).toBe("▲５三歩△５二飛▲１四角");
    });

    it("floodgate", () => {
      const recordManager = new RecordManager();
      recordManager.importRecord(sfenBlack);
      recordManager.updateComment("* -800 +3423GI -2223KI +2514KA -2322KI +5453FU");
      const pvs = recordManager.inCommentPVs;
      expect(pvs).toHaveLength(1);
      expect(formatPV(recordManager.record.position, pvs[0])).toBe(
        "▲２三銀△同　金▲１四角△２二金▲５三歩",
      );
    });

    it("shogi-gui", () => {
      const recordManager = new RecordManager();
      recordManager.importRecord(sfenWhite);
      // 先頭の ▲１四角 は現局面に至る直前の指し手なので読み飛ばされる。
      recordManager.updateComment(
        "*対局 時間 00:00.8 深さ 22/28 ノード数 744743 評価値 88 読み筋 ▲１四角(25) △２三金(22) ▲５三歩(54) △５二飛(51) ▲４三金(44) △３二角(41) \n" +
          "*解析 0 △ 候補1 時間 00:00.0 深さ 32 ノード数 1 評価値 0 読み筋 △２三金(22) \n" +
          "*解析 0  候補2 時間 00:00.0 深さ 32 ノード数 1 評価値 0 読み筋 △２三金(22) \n",
      );
      const pvs = recordManager.inCommentPVs;
      expect(pvs).toHaveLength(3);
      expect(formatPV(recordManager.record.position, pvs[0])).toBe(
        "△２三金▲５三歩△５二飛▲４三金△３二角",
      );
      expect(formatPV(recordManager.record.position, pvs[1])).toBe("△２三金");
      expect(formatPV(recordManager.record.position, pvs[2])).toBe("△２三金");
    });

    it("piyo-shogi", () => {
      const recordManager = new RecordManager();
      recordManager.importRecord(sfenBlack);
      // 先頭の △１三歩 は現局面に至る直前の指し手なので読み飛ばされる。
      recordManager.updateComment("#指し手[4]△１三歩  ▲２三銀  △同金  ▲１四角  △２二金  ");
      expect(recordManager.inCommentPVs).toHaveLength(1);
      expect(formatPV(recordManager.record.position, recordManager.inCommentPVs[0])).toBe(
        "▲２三銀△同　金▲１四角△２二金",
      );
    });

    it("kishin-analytics", () => {
      const recordManager = new RecordManager();
      recordManager.importRecord(sfenWhite);
      recordManager.updateComment(
        "* Engine suisho Version Suisho5/YaneuraOu-V7.50 候補1 深さ 13/19 ノード数 596119 評価値 -47 読み筋 △２三金(22) ▲５三歩(54)\n" +
          "* Engine suisho Version Suisho5/YaneuraOu-V7.50 候補2 深さ 12/14 ノード数 596119 評価値 -46 読み筋 △５二飛(51) ▲５三歩(54) △２三金(22) ▲４三金(44)\n" +
          "* Engine suisho Version Suisho5/YaneuraOu-V7.50 候補3 深さ 12/19 ノード数 596119 評価値 -20 読み筋 △２三金(22) ▲２三角(14)",
      );
      const pvs = recordManager.inCommentPVs;
      expect(pvs).toHaveLength(3);
      expect(formatPV(recordManager.record.position, pvs[0])).toBe("△２三金▲５三歩");
      expect(formatPV(recordManager.record.position, pvs[1])).toBe("△５二飛▲５三歩△２三金▲４三金");
      expect(formatPV(recordManager.record.position, pvs[2])).toBe("△２三金▲同　角");
    });
  });

  it("setGameStartMetadata/csa-v2-time", () => {
    const recordManager = new RecordManager();
    recordManager.setGameStartMetadata({
      gameTitle: "New Game",
      blackName: "Player 1",
      whiteName: "Player 2",
      blackTimeLimit: { timeSeconds: 600, byoyomi: 30, increment: 0 },
      whiteTimeLimit: { timeSeconds: 600, byoyomi: 30, increment: 0 },
    });
    const metadata = recordManager.record.metadata;
    expect(metadata.getStandardMetadata(RecordMetadataKey.TITLE)).toBe("New Game");
    expect(metadata.getStandardMetadata(RecordMetadataKey.BLACK_NAME)).toBe("Player 1");
    expect(metadata.getStandardMetadata(RecordMetadataKey.WHITE_NAME)).toBe("Player 2");
    expect(metadata.getStandardMetadata(RecordMetadataKey.TIME_LIMIT)).toBe("10:00+30");
    expect(metadata.getStandardMetadata(RecordMetadataKey.BLACK_TIME_LIMIT)).toBeUndefined();
    expect(metadata.getStandardMetadata(RecordMetadataKey.WHITE_TIME_LIMIT)).toBeUndefined();
  });

  it("setGameStartMetadata/csa-v3-time", () => {
    const recordManager = new RecordManager();
    recordManager.setGameStartMetadata({
      blackTimeLimit: { timeSeconds: 300, byoyomi: 0, increment: 5 },
      whiteTimeLimit: { timeSeconds: 150, byoyomi: 0, increment: 5 },
    });
    const metadata = recordManager.record.metadata;
    expect(metadata.getStandardMetadata(RecordMetadataKey.TIME_LIMIT)).toBeUndefined();
    expect(metadata.getStandardMetadata(RecordMetadataKey.BLACK_TIME_LIMIT)).toBe("300+0+5");
    expect(metadata.getStandardMetadata(RecordMetadataKey.WHITE_TIME_LIMIT)).toBe("150+0+5");
  });

  it("appendMovesSilently", () => {
    const recordManager = new RecordManager();
    recordManager.appendMovesSilently([
      new Move(new Square(4, 5), new Square(4, 4), false, Color.BLACK, PieceType.GOLD, null),
      new Move(new Square(2, 1), new Square(2, 2), false, Color.WHITE, PieceType.GOLD, null),
    ]);
    expect(recordManager.record.current.ply).toBe(0);
    expect(recordManager.record.moves).toHaveLength(3);
    expect(recordManager.unsaved).toBeTruthy();
    expect(recordManager.positionCounts.size).toBe(3);
  });

  it("importRecord", () => {
    const recordManager = new RecordManager();
    expect(
      recordManager.importRecord(`手合割：5五将棋
手数----指手---------消費時間--
   1 ４四金(45)   ( 0:00/00:00:00)
   2 ２二金(21)   ( 0:00/00:00:00)
**評価値=80
*
*#評価値=-60
   3 ３四銀(35)   ( 0:00/00:00:00)
**詰み=先手勝ち
*
*#詰み=後手勝ち
   4 １三歩(12)   ( 0:00/00:00:00)
**詰み=先手勝ち:15手
*
*#詰み=後手勝ち:8手
`),
    ).toBeUndefined();
    recordManager.changePly(2);
    expect(recordManager.record.current.customData).toStrictEqual({
      playerSearchInfo: { score: 80 },
      researchInfo: { score: -60 },
    });
    recordManager.changePly(3);
    expect(recordManager.record.current.customData).toStrictEqual({
      playerSearchInfo: { mate: SCORE_MATE_INFINITE },
      researchInfo: { mate: -SCORE_MATE_INFINITE },
    });
    recordManager.changePly(4);
    expect(recordManager.record.current.customData).toStrictEqual({
      playerSearchInfo: { mate: 15 },
      researchInfo: { mate: -8 },
    });
    expect(recordManager.unsaved).toBeTruthy();
    expect(recordManager.positionCounts.size).toBe(5);

    expect(recordManager.importRecord(InitialPositionSFEN.TSUME_SHOGI)).toBeUndefined();
    expect(recordManager.record.position.sfen).toBe(InitialPositionSFEN.TSUME_SHOGI);
    expect(recordManager.record.moves).toHaveLength(1);
    expect(recordManager.unsaved).toBeTruthy();
    expect(recordManager.positionCounts.size).toBe(1);

    expect(
      recordManager.importRecord(
        `手合割：5五将棋
1 ４四金(45)
2 ２二金(21)
3 ３四銀(35)`,
        { markAsSaved: false },
      ),
    ).toBeUndefined();
    expect(recordManager.record.position.sfen).toBe(InitialPositionSFEN.STANDARD);
    expect(recordManager.record.moves).toHaveLength(4);
    expect(recordManager.unsaved).toBeTruthy();
    expect(recordManager.positionCounts.size).toBe(4);

    expect(
      recordManager.importRecord(
        `手合割：5五将棋
▲４四金    △２二金    ▲３四銀    △１三歩    ▲１四角`,
        { markAsSaved: true },
      ),
    ).toBeUndefined();
    expect(recordManager.record.position.sfen).toBe(InitialPositionSFEN.STANDARD);
    expect(recordManager.record.moves).toHaveLength(6);
    expect(recordManager.unsaved).toBeFalsy();
    expect(recordManager.positionCounts.size).toBe(6);

    expect(
      recordManager.importRecord(`手合割：5五将棋`, { type: RecordFormatType.SFEN }),
    ).toBeInstanceOf(Error);
    expect(recordManager.record.moves).toHaveLength(6);
    expect(recordManager.unsaved).toBeFalsy();
    expect(recordManager.positionCounts.size).toBe(6);
  });

  it("positionCounts", () => {
    const recordManager = new RecordManager();
    // 本譜と変化は4手目で同一局面に合流する (手順前後)。
    recordManager.importRecord(`手合割：5五将棋
▲４四金 △２二金 ▲３四銀 △１三歩 ▲１四角
変化：1手
▲３四銀 △２二金 ▲４四金 △１三歩 ▲５三歩`);
    expect(recordManager.positionCounts.size).toBe(9);
    for (const [sfen, count] of [
      [InitialPositionSFEN.STANDARD, 1],
      ["rbsgk/4p/5/PG3/K1SBR w - 1", 1],
      ["rbs1k/3gp/5/PGS2/K2BR w - 1", 2],
      ["rbs1k/3g1/4p/PGS2/K2BR b - 1", 2],
      ["rbs1k/3g1/4p/PGS1B/K3R w - 1", 1],
    ] as [string, unknown][]) {
      expect(recordManager.positionCounts.get(sfen)).toBe(count);
    }

    recordManager.changePly(3);
    recordManager.removeNextMove();
    expect(recordManager.positionCounts.size).toBe(8);
    for (const [sfen, count] of [
      [InitialPositionSFEN.STANDARD, 1],
      ["rbsgk/4p/5/PG3/K1SBR w - 1", 1],
      ["rbs1k/3gp/5/PGS2/K2BR w - 1", 2],
      ["rbs1k/3g1/4p/PGS2/K2BR b - 1", 1],
      ["rbs1k/3g1/4p/PGS1B/K3R w - 1", undefined],
    ] as [string, unknown][]) {
      expect(recordManager.positionCounts.get(sfen)).toBe(count);
    }
  });
});
