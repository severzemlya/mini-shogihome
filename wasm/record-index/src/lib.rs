//! ShogiHome の棋譜インデクス (前例検索) の WebAssembly モジュール。
//!
//! 棋譜を読み込み、本譜の局面のハッシュとメタ情報を JavaScript に返す。
//! JavaScript からは src/background/record-index/wasm.ts のラッパーを通して使う。
//! 仕様は specs/record-index.md を参照。

pub mod game;
pub mod kif;
pub mod record;
pub mod text;

use game::{Game, IndexedGame};
use shogihome_shogi::board::{Board, BOARD_SIZE};
use shogihome_shogi::zobrist;
use std::cell::RefCell;

/// 棋譜の形式 (record_index の format 引数)
pub const FORMAT_KIF: u32 = 1;

/// パーサーのバージョン。読み込みの規則を変えたら上げる (specs/record-index.md の「形式とパーサーのバージョン」)。
/// - 1: 本将棋 (9x9)
/// - 2: 5五将棋 (5x5 の盤面図・手合割、盤の外のマスへの指し手を不正とする)
pub const PARSER_VERSION: u32 = 2;

/// record_index の結果の形式のバージョン
const RESULT_VERSION: u32 = 1;

#[derive(Default)]
struct State {
    result: Vec<u8>,
    error: String,
}

thread_local! {
    static STATE: RefCell<State> = RefCell::new(State::default());
}

fn with_state<R>(f: impl FnOnce(&mut State) -> R) -> R {
    STATE.with(|s| f(&mut s.borrow_mut()))
}

fn finish(result: Result<Vec<u8>, String>) -> i32 {
    with_state(|state| match result {
        Ok(data) => {
            state.result = data;
            state.error.clear();
            0
        }
        Err(e) => {
            state.result.clear();
            state.error = e;
            -1
        }
    })
}

/// 引数として渡されたメモリを UTF-8 の文字列として読む。
///
/// # Safety
/// ptr は ri_alloc で確保した len バイトの領域を指していなければならない。
unsafe fn input_str<'a>(ptr: *const u8, len: u32) -> Result<&'a str, String> {
    let bytes = std::slice::from_raw_parts(ptr, len as usize);
    std::str::from_utf8(bytes).map_err(|e| format!("invalid UTF-8: {}", e))
}

#[no_mangle]
pub extern "C" fn ri_alloc(len: u32) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len.max(1) as usize);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// # Safety
/// ptr と len は ri_alloc で確保したものでなければならない。
#[no_mangle]
pub unsafe extern "C" fn ri_free(ptr: *mut u8, len: u32) {
    drop(Vec::from_raw_parts(ptr, 0, len.max(1) as usize));
}

#[no_mangle]
pub extern "C" fn ri_result_ptr() -> *const u8 {
    with_state(|s| s.result.as_ptr())
}

#[no_mangle]
pub extern "C" fn ri_result_len() -> u32 {
    with_state(|s| s.result.len() as u32)
}

#[no_mangle]
pub extern "C" fn ri_error_ptr() -> *const u8 {
    with_state(|s| s.error.as_ptr())
}

#[no_mangle]
pub extern "C" fn ri_error_len() -> u32 {
    with_state(|s| s.error.len() as u32)
}

#[no_mangle]
pub extern "C" fn ri_parser_version() -> u32 {
    PARSER_VERSION
}

#[no_mangle]
pub extern "C" fn ri_zobrist_version() -> u32 {
    zobrist::ZOBRIST_VERSION
}

/// 盤の一辺のマス数。JavaScript 側 (tsshogi) の BOARD_SIZE と一致することを確かめるために使う。
#[no_mangle]
pub extern "C" fn ri_board_size() -> u32 {
    BOARD_SIZE as u32
}

pub fn import(format: u32, text: &str) -> Result<Game, String> {
    match format {
        FORMAT_KIF => kif::import_kif(text),
        _ => Err(format!("unsupported format: {}", format)),
    }
}

fn push_u16(out: &mut Vec<u8>, v: u16) {
    out.extend_from_slice(&v.to_le_bytes());
}

fn push_u32(out: &mut Vec<u8>, v: u32) {
    out.extend_from_slice(&v.to_le_bytes());
}

