// キャラクター簡易SVGポートレート（武州横浜伝習所付属・制服＆羽織＋放送席）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Portraits = (function () {
  const SPECS = {
    jiro:   { bg: '#5c1f1f', coat: '#1e293b', collar: '#b83227', hair: '#1e2028', style: 'short',   acc: 'band' },
    ayane:  { bg: '#4a2346', coat: '#1e293b', collar: '#a855f7', hair: '#231c2e', style: 'pony',    acc: 'ribbon' },
    kuroki: { bg: '#1d3557', coat: '#1e293b', collar: '#3b82f6', hair: '#1c2430', style: 'neat',    acc: 'glasses' },
    kaede:  { bg: '#6b3214', coat: '#27303f', collar: '#ea580c', hair: '#3b2416', style: 'bob',     acc: 'hachimaki' },
    teppei: { bg: '#1f4532', coat: '#27303f', collar: '#16a34a', hair: '#1f2326', style: 'spiky',   acc: 'none' },
    takase: { bg: '#5e3114', coat: '#3b2f2f', collar: '#d97706', hair: '#2c1f18', style: 'wavy',    acc: 'mic' },
    mizuno: { bg: '#163a47', coat: '#f1f5f9', collar: '#0284c7', hair: '#2c221e', style: 'bob',     acc: 'mic' },
    // 対戦校・総大将（1回戦〜3回戦）
    sagamihara: { bg: '#264653', coat: '#1e293b', collar: '#38bdf8', hair: '#262626', style: 'short',   acc: 'none' },
    nagasaki:   { bg: '#0c4a6e', coat: '#0f172a', collar: '#0ea5e9', hair: '#1e293b', style: 'wavy',    acc: 'band' },
    yokosuka:   { bg: '#334155', coat: '#1e293b', collar: '#94a3b8', hair: '#18181b', style: 'spiky',   acc: 'glasses' },
    shoheizaka: { bg: '#3b0764', coat: '#1e1b4b', collar: '#c084fc', hair: '#171717', style: 'neat',    acc: 'glasses' },
    nisshinkan: { bg: '#1e3a5f', coat: '#0f172a', collar: '#e2e8f0', hair: '#18181b', style: 'neat',    acc: 'white_hachimaki' },
    zoshikan:   { bg: '#7f1d1d', coat: '#1c1917', collar: '#ef4444', hair: '#1c1917', style: 'spiky',   acc: 'red_hachimaki' },
    yokendo:    { bg: '#14532d', coat: '#0f172a', collar: '#eab308', hair: '#171717', style: 'wavy',    acc: 'crescent' }
  };

  function getSvg(charId, size = 36) {
    const s = SPECS[charId] || SPECS.jiro;
    const hairBack =
      s.style === 'pony'
        ? `<circle cx="38" cy="22" r="7" fill="${s.hair}" /><path d="M16 20 Q16 34 19 36 L41 36 Q44 34 44 20 Z" fill="${s.hair}" />`
        : s.style === 'bob'
          ? `<path d="M14 22 Q14 38 18 39 L42 39 Q46 38 46 22 Z" fill="${s.hair}" />`
          : '';
    const hairFront =
      s.style === 'spiky'
        ? `<path d="M16 23 L19 12 L25 16 L30 10 L36 16 L42 13 L44 23 Q30 17 16 23 Z" fill="${s.hair}" />`
        : s.style === 'wavy'
          ? `<path d="M15 24 Q17 10 30 11 Q43 10 45 24 Q37 18 30 20 Q23 18 15 24 Z" fill="${s.hair}" />`
          : `<path d="M16 24 Q17 11 30 11 Q43 11 44 24 Q36 18 30 19 Q24 18 16 24 Z" fill="${s.hair}" />`;
    const acc =
      s.acc === 'glasses'
        ? `<rect x="20" y="24" width="8" height="5" rx="1.5" fill="none" stroke="#e2e8f0" stroke-width="1.3"/><rect x="32" y="24" width="8" height="5" rx="1.5" fill="none" stroke="#e2e8f0" stroke-width="1.3"/><line x1="28" y1="26.5" x2="32" y2="26.5" stroke="#e2e8f0" stroke-width="1.2"/>`
        : s.acc === 'hachimaki'
          ? `<rect x="17" y="17" width="26" height="3.2" rx="1.5" fill="#f97316"/>`
          : s.acc === 'white_hachimaki'
            ? `<rect x="17" y="17" width="26" height="3.2" rx="1.5" fill="#f8fafc"/>`
            : s.acc === 'red_hachimaki'
              ? `<rect x="17" y="17" width="26" height="3.2" rx="1.5" fill="#ef4444"/>`
              : s.acc === 'crescent'
                ? `<path d="M21 15 Q30 22 39 15 Q30 18 21 15 Z" fill="#facc15"/>`
                : s.acc === 'ribbon'
            ? `<circle cx="38" cy="17" r="2.8" fill="#f472b6"/>`
            : s.acc === 'mic'
              ? `<path d="M42 29 Q42 36 33 36" fill="none" stroke="#cbd5e1" stroke-width="1.6"/><circle cx="33" cy="36" r="2" fill="#ef4444"/>`
              : s.acc === 'band'
                ? `<rect x="17" y="16.5" width="26" height="3" rx="1.2" fill="${s.collar}" stroke="#fbbf24" stroke-width="0.6"/>`
                : '';

    return `
      <svg class="portrait-svg" width="${size}" height="${size}" viewBox="0 0 60 60" aria-hidden="true">
        <rect width="60" height="60" rx="10" fill="${s.bg}" />
        ${hairBack}
        <path d="M10 60 Q14 42 30 42 Q46 42 50 60 Z" fill="${s.coat}" />
        <path d="M23 42 L30 51 L37 42 Z" fill="${s.collar}" />
        <ellipse cx="30" cy="27" rx="12.5" ry="13.5" fill="#f5d7be" />
        ${hairFront}
        <circle cx="25" cy="27" r="1.6" fill="#1e293b" />
        <circle cx="35" cy="27" r="1.6" fill="#1e293b" />
        <path d="M27 33 Q30 35 33 33" fill="none" stroke="#8a5a44" stroke-width="1.4" stroke-linecap="round" />
        ${acc}
      </svg>
    `.trim();
  }

  return { getSvg };
})();
