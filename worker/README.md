# Lunarium AI 解读：部署步骤

这个文件夹是 AI 解读的“中转”：一个 Cloudflare Worker。访客勾选同意后，页面把梦发到这里，这里转给 Google Gemini 免费版，只让它挑出梦里出现了哪些意象（返回意象 id），页面再照常显示有出处的资料。AI 不写任何解读。

**花费：0。** Gemini 用免费版，Cloudflare Workers 用免费版（每天 10 万次请求）。免费额度用完时访客自动看到关键词解读，不会产生费用。

## 已经定好的规矩（代码里都做了）

- 欧洲经济区、英国、瑞士的访客（以及查不到国家、用 Tor 的）不显示 AI 选项，服务器也拒绝转发。这是免费版 Gemini 的条款要求。
- 访客要勾选“我已满 18 岁，同意把梦发给 Google Gemini”才发送。页面写明：Google 可能保存内容，Google 的人员可能会看；请不要写名字和隐私。
- 梦里有轻生、自伤、性侵等字眼时一律不发送，只显示求助信息。
- 发送前去掉邮箱、网址和电话号码。
- 我们这边不保存、不记录：代码里没有日志，`wrangler.toml` 关掉了 Workers 日志。
- 每个 IP 每分钟最多 6 次；只接受 Lunarium 页面来的请求；超时、出错、额度用完时安静地回到关键词解读。

还要知道一点：Gemini API 的条款说它面向开发者的专业或商业用途，不面向消费者个人使用。我们是用它搭网站给访客用，属于开发者用法，但这一条写得比较笼统。

## 你要做的四步

API key 和密码都由你自己输入，不要发给我，也不要写进任何文件。

### 1. 在 Google AI Studio 拿一个 API key

1. 打开 https://aistudio.google.com/apikey ，用 Google 账号登录。
2. 点 **Create API key**。选一个**没有开通结算（billing）**的项目，或者新建一个项目。没开结算的项目才是免费版；开了结算就变成付费版，会按用量收费。
3. 复制这个 key，下一步要用。

如果页面说你所在的地区不能用，那是 Google 的地区限制，这一步就做不了。

### 2. 注册 Cloudflare

打开 https://dash.cloudflare.com/sign-up ，用邮箱注册，选免费方案（Free），然后验证邮箱。

### 3. 在终端里部署

```bash
cd /Users/wangruiting/梦的解析/worker
```

```bash
npm install
```

`npm install` 可能提示 “install scripts not yet covered by allowScripts”，这是正常的，不影响部署。

```bash
npx wrangler login
```

运行后会打开浏览器，在 Cloudflare 页面点允许。

```bash
npx wrangler deploy
```

- 第一次部署会让你给 `workers.dev` 起一个子域名。这个名字会出现在网页源码里，**不要用真名或邮箱**，例如 `lunarium-moon` 就可以。
- 部署成功后会显示一个网址，形如 `https://lunarium-ai.<子域名>.workers.dev`。
- 如果报错提到 `ratelimits`（免费版可能不支持频率限制），把 `wrangler.toml` 最后 5 行（从 `[[ratelimits]]` 开始）删掉，再运行一次 `npx wrangler deploy`。

```bash
npx wrangler secret put GEMINI_API_KEY
```

运行后粘贴第 1 步的 key（屏幕上不显示），按回车。

### 4. 把网址发给我

把第 3 步显示的 `https://lunarium-ai.….workers.dev` 发给我。网址不是秘密，可以直接发。之后由我来做：

- 用一段编造的梦测试一次，确认真的 Gemini 能用、回答正确；
- 把网址填进 `src/data/ai.js`，页面才会出现 AI 选项；
- 改掉 Instagram 图片里“梦只留在你手机上”的说法（`scripts/ig/`），改成“除非你打开 AI”；
- 等你说提交、推送，再提交、推送。

## 以后可能用到

- **确认没有日志**：Cloudflare 控制台 → Workers & Pages → lunarium-ai → Settings → Observability，应该是关闭的。不要打开 Workers Logs 或 Logpush。
- **暂时关掉 AI**：把 `src/data/ai.js` 里的 `DEPLOYED` 改回空字符串，推送后页面就和以前一样了，梦不再发出去。
- **彻底删除**：`npx wrangler delete` 删掉 Worker；再到 AI Studio 删掉 API key。
- **换模型**：改 `wrangler.toml` 里的 `GEMINI_MODEL`，再 `npx wrangler deploy`。
- **意象有增删**：在仓库根目录 `npm run db:build`（会更新 `src/motifs.js`），再到这里 `npx wrangler deploy`。
- **测试**：`npm test`（用假的 Gemini，不联网，不需要 key）。
- **wrangler 的匿名使用统计**：不想发的话运行 `npx wrangler telemetry disable`。