fn push_str(out: &mut Vec<u8>, s: &str) {
    push_u32(out, s.len() as u32);
    out.extend_from_slice(s.as_bytes());
}

/// record_index の結果を符号化する (すべてリトルエンディアン)。
///
/// ```text
/// u32 結果の形式のバージョン
/// u32 エントリーの数 n
/// n × { u64 局面のハッシュ, u16 手数, u16 nextMove }
/// u8  結果 (0: 不明, 1: 先手勝, 2: 後手勝, 3: 引き分け)
/// u32 日付 (1970-01-01 からの日数。0xffffffff は不明)
/// 4 × { u32 バイト数, UTF-8 } 先手名・後手名・棋戦・開始日時
/// ```
pub fn encode_indexed_game(g: &IndexedGame) -> Vec<u8> {
    let mut out = Vec::with_capacity(16 + g.entries.len() * 12 + 256);
    push_u32(&mut out, RESULT_VERSION);
    push_u32(&mut out, g.entries.len() as u32);
    for e in &g.entries {
        out.extend_from_slice(&e.hash.to_le_bytes());
        push_u16(&mut out, e.ply);
        push_u16(&mut out, e.next_move);
    }
    out.push(g.result as u8);
    push_u32(&mut out, g.date);
    push_str(&mut out, &g.black);
    push_str(&mut out, &g.white);
    push_str(&mut out, &g.tournament);
    push_str(&mut out, &g.start_datetime);
    out
}

/// 棋譜 (UTF-8 の文字列) を読み込み、インデクスに入れる情報を結果に書く。
/// 成功した場合は 0、失敗した場合は -1 を返す (エラーの内容は ri_error_ptr で読む)。
///
/// # Safety
/// ptr は ri_alloc で確保した len バイトの領域を指していなければならない。
#[no_mangle]
pub unsafe extern "C" fn ri_index_record(format: u32, ptr: *const u8, len: u32) -> i32 {
    let result = input_str(ptr, len)
        .and_then(|text| import(format, text))
        .map(|game| encode_indexed_game(&game.index()));
    finish(result)
}

/// 棋譜を読み込み、本譜の局面の SFEN (手数は常に 1) を改行区切りで結果に書く。
/// tsshogi と同じ局面を読めているかをテストで確かめるために使う。
///
/// # Safety
/// ptr は ri_alloc で確保した len バイトの領域を指していなければならない。
#[no_mangle]
pub unsafe extern "C" fn ri_debug_positions(format: u32, ptr: *const u8, len: u32) -> i32 {
    let result = input_str(ptr, len).and_then(|text| import(format, text)).map(|game| {
        let indexed = game.index();
        let sfens: Vec<String> = indexed.positions.iter().map(|b| b.to_sfen()).collect();
        sfens.join("\n").into_bytes()
    });
    finish(result)
}

/// SFEN の局面のハッシュ (u64、リトルエンディアン) を結果に書く。
///
/// # Safety
/// ptr は ri_alloc で確保した len バイトの領域を指していなければならない。
#[no_mangle]
pub unsafe extern "C" fn ri_hash_sfen(ptr: *const u8, len: u32) -> i32 {
    let result = input_str(ptr, len).and_then(|sfen| {
        let board = Board::parse_sfen(sfen).ok_or_else(|| format!("invalid SFEN: {}", sfen))?;
        Ok(zobrist::hash(&board).to_le_bytes().to_vec())
    });
    finish(result)
}

/// セグメントのエントリーの大きさ (バイト)
pub const ENTRY_SIZE: usize = 16;

/// セグメントのエントリー (u64 局面のハッシュ, u32 gameId, u16 手数, u16 nextMove。リトルエンディアン) を、
/// (ハッシュ, gameId, 手数) の順に並べ替える。
pub fn sort_entries(data: &mut [u8]) {
    let (entries, rest) = data.as_chunks_mut::<ENTRY_SIZE>();
    debug_assert!(rest.is_empty());
    entries.sort_unstable_by_key(|e| {
        (
            u64::from_le_bytes(e[0..8].try_into().unwrap()),
            u32::from_le_bytes(e[8..12].try_into().unwrap()),
            u16::from_le_bytes(e[12..14].try_into().unwrap()),
        )
    });
}

