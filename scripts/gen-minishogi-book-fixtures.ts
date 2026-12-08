// gen-minishogi-book-fixtures: 定跡のテスト用の入力ファイル (5五将棋) を生成する
//
// Usage:
//   npx tsx scripts/gen-minishogi-book-fixtures.ts
//
// 次のファイルを src/tests/testdata/book に書き出す (いずれも決定的に同じ内容になる)。
//   - minishogi01.sbk: 将棋所や ShogiGUI で手作業で編集した定跡を模したファイル
//     (Author/Description、指し手の評価、重み、エンジンの解析結果、コメント、合流する局面を含む)
//   - minishogi02.sbk: 棋譜から作った統計の定跡を模したファイル (対局数・勝ち数・重み)
//   - two-roots.sbk: ルート局面が 2 つある (平手以外の局面から始まる) ファイル
//   - apery.bin: Apery 形式の定跡ファイル (1 局分の棋譜と、分岐のある局面を含む)
//
// ShogiGUI の BoardKey/HandKey は 9x9 の盤のハッシュ値であり 5x5 の盤の値は定義されていないため、
// minishogi01.sbk と minishogi02.sbk には擬似乱数で作った 0 以外の値を書き込む
// (Mini ShogiHome は BoardKey/HandKey を読まず、保存時に 0 にする)。

import fs from "node:fs";
import path from "node:path";
import { PassThrough } from "node:stream";
import { InitialPositionSFEN, Move, Position } from "tsshogi";
import { SBook, SBookMoveEvaluation, SBookState } from "@/background/book/proto/sbk.js";
import { toSbkMove } from "@/background/book/sbk_move.js";
import { storeAperyBook } from "@/background/book/apery.js";
import { hash } from "@/background/book/apery_zobrist.js";
import { BookEntry } from "@/background/book/types.js";
import { listLegalMoves } from "@/renderer/players/minishogi_ai.js";

const outDir = "src/tests/testdata/book";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    // xorshift32
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s;
  };
}

function sfenWithoutPly(sfen: string): string {
  return sfen.split(" ").slice(0, 3).join(" ");
}

function doUSI(position: Position, usi: string): Move {
  const move = position.createMoveByUSI(usi);
  if (!move || !position.doMove(move)) {
    throw new Error(`illegal move: ${usi} (${position.sfen})`);
  }
  return move;
}

type MoveOptions = {
  weight?: number;
  evaluation?: SBookMoveEvaluation;
};

type StateOptions = {
  comment?: string;
  evals?: { value: number; depth: number; selDepth: number; nodes: bigint; pv: string }[];
};

/** 棋譜の手順を合流を考慮して木にまとめ、ShogiGUI と同じく深さ優先の順に ID を振る */
class SbkTreeBuilder {
  private states: SBookState[] = [];
  private ids = new Map<string, number>();
  private moveOptions = new Map<string, MoveOptions>();
  private stateOptions = new Map<string, StateOptions>();
  private stats = new Map<string, { games: number; wonBlack: number; wonWhite: number }>();
  private moveStats = new Map<string, number>();

  constructor(
    private root: string,
    private random: () => number,
    private writeHashKeys: boolean,
  ) {}

  setMoveOptions(usis: string[], options: MoveOptions): void {
    const position = Position.newBySFEN(this.root)!;
    for (const usi of usis.slice(0, -1)) {
      doUSI(position, usi);
    }
    this.moveOptions.set(`${sfenWithoutPly(position.sfen)} ${usis[usis.length - 1]}`, options);
  }

  setStateOptions(usis: string[], options: StateOptions): void {
    const position = Position.newBySFEN(this.root)!;
    for (const usi of usis) {
      doUSI(position, usi);
    }
    this.stateOptions.set(sfenWithoutPly(position.sfen), options);
  }

  /** 対局の結果を集計する (winner: 勝った側) */
  addGame(usis: string[], winner?: "black" | "white"): void {
    const position = Position.newBySFEN(this.root)!;
    const visited = new Set<string>();
    for (let i = 0; i <= usis.length; i++) {
      const key = sfenWithoutPly(position.sfen);
      if (!visited.has(key)) {
        visited.add(key);
        const stat = this.stats.get(key) ?? { games: 0, wonBlack: 0, wonWhite: 0 };
        stat.games++;
        stat.wonBlack += winner === "black" ? 1 : 0;
        stat.wonWhite += winner === "white" ? 1 : 0;
        this.stats.set(key, stat);
        if (i < usis.length) {
          const moveKey = `${key} ${usis[i]}`;
          this.moveStats.set(moveKey, (this.moveStats.get(moveKey) ?? 0) + 1);
        }
      }
      if (i < usis.length) {
        doUSI(position, usis[i]);
      }
    }
  }

