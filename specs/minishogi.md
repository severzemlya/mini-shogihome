# Mini ShogiHome (5五将棋版) の仕様

Mini ShogiHome は [ShogiHome](https://github.com/sunfish-shogi/shogihome) を 5五将棋 (5×5 の盤のミニ将棋) 専用に
改変したフォークである。本将棋 (9×9) の局面・棋譜・定跡・エンジンは扱わない。

本書はフォーク全体の仕様をまとめる。各機能の詳細は次の文書にある。

| 文書                                                   | 内容                                                |
| ------------------------------------------------------ | --------------------------------------------------- |
| [book-minishogi.md](book-minishogi.md)                 | 定跡ファイルの各形式での 5x5 の局面・指し手の表し方 |
| [record-index.md](record-index.md) の「盤の大きさ」    | 棋譜インデクス (前例検索) の 5五将棋への対応        |
| [position-editing-mode.md](position-editing-mode.md)   | 局面編集で扱える駒と枚数                            |
| [wasm-engine-abi.md](wasm-engine-abi.md) の「7. 検証」 | エンジンを同梱しない場合の適合性テスト              |
| `src/command/usi-csa-bridge/README.md`                 | usi-csa-bridge (5五将棋の CSA サーバー専用)         |

## 1. ルール

### 1.1 盤と初期局面

- 盤は 5×5。筋は 1〜5、段は一〜五 (USI では a〜e)。
- 初期局面は `rbsgk/4p/5/P4/KGSBR b - 1` (`src/tsshogi/config.ts` の `STANDARD_BOARD_SFEN`、
  `src/tsshogi/position.ts` の `InitialPositionSFEN.STANDARD`)。

  |      | 5 筋 | 4 筋 | 3 筋 | 2 筋 | 1 筋 |
  | ---- | ---- | ---- | ---- | ---- | ---- |
  | 一段 | v飛  | v角  | v銀  | v金  | v玉  |
  | 二段 |      |      |      |      | v歩  |
  | 三段 |      |      |      |      |      |
  | 四段 | 歩   |      |      |      |      |
  | 五段 | 玉   | 金   | 銀   | 角   | 飛   |

- 駒は玉・飛・角・金・銀・歩の 6 種類が各 2 枚 (先後 1 枚ずつ)。香・桂は無い。先手から指す。

### 1.2 成り

- 敵陣は最奥の 1 段だけである (`src/tsshogi/config.ts` の `PROMOTION_ZONE_RANKS = 1`。
  先手は一段目、後手は五段目)。
- 移動元か移動先が敵陣にある場合に、成れる駒 (歩・銀・角・飛) は成ることができる
  (`src/tsshogi/position.ts` の `isPromotableRank`)。
- 行き所の無い駒 (敵陣の段の歩) は不成にできず、打つこともできない。
- 二歩・打ち歩詰めは本将棋と同じく反則である。

### 1.3 千日手

- 同一局面が 4 回現れたら千日手とする (`src/tsshogi/record.ts` の `Record#repetition`)。
- 5五将棋の千日手は **先手の負け** である。ただし連続王手の千日手は王手をかけ続けた側の負けとする。
- 対局 (`src/renderer/game/game.ts` の `GameManager#onMove`) では、連続王手の千日手を先に判定し、
  それ以外の千日手は次の手番が先手なら `FOUL_LOSE` (反則負け)、後手なら `FOUL_WIN` (反則勝ち) で終局する。
  どちらも結果は先手の負けになる。
- 組み込みの思考ルーチンは、先手番では一度でも現れた局面になる手を避ける (「4. 組み込みの思考ルーチン」)。
- CSA 通信対局の千日手 (`#SENNICHITE`) の勝敗はサーバーの判定に従う。`#WIN`・`#LOSE` が続けば、王手の千日手や反則と同じく
  手番の側から見た `FOUL_WIN`・`FOUL_LOSE` として記録し、`#DRAW` など勝敗の無い結果なら `REPETITION_DRAW` とする
  (`src/renderer/game/csa.ts`)。

### 1.4 トライルール

- 対局設定の持将棋ルールで「トライルール」を選べる。
- 相手玉の初期位置 (先手は 1一、後手は 5五) に自玉を動かした時点で勝ち (`TRY`) とする
  (`src/renderer/game/game.ts`)。

### 1.5 入玉宣言 (持将棋) は無い

- 5五将棋には入玉宣言のルールが無い。敵陣が 1 段 (5 マス) しかないため、24 点法・27 点法の条件
  (敵陣に玉以外の駒が 10 枚以上) は満たせない。
- 対局設定で選べる持将棋ルールは「なし」と「トライルール」だけで、既定値は「なし」である
  (`src/common/settings/game.ts` の `AvailableJishogiRules`)。
  以前の設定ファイルに保存された 24 点法・27 点法 (`GENERAL24`・`GENERAL27`) は、読み込み時に「なし」に置き換える
  (`normalizeGameSettings`)。列挙子は古い設定ファイルを読めるように `@deprecated` として残している。
- ローカルの対局で勝ち宣言をすると常に反則負け (`FOUL_LOSE`) になる (`GameManager#onWin`)。
  勝ち宣言のボタンは CSA 通信対局の間だけ表示する (`src/renderer/view/main/ControlPane.vue`)。
  USI エンジンが `bestmove win` を返した場合も同じく反則負けになる。
- CSA 通信対局ではサーバーが宣言を判定するため、宣言のボタンを残している。
- 持将棋の点数を表示するメニュー (「持将棋の点数」) は削除する。

### 1.6 駒落ちと詰将棋の開始局面

5五将棋には本将棋のような公式の駒落ちの手合割が無い。tsshogi の `InitialPositionSFEN` と
`InitialPositionType` の列挙子は設定ファイルとの互換性のために残し、5五将棋の (非公式の) 局面に読み替えている
(`src/tsshogi/position.ts`)。上手は後手で、上手から指す。

| 列挙子                 | 局面                                         | UI で選べるか |
| ---------------------- | -------------------------------------------- | ------------- |
| `STANDARD`             | 平手 `rbsgk/4p/5/P4/KGSBR b - 1`             | ○             |
| `HANDICAP_BISHOP`      | 角落ち `r1sgk/4p/5/P4/KGSBR w - 1`           | ○             |
| `HANDICAP_ROOK`        | 飛車落ち `1bsgk/4p/5/P4/KGSBR w - 1`         | ○             |
| `HANDICAP_2PIECES`     | 二枚落ち (飛角) `2sgk/4p/5/P4/KGSBR w - 1`   | ○             |
| `HANDICAP_LANCE`       | 金落ち `rbs1k/4p/5/P4/KGSBR w - 1`           | ×             |
| `HANDICAP_RIGHT_LANCE` | 銀落ち `rb1gk/4p/5/P4/KGSBR w - 1`           | ×             |
| `HANDICAP_ROOK_LANCE`  | 飛歩落ち `1bsgk/5/5/P4/KGSBR w - 1`          | ×             |
| `HANDICAP_4PIECES`     | 三枚落ち (飛角銀) `3gk/4p/5/P4/KGSBR w - 1`  | ×             |
| `HANDICAP_6PIECES`     | 四枚落ち (飛角銀金) `4k/4p/5/P4/KGSBR w - 1` | ×             |
| `HANDICAP_8PIECES`     | 五枚落ち (玉のみ) `4k/5/5/P4/KGSBR w - 1`    | ×             |
| `HANDICAP_10PIECES`    | 未使用 `4k/5/5/P4/KGSBR b - 1`               | ×             |
| `TSUME_SHOGI`          | 詰将棋 `4k/5/5/5/5 b 2r2b2g2s2p 1`           | ○             |
| `TSUME_SHOGI_2KINGS`   | 双玉詰将棋 `4k/5/5/5/K4 b 2r2b2g2s2p 1`      | ○             |

UI で選べるのは、対局ダイアログ (`src/renderer/view/dialog/GameDialog.vue`) では平手・角落ち・飛車落ち・二枚落ち、
初期局面のメニュー (`src/renderer/view/menu/InitialPositionMenu.vue`) ではそれらに詰将棋の 2 つを加えたものである。

## 2. 実装の構成

### 2.1 tsshogi の取り込み

- 将棋の基本ロジックは npm の `tsshogi` ではなく、`src/tsshogi/` に取り込んで改変したものを使う
  (MIT ライセンス、`src/tsshogi/LICENSE`)。`package.json` の依存には `tsshogi` は無い。
- 盤の大きさなどの定数は `src/tsshogi/config.ts` にまとめてある。

  | 定数                   | 値                      |
  | ---------------------- | ----------------------- |
  | `BOARD_SIZE`           | `5`                     |
  | `SQUARE_COUNT`         | `25`                    |
  | `PROMOTION_ZONE_RANKS` | `1`                     |
  | `STANDARD_BOARD_SFEN`  | `"rbsgk/4p/5/P4/KGSBR"` |

- `import ... from "tsshogi"` は次の設定で `src/tsshogi/index.ts` に解決される。
  - `tsconfig.json` の `paths` (型検査と `tsconfig.bg.json` による background のコンパイル)
  - `vite.config.mts` の `resolve.alias` (renderer のビルドと vitest)
  - `webpack.config.mjs` の `resolve.alias`。usi-csa-bridge の `externals` は `tsshogi` を除外し、取り込んだ
    tsshogi をバンドルする (npm のパッケージが無いため)。
- 改変箇所には `mini-shogihome:` のコメントを付けている。主な改変は次の通り。
  - マス番号・SFEN・USI・各棋譜形式の盤面を `BOARD_SIZE` から導く。
  - 5五将棋に無い駒 (香・桂とその成駒) を判定する `isMinishogiPieceType`、持ち駒にできる駒
    (歩・銀・金・角・飛) を判定する `isMinishogiHandPieceType` (`src/tsshogi/piece.ts`)。
  - `Position#createMove` は盤の外のマスを含む指し手と、5五将棋で打てない駒 (香・桂・成駒・玉) を打つ指し手を
    `null` にする。KIF・KI2・CSA・JKF・USEN・USI の読み込みはここを通るので、全てで盤外の指し手がエラーになる。
  - 9x9 の棋譜や局面を黙って切り詰めずにエラーにする (「3. 棋譜・局面の形式」)。

### 2.2 Rust (WebAssembly) のクレート

- 定跡 (`wasm/book`) と棋譜インデクス (`wasm/record-index`) が共有する `wasm/shogi` は、
  `wasm/shogi/src/board.rs` の `BOARD_SIZE = 5`・`SQUARE_COUNT = 25`・`DROP_BASE = 25` から
  マス番号・SFEN (`STANDARD_SFEN`)・USI・`pack_usi`・Zobrist の乱数表を導く。
  マス番号は tsshogi の `Square.index` と同じ `(段 - 1) * 5 + (5 - 筋)` である。
- 盤の大きさはコンパイル時の定数で、実行時には切り替えられない。tsshogi の `BOARD_SIZE` と一致させる。
- ビルド済みの `src/background/book/wasm/book.wasm` と `src/background/record-index/wasm/record-index.wasm` は
  リポジトリに commit されている。作り直しは `npm run build:wasm`、検証は `npm run build:wasm:verify`。

### 2.3 描画

- 盤全体の大きさは本将棋版と同じにして、マス目と盤上の駒を `9 / BOARD_SIZE` 倍に拡大して描画する
  (`src/renderer/view/primitive/board/params.ts`)。
- 罫線は盤のマス数に応じて引き、星は打たない (`src/renderer/view/primitive/BoardGrid.vue`)。
- 駒台は 5五将棋の持ち駒の 5 種類 (歩・銀・金・角・飛) に合わせて配置し、香・桂の場所は取らない
  (`src/renderer/view/primitive/board/hand.ts`)。

### 2.4 アプリの名前と保存場所

- 製品名は `Mini ShogiHome` (`.electron-builder.config.mjs` の `productName`)、npm のパッケージ名は `mini-shogihome`。
- 文書フォルダーの既定の保存先は `<ドキュメント>/MiniShogiHome` (`src/background/settings.ts`)。
- Windows (インストール版) の棋譜インデクスは `%LOCALAPPDATA%\MiniShogiHome\record-index`
  (`src/background/record-index/process.ts`)。

### 2.5 テスト用のデータ

- 5x5 の共通のテストデータは `src/tests/mock/minishogi.ts` にある (初期局面、序盤の手順と各形式の表記、
  王手・1 手詰め・3 手詰め・詰んだ局面、両者のトライ、千日手の手順など)。
  `src/tests/minishogi/fixtures.spec.ts` がそれらの合法性や表記を検証する。
- `src/tests/minishogi/strict_parsing.spec.ts` は 9x9 のデータや 5五将棋に無い駒を読み込んだ場合にエラーになることを確かめる。

## 3. 棋譜・局面の形式

| 形式       | 5五将棋の初期局面の書き出し                            | 読み込み                                      |
| ---------- | ------------------------------------------------------ | --------------------------------------------- |
| USI / SFEN | `startpos` (設定による。下記)                          | `startpos` は 5五将棋の初期局面               |
| KIF / KI2  | `手合割：5五将棋`                                      | `平手`・`5五将棋` なども 5五将棋の初期局面    |
| CSA        | `P1`〜`P5` の盤面と `P+`・`P-`・手番 (`PI` は使わない) | `PI` も 5五将棋の初期局面として受け付ける     |
| JKF        | `preset: "OTHER"` と 5×5 の盤面 (`HIRATE` は使わない)  | `HIRATE` も 5五将棋の初期局面として受け付ける |
| USEN       | 本将棋と同じく局面の部分を空にする (`~0.` で始まる)    | 局面の部分が空なら 5五将棋の初期局面          |

### 3.1 USI / SFEN

- SFEN の盤面は 5 段・各段 5 マスでなければならない (`src/tsshogi/board.ts` の `Board.isValidSFEN`)。
- SFEN の盤面と持ち駒に香・桂とその成駒 (`l`・`n`・`+l`・`+n`・`L`・`N`) があればエラーにする
  (`src/tsshogi/board.ts`・`src/tsshogi/hand.ts`)。USI・USEN、定跡やエンジンからの局面も同じ。
  Rust 側の SFEN の読み込み (`wasm/shogi/src/board.rs` の `Board::parse_sfen`) も同じく拒否する。
- `startpos` は 5五将棋の初期局面を表す。USI エンジンには初期局面からの対局で `position startpos moves ...` を送る。
- ファイルやクリップボードへの USI の書き出しで `startpos` を使うかどうかはアプリ設定 (`enableUSIFileStartpos`) で決まる。
  `startpos` を本将棋の初期局面と解釈するソフトウェアと取り違えないよう、既定値は無効 (`false`、`src/common/settings/app.ts`) である。
  書き出しの形は 2 通りある。
  - クリップボードへのコピー (`src/renderer/store/index.ts` の `copyRecordUSI` → `Record.getUSI`) は
    `position sfen rbsgk/4p/5/P4/KGSBR b - 1 moves ...` (設定が有効なら `position startpos moves ...`) と書く。
  - 一括変換での USI ファイルへの書き出し (`src/background/file/conversion.ts` の `writeUSI`) は
    `position` を付けずに `sfen rbsgk/4p/5/P4/KGSBR b - 1 moves ...` (設定が有効なら `startpos moves ...`) と書く。
- `Record.newByUSI` (`src/tsshogi/record.ts`) は前後の空白を無視する。`moves` 以降の指し手の並びは、
  空白・タブ・改行の任意の並びで区切ってよい。ただし先頭の `position startpos` / `startpos` / `sfen` の後には
  半角空白 1 つが必要である (例えば `startpos` の直後の改行やタブ、`position` の直後のタブは受け付けない)。
  指し手は 4 文字か、5 文字目が `+` の 5 文字 (打つ手を除く) でなければならない。
  解釈できない手 (9x9 の座標など)、盤の外のマス、5五将棋で打てない駒、成れない成り
  (成れない駒や敵陣に関わらない成り) は `InvalidMoveError` になる (以前は途中で黙って打ち切っていた)。
  指し手の合法性そのもの (王手放置など) は検査しない。
- 対局の開始局面のリスト (`src/renderer/game/start_position.ts`) は、読み込めた手数と指し手の数が合わない項目があると
  エラーにする。

### 3.2 KIF / KI2

- 5五将棋の初期局面は `手合割：5五将棋` と書き出し、それ以外の局面は 5 筋の局面図 (BOD) で書き出す
  (`src/tsshogi/kakinoki.ts` の `formatPosition`)。
- 読み込みでは、手合割の `平手`・`5五将棋`・`５五将棋`・`55将棋`・`５５将棋` を 5五将棋の初期局面、
  `角落ち`・`飛車落ち`・`二枚落ち` を「1.6」の局面、`その他` を空の盤とする。本将棋の手合割 (`香落ち` など) を
  含むそれ以外の値は無視する (`readHandicap`)。
- 指し手の書式は本将棋と同じく 1〜9 筋・一〜九段を受け付けるが、盤の外のマスの指し手は不正な指し手としてエラーにする
  (`readRegularMove`)。そのため本将棋の棋譜は読み込めない。
- 局面図・持ち駒の香・桂とその成駒 (`香`・`桂`・`杏`・`圭`)、香・桂とその成駒の指し手 (`成香`・`成桂` を含む) はエラーにする
  (`readBoard`・`readHand`・`readRegularMove`)。棋譜インデクスの KIF の読み込み (`wasm/record-index/src/kif.rs`) も同じ。

### 3.3 CSA

- 書き出しでは、初期局面や駒落ちの局面も含めて常に `P1`〜`P5` の盤面と、`P+`・`P-` の持ち駒、手番を書き出す。
  他の CSA を読むソフトウェアは `PI` を本将棋の平手として解釈するためである。
- 読み込み (`src/tsshogi/csa.ts`) は次の通り厳密に検査する。
  - `PI` は 5五将棋の初期局面。`PI` で落とす駒は盤上のマスと実際にある駒を指定しなければならない
    (9x9 の駒落ち `PI82HI22KA` などはエラー)。
  - `P1`〜`P5` の各行はちょうど 5 列でなければならない。9 列の行や `P6`〜`P9` の行はエラーにする
    (読み飛ばすと空の盤や壊れた局面になるため)。
  - `P+`・`P-` のマスは盤上か `00` (持ち駒) でなければならない。持ち駒にできるのは `FU`・`GI`・`KI`・`KA`・`HI` だけ。
  - 5五将棋に無い駒 (`KY`・`KE`・`NY`・`NK`) は盤面・持ち駒・指し手のどこでもエラーにする。
  - 盤の外のマスを含む指し手はエラーにする。

### 3.4 JKF

- 書き出しでは、初期局面や駒落ちの局面も含めて常に `preset: "OTHER"` と 5×5 の盤面・手番・持ち駒を書き出す。
  他の JKF を読むソフトウェアは `HIRATE` などのプリセットを本将棋の局面として解釈するためである。
- 読み込みでは、以前の版が書き出した `HIRATE` を 5五将棋の初期局面として、`KA`・`HI`・`2` を「1.6」の
  角落ち・飛車落ち・二枚落ちとして受け付ける。
- `preset: "OTHER"` の盤面は 5 列 × 5 マスでなければならない (9x9 の盤面はエラー)。
  盤面の香・桂とその成駒、持ち駒の香・桂 (0 枚以外) もエラーにする (`src/tsshogi/jkf.ts`)。

### 3.5 USEN

- 書式は本将棋と同じで、マス番号は 9x9 の番号 (`(段 - 1) * 9 + (筋 - 1)`) のまま、5×5 の盤を
  1〜5 筋・一〜五段に置いたものとして表す (`src/tsshogi/record.ts` の `Record#usen`)。
- 5五将棋の初期局面は局面の部分を空にする (本将棋の平手と同じ表現) ため、9x9 用のソフトウェアは
  本将棋の平手として読んでしまう。USEN は Mini ShogiHome 同士でのみ使える。

## 4. 組み込みの思考ルーチン

- `src/renderer/players/minishogi_ai.ts` に 5五将棋用の簡易な思考ルーチンがある。
  反復深化の αβ 探索と静止探索 (駒を取る手だけ、深さ 4 まで) で、評価関数は駒の価値 (持ち駒は 1.15 倍)・
  駒の前進・玉の周囲の安全度から成る。外部の USI エンジンが無い環境 (Web 版など) でも対局できるようにするためのもの。
- `src/renderer/players/basic.ts` の `BasicPlayer` が、手番が来てから 0.5 秒後に探索を始める。

  | 名前 (`src/common/uri.ts`)        | URI                                 | 思考時間 | 最大深さ | 評価値の乱数幅 |
  | --------------------------------- | ----------------------------------- | -------- | -------- | -------------- |
  | Mini ShogiHome AI Lv.1            | `es://basic-engine/ranging_rook/v1` | 0.5 秒   | 2        | 80             |
  | Mini ShogiHome AI Lv.2            | `es://basic-engine/static_rook/v1`  | 1.5 秒   | 8        | 5              |
  | Mini ShogiHome ランダムプレイヤー | `es://basic-engine/random`          | —        | —        | —              |

  URI は本家の設定ファイルとの互換性のため、本家の組み込みプレイヤー (居飛車・振り飛車) のものを流用している。

- 先手番では、指した後の局面がそれまでに一度でも現れていれば大きく減点する (千日手は先手の負けのため)。
- 対局 (CSA 通信対局を含む) のプレイヤーとして選べる (`src/renderer/players/builder.ts`)。
- 合法手が無ければ投了する。ponder と詰み探索には対応しない。
- 本家に同梱されている WebAssembly エンジン (Sunfish4-Lite) は 9×9 専用のため、同梱しない。

## 5. USI エンジン

- 5五将棋に対応した USI エンジンを登録して使う。9×9 専用のエンジンは使えない
  (`startpos` を本将棋の初期局面と解釈し、5×5 の局面の SFEN も読めないため)。
- 例: Fairy-Stockfish は USI で使える。エンジン設定で `UCI_Variant` を `minishogi` にすると、
  `startpos` を 5五将棋の初期局面として扱う。エンジンの仕様の詳細は各エンジンの文書を参照のこと。
- アプリからエンジンへ送る局面は、初期局面からなら `position startpos moves ...`、それ以外は
  `position sfen <5×5 の SFEN> moves ...` である。

## 6. CSA 通信対局

- 5五将棋の局面 (`PI` か `P1`〜`P5`) を送る CSA サーバーとなら対局できる。
- 9x9 の `Game_Summary` を受け取った場合は対局に同意しない。
  - background の CSA クライアント (`src/background/csa/client.ts`) は、局面を読み込めなければ
    `invalid game position received from CSA server` というエラーにして LOGOUT する。
  - renderer (`src/renderer/game/csa.ts` の `onGameSummary`) は、読み込んだ開始局面が 5五将棋の駒の構成でなければ
    (`src/renderer/record/pieceSet.ts` の `isValidMinishogiPieceSet`: 先後の玉が盤上に 1 枚ずつあり、各駒の総数が
    平手の駒数以下で、香・桂が無いこと。駒落ちは妥当とみなす) エラーにして、再ログインせずに切断する。
- Floodgate と公式の CSA サーバー (いずれも本将棋専用) は接続先の候補から削除し、Floodgate のパスワード形式の
  検査も行わない。
- 勝敗はサーバーの判定に従う。入玉宣言はサーバーが判定する (「1.5」)。
- usi-csa-bridge も 5五将棋の CSA サーバー専用である (`src/command/usi-csa-bridge/README.md`)。
  e2e のシナリオ (`src/command/usi-csa-bridge/e2e/scenario/`) は 5x5 の対局である。

## 7. 定跡

定跡の 4 形式はいずれも 5x5 の局面を読み書きする。JavaScript 版 (`src/background/book/`) と WebAssembly 版
(`wasm/book`) は同じ規則で動く。詳細は [book-minishogi.md](book-minishogi.md) を参照。

| 形式                        | 5x5 の局面の扱い                                                                                 | 他のソフトウェアとの互換性                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| やねうら王定跡 2016 (`.db`) | テキストで SFEN と USI の指し手をそのまま書くため、5x5 の SFEN をそのまま扱える                  | 5五将棋の SFEN を読める定跡ツールなら読める                    |
| Apery (`.bin`)              | 5×5 の盤を 9x9 の 1〜5 筋・一〜五段に置き、Apery の Zobrist の表でキーを計算する                 | Mini ShogiHome 独自の埋め込み。外部のツール (9x9) では使えない |
| YBB (`.ybb`)                | Packed SFEN の独自の方言 (5×5 の盤を 9x9 の 1〜5 筋・一〜五段に置く)                             | Mini ShogiHome 独自の埋め込み。やねうら王などでは使えない      |
| SBK (`.sbk`)                | ファイルの構造は盤の大きさに依らない。`Position` の無い先頭の State は 5五将棋の初期局面とみなす | 9x9 の SBK (ShogiGUI の定跡など) は開くとエラーになる          |

- SBK の On-the-fly モードの索引のキーは 9x9 の Packed SFEN ではなく Mini ShogiHome の内部表現の 256 bit の値
  (`src/background/book/sbk_key.ts`・`wasm/book/src/sbk.rs` の `position_key`) で、ファイルには書き出さない。
- 9x9 の局面や指し手を含むファイルを開いたり、5x5 の盤で表せない局面や指し手 (盤外のマス・移動元に駒が無いなど) を
  保存・変換したりするとエラーにする (黙ってデータを捨てない)。ただし SBK は指し手の合法性までは検査しない
  (`src/background/book/sbk.ts` は `doMove` を `ignoreValidation: true` で呼ぶ) ので、
  盤上で組み立てられる非合法手 (行き所の無い成らずなど) はそのまま保存される。
  やねうら王定跡 2016 はテキストのまま扱うため 9x9 の局面を含んでいても開いて保存できるが、
  他の形式に変換する時にエラーになる。
- 反転した局面での定跡の検索 (`src/common/helpers/sfen.ts` の `flippedUSIMove` など) は、tsshogi の `BOARD_SIZE`
  を使って筋と段を盤の中心について反転させる (5x5 では 1↔5 筋・a↔e 段)。`BOARD_SIZE` の範囲外の筋・段の文字は
  そのまま残すため、正しく反転できるのは 5x5 の盤に収まる局面・指し手だけである。

## 8. 棋譜インデクス (前例検索)

- 棋譜インデクス (`wasm/record-index`) は 5x5 の KIF を読む。詳細は [record-index.md](record-index.md) の
  「盤の大きさ (5五将棋)」を参照。
- 局面のハッシュの定義が変わったため `ZOBRIST_VERSION` (`wasm/shogi/src/zobrist.rs`) と
  `PARSER_VERSION` (`wasm/record-index/src/lib.rs`) は 2 である。本将棋の版で作ったインデクスはバージョンが合わないため、
  自動で破棄して作り直す。
- `record-index.wasm` は `ri_board_size` で盤の大きさを返し、インデクスホストは tsshogi の `BOARD_SIZE` と違えば起動しない。
- 本将棋の KIF は盤の外のマスの指し手を含むため読み込みに失敗し、エラーとして記録されてインデクスには入らない。

## 9. WebAssembly エンジン

- WebAssembly エンジンを動かす仕組み ([wasm-engine.md](wasm-engine.md)・[wasm-engine-desktop.md](wasm-engine-desktop.md))
  はそのまま残している。
- ただし同梱するエンジンもダウンロードできるエンジンも無い。
  - `public/engines/` は無く、組み込みエンジンの一覧 (`BUILTIN_ENGINE_DIRS`) は空である。
  - デスクトップ版のダウンロードできるエンジンの一覧 `src/background/usi/wasm/engine-index.json` は空 (`"engines": []`)
    である。形式と検証スクリプト (`npm run engine-index:verify`) は動く。
- 5五将棋に対応した WebAssembly エンジンを [wasm-engine-abi.md](wasm-engine-abi.md) に従って
  `public/engines/<dir>/` に置けば、本家と同じ仕組みで組み込める。
- WebAssembly エンジンの単体テストは、ABI に従う純粋な JavaScript の偽エンジン
  `src/tests/testdata/wasm-engine/fake-engine/` を使う。

## 10. 本家から削除した機能

| 機能                                                                              | 理由                                                                   |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 24 点法・27 点法の入玉宣言 (対局設定の持将棋ルール)                               | 5五将棋では成立しない (「1.5」)                                        |
| 持将棋の点数 (メニュー・操作パネルのボタン)                                       | 同上                                                                   |
| 外部サービスへの共有 (Shogi Playground・ぴよ将棋・shogi-extend・局面ペディアなど) | 9×9 専用で 5五将棋の棋譜を表示できない                                 |
| 本家の Web 版 (`analysis.shogihome.com` など) へのリンク                          | 同上                                                                   |
| CSA 通信対局の Floodgate・公式 CSA サーバーの接続先の候補                         | 本将棋専用のサーバー                                                   |
| 「Web から棋譜を読み込む」の Floodgate・WCSC の棋譜一覧のタブ                     | 本将棋の棋譜の一覧                                                     |
| 同梱の WebAssembly エンジン (Sunfish4-Lite) とダウンロードできるエンジン          | 9×9 専用                                                               |
| 本将棋の駒落ち (香落ち・六枚落ちなど) の選択肢                                    | 5五将棋に無い駒・手合                                                  |
| 局面編集の香・桂                                                                  | 5五将棋に無い駒 ([position-editing-mode.md](position-editing-mode.md)) |

- 共有の機能は、Web 版で動作している場合にその Web 版自身の URL (USEN の棋譜付き) を作るものだけを残す
  (`src/renderer/view/dialog/ShareDialog.vue`・`src/common/links/webapp.ts`)。デスクトップ版では
  共有先が無いため、メニューの「共有」を削除した (`src/background/window/menu.ts`)。
- 本家のドキュメント (使い方など) へのリンクは残している (`src/common/links/github.ts`)。

## 11. 既知の制約

- 9×9 の棋譜・局面・定跡・エンジンは扱えない。読み込みは原則としてエラーになる。
- KIF の `手合割：5五将棋` を他のソフトウェアが解釈できるとは限らない。
- USEN は 9x9 用のソフトウェアと互換性が無い (「3.5」)。
- Apery・YBB の定跡ファイルは Mini ShogiHome 独自の埋め込みであり、外部のツールでは使えない。
- 「1.6」の駒落ちは非公式のものである。
- 組み込みの思考ルーチンは簡易なもので、強くない。ponder と詰み探索には対応しない。
- アップデートの通知 ([update-notification.md](update-notification.md)) は fork のリポジトリ
  (`severzemlya/mini-shogihome`) のリリース情報を確認する。fork の GitHub Pages にリリース情報ファイルを置くまでは通知されない。
  バージョン番号は本家のもの (`package.json` の `1.31.0-alpha.0`) のままである。
- `docs/` の下 (GitHub Pages 用のサイトと、`npm run build` の出力先である `docs/webapp`) は本家の内容のままで、
  ビルド済みの Web 版も本家 (9×9) のものである。
- 次の一手問題の生成の既定の対象手数 (`minPly: 20`・`maxPly: 120`、`src/common/settings/nextmove.ts`) は
  本将棋向けの値のままである。
