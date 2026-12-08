/**
 * mini-shogihome: 5五将棋用の盤サイズ設定
 *
 * 本ディレクトリは tsshogi (https://github.com/sunfish-shogi/tsshogi) を
 * 5五将棋向けに改変して取り込んだものです。
 */

/** 盤の一辺のマス数 */
export const BOARD_SIZE = 5;

/** 盤のマス数 */
export const SQUARE_COUNT = BOARD_SIZE * BOARD_SIZE;

/** 敵陣 (成ることができる領域) の段数 */
export const PROMOTION_ZONE_RANKS = 1;

/** 初期局面の盤面 (SFEN) */
export const STANDARD_BOARD_SFEN = "rbsgk/4p/5/P4/KGSBR";
