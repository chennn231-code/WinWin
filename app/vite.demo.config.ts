import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from './vite.config';

function demoDiscovery(): Plugin {
  let prefix = '/';
  let origin = 'https://winwin-care-demo.m6rj56mqwj.chatgpt.site';
  const homepage = () => `${origin}${prefix}v2/prototype/`;
  return {
    name: 'winwin-public-demo-discovery',
    enforce: 'post',
    configResolved(config) {
      prefix = config.base;
      if (prefix === '/WinWin/') origin = 'https://chennn231-code.github.io';
    },
    transformIndexHtml(html) {
      return html.replace('<div id="root"></div>', `<div id="root"><main><h1>WinWin｜高齡支持照顧系統</h1><p>以長者為中心，協助家庭與專業照顧團隊記錄近況、釐清工作承接與追蹤交接。</p><p>尊重服務時段，下班不催回覆；協助邀請經本人接受後才算承接。</p><p>此為虛構資料展示，不會建立真實帳號或寫入照顧資料庫。請勿輸入真實個資。</p><a href="${prefix}v2/prototype/cases">體驗展示個案</a></main></div>`).replace('</head>', `<link rel="canonical" href="${homepage()}" /><meta name="robots" content="index,follow" /><meta property="og:title" content="WinWin｜高齡支持照顧系統" /><meta property="og:description" content="連結家庭與專業團隊的照顧協作展示，尊重服務時段，接受邀請後才承接。" /><meta property="og:url" content="${homepage()}" /><meta property="og:type" content="website" /></head>`);
    },
    generateBundle(_options, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset') throw new Error('Demo index was not generated');
      this.emitFile({ type: 'asset', fileName: 'v2/prototype/index.html', source: index.source });
      this.emitFile({ type: 'asset', fileName: '404.html', source: index.source });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nSitemap: ${origin}${prefix}sitemap.xml\n` });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${homepage()}</loc></url></urlset>\n` });
      this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' });
    }
  };
}
// No local environment files or database configuration enter the public demo.
export default mergeConfig(base, defineConfig({
  envDir: false,
  plugins: [demoDiscovery()],
  define: {
    'import.meta.env.VITE_WINWIN_DEMO_ONLY': JSON.stringify('true'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(''),
    'import.meta.env.VITE_ENABLE_WINWIN_SLICE_1B': JSON.stringify('false')
  }
}));
