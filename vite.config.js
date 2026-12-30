import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

function datasetTokens() {
  const data = JSON.parse(readFileSync(new URL('./src/data/centers.json', import.meta.url), 'utf8'));
  const countries = new Set(data.centers.map((c) => c.countryCode || c.country)).size;
  return (html) =>
    html
      .replaceAll('__NODE_COUNT__', String(data.centers.length))
      .replaceAll('__COUNTRY_COUNT__', String(countries));
}

export default defineConfig({
  // Relative base so the static bundle works on GitHub Pages subpaths,
  // any static file host, or a plain static server subdirectory.
  base: './',
  plugins: [
    {
      name: 'build-stamp',
      transformIndexHtml(html) {
        const stamp = new Date().toLocaleTimeString('zh-CN', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
        });
        return datasetTokens()(
          html.replace(
            '<span id="build-stamp">静态构建</span>',
            `<span id="build-stamp">构建 ${stamp}</span>`,
          ),
        );
      },
    },
  ],
  build: {
    chunkSizeWarningLimit: 900,
  },
});
