// 一鍵分享：只分享 App 的網址和一句介紹，不帶任何記帳資料。
import {h} from './dom.js';
import {toast} from './record.js';

/** 回傳 'shared'｜'cancelled'｜'copied'｜'failed' */
export async function shareApp(nav, data) {
  if (nav.share) {
    try {
      await nav.share(data);
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await nav.clipboard.writeText(`${data.text}\n${data.url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function shareButton(appName) {
  const url = new URL('./', location.href).href;
  return h('button', {type: 'button', class: 'btn ghost', onclick: async () => {
    const result = await shareApp(navigator,
      {title: appName, text: `${appName}：記一筆帳，寶寶幫你蓋房子 🏡`, url});
    if (result === 'copied') toast('已複製，貼給朋友就可以');
    if (result === 'failed') toast(`請手動複製：${url}`);
  }}, '📤 分享給朋友');
}