  /** 手順を木に追加する */
  build(lines: string[][]): SBookState[] {
    type Node = { sfen: string; children: Map<string, string> };
    const nodes = new Map<string, Node>();
    const getNode = (sfen: string) => {
      const key = sfenWithoutPly(sfen);
      let node = nodes.get(key);
      if (!node) {
        node = { sfen, children: new Map() };
        nodes.set(key, node);
      }
      return node;
    };
    for (const line of lines) {
      const position = Position.newBySFEN(this.root)!;
      let node = getNode(position.sfen);
      for (const usi of line) {
        doUSI(position, usi);
        const child = getNode(position.sfen);
        if (!node.children.has(usi)) {
          node.children.set(usi, sfenWithoutPly(child.sfen));
        }
        node = child;
      }
    }
    const visit = (key: string): number => {
      const assigned = this.ids.get(key);
      if (assigned !== undefined) {
        return assigned;
      }
      const node = nodes.get(key)!;
      const id = this.states.length;
      this.ids.set(key, id);
      const position = Position.newBySFEN(node.sfen)!;
      const stat = this.stats.get(key);
      const options = this.stateOptions.get(key);
      const state: SBookState = {
        Id: id,
        BoardKey: this.writeHashKeys
          ? (BigInt(this.random()) << 32n) | BigInt(this.random()) || 1n
          : 0n,
        HandKey: this.writeHashKeys
          ? ((this.random() & 0x7ffffffe) | (position.color === "white" ? 1 : 0)) >>> 0
          : 0,
        Games: stat?.games ?? 1,
        WonBlack: stat?.wonBlack ?? 0,
        WonWhite: stat?.wonWhite ?? 0,
        Position: id === 0 ? this.root : undefined,
        Comment: options?.comment,
        Moves: [],
        Evals: (options?.evals ?? []).map((e) => ({
          EvaluationValue: e.value,
          Depth: e.depth,
          SelDepth: e.selDepth,
          Nodes: e.nodes,
          Variation: e.pv,
          EngineName: "MiniEngine 1.0",
        })),
      };
      this.states.push(state);
      for (const [usi, childKey] of node.children) {
        const move = position.createMoveByUSI(usi)!;
        const moveKey = `${key} ${usi}`;
        const moveOptions = this.moveOptions.get(moveKey);
        state.Moves.push({
          Move: toSbkMove(move),
          Evaluation: moveOptions?.evaluation ?? SBookMoveEvaluation.None,
          Weight: moveOptions?.weight ?? this.moveStats.get(moveKey) ?? 1,
          NextStateId: visit(childKey),
        });
      }
      return id;
    };
    visit(sfenWithoutPly(this.root));
    return this.states;
  }
}

function writeSbk(name: string, book: SBook): void {
  fs.writeFileSync(path.join(outDir, name), SBook.encode(book).finish());
}

const split = (line: string) => line.split(" ");

// 手作業で編集した定跡を模したファイル
function generateMinishogi01(): void {
  const lines = [
    "2e1d 4a3b 1d2c 3b4c 2c3d 4c3b",
    "2e1d 4a3b 3e3d 1b1c 1e2e",
    "2e1d 4a3b 5d5c 2a2b 5e4d 2b1c 3e2d 3a4b 2d3c 3b2a",
    "2e1d 4a3b 1d2c 1b1c 3e2d 1c1d 1e2e 5a5c 2c1d 5c5d",
    // 2e1d 4a3b 3e3d 1b1c と同じ局面に合流する
    "2e1d 1b1c 3e3d 4a3b 4e4d 2a2b 5e4e",
    "5d5c 1b1c 2e1d 4a3b 1d2c",
    "5d5c 5a5b 2e3d 4a1d 1e2e 1d2e 3d4c 5b5a 4e4d 2e4c+",
    "3e3d 3a4b 3d3c 5a5c 5d5c 4a3b",
  ].map(split);
  const builder = new SbkTreeBuilder(InitialPositionSFEN.STANDARD, rng(0x5f3759df), true);
  builder.setMoveOptions(["2e1d"], { weight: 8000 });
  builder.setMoveOptions(["5d5c"], { weight: 2000 });
  builder.setMoveOptions(["2e1d", "4a3b"], { evaluation: SBookMoveEvaluation.Forced });
  builder.setMoveOptions(["2e1d", "4a3b", "1d2c"], { evaluation: SBookMoveEvaluation.Good });
  builder.setMoveOptions(["2e1d", "4a3b", "3e3d"], { evaluation: SBookMoveEvaluation.Bad });
  builder.setMoveOptions(["2e1d", "4a3b", "5d5c"], { evaluation: SBookMoveEvaluation.Blunder });
  builder.setMoveOptions(["5d5c", "5a5b"], { evaluation: SBookMoveEvaluation.Bad });
  builder.setMoveOptions(["5d5c", "5a5b", "2e3d", "4a1d", "1e2e"], {
    evaluation: SBookMoveEvaluation.Blunder,
  });
  builder.setStateOptions(["5d5c", "5a5b", "2e3d", "4a1d", "1e2e", "1d2e", "3d4c"], {
    comment: "４三角で切り返して先手勝勢",
  });
  builder.setStateOptions(["2e1d"], {
    evals: [
      {
        value: 35,
        depth: 18,
        selDepth: 26,
        nodes: 1234567n,
        pv: "△３二角(41) ▲２三角(14) △１三歩(12) ",
      },
      {
        value: -12,
        depth: 17,
        selDepth: 24,
        nodes: 987654n,
        pv: "△１三歩(12) ▲２四銀(35) ",
      },
    ],
  });
  builder.setStateOptions(["2e1d", "4a3b"], {
    evals: [{ value: 120, depth: 20, selDepth: 30, nodes: 7654321n, pv: "▲２三角(14) " }],
  });
  writeSbk("minishogi01.sbk", {
    Author: "Mini ShogiHome",
    Description: "Test Book Data",
    BookStates: builder.build(lines),
  });
}

