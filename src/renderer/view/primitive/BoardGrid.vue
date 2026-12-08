<template>
  <!-- マス目が正方形のレイアウトでは盤の縦横比が変わるため、枠線を領域いっぱいに引き伸ばす。 -->
  <svg
    width="439.21539mm"
    height="479.79199mm"
    viewBox="0 0 439.21539 479.79199"
    preserveAspectRatio="none"
  >
    <g transform="translate(-225.09593,-247.17041)">
      <g transform="matrix(0.49900175,0,0,0.49800041,222.93016,244.53834)">
        <g :style="`stroke: ${color}; stroke-width: 2`">
          <!-- 外枠 -->
          <rect :x="left" :y="top" :width="width" :height="height" fill="none" />
          <!-- 縦線 -->
          <line v-for="x in verticalLines" :key="`v${x}`" :x1="x" :y1="top" :x2="x" :y2="bottom" />
          <!-- 横線 -->
          <line
            v-for="y in horizontalLines"
            :key="`h${y}`"
            :x1="left"
            :y1="y"
            :x2="right"
            :y2="y"
          />
        </g>
      </g>
    </g>
  </svg>
</template>

<script setup lang="ts">
import { BOARD_SIZE } from "tsshogi";

defineProps({
  color: {
    type: String,
    default: "black",
  },
});

// mini-shogihome: 盤のマス数に応じて罫線を引く。(5五将棋の盤には星を打たない。)
const left = 17.170895;
const top = 17.594574;
const width = 855.602118;
const height = 939.067966;
const right = left + width;
const bottom = top + height;
const verticalLines = Array.from(
  { length: BOARD_SIZE - 1 },
  (_, i) => left + (width * (i + 1)) / BOARD_SIZE,
);
const horizontalLines = Array.from(
  { length: BOARD_SIZE - 1 },
  (_, i) => top + (height * (i + 1)) / BOARD_SIZE,
);
</script>