/// ptr から count 個のセグメントのエントリーをその場で並べ替える。
///
/// # Safety
/// ptr は ri_alloc で確保した count * 16 バイトの領域を指していなければならない。
#[no_mangle]
pub unsafe extern "C" fn ri_sort_entries(ptr: *mut u8, count: u32) {
    let data = std::slice::from_raw_parts_mut(ptr, count as usize * ENTRY_SIZE);
    sort_entries(data);
}

#[cfg(test)]
mod tests {
    use super::*;
    use game::GameResult;

    const SAMPLE: &str = "\
# ---- 棋譜ファイル ----
開始日時：2024/05/01 10:00:00
棋戦：テスト棋戦
手合割：5五将棋
先手：先手さん
後手：後手さん
手数----指手---------消費時間--
   1 １二飛(15)   ( 0:01/00:00:01)
   2 同　玉(11)   ( 0:01/00:00:01)
   3 １三歩打     ( 0:01/00:00:02)
   4 同　玉(12)   ( 0:01/00:00:02)
   5 ５三歩(54)   ( 0:01/00:00:03)
   6 投了
まで5手で先手の勝ち

変化：3手
   3 ５三歩(54)   ( 0:01/00:00:02)
   4 ２二金(21)   ( 0:01/00:00:02)
";

    /// 本譜の局面の SFEN
    fn mainline(kif: &str) -> Vec<String> {
        let g = kif::import_kif(kif).unwrap().index();
        g.positions.iter().map(|b| b.to_sfen()).collect()
    }

    // 以下の期待値は tsshogi の importKIF で同じ棋譜を読み込んで求めた。

    #[test]
    fn kif_mainline() {
        let game = kif::import_kif(SAMPLE).unwrap();
        let g = game.index();
        let sfens: Vec<String> = g.positions.iter().map(|b| b.to_sfen()).collect();
        assert_eq!(
            sfens,
            vec![
                shogihome_shogi::board::STANDARD_SFEN,
                "rbsgk/4R/5/P4/KGSB1 w P 1",
                "rbsg1/4k/5/P4/KGSB1 b Pr 1",
                "rbsg1/4k/4P/P4/KGSB1 w r 1",
                "rbsg1/5/4k/P4/KGSB1 b rp 1",
                "rbsg1/5/P3k/5/KGSB1 w rp 1",
            ]
        );
        assert_eq!(g.entries.len(), 6);
        assert_eq!(g.entries[0].ply, 0);
        // 1e1b: 1五 (24) → 1二 (9)
        assert_eq!(g.entries[0].next_move, 9 | (24 << 7));
        // P*1c: 駒打ちは DROP_BASE (25) + 歩 (1)
        assert_eq!(g.entries[2].next_move, 14 | (26 << 7));
        assert_eq!(g.entries[5].next_move, game::NEXT_MOVE_SPECIAL | record::SpecialType::Resign as u16);
        assert_eq!(g.result, GameResult::BlackWin);
        assert_eq!(g.date, 19844);
        assert_eq!(g.black, "先手さん");
        assert_eq!(g.white, "後手さん");
        assert_eq!(g.tournament, "テスト棋戦");
        assert_eq!(g.start_datetime, "2024/05/01 10:00:00");
    }

    #[test]
    fn kif_handicaps() {
        assert_eq!(
            mainline("手合割：角落ち\n   1 ５二飛(51)\n   2 ５三歩(54)\n"),
            vec!["r1sgk/4p/5/P4/KGSBR w - 1", "2sgk/r3p/5/P4/KGSBR b - 1", "2sgk/r3p/P4/5/KGSBR w - 1"]
        );
        assert_eq!(
            mainline("手合割：飛車落ち\n   1 ２二金(21)\n"),
            vec!["1bsgk/4p/5/P4/KGSBR w - 1", "1bs1k/3gp/5/P4/KGSBR b - 1"]
        );
        assert_eq!(
            mainline("手合割：二枚落ち\n   1 ２二金(21)\n"),
            vec!["2sgk/4p/5/P4/KGSBR w - 1", "2s1k/3gp/5/P4/KGSBR b - 1"]
        );
        assert_eq!(mainline("手合割：その他\n"), vec!["5/5/5/5/5 b - 1"]);
        // 5五将棋の別名と平手は初期局面。本将棋の手合割 (香落ちなど) は無視する
        for name in ["平手", "5五将棋", "５五将棋", "55将棋", "５５将棋", "香落ち", "十枚落ち"] {
            assert_eq!(
                mainline(&format!("手合割：{}\n   1 ５三歩(54)\n", name)),
                vec![shogihome_shogi::board::STANDARD_SFEN, "rbsgk/4p/P4/5/KGSBR w - 1"],
                "{}",
                name
            );
        }
        // 手合割が無い場合も初期局面
        assert_eq!(
            mainline("   1 ５三歩(54)\n"),
            vec![shogihome_shogi::board::STANDARD_SFEN, "rbsgk/4p/P4/5/KGSBR w - 1"]
        );
    }

