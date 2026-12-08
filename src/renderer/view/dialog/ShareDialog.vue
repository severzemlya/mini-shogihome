<template>
  <DialogFrame limited @cancel="onClose">
    <div class="title">{{ t.share }}</div>
    <div class="form-group scroll">
      <div v-if="list.length === 0" class="form-item">{{ t.none }}</div>
      <div v-for="elem of list" :key="elem.label" class="form-item row wrap">
        <div class="form-item-label-wide">{{ elem.label }}</div>
        <div class="row">
          <input class="url" type="text" readonly :value="elem.url" />
          <button class="action" @click="copy(elem.url)">
            <Icon :icon="IconType.COPY" />
          </button>
          <button class="action" @click="api.openWebBrowser(elem.url)">
            <Icon :icon="IconType.LINK" />
          </button>
        </div>
      </div>
    </div>
    <div class="main-buttons">
      <button autofocus data-hotkey="Escape" @click="onClose">
        {{ t.close }}
      </button>
    </div>
  </DialogFrame>
</template>

<script setup lang="ts">
import { t } from "@/common/i18n";
import { useStore } from "@/renderer/store";
import { computed } from "vue";
import { mobileWebAppURL } from "@/common/links/webapp";
import api, { isNative } from "@/renderer/ipc/api";
import { IconType } from "@/renderer/assets/icons";
import Icon from "@/renderer/view/primitive/Icon.vue";
import DialogFrame from "./DialogFrame.vue";

const store = useStore();

// mini-shogihome: 本家の Web 版や外部サービス (Shogi Playground, ぴよ将棋など) は 9×9 専用のため、
// 5五将棋の棋譜を正しく表示できない。共有リンクは Web 版で動作している場合にのみ、
// その Web 版自身の URL に対して生成する。
const list = computed(() => {
  if (isNative()) {
    return [];
  }
  const baseURL = window.location.origin + window.location.pathname;
  return [
    {
      label: "Mini ShogiHome",
      url: mobileWebAppURL(baseURL, store.record),
    },
  ];
});

const copy = (url: string) => {
  navigator.clipboard.writeText(url);
};

const onClose = () => {
  store.closeModalDialog();
};
</script>

<style scoped>
input.url {
  width: 150px;
}
button.action {
  margin: 0 0 0 5px;
  padding: 2px 5px 2px 5px;
}
</style>
