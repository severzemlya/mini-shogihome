// 5五将棋では盤外になる座標 (9x9 の棋譜や通信対局サーバーのデータ) を、黙って読み飛ばしたり
// 別のマスに読み替えたりせず、エラーとして扱うことを確かめる。
import {
  exportJKFString,
  importCSA,
  importJKFString,
  importKI2,
  importKIF,
  InitialPositionSFEN,
  Move,
  parseCSAMove,
  PieceType,
  Position,
  Record,
  Square,
} from "tsshogi";

// 5五将棋の CSA サーバーを想定した Game_Summary の局面 (P1〜P5 の 5 列)。
const csa5x5Position = [
  "P1-HI-KA-GI-KI-OU",
  "P2 *  *  *  * -FU",
  "P3 *  *  *  *  * ",
  "P4+FU *  *  *  * ",
  "P5+OU+KI+GI+KA+HI",
  "P+",
  "P-",
  "+",
  "+5453FU,T12",
  "-1213FU,T6",
  "+4544KI,T5",
  "-2122KI,T7",
].join("\n");

// 本将棋 (9x9) の CSA サーバー (Floodgate など) が送ってくる局面。
const csa9x9Board = [
  "P1-KY-KE-GI-KI-OU-KI-GI-KE-KY",
  "P2 * -HI *  *  *  *  * -KA * ",
  "P3-FU-FU-FU-FU-FU-FU-FU-FU-FU",
  "P4 *  *  *  *  *  *  *  *  * ",
  "P5 *  *  *  *  *  *  *  *  * ",
  "P6 *  *  *  *  *  *  *  *  * ",
  "P7+FU+FU+FU+FU+FU+FU+FU+FU+FU",
  "P8 * +KA *  *  *  *  * +HI * ",
  "P9+KY+KE+GI+KI+OU+KI+GI+KE+KY",
  "P+",
  "P-",
  "+",
];

