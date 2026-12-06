# fnOS组件库 · FnComponent

按飞牛音乐的观感重做的一套组件库，装完是桌面里的一个可交互预览站：**外壳 / 基础 / 表单 / 数据 / 反馈 / 导航 / 图标** 七类组件都能直接点。

- 纯静态页面，服务由飞牛自带的 Python 3 提供，**不装 nodejs 依赖包、不写用户数据**；
- 桌面入口走飞牛网关的 Unix socket，不额外开端口对外；调试端口默认 28996（被占用会自动顺延）；
- 组件样式、间距、圆角、动效都按飞牛音乐的观感对齐，二次开发时可直接对照真实观感；
- 图标取自 [Iconoir](https://github.com/iconoir-icons/iconoir)（MIT），其余代码为本项目原创。

应用键：`FnComponent`。源码与打包脚本在 [FnDepot](https://github.com/bekafka/FnDepot/tree/main/apps/FnComponent)。

源作者：bekafka / FnDepot（本项目最初的创造者与权利源头）。
