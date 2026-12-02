// @ts-check
import { defineConfig } from 'astro/config';

// 部署到 GitHub Pages 项目页时，工作流会设置 SITE_URL 和 BASE_PATH，
// 例如 SITE_URL=https://<user>.github.io  BASE_PATH=/<repo>
// 本地开发不需要设置。
export default defineConfig({
  site: process.env.SITE_URL || 'http://localhost:4321',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // 不收集任何遥测；站点本身也不加载任何第三方资源
  devToolbar: { enabled: false },
});
