// 定跡のテストで共通して使う操作。
// 公開 API だけを使うため、JavaScript 版・WebAssembly 版のどちらの実装にも使える。

import fs from "node:fs";
import path from "node:path";
import { Position } from "tsshogi";
import {
  importBookMoves,
  removeBookMove,
  searchBookEntry,
  updateBookMove,
  updateBookMoveOrder,
  updateBookPositionComment,
} from "@/background/book/index.js";
import { BookPositionEntry } from "@/common/book.js";
import { defaultBookImportSettings, SourceType } from "@/common/settings/book.js";

export const initialSfen = "rbsgk/4p/5/P4/KGSBR b - 1";
export const after2e1d = "rbsgk/4p/5/P3B/KGS1R w - 1";
export const after2e1d4a3b = "r1sgk/2b1p/5/P3B/KGS1R b - 1";

// 2 番目と 4 番目の棋譜は 4 手目で同じ局面 (r1sgk/2b2/4p/P1S1B/KG2R b - 1) に合流する
const records = [
  "position startpos moves 2e1d 4a3b 1d2c 3b4c 2c3d 4c3b resign",
  "position startpos moves 2e1d 4a3b 3e3d 1b1c 1e2e resign",
  "position startpos moves 5d5c 1b1c 2e1d 4a3b 1d2c resign",
  "position startpos moves 2e1d 1b1c 3e3d 4a3b 4e4d 2a2b 5e4e resign",
];

/**
 * 棋譜の取り込みと、指し手・コメントの追加/変更/削除/並べ替えを行う。
 * positionComment が false の場合は局面のコメントを変更しない (YBB 形式は局面のコメントに対応しない)。
 */
export async function editBook(
  session: number,
  tmpdir: string,
  { positionComment = true }: { positionComment?: boolean } = {},
): Promise<void> {
  const sfenPath = path.join(tmpdir, "book-ops-records.sfen");
  fs.writeFileSync(sfenPath, records.join("\n") + "\n");
  await importBookMoves(session, {
    ...defaultBookImportSettings(),
    sourceType: SourceType.FILE,
    sourceRecordFile: sfenPath,
    maxPly: 6,
  });
  await updateBookMove(session, initialSfen, { usi: "3e3d", count: 1, comment: "銀上がり" });
  await updateBookMove(session, after2e1d, { usi: "1b1c", count: 10, score: 30, depth: 12 });
  if (positionComment) {
    await updateBookPositionComment(session, after2e1d, "角を出る");
    await updateBookPositionComment(session, after2e1d4a3b, "");
  }
  await updateBookMoveOrder(session, initialSfen, "3e3d", 0);
  await removeBookMove(session, after2e1d4a3b, "1d2c");
}

/**
 * 初期局面から定跡手をたどって到達できる局面のエントリーを列挙する。
 * 保存によって変わりうる SBK の State ID (sbkId) は除く。
 */
export async function snapshotBook(
  session: number,
  maxPositions = 300,
): Promise<{ sfen: string; entry: BookPositionEntry }[]> {
  const result: { sfen: string; entry: BookPositionEntry }[] = [];
  const visited = new Set<string>([initialSfen]);
  const queue = [initialSfen];
  while (queue.length > 0 && result.length < maxPositions) {
    const sfen = queue.shift() as string;
    const entry = await searchBookEntry(session, sfen);
    if (!entry) {
      continue;
    }
    // JavaScript 版は保持しているオブジェクトをそのまま返すため、後の変更の影響を受けないようコピーする
    const copy = structuredClone(entry);
    copy.moves = copy.moves.map((m) => ({ ...m, sbkId: undefined }));
    result.push({ sfen, entry: copy });
    const pos = Position.newBySFEN(sfen);
    for (const m of entry.moves) {
      const move = pos?.createMoveByUSI(m.usi);
      if (!pos || !move || !pos.doMove(move, { ignoreValidation: true })) {
        continue;
      }
      const next = pos.sfen;
      pos.undoMove(move);
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return result;
}

/**
 * SBK 形式で保存できる項目だけを取り出す。
 * (指し手のコメント・評価値・探索深さ・手数は SBK 形式では保存されない。0 や空文字は省略される)
 */
export function sbkFields(snapshot: { sfen: string; entry: BookPositionEntry }[]) {
  return snapshot.map(({ sfen, entry }) => ({
    sfen,
    moves: entry.moves.map((m) => ({
      usi: m.usi,
      count: m.count || undefined,
      sbkEval: m.sbkEval || undefined,
    })),
    comment: entry.comment || undefined,
    games: entry.games || undefined,
    wonBlack: entry.wonBlack || undefined,
    wonWhite: entry.wonWhite || undefined,
    sbkEvals: entry.sbkEvals?.length ? entry.sbkEvals : undefined,
  }));
}

/**
 * やねうら王形式で保存できる項目だけを取り出す。
 * (指し手の無い局面は保存されない。統計情報や SBK 固有の項目は保存されない。空文字は省略される)
 */
export function yaneFields(snapshot: { sfen: string; entry: BookPositionEntry }[]) {
  return snapshot
    .filter(({ entry }) => entry.moves.length > 0)
    .map(({ sfen, entry }) => ({
      sfen,
      moves: entry.moves.map((m) => ({
        usi: m.usi,
        usi2: m.usi2 || undefined,
        score: m.score,
        depth: m.depth,
        count: m.count,
        comment: m.comment || undefined,
      })),
      comment: entry.comment || undefined,
    }));
}

/**
 * YBB 形式で保存できる項目だけを取り出す。
 * (指し手の無い局面は比較しない。評価値は省略すると 0 になり、探索深さは 0 の場合に省略される)
 */
export function ybbFields(snapshot: { sfen: string; entry: BookPositionEntry }[]) {
  return snapshot
    .filter(({ entry }) => entry.moves.length > 0)
    .map(({ sfen, entry }) => ({
      sfen,
      moves: entry.moves.map((m) => ({
        usi: m.usi,
        score: Math.trunc(m.score ?? 0),
        depth: m.depth ? Math.trunc(m.depth) : undefined,
      })),
    }));
}

/**
 * Apery 形式で保存できる項目だけを取り出す。
 * (指し手の無い局面は保存されない。回数と評価値は省略すると 0 になる)
 */
export function aperyFields(snapshot: { sfen: string; entry: BookPositionEntry }[]) {
  return snapshot
    .filter(({ entry }) => entry.moves.length > 0)
    .map(({ sfen, entry }) => ({
      sfen,
      moves: entry.moves.map((m) => ({
        usi: m.usi,
        count: Math.trunc(m.count || 0),
        score: Math.trunc(m.score || 0),
      })),
    }));
}
