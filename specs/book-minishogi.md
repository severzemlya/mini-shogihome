# 定跡ファイルの 5五将棋 (5x5) への対応

Mini ShogiHome は 5五将棋 (5x5 の盤) の局面だけを扱う。定跡ファイルの各形式は 9x9 の盤を前提としているため、
次の規則で 5x5 の局面を表す。JavaScript 版 (`src/background/book/*.ts`) と WebAssembly 版 (`wasm/book`) は
同じ規則で読み書きする。

## 共通: マスの番号

5x5 の盤は 9x9 の盤の **1〜5 筋・一〜五段** に置いたものとして扱う。マスの USI 表記
(`1a`〜`5e`) は 9x9 の盤と同じになる。

- 盤の外 (6〜9 筋や六〜九段) のマスを含む指し手は不正とする。
- 局面の SFEN は 5 段・各段 5 マスでなければならない (9x9 の SFEN は解析できない)。

## やねうら王定跡フォーマット 2016 (.db)

テキスト形式であり、局面と指し手を文字列のまま扱うため盤の大きさによらない。
ファイルに 9x9 の局面が含まれていても開いて保存できるが、他の形式に変換する場合は
5x5 の局面として解析できない局面や指し手があるとエラーになる (黙って捨てない)。

## Apery 形式 (.bin)

- 局面のキー (Zobrist ハッシュ) は Apery の表をそのまま使い、マス番号は 9x9 の番号
  (`(筋 - 1) * 9 + (段 - 1)`) とする。5x5 の盤の外のマスは使わない。
- 指し手のマス番号も 9x9 の番号のままとする (移動先 `to`、移動元 `from << 7`、成り `1 << 14`。
  駒を打つ場合の移動元は `81 + 駒の種類 - 1`)。
- 盤の外のマスを指す指し手は読み込み時・保存時にエラーにする
  (`Invalid square number: N`・`Invalid USI move: ...`)。

例: 初期局面 `rbsgk/4p/5/P4/KGSBR b - 1` のキーは `0x8e23913ef5f261ba`、
`5d5c` は `5030`、`2e1d` は `1667`、`P*2b` は `10378`、`2b2a+` は `17673`。

## YBB 形式 (.ybb) と Packed SFEN (Mini ShogiHome 独自の方言)

YBB 形式の局面はやねうら王の `PackedSfen` (256 bit 固定長、[packed-sfen-format.md](packed-sfen-format.md))
で表す。Mini ShogiHome では 5x5 の局面を次の規則で 9x9 の `PackedSfen` に埋め込む。
これは Mini ShogiHome 独自の方言であり、やねうら王などの 9x9 用のソフトウェアとの互換性は無い。

- 5x5 の盤を 9x9 の盤の 1〜5 筋・一〜五段に置き、他のマスは空きとする。
- 玉の位置 (7 bit) も 9x9 のマス番号で表す。玉が無い場合は `81` とする (本来の仕様と同じ)。
- 9x9 の駒の総数 (歩 18 枚など) のうち盤上にも持ち駒にも無い駒は駒箱として書き出す
  (本来の仕様と同じ)。これにより常に 256 bit になる。
- 復号時、5x5 の盤の外に駒があるデータは不正とする (9x9 のファイルを開いた場合はエラーになる)。

例: 初期局面 `rbsgk/4p/5/P4/KGSBR b - 1` は
`5080e4075e7cc089033ef1c02f010000000020499224499294524aadb5b6d6de` になる。

指し手 (`Move16`) のマス番号は Apery 形式と同じく 9x9 の番号で表す (例: `2e1d` は `1667`)。

## SBK 形式 (.sbk)

- 指し手 (`SBookMove.Move`) の筋・段は 1〜5 だけを使う。ルート局面からたどれる State に盤の外のマスや
  不正な駒の種類の指し手があれば、開く時に `Invalid SBK move: 0x<指し手の値 (16 進数)> (<SFEN>)` という
  エラーにする (無視するとその指し手の先の局面も読み込まれず、in-memory モードで保存した時に失われるため)。
- `Position` の無い先頭の State は 5五将棋の初期局面 `rbsgk/4p/5/P4/KGSBR b - 1` とみなす。
  先頭の State に `Position` の無い 9x9 の SBK ファイルは、初期局面からの指し手が盤の外を指すため
  上の `Invalid SBK move` のエラーになる。
- ルート局面の `Position` が 5x5 の局面として解析できない場合 (9x9 の SBK ファイルなど) は、
  開く時に `Invalid SFEN: <SFEN>` というエラーにする。
- 保存する時に、解析できない局面や指し手 (盤の外のマス、移動元に駒が無いなど) があれば
  `Invalid SFEN: <SFEN>`・`Invalid book move: <USI> (<SFEN>)` というエラーにする
  (以前は黙って捨てていたため、保存するとデータが失われることがあった)。
- `BoardKey`・`HandKey` は ShogiGUI の 9x9 の盤のハッシュ値であり、5x5 の局面の値は定義されていないため、
  読み込まずに保存時は 0 にする (従来と同じ)。

### On-the-fly モードの索引のキー

On-the-fly モードで局面を探すための索引 (ファイルには書き出さない) のキーは、9x9 の Packed SFEN ではなく
次の 256 bit の値とする (`src/background/book/sbk_key.ts`・`wasm/book/src/sbk.rs` の `position_key`)。
Packed SFEN は玉の無い局面などを表せないため、全ての局面を区別できるこの値を使う。

下位ビットから順に (LSB-first) 次の値を詰める。

1. 盤上の各マス (tsshogi の `Square.index` の順、つまり一段目の 5 筋から): 5 bit。
   空きは 0、駒は `(手番 << 4) | 駒の種類` (手番は先手 0・後手 1。駒の種類は歩 1・香 2・桂 3・銀 4・
   金 5・角 6・飛 7・玉 8・と 9・成香 10・成桂 11・成銀 12・馬 13・龍 14)
2. 手番: 1 bit (先手 0・後手 1)
3. 持ち駒の枚数: 先手・後手の順に、歩・香・桂・銀・金・角・飛の順で各 8 bit
4. 最上位のビット (bit 255) は常に 1 (全て 0 のキーは「局面を特定できなかった State」を表すため)

5x5 の盤では 25 * 5 + 1 + 14 * 8 = 238 bit を使う。持ち駒が 256 枚以上の局面はキーにできない (エラー)。

## テスト用のファイル

`src/tests/testdata/book` の SBK ファイルと `apery.bin` は `scripts/gen-minishogi-book-fixtures.ts` で生成する。
それらから作る期待値ファイルは、テストと同じ処理で次のように生成する。

- `*-copy.sbk`・`*-copy-otf.sbk`: `UPDATE_GOLDEN=1 npx vitest run src/tests/background/book/sbk.spec.ts`
- `yaneuraou-copy.db`・`yaneuraou-merge.db`・`apery-merge.bin`・`sbk-merge.sbk`・`yaneuraou.ybb`・
  `yaneuraou-edit.ybb`: `UPDATE_GOLDEN=1 npx vitest run src/tests/background/book/index.spec.ts`
  (`yaneuraou.ybb` を使うテストがあるため 2 回実行する)
- `wasm/` の下のファイル: 各 `*_wasm_golden.spec.ts` を `UPDATE_GOLDEN=1` で実行する

`ninebynine/` には ShogiGUI で作った 9x9 の SBK ファイルを置き、開けないことの確認と
State のバイト単位のコピーのテストに使う。