    #[test]
    fn kif_board() {
        let kif = "\
後手の持駒：飛　角
  ５ ４ ３ ２ １
+---------------+
| ・ ・ ・ ・v玉|一
| ・ ・ ・ ・ ・|二
| ・ ・ ・ ・ ・|三
| ・ ・ ・ ・ ・|四
| 玉 金 銀 ・ ・|五
+---------------+
先手の持駒：金二　歩
後手番
   1 ２三角打
";
        assert_eq!(mainline(kif), vec!["4k/5/5/5/KGS2 w 2GPrb 1", "4k/5/3b1/5/KGS2 b 2GPr 1"]);
        // 本将棋 (9 筋) の盤面図の行は段の位置に数字が無いため不正
        assert!(kif::import_kif("| ・ ・ ・ ・ ・ ・ ・ ・ ・|一\n").is_err());
    }

    #[test]
    fn kif_errors() {
        assert!(kif::import_kif("   1 ５三歩(53)\n").is_err());
        assert!(kif::import_kif("   0 ５三歩(54)\n").is_err());
        assert!(kif::import_kif("   1 ５三歩(54)\n手合割：平手\n").is_err());
        assert!(kif::import_kif("▲５三歩\n").is_err());
        assert!(kif::import_kif("   1 同　歩(54)\n").is_err());
        // 盤の外のマス (移動先・移動元)
        assert!(kif::import_kif("   1 ６一玉(55)\n").is_err());
        assert!(kif::import_kif("   1 ７二飛(15)\n").is_err());
        assert!(kif::import_kif("   1 ５六歩(54)\n").is_err());
        assert!(kif::import_kif("   1 ５三歩(64)\n").is_err());
        assert!(kif::import_kif("   1 ７六歩(77)\n").is_err());
    }

    #[test]
    fn repeated_position_is_recorded_once() {
        let kif = "\
   1 ４四玉(55)
   2 ２二玉(11)
   3 ５五玉(44)
   4 １一玉(22)
   5 ４四玉(55)
";
        let g = kif::import_kif(kif).unwrap().index();
        assert_eq!(g.positions.len(), 6);
        assert_eq!(g.positions[4].to_sfen(), shogihome_shogi::board::STANDARD_SFEN);
        let plies: Vec<u16> = g.entries.iter().map(|e| e.ply).collect();
        assert_eq!(plies, vec![0, 1, 2, 3]);
    }

    #[test]
    fn sort() {
        let mut data = Vec::new();
        for (hash, game, ply) in [(3u64, 1u32, 5u16), (1, 2, 0), (3, 0, 9), (1, 2, 1), (u64::MAX, 0, 0)] {
            data.extend_from_slice(&hash.to_le_bytes());
            data.extend_from_slice(&game.to_le_bytes());
            data.extend_from_slice(&ply.to_le_bytes());
            data.extend_from_slice(&0u16.to_le_bytes());
        }
        sort_entries(&mut data);
        let keys: Vec<(u64, u32, u16)> = data
            .chunks(ENTRY_SIZE)
            .map(|e| {
                (
                    u64::from_le_bytes(e[0..8].try_into().unwrap()),
                    u32::from_le_bytes(e[8..12].try_into().unwrap()),
                    u16::from_le_bytes(e[12..14].try_into().unwrap()),
                )
            })
            .collect();
        assert_eq!(keys, vec![(1, 2, 0), (1, 2, 1), (3, 0, 9), (3, 1, 5), (u64::MAX, 0, 0)]);
    }
}
