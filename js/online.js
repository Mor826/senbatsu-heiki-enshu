// G2共通・軽量アナリティクス基盤（file://環境では安全スキップ）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Online = (function () {
  const isHttp = typeof window !== 'undefined' && /^https?:/.test(window.location.protocol);

  function trackEvent(eventName, params) {
    if (!isHttp) return;
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, params || {});
      }
    } catch (_e) {}
  }

  return { trackEvent };
})();