describe("minishogi/strict parsing", () => {
  describe("CSA", () => {
    it("5x5 の局面と指し手を読み込む", () => {
      const record = importCSA(csa5x5Position) as Record;
      expect(record).toBeInstanceOf(Record);
      expect(record.initialPosition.sfen).toBe(InitialPositionSFEN.STANDARD);
      expect(record.moves.slice(1).map((node) => (node.move as Move).usi)).toEqual([
        "5d5c",
        "1b1c",
        "4e4d",
        "2a2b",
      ]);
      expect(record.moves.slice(1).map((node) => node.elapsedMs)).toEqual([
        12000, 6000, 5000, 7000,
      ]);
    });

    it("PI は 5五将棋の初期局面", () => {
      const record = importCSA("PI\n+\n") as Record;
      expect(record.initialPosition.sfen).toBe(InitialPositionSFEN.STANDARD);
    });

    it("9x9 の局面 (指し手無し) を空の盤として受け入れない", () => {
      const record = importCSA(csa9x9Board.join("\n"));
      expect(record).toBeInstanceOf(Error);
      expect((record as Error).message).toContain("P1-KY-KE-GI-KI-OU-KI-GI-KE-KY");
    });

    it("9x9 の局面と指し手", () => {
      const record = importCSA([...csa9x9Board, "+7776FU", "-3334FU"].join("\n"));
      expect(record).toBeInstanceOf(Error);
    });

    it("6 段目以降の行", () => {
      const lines = csa5x5Position.split("\n");
      lines.splice(5, 0, "P6 *  *  *  *  * ");
      expect(importCSA(lines.join("\n"))).toBeInstanceOf(Error);
    });

    it("列数の違う行", () => {
      // 4 列しかない
      const record = importCSA(csa5x5Position.replace("P3 *  *  *  *  * ", "P3 *  *  *  * "));
      expect(record).toBeInstanceOf(Error);
    });

    it("PI の駒落ち", () => {
      // 5一飛を落とす (飛車落ち)
      const record = importCSA("PI51HI\n-\n") as Record;
      expect(record).toBeInstanceOf(Record);
      expect(record.initialPosition.sfen).toBe("1bsgk/4p/5/P4/KGSBR w - 1");
      // 9x9 の飛車落ち・角落ち: 8二と2二は 5x5 の盤外または別の駒のマス
      expect(importCSA("PI82HI22KA\n-\n")).toBeInstanceOf(Error);
      // 駒の名前が合わない (5一は飛車)
      expect(importCSA("PI51KA\n-\n")).toBeInstanceOf(Error);
      // 盤外
      expect(importCSA("PI71HI\n-\n")).toBeInstanceOf(Error);
    });

    it("P+ / P- の駒", () => {
      const record = importCSA("P-11OU\nP+55OU00FU\n+\n") as Record;
      expect(record).toBeInstanceOf(Record);
      expect(record.initialPosition.sfen).toBe("4k/5/5/5/K4 b P 1");
      expect(importCSA("P-11OU\nP+55OU77FU\n+\n")).toBeInstanceOf(Error);
      expect(importCSA("P-11OU\nP+55OU60FU\n+\n")).toBeInstanceOf(Error);
    });

    it("5五将棋に無い駒 (香・桂とその成駒)", () => {
      // 盤上の駒 (P1〜P5 の行)
      const withLance = csa5x5Position.replace("P3 *  *  *  *  * ", "P3 *  * -KY *  * ");
      expect(importCSA(withLance)).toBeInstanceOf(Error);
      const withKnight = csa5x5Position.replace("P3 *  *  *  *  * ", "P3 *  * +KE *  * ");
      expect(importCSA(withKnight)).toBeInstanceOf(Error);
      // P+ / P- の盤上の駒
      expect(importCSA("P-11OU\nP+55OU33NY\n+\n")).toBeInstanceOf(Error);
      expect(importCSA("P-11OU\nP+55OU33NK\n+\n")).toBeInstanceOf(Error);
      // P+ / P- の持ち駒
      expect(importCSA("P-11OU\nP+55OU00KY\n+\n")).toBeInstanceOf(Error);
      expect(importCSA("P-11OU00KE\nP+55OU\n+\n")).toBeInstanceOf(Error);
      // 打つ手
      expect(importCSA("PI\n+\n+0033KY\n")).toBeInstanceOf(Error);
      expect(importCSA("PI\n+\n+0033KE\n")).toBeInstanceOf(Error);
      expect(parseCSAMove(new Position(), "+0033KY")).toBeInstanceOf(Error);
    });

    it("持ち駒にできない駒", () => {
      // 持ち駒にできるのは FU / GI / KI / KA / HI だけ
      const record = importCSA("P-11OU\nP+55OU00FU00GI00KI00KA00HI\n+\n") as Record;
      expect(record).toBeInstanceOf(Record);
      expect(record.initialPosition.sfen).toBe("4k/5/5/5/K4 b RBGSP 1");
      expect(importCSA("P-11OU\nP+55OU00TO\n+\n")).toBeInstanceOf(Error);
      expect(importCSA("P-11OU\nP+55OU00RY\n+\n")).toBeInstanceOf(Error);
      expect(importCSA("P-11OU\nP+55OU00OU\n+\n")).toBeInstanceOf(Error);
      // 成駒を打つ手
      const position = Position.newBySFEN("4k/5/5/5/K4 b P 1") as Position;
      expect(parseCSAMove(position, "+0033FU")).toBeInstanceOf(Move);
      expect(parseCSAMove(position, "+0033TO")).toBeInstanceOf(Error);
    });

    it("盤外のマスを含む指し手", () => {
      const position = new Position();
      // 5x5 の盤内の手
      const move = parseCSAMove(position, "+5453FU") as Move;
      expect(move).toBeInstanceOf(Move);
      expect(move.usi).toBe("5d5c");
      // 移動先が盤外
      expect(parseCSAMove(position, "+0077FU")).toBeInstanceOf(Error);
      expect(parseCSAMove(position, "+1574HI")).toBeInstanceOf(Error);
      // 移動元が盤外 (9x9 の 7七角)
      expect(parseCSAMove(position, "+7744KA")).toBeInstanceOf(Error);
      // 9x9 の初手
      expect(parseCSAMove(position, "+7776FU")).toBeInstanceOf(Error);
      expect(parseCSAMove(position, "+2726FU")).toBeInstanceOf(Error);
    });
  });

  describe("KIF / KI2 / JKF", () => {
    const kifHeader = "手合割：5五将棋\n手数----指手---------消費時間--\n";

    it("KIF の盤外の指し手", () => {
      const ok = importKIF(kifHeader + "   1 ３四角(25)   ( 0:00/00:00:00)\n") as Record;
      expect(ok).toBeInstanceOf(Record);
      ok.goto(1);
      expect(ok.position.sfen).toBe("rbsgk/4p/5/P1B2/KGS1R w - 1");
      // 9x9 の初手 (移動元も移動先も盤外)
      expect(importKIF(kifHeader + "   1 ７六歩(77)   ( 0:00/00:00:00)\n")).toBeInstanceOf(Error);
      // 移動先だけが盤外 (６段目)
      expect(importKIF(kifHeader + "   1 ５六玉(55)   ( 0:00/00:00:00)\n")).toBeInstanceOf(Error);
      // 打つ先が盤外
      expect(
        importKIF(
          kifHeader +
            "   1 １二飛(15)   ( 0:00/00:00:00)\n" +
            "   2 同　金(21)   ( 0:00/00:00:00)\n" +
            "   3 ６三歩打     ( 0:00/00:00:00)\n",
        ),
      ).toBeInstanceOf(Error);
    });

    it("KI2 の盤外の指し手", () => {
      const ok = importKI2("手合割：5五将棋\n▲３四角    △２二銀\n") as Record;
      expect(ok).toBeInstanceOf(Record);
      expect(importKI2("手合割：5五将棋\n▲７六歩    △３四歩\n")).toBeInstanceOf(Error);
    });

    it("JKF の盤外の指し手", () => {
      const record = Record.newByUSI("position startpos moves 5d5c") as Record;
      const jkf = JSON.parse(exportJKFString(record));
      expect(jkf.moves[1].move.to).toEqual({ x: 5, y: 3 });
      expect(importJKFString(JSON.stringify(jkf))).toBeInstanceOf(Record);
      // 移動先が盤外
      jkf.moves[1].move.to = { x: 5, y: 6 };
      expect(importJKFString(JSON.stringify(jkf))).toBeInstanceOf(Error);
      // 移動元が盤外
      jkf.moves[1].move.to = { x: 7, y: 6 };
      jkf.moves[1].move.from = { x: 7, y: 7 };
      expect(importJKFString(JSON.stringify(jkf))).toBeInstanceOf(Error);
    });

    it("JKF の 5x5 以外の盤", () => {
      const record = new Record(Position.newBySFEN("4k/5/4P/5/K4 b G 1") as Position);
      const jkf = JSON.parse(exportJKFString(record));
      expect(jkf.initial.preset).toBe("OTHER");
      const ok = importJKFString(JSON.stringify(jkf)) as Record;
      expect(ok).toBeInstanceOf(Record);
      expect(ok.initialPosition.sfen).toBe("4k/5/4P/5/K4 b G 1");

      // 9x9 の盤 (5x5 の範囲の外にある駒を黙って捨てない)
      const nine = JSON.parse(JSON.stringify(jkf));
      nine.initial.data.board = Array.from({ length: 9 }, () =>
        Array.from({ length: 9 }, () => ({})),
      );
      nine.initial.data.board[0][0] = { color: 1, kind: "OU" };
      nine.initial.data.board[8][8] = { color: 0, kind: "OU" };
      expect(importJKFString(JSON.stringify(nine))).toBeInstanceOf(Error);
      // 列の数だけが違う
      const sixFiles = JSON.parse(JSON.stringify(jkf));
      sixFiles.initial.data.board.push([{}, {}, {}, {}, {}]);
      expect(importJKFString(JSON.stringify(sixFiles))).toBeInstanceOf(Error);
      // 段の数だけが違う (6 段目は空でもエラー)
      const sixRanks = JSON.parse(JSON.stringify(jkf));
      sixRanks.initial.data.board[2].push({});
      expect(importJKFString(JSON.stringify(sixRanks))).toBeInstanceOf(Error);
    });

    it("JKF の 5五将棋に無い駒", () => {
      const jkf = JSON.parse(
        exportJKFString(new Record(Position.newBySFEN("4k/5/4P/5/K4 b G 1") as Position)),
      );
      // 盤上の香
      const lance = JSON.parse(JSON.stringify(jkf));
      lance.initial.data.board[2][2] = { color: 0, kind: "KY" };
      expect(importJKFString(JSON.stringify(lance))).toBeInstanceOf(Error);
      // 盤上の成桂
      const promKnight = JSON.parse(JSON.stringify(jkf));
      promKnight.initial.data.board[2][2] = { color: 1, kind: "NK" };
      expect(importJKFString(JSON.stringify(promKnight))).toBeInstanceOf(Error);
      // 持ち駒の香・桂
      const handLance = JSON.parse(JSON.stringify(jkf));
      handLance.initial.data.hands[0].KY = 1;
      expect(importJKFString(JSON.stringify(handLance))).toBeInstanceOf(Error);
      const handKnight = JSON.parse(JSON.stringify(jkf));
      handKnight.initial.data.hands[1].KE = 1;
      expect(importJKFString(JSON.stringify(handKnight))).toBeInstanceOf(Error);
      // 香を打つ手
      const drop = JSON.parse(JSON.stringify(jkf));
      drop.moves.push({ move: { color: 0, to: { x: 3, y: 3 }, piece: "KY" } });
      expect(importJKFString(JSON.stringify(drop))).toBeInstanceOf(Error);
      drop.moves[1].move.piece = "KI";
      expect(importJKFString(JSON.stringify(drop))).toBeInstanceOf(Record);
    });

    it("KIF / KI2 の香・桂を打つ手", () => {
      expect(importKIF(kifHeader + "   1 ３三香打     ( 0:00/00:00:00)\n")).toBeInstanceOf(Error);
      expect(importKIF(kifHeader + "   1 ３三桂打     ( 0:00/00:00:00)\n")).toBeInstanceOf(Error);
      expect(importKI2("手合割：5五将棋\n▲３三香打\n")).toBeInstanceOf(Error);
    });

    it("Position.createMove は 5五将棋で打てない駒を扱わない", () => {
      const position = Position.newBySFEN("4k/5/5/5/K4 b P 1") as Position;
      expect(position.createMove(PieceType.PAWN, new Square(3, 3))).toBeInstanceOf(Move);
      expect(position.createMove(PieceType.LANCE, new Square(3, 3))).toBeNull();
      expect(position.createMove(PieceType.KNIGHT, new Square(3, 3))).toBeNull();
      expect(position.createMove(PieceType.PROM_PAWN, new Square(3, 3))).toBeNull();
      expect(position.createMove(PieceType.KING, new Square(3, 3))).toBeNull();
    });

    it("Position.createMove は盤外のマスを扱わない", () => {
      const position = new Position();
      expect(position.createMove(new Square(5, 4), new Square(5, 3))).toBeInstanceOf(Move);
      expect(position.createMove(new Square(5, 4), new Square(5, 6))).toBeNull();
      expect(position.createMove(new Square(7, 7), new Square(7, 6))).toBeNull();
      expect(position.createMove(new Square(0, 0), new Square(1, 1))).toBeNull();
    });
  });

  describe("USI", () => {
    it("解釈できない手で打ち切らずにエラーにする", () => {
      // 9x9 の座標
      expect(Record.newByUSI("position startpos moves 2e3d 7g7f")).toBeInstanceOf(Error);
      expect(Record.newByUSI("position startpos moves 7g7f 3c3d")).toBeInstanceOf(Error);
      // 6 段目以降
      expect(Record.newByUSI("position startpos moves 5d5f")).toBeInstanceOf(Error);
      // 解釈できない文字列
      expect(Record.newByUSI("position startpos moves 2e3d ponder")).toBeInstanceOf(Error);
    });

    it("余分な空白は無視する", () => {
      const record = Record.newByUSI("position startpos moves 2e3d  4a3b ") as Record;
      expect(record).toBeInstanceOf(Record);
      expect(record.usi).toBe("position startpos moves 2e3d 4a3b");
    });

    it("タブや改行も区切りとして扱う", () => {
      for (const data of [
        "position startpos moves 5d5c 1b1c \n",
        "position startpos moves 5d5c 1b1c\r\n",
        "position startpos moves 5d5c\t1b1c",
        "position startpos moves 5d5c\n1b1c\n",
        "position sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 5d5c\t1b1c",
      ]) {
        const record = Record.newByUSI(data) as Record;
        expect(record, JSON.stringify(data)).toBeInstanceOf(Record);
        expect(record.usi).toBe("position startpos moves 5d5c 1b1c");
      }
    });

    it("余分な文字の付いた手", () => {
      // parseUSIMove は先頭の 4〜5 文字しか見ないが、残りを黙って捨てない
      expect(Record.newByUSI("position startpos moves 5d5cx1b1c")).toBeInstanceOf(Error);
      expect(Record.newByUSI("position startpos moves 5d5c=")).toBeInstanceOf(Error);
      expect(Record.newByUSI("position startpos moves 5d5c++")).toBeInstanceOf(Error);
      expect(Record.newByUSI("position startpos moves 2e3d P*3c+")).toBeInstanceOf(Error);
    });

    it("成れない手の成り", () => {
      // 敵陣は 1 段目だけなので、1五→1二 (歩を取る) では成れない
      expect(Record.newByUSI("position startpos moves 1e1b+ 2a1b")).toBeInstanceOf(Error);
      const notPromoted = Record.newByUSI("position startpos moves 1e1b 2a1b") as Record;
      expect(notPromoted).toBeInstanceOf(Record);
      expect(notPromoted.position.sfen).toBe("rbs1k/4g/5/P4/KGSB1 b Pr 1");
      // 成れない駒 (金・玉)
      expect(Record.newByUSI("position sfen 4k/G4/5/5/K4 b - 1 moves 5b5a+")).toBeInstanceOf(Error);
      expect(Record.newByUSI("position sfen 4k/K4/5/5/5 b - 1 moves 5b5a+")).toBeInstanceOf(Error);
      // 敵陣に入る成り・敵陣から出る成り
      const enter = Record.newByUSI("position sfen 4k/5/R4/5/K4 b - 1 moves 5c5a+") as Record;
      expect(enter).toBeInstanceOf(Record);
      expect(enter.position.sfen).toBe("+R3k/5/5/5/K4 w - 1");
      const leaveBlack = Record.newByUSI("position sfen R3k/5/5/5/K4 b - 1 moves 5a5c+") as Record;
      expect(leaveBlack).toBeInstanceOf(Record);
      expect(leaveBlack.position.sfen).toBe("4k/5/+R4/5/K4 w - 1");
      // 後手の敵陣は 5 段目
      const white = Record.newByUSI("position sfen 4k/4r/5/5/K4 w - 1 moves 1b1e+") as Record;
      expect(white).toBeInstanceOf(Record);
      expect(white.position.sfen).toBe("4k/5/5/5/K3+r b - 1");
      expect(Record.newByUSI("position sfen 4k/4r/5/5/K4 w - 1 moves 1b1d+")).toBeInstanceOf(Error);
    });

    it("終局の指定はそれ以降を読まない", () => {
      const record = Record.newByUSI("position startpos moves 2e3d resign 7g7f") as Record;
      expect(record).toBeInstanceOf(Record);
      expect(record.moves.length).toBe(3);
    });
  });
});