// 棋譜から作った統計の定跡を模したファイル
function generateMinishogi02(): void {
  const random = rng(20260101);
  const firstMoves = ["2e1d", "2e1d", "2e1d", "5d5c", "5d5c", "3e3d", "1e1c", "4e4d"];
  const games: { usis: string[]; winner?: "black" | "white" }[] = [];
  for (let i = 0; i < 48; i++) {
    const position = Position.newBySFEN(InitialPositionSFEN.STANDARD)!;
    const usis = [firstMoves[i % firstMoves.length]];
    doUSI(position, usis[0]);
    const length = 6 + (random() % 5);
    while (usis.length < length) {
      // 序盤の手順を揃えて合流や重複が起きやすくする
      const candidates = listLegalMoves(position)
        .map((move) => move.usi)
        .sort();
      if (candidates.length === 0) {
        break;
      }
      const usi = candidates[random() % Math.min(candidates.length, usis.length < 3 ? 2 : 6)];
      doUSI(position, usi);
      usis.push(usi);
    }
    const r = random() % 5;
    games.push({ usis, winner: r < 2 ? "black" : r < 4 ? "white" : undefined });
  }
  const builder = new SbkTreeBuilder(InitialPositionSFEN.STANDARD, rng(0x2545f491), true);
  for (const game of games) {
    builder.addGame(game.usis, game.winner);
  }
  writeSbk("minishogi02.sbk", {
    Author: "",
    Description: "",
    BookStates: builder.build(games.map((game) => game.usis)),
  });
}

// ルート局面が 2 つあるファイル (全ての State に Position を書く)
function generateTwoRoots(): void {
  const roots = [
    { sfen: InitialPositionSFEN.HANDICAP_ROOK, usi: "4a3b" },
    { sfen: InitialPositionSFEN.STANDARD, usi: "2e1d" },
  ];
  const states: SBookState[] = [];
  const base = { BoardKey: 0n, HandKey: 0, Games: 0, WonBlack: 0, WonWhite: 0, Evals: [] };
  roots.forEach((root, index) => {
    const position = Position.newBySFEN(root.sfen)!;
    const move = doUSI(position, root.usi);
    states.push({
      ...base,
      Id: index,
      Position: root.sfen,
      Moves: [
        {
          Move: toSbkMove(move),
          Evaluation: SBookMoveEvaluation.None,
          Weight: 1,
          NextStateId: roots.length + index,
        },
      ],
    });
  });
  roots.forEach((root, index) => {
    const position = Position.newBySFEN(root.sfen)!;
    doUSI(position, root.usi);
    states.push({ ...base, Id: roots.length + index, Position: position.sfen, Moves: [] });
  });
  writeSbk("two-roots.sbk", { Author: "", Description: "", BookStates: states });
}

// Apery 形式の定跡ファイル
async function generateApery(): Promise<void> {
  // 1 局分の棋譜 (打つ手・成る手・駒を取る手を含む)
  const line = split(
    "2e1d 4a3b 5d5c 1b1c 1d3b 3a4b 3e2d 1c1d 5e5d 4b3a 2d2c 5a5c 5d4d 5c3c 2c1d 3c1c P*2b P*2d 2b2a+",
  );
  // 4 手目 (分岐のある局面) の値は使わない
  const counts = [100, 100, 1, 0, 1, 1, 23, 1, 1, 1, 1, 1, 1, 1, 1, 1, 100, 1, 1];
  const scores = [
    30, -30, 100, 0, -100, 100, 0, 100, -100, -100, 100, -100, 100, 100, -100, 100, 30, -100, 100,
  ];
  const entries = new Map<bigint, BookEntry>();
  const position = Position.newBySFEN(InitialPositionSFEN.STANDARD)!;
  for (let i = 0; i < line.length; i++) {
    const key = hash(position.sfen);
    if (i === 3) {
      // 分岐のある局面 (棋譜は 3 番目の指し手で進む)
      entries.set(key, {
        type: "normal",
        moves: [
          { usi: "5a5c", count: 69, score: -30 },
          { usi: "3b2c", count: 23, score: -50 },
          { usi: line[i], count: 8, score: -100 },
        ],
      });
    } else {
      entries.set(key, {
        type: "normal",
        moves: [{ usi: line[i], count: counts[i], score: scores[i] }],
      });
    }
    doUSI(position, line[i]);
  }
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  output.on("data", (chunk: Buffer) => chunks.push(chunk));
  await storeAperyBook({ format: "apery", entries }, output);
  fs.writeFileSync(path.join(outDir, "apery.bin"), Buffer.concat(chunks));
}

generateMinishogi01();
generateMinishogi02();
generateTwoRoots();
await generateApery();
