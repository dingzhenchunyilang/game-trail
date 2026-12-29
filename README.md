# 游迹

记录玩过的游戏的 Windows 桌面应用：一张封面、一个评分、几句评价，再加上几张截图。数据只保存在本机。

![封面墙](docs/library.jpg)

| 详情页 | 截图墙 |
| --- | --- |
| ![详情页](docs/detail.jpg) | ![截图墙](docs/gallery.jpg) |

<sub>截图来自浏览器预览模式，封面是自动生成的演示图。</sub>

## 功能

- **封面墙**：卡片随鼠标 3D 倾斜并带高光，悬停时窗口背景泛起这张封面的主色调
- **详情页**：封面从卡片位置平滑放大过渡；模糊封面做背景；截图按等高行排列，点击放大浏览
- **记录**：名称、半星精度的评分（0.5–5 星）、文字评价、封面和任意数量的截图
- **添加图片**：拖进窗口、点击选择或 Ctrl+V 粘贴。图片会自动压缩为 WebP 并生成缩略图，封面墙只加载缩略图
- **浏览**：按名称或评价搜索；按最近添加、评分、名称（拼音）排序；三档卡片大小（Ctrl+滚轮切换）
- 自定义标题栏、右键菜单、删除确认、未保存提醒，记住窗口大小和位置

## 下载

在仓库的 **Actions** 页面打开最新一次成功的 Build，在 Artifacts 里下载 `GameTrail-windows`：

- `GameTrail_x.y.z_x64-setup.exe`：安装版，装到当前用户目录，不需要管理员权限
- `GameTrail_portable.exe`：免安装，双击即用

推送 `v*` 标签（例如 `v0.1.0`）会自动创建一个包含以上文件的 Release 草稿。

运行需要 WebView2，Windows 10/11 一般已自带；安装版在缺失时会自动下载。

## 数据与备份

所有数据位于 `%APPDATA%\com.dingzhenchunyilang.gametrail\`：

```
library.json          资料库（名称、评分、评价、图片引用）
library.backup.json   上一次保存前的资料库，用于在主文件损坏时恢复
images\               封面和截图（原图 + 缩略图）
```

封面墙底部的「打开数据文件夹」可以直接打开这个目录。备份或迁移时复制整个文件夹即可。

## 快捷键

| 按键 | 作用 |
| --- | --- |
| Ctrl+N | 添加游戏 |
| Ctrl+F 或 / | 搜索 |
| Ctrl+V | 粘贴图片新建游戏（在编辑器里则添加为封面或截图） |
| Ctrl+滚轮 | 切换卡片大小 |
| E / Delete | 在详情页编辑 / 删除 |
| ← → / 滚轮 | 灯箱里切换图片 |
| Ctrl+Enter | 在编辑器里保存 |
| Esc | 返回或关闭 |

## 开发

需要 Node.js 20+ 和 Rust（stable），以及 [Tauri 的系统依赖](https://v2.tauri.app/start/prerequisites/)。

```bash
npm install
npm run tauri dev     # 启动桌面应用（热更新）
npm run tauri build   # 打包安装程序
npm run dev           # 只在浏览器里预览界面，使用内存中的演示数据，地址加 ?empty 查看空库
```

技术栈：Tauri 2、React 19、TypeScript、Vite、Motion。样式是纯 CSS，没有使用 UI 框架。

```
src/
  App.tsx              页面状态、全局快捷键、拖放与粘贴
  components/          封面墙、详情页、灯箱、编辑器等界面组件
  lib/                 数据存取、图片压缩、主色提取、资料库读写
  styles/              样式
src-tauri/src/main.rs  文件读写命令（原子写入、备份、文件名校验）
```
