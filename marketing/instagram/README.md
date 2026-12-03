# Instagram 素材：@lunarium_dream_reading_

账号名只写在 `scripts/ig/render.mjs` 的 `HANDLE` 一处，只印在轮播图底部。换号时改这一行，再重新运行 `npm run ig:render`。

这里的图片都由 `npm run ig:render` 生成（脚本在 `scripts/ig/render.mjs`），文字取自网站的 `src/data/reading-en.js`。
要改图片，先改脚本或网站文案，再重新运行，不要直接改图片文件。口吻依据见 [research/instagram.md](../../research/instagram.md)。

## 头像

`avatar.jpg`，1080×1080：夜空从深紫渐变到粉色地平线，上方挂一弯细月和两颗闪光星，下方一团粉白的云。没有文字（头像显示得太小，放字看不清）。主体都在中间，Instagram 裁成圆形也不会切到。

上传方法：Instagram → 编辑主页 → 更换头像。

## 快拍精选封面

`highlights/` 下共 7 张，1080×1080，和头像同一片夜空，正中一个金色线条图标，没有字。按文件名顺序排，标题在 Instagram 里填：

| 文件 | 图标 | 标题 |
| --- | --- | --- |
| `01-moon.jpg` | 细月 | Moon |
| `02-teeth.jpg` | 牙齿 | Teeth |
| `03-exes.jpg` | 碎掉的心 | Exes |
| `04-water.jpg` | 三道水波 | Water |
| `05-falling.jpg` | 飘落的羽毛 | Falling |
| `06-about.jpg` | 翻开的书 | About |
| `07-private.jpg` | 锁 | Private |

标题都控制在一个短词以内：精选下面显示不了多少字，像 “How it works” 这样的标题会被截成 “How it wo…”。

### 精选里的快拍

`stories/` 下每个精选一个文件夹，和封面同名，共 33 张，1080×1920（9:16）。文案在 `scripts/ig/stories.mjs`。原文、译文和 Reddit 数字都不手抄，渲染时从网站数据库（`src/generated/dream-app.json`）取，和网站显示的一致；引文对不上原文时渲染会直接报错。数据库要先用 `npm run db:build` 生成（`npm run dev` 或 `npm run build` 也会生成）。

| 精选 | 张数 | 内容 |
| --- | --- | --- |
| `01-moon` | 5 | 开场、八个月相（两张）、四元素的月亮星座、“你做梦那晚是什么月亮” |
| `02-teeth` | 5 | 开场、老解梦书两条（一凶一吉）、弗洛伊德之前的“牙齿刺激”说、Reddit 387 条、追问 |
| `03-exes` | 4 | 开场、Reddit 3,786 条（217 个话题里排第 6）、老书里没有前任、追问 |
| `04-water` | 5 | 开场、老解梦书“清吉混凶”、弗洛伊德女儿梦见划船、Reddit 3,119 条、追问 |
| `05-falling` | 5 | 开场、弗洛伊德：小时候被抛起又接住的游戏、老解梦书两条、Reddit 447 条、追问 |
| `06-about` | 7 | 三种读法各一张、庄周梦蝶、Reddit 研究和免责声明、“Link in bio” |
| `07-private` | 2 | 梦只留在手机上；页面没法往外发任何东西，分享卡上没有你写的字 |

发布说明：

- 每个文件夹按文件名顺序发成快拍，再把这几条收进同名精选。
- **`06-about/07.jpg` 写了 “Link in bio”，等网站上线、简介里加好链接再发。** 其余 32 张现在就能发。
- 文字都在上 250、下 300 像素之外，不会被 Instagram 的头像栏和回复栏挡住。发的时候不要再往图上加贴纸或文字。如果想要互动，可以只在“追问”那几张底部空白处加一个问答贴纸。
- 图都在电脑上。可以用隔空投送把整个 `stories/` 文件夹传到手机，再从相册里发。

设置方法（只能在手机 App 里做）：

1. 精选里至少要有一条快拍。先发一条快拍，或者从快拍存档里选旧的。
2. 主页 → 精选那一排最左边的 “+” → 选快拍 → 下一步。
3. 点 “编辑封面”，从相册选对应的封面图，图标对准圆心，再填标题。
4. 已有的精选：长按 → 编辑精选 → 编辑封面。

## 第一组帖子：十二个月亮星座

`moon-signs/` 下共 14 张图，1080×1350（4:5，Instagram 动态里显示面积最大的比例），按文件名顺序上传：

1. 封面：月亮每 2–3 天换一个星座，你的梦也许会跟着变。
2. 至 13. 月亮在白羊到双鱼时的“梦境气质”，每个星座一张。
14. 结尾：引导读者去网站查自己做梦那晚月亮在哪个星座，并写明“占星只是传统，供娱乐和自我反思，不是预测”。

### 配文

```
Every 2–3 days the moon moves into a new sign. Moon lore says your dreams move with it. ☾

Comment your last dream in one word.

Astrology as tradition, for fun and reflection.
#dreams #moonsigns #astrology #dreammeaning
```

配文学了三个账号：开头一句氛围（The Pattern），中间留一个一键就能完成的互动（Third Eye Thoughts），整体写短（Co–Star）。

### 替代文字（Alt text）

发帖时，在“高级设置 → 无障碍 → 编写替代文字”里给每张图填一句，方便读屏用户：

- 封面：`Night sky with a crescent moon. Text: The moon changes sign every 2–3 days. Your dreams might change with it.`
- 星座页（以白羊座为例，其他照写）：`Night sky with the Aries symbol. Text: Moon in Aries. Fiery and quick. Dreams of action, racing and starting over.`
- 结尾：`Text: Which sign was the moon in when you dreamed? Lunarium works it out from the real sky, then reads your dream three ways. Link in bio.`

## 发布前要确认

- **等网站上线、简介里加好链接再发。** 第 14 张写了“Link in bio”，现在简介里还没有链接。链接只能在手机 App 里加。简介文字不用改，链接会单独显示在简介下面。
- 上传时裁剪选“原始比例”（4:5），不要裁成正方形，否则会切掉页码和底部署名。
