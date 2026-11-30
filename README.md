# 海隅档案馆 · Arxiu de la Mar

一张平面图，滚下去，变成一栋可以走进去的档案馆。

马略卡岛东南海岸，一座 1620 年的旧商馆。中庭、四个展厅、一位住在馆里的管理员。
四个厅依次收：舆图、手稿、印本、影像。十六件藏品都可以打开来读，也可以直接问管理员艾娜。

---

## 怎么看

页面用 ES modules 和 import map，需要通过 http 打开（`file://` 不行）。

```bash
node serve.mjs 8123
```

然后打开 <http://127.0.0.1:8123>。Windows 上也可以直接双击 `start.cmd`。

- 往下滚动：图 → 墙长起来 → 镜头落到街上 → 穿过拱门 → 中庭 → 舆图厅 → 手稿厅 → 印本厅 → 影像厅
- 底部的 01–08 可以直接跳到某一段
- 每个厅里有一枚小圆点（例如「桌上的海图」），点开就能读；也可以点房间卡上的「打开这件藏品」
- 右下角「问艾娜」：可以问她某件藏品在哪儿、哪几件跟某个主题有关、这栋楼是什么
- 中庭门边的「馆藏索引」牌点开，是全部十六件的目录

大概 14 屏的高度，完整走一遍一分钟左右；每个厅都可以停下来慢慢看。

`preview/` 里有十张成品截图（不含交互），可以先看看效果。

---

## 它是怎么做的

参考了 [casa-serra](https://github.com/Sam1983Aing/casa-serra) 的做法：**平面图不是一张图片，而是这栋楼本身**。

- **一张图 = 一栋楼**：整栋楼是一组轴对齐的实体盒子（`js/solid.js` 的 `RectSolid`），输出一张不漏水的外壳和它真正的棱。平面图就是这栋楼被水平面在 **+1.20 m** 处切开后的剖面——因为外壳是水密的，切开的断面看到的永远是墙的内侧，涂黑就得到了建筑图上那种实心黑墙，一根多余的线都不用画。
- **2° 的镜头**：整页只有一台透视相机。在图纸上它离楼 1.8 km，用 2° 的镜头，透视被压到几乎没有；下落的过程中镜头一点点打开、距离同步缩短，所以永远不会「切」一下。
- **房间先是线稿，再变成材料**：每种材质都被打了一个补丁（`js/materials.js` 的 `inkAware`），按像素所在房间和那间房的「推进波前」在 *纸色平涂* 和 *真实贴图* 之间过渡。相机走到哪儿，哪间房就活过来。屋外的场地有自己的一道波前，随下落一起扫过。
- **所有字和图都是现画的**：房间名、尺寸链、门的开启弧、标题栏画在 canvas 上贴到地面；海图、手稿、印本、玻璃底片、石牌（`js/art.js`）也都是 canvas 画的。馆里没有一张下载来的图片。
- **光**：午后西南方向的一束直射光 + 天穹环境光；每间厅另有一两盏灯，强度跟着那间房的推进进度走。高侧窗的光在地上扫过去的影子是真的（阴影投影）。

技术栈：three.js r170、GSAP ScrollTrigger、Lenis，纯文件，没有构建步骤。

---

## 目录

```
index.html            页面骨架、文案、UI 结构
serve.mjs             零依赖静态服务器
start.cmd             Windows 上双击启动
css/style.css         排版与界面
js/main.js            渲染器、场景、灯光、滚动时间线
js/plan.js            全部尺寸与房间定义（改房子从这里改）
js/solid.js           轴对齐实体建模器（水密外壳 + 真棱）
js/build.js           楼本身：墙、屋盖、拱、家具、两翼、树
js/rig.js             相机路径（滚动进度 → 相机状态）
js/materials.js       墨线/材料混合着色器、贴图、天穹、水
js/art.js             canvas 生成的图版：海图、手稿、印本、底片、石牌
js/sheet.js           平面图注记：房间名、尺寸、标题栏
js/ui.js              路线、房间卡、热点、阅读面板、目录
js/curator.js         艾娜的检索：分词、TF-IDF、意图、回答
js/data/catalog.js    十六件藏品与四个房间的文本
vendor/               three.js、GSAP、Lenis（本地，不走 CDN）
assets/tex/           Poly Haven 的 CC0 贴图（赤陶、石灰、橡木、石、皮革…）
assets/fonts/         自托管拉丁字体
_tools/shot.mjs       截图脚本（开发用）
_tools/preview.mjs    批量出 preview/ 里的截图（开发用）
CHANGELOG.md          版本记录
```

改了什么、哪一版改的，看 [CHANGELOG.md](CHANGELOG.md)。

两个 `_tools/` 脚本要本机装有 playwright-core 和一个 Chromium，路径用环境变量指进去：

```bash
PLAYWRIGHT_PATH=/path/to/node_modules/playwright-core/index.mjs \
CHROME_PATH=/path/to/chrome.exe node _tools/shot.mjs
```

---

## 内容说明

馆、楼、藏品、人都是虚构的。海图上的地名参照了马略卡岛真实的地理（Palma、Sóller、Cabrera、Deià），但档案本身不存在。

贴图来自 [Poly Haven](https://polyhaven.com)，CC0。
字体：Cormorant Garamond、IBM Plex Mono（SIL OFL），自托管；中文用系统的宋体/思源宋体，网络允许时加载 Noto Serif SC。

---

## 许可证

[MIT](LICENSE)。拿去用、拿去改、拿去商用都行，不用打招呼。

馆、楼、藏品、人都是虚构的；代码不是。
