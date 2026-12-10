// 判斷瀏覽器環境。只看傳進來的字串，不碰 DOM，方便測試。

/** LINE／IG／FB 的內建瀏覽器。Threads（Barcelona）跟 IG 行為相同，算在 instagram */
export function inApp(ua) {
  if (/\bLine\//.test(ua)) return 'line';
  if (/Instagram|Barcelona/.test(ua)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'facebook';
  return null;
}

export function platform(ua) {
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** 從內建瀏覽器跳到外面瀏覽器的網址；不需要或做不到回 null。iOS 那條不保證有用 */
export function externalUrl(url, ua) {
  const app = inApp(ua);
  if (!app) return null;
  const target = new URL(url);
  if (app === 'line') {
    target.searchParams.set('openExternalBrowser', '1');
    return target.href;
  }
  const os = platform(ua);
  if (os === 'android') {
    const scheme = target.protocol.slice(0, -1);
    return `intent://${target.host}${target.pathname}${target.search}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  }
  return os === 'ios' ? `x-safari-${target.href}` : null;
}
