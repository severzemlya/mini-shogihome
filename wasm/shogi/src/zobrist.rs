//! 局面の 64 bit Zobrist ハッシュ。
//!
//! 盤面・持ち駒・手番から計算し、手数は含めない。持ち駒が負の場合は 0 として扱う
//! (SFEN に出力される内容と同じ局面を同じハッシュにするため)。
//!
//! 乱数表は固定の種から生成するため、同じバージョンであれば常に同じ値になる。
//! 乱数表や計算方法を変える場合は `ZOBRIST_VERSION` を上げる (インデクスの形式のバージョンに含める)。

use crate::board::*;

/// ハッシュの定義のバージョン
/// - 1: 本将棋 (9x9)
/// - 2: 5五将棋 (5x5、乱数表を SQUARE_COUNT マス分にした)
pub const ZOBRIST_VERSION: u32 = 2;

/// 持ち駒の枚数の上限 (これを超える枚数は上限と同じ値として扱う)
const MAX_HAND: usize = 18;

struct Table {
    /// [マス][駒 (種類 | 手番 << 4)]
    squares: [[u64; 32]; SQUARE_COUNT],
    /// [手番][種類][枚数]
    hands: [[[u64; MAX_HAND + 1]; 8]; 2],
    /// 後手番
    white: u64,
}

const fn splitmix64(state: u64) -> (u64, u64) {
    let state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
    let mut z = state;
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    (state, z ^ (z >> 31))
}

const fn build_table() -> Table {
    let mut table = Table {
        squares: [[0; 32]; SQUARE_COUNT],
        hands: [[[0; MAX_HAND + 1]; 8]; 2],
        white: 0,
    };
    let mut state: u64 = 0x5348_4f47_4948_4f4d; // "SHOGIHOM"
    let mut sq = 0;
    while sq < SQUARE_COUNT {
        let mut p = 0;
        while p < 32 {
            let (s, v) = splitmix64(state);
            state = s;
            table.squares[sq][p] = v;
            p += 1;
        }
        sq += 1;
    }
    let mut c = 0;
    while c < 2 {
        let mut t = 0;
        while t < 8 {
            let mut n = 0;
            while n <= MAX_HAND {
                let (s, v) = splitmix64(state);
                state = s;
                // 0 枚は寄与しない
                table.hands[c][t][n] = if n == 0 { 0 } else { v };
                n += 1;
            }
            t += 1;
        }
        c += 1;
    }
    let (_, v) = splitmix64(state);
    table.white = v;
    table
}

static TABLE: Table = build_table();

/// 局面のハッシュを計算する。
pub fn hash(board: &Board) -> u64 {
    let mut h = 0u64;
    for (sq, &piece) in board.squares.iter().enumerate() {
        if piece != 0 {
            h ^= TABLE.squares[sq][(piece & 0x1f) as usize];
        }
    }
    for c in 0..2 {
        for t in PAWN..=ROOK {
            let n = board.hands[c][t as usize];
            if n > 0 {
                h ^= TABLE.hands[c][t as usize][(n as usize).min(MAX_HAND)];
            }
        }
    }
    if board.turn == WHITE {
        h ^= TABLE.white;
    }
    h
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moves::*;

    fn play(start: &Board, moves: &[&str]) -> Board {
        let mut b = start.clone();
        for usi in moves {
            let m = create_move(&b, &parse_usi(usi).unwrap()).unwrap();
            assert!(do_move(&mut b, &m));
        }
        b
    }

    #[test]
    fn same_position_same_hash() {
        let a = Board::parse_sfen(STANDARD_SFEN).unwrap();
        // 手順前後で同じ局面
        let b = play(&a, &["5d5c", "1b1c", "4e4d"]);
        let c = play(&a, &["4e4d", "1b1c", "5d5c"]);
        assert_eq!(b, c);
        assert_eq!(hash(&b), hash(&c));
        assert_ne!(hash(&a), hash(&b));
        // 元に戻れば同じハッシュ
        let d = play(&a, &["1e1d", "1a2b", "1d1e", "2b1a"]);
        assert_eq!(hash(&a), hash(&d));
    }

    #[test]
    fn turn_and_hands() {
        let black = Board::parse_sfen("4k/5/5/5/K4 b P 1").unwrap();
        let white = Board::parse_sfen("4k/5/5/5/K4 w P 1").unwrap();
        let two = Board::parse_sfen("4k/5/5/5/K4 b 2P 1").unwrap();
        let none = Board::parse_sfen("4k/5/5/5/K4 b - 1").unwrap();
        let white_hand = Board::parse_sfen("4k/5/5/5/K4 b p 1").unwrap();
        assert_ne!(hash(&black), hash(&white));
        assert_ne!(hash(&black), hash(&two));
        assert_ne!(hash(&black), hash(&none));
        assert_ne!(hash(&black), hash(&white_hand));
        // 負の持ち駒は 0 として扱う
        let mut negative = none.clone();
        negative.hands[BLACK as usize][PAWN as usize] = -1;
        assert_eq!(hash(&negative), hash(&none));
    }

    #[test]
    fn every_square_is_distinct() {
        // 同じ駒を別のマスに置いた局面はすべて異なるハッシュになる
        let mut hashes = Vec::new();
        for sq in 0..SQUARE_COUNT {
            let mut b = Board::empty();
            b.squares[sq] = make_piece(BLACK, GOLD);
            hashes.push(hash(&b));
        }
        hashes.sort_unstable();
        hashes.dedup();
        assert_eq!(hashes.len(), SQUARE_COUNT);
    }

    #[test]
    fn stable_value() {
        // 乱数表を変えた場合は ZOBRIST_VERSION を上げてこの値を更新する
        let b = Board::parse_sfen(STANDARD_SFEN).unwrap();
        assert_eq!(hash(&b), STANDARD_HASH);
    }

    const STANDARD_HASH: u64 = 4390632714075784282;
}
