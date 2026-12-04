# vrBook

「夜读」是一个面向 PICO 浏览器的 WebXR 阅读原型。网页阅读器与 VR 书页共用同一本示例短篇和当前页码。

## 本地运行

需要 Node.js 22.12+。Windows PowerShell 可直接执行以下命令。

```powershell
npm.cmd ci
npm.cmd run dev
```

打开 [http://localhost:5173](http://localhost:5173)。使用页下方按钮或键盘左右方向键翻页。

## 在 PICO 头显中打开

1. 在 PICO 浏览器打开[夜读生产站点](https://vr.book.nanokid.win/)。本地开发时也可运行 `npm.cmd run build`，把 `dist/` 发布到头显信任的 HTTPS 测试站点。
2. 点击「进入 VR」。书页会放在进入时视野前方约 1.65 米处，并固定在空间中。
3. 用手柄射线对准书页下方的「上一页」「下一页」或「退出 VR」，按扳机确认。返回网页后会继续显示 VR 中的当前页。

开发服务器的 `localhost` 只供本机使用。头显需要能访问上面的 HTTPS 地址。网页会在无法启动沉浸模式时继续提供普通阅读。

## 用鼠标测试注视翻页

在支持眼动模拟的 Immersive Web Emulator 中，打开开发者工具的 **WebXR** 面板，把 **Device** 设为 **Meta Quest Pro**。刷新网页并进入 VR，在顶部输入模式菜单选择 **Gaze + Hands**。

把鼠标移到「下一页」时按钮应高亮，左键点一下应翻一页。移动鼠标本身不会翻页，也可以用同样的方式测试「上一页」和「退出 VR」。网页以可选功能请求眼动和手部追踪，当前设备没有注视输入时会使用手柄射线。

## Cloudflare Workers

`wrangler.jsonc` 将 `dist/` 发布为 `vrbook` Worker 的静态资源，并把生产域名配置为 `vr.book.nanokid.win`。

Workers Builds 使用 GitHub 仓库的 `main` 分支，构建目录为仓库根目录，构建命令为 `npm run build`，部署命令为 `npx wrangler deploy`。

## 代码入口

- `src/book.ts` 存放示例内容与书页数据类型。
- `src/main.ts` 管理页码、网页呈现和 WebXR 会话入口。
- `src/xr-reader.ts` 管理空间书页、注视选中和手柄射线。
- `src/xr-page.ts` 绘制 VR 文字及翻页控件。

`npm.cmd run check` 可单独执行 TypeScript 检查。`npm.cmd run build` 会先做类型检查，再输出静态站点文件。
