# BreezeTab

> A refreshing new tab page with search, quick links, and beautiful wallpapers.

BreezeTab 是一款 Chrome 浏览器新标签页替换扩展，旨在将浏览器默认的空白新标签页替换为一个集搜索、快捷链接、壁纸、音乐播放于一体的优雅仪表盘。零框架、零依赖。

***

## 背景

浏览器的新标签页是用户每天打开频率最高的页面之一，但默认页面功能单一、缺乏个性化。BreezeTab 的设计初衷是：

- **告别空白** —— 用精美壁纸或自定义图片/视频替代空白的标签页
- **一站式入口** —— 集搜索、快捷链接、时钟、音乐于一体，减少在标签页间切换的成本
- **轻量纯粹** —— 不引入任何第三方框架或库，纯原生 Web 技术，极致性能
- **本地优先** —— 所有数据存储在 localStorage 和 IndexedDB 中，无后端依赖，隐私安全

***

## 功能特性

### 🎨 个性化背景

- **在线壁纸** —— 默认随机加载 picsum.photos 高清壁纸，可自定义壁纸 URL
- **本地图片** —— 上传本地图片作为背景（存储在 IndexedDB）
- **本地视频** —— 上传本地视频作为动态背景（存储在 IndexedDB）
- 背景类型一键切换，平滑过渡

### 🔍 多功能搜索

- **统一搜索栏** —— 输入 URL 直接导航，输入关键词自动搜索
- **多引擎支持** —— 内置 Google、Bing、DuckDuckGo、百度，Tab 键快速切换
- **自定义搜索引擎** —— 通过设置面板添加任意搜索引擎
- 快捷键 `/` 聚焦搜索框

### ⚡ 快捷链接

- **快速访问** —— 默认提供 Gmail、GitHub、YouTube、Reddit 快捷入口
- **完全自定义** —— 添加、编辑、删除快捷链接
- **智能图标** —— 可设置自定义图标 URL，未设置时自动生成首字母彩色头像
- **右键菜单** —— 右键快捷链接直接进入编辑模式

### 🕐 时钟与问候

- **实时时钟** —— 24 小时制，每秒刷新
- **日期显示** —— 格式如 "Saturday, June 20"
- **智能问候** —— 根据时段自动切换 "Good morning / afternoon / evening"

### 🌓 主题切换

- **深色模式** —— 护眼的深色主题
- **浅色模式** —— 明亮的浅色主题
- **自动模式** —— 跟随系统偏好自动切换
- 页面加载前即应用主题，杜绝闪白（Flash of Unstyled Content）

### 🎵 音乐播放器

- **完整播放控制** —— 播放/暂停、上一首/下一首、进度拖拽、音量调节
- **音频可视化** —— Web Audio API 实时频率柱状图可视化
- **本地音频导入** —— 支持 mp3、flac、wav、ogg、aac、m4a、wma、opus、webm 格式
- **WebDAV 支持** —— 连接远程 WebDAV 服务器，浏览并导入音频文件，下载进度实时显示
- **播放列表** —— 曲目管理、自动切歌、删除曲目
- 音频文件存储在 IndexedDB，一次导入永久可用

### 🎛️ 设置面板

- 滑入式设置面板，不影响主页面布局
- 背景类型选择
- 壁纸 URL / 自定义图片 / 视频管理
- 主题切换
- 默认搜索引擎设置
- 自定义搜索引擎管理

### ⌨️ 快捷键

| 快捷键      | 功能         |
| -------- | ---------- |
| `/`      | 聚焦搜索框      |
| `Tab`    | 搜索框内切换搜索引擎 |
| `Space`  | 切换音乐播放/暂停  |
| `Escape` | 关闭所有弹窗/面板  |

### ♿ 无障碍

- 所有交互元素包含 `aria-label`
- 语义化 HTML 结构
- 支持 `prefers-reduced-motion`
- 键盘焦点状态可见

***

## 截图与演示

### WebDAV 音乐导入

![WebDAV 文件浏览与导入](https://raw.githubusercontent.com/bearmeetu/BreezeTab/master/screenshots/WEBDAV.png)

### 功能演示

<video src="https://raw.githubusercontent.com/bearmeetu/BreezeTab/master/screenshots/showvideo.mp4" controls width="100%"></video>

*展示内容：在线壁纸、统一搜索、快捷链接、音乐播放器与音频可视化。*

***

## 技术栈

| 类别        | 技术                                |
| --------- | --------------------------------- |
| **语言**    | 原生 JavaScript (ES6+)、HTML5、CSS3   |
| **框架**    | 无（零框架、零库）                         |
| **构建工具**  | 无（无需构建步骤）                         |
| **浏览器扩展** | Chrome Manifest V3                |
| **存储**    | localStorage（配置）、IndexedDB（二进制文件） |
| **音频**    | Web Audio API（AnalyserNode 可视化）   |
| **网络**    | Fetch API + AbortController       |
| **图标**    | 内联 SVG                            |
| **字体**    | 系统字体栈                             |

BreezeTab 的核心理念是 **"少即是多"** —— 整个项目仅 4 个源文件：

```text
BreezeTab/
├── manifest.json       # Chrome 扩展清单 (Manifest V3)
├── newtab.html         # 主页面 (276 行)
├── newtab.css          # 全部样式，含完整设计系统 (1330 行)
├── newtab.js           # 全部应用逻辑，单 IIFE 模式 (1425 行)
└── theme-fouc.js       # 主题防闪白脚本 (13 行)
```

无 `node_modules`、无构建脚本、无打包配置。所有功能均通过原生浏览器 API 实现。

***

## 安装

### 开发者模式

1. 克隆或下载本仓库
2. 打开 Chrome，进入 `chrome://extensions/`
3. 开启右上角 **"开发者模式"**
4. 点击 **"加载已解压的扩展程序"**
5. 选择 `BreezeTab/` 目录

***

## 开源协议

MIT License

***

*Built with vanilla web technologies. No frameworks, no dependencies, just the browser.*
