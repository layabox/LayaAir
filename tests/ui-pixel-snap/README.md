# UI 屏幕像素对齐与文字尺寸精度

本次改动分为两个独立部分，适用于引擎 3.4 的新 Graphics 渲染管线。

## 位置对齐

IDE **项目设置 → 2D → 像素对齐** 使用 `Config.pixelSnap: boolean`，默认关闭。Sprite / UI2 控件的 **Misc → 像素对齐** 默认继承，可显式开启或关闭。代码中可为 `Sprite.pixelSnap` 设置 `PixelSnapMode.Inherit / On / Off`，对应的序列化数字为 `0 / 1 / 2`。

最近的显式节点设置优先；没有节点覆盖时使用项目值。UI2 的 GTextField 内部 Text、富文本关联子节点也沿真实节点树继承。动画容器设为关闭后，其继承子节点恢复小数移动；显式开启的子节点仍可覆盖。重挂父节点只同步移动分支的继承值；修改容器模式只处理受影响的继承分支，在显式覆盖处停止。需要重绘的嵌套缓存和祖先缓存会置脏，普通节点不逐个调用 repaint，也不因此重建主 pass 合批。

修改项目默认值时，后续绘制使用新值。已生成的 bitmap、遮罩和滤镜纹理沿用原内容，等各自重绘时才更新。Native 在提交前同步项目默认值，JSVM 重载后首次提交会重新同步。

提交时以一个 Graphics 中首个纹理绘制点为参考（没有纹理时为节点局部原点），整份 Graphics 共享同一平移。计算顺序与标准着色器一致：节点/父节点世界变换、scrollRect 的 shader 偏移、当前 pass 的逆矩阵、Camera2D、投影尺寸、实际 viewport/RT 纹理尺寸。求得像素偏差后逆变换成提交矩阵的平移，原始变换和坐标不变。没有 DPR 大于 1 的跳过分支，也不改变 Stage 原有的画布分辨率策略。

首次同步、几何/文字更新、只更新变换、相机单独移动、渲染倍率变化和开关切换都重新检查偏移。负矩阵版本表示未结算的变换，不能被当成已缓存状态。顶点格式、Graphics Op buffer ABI、着色器、材质 key 和合批条件保持原样；标准路径没有新增 shader define 或 uniform。

| 路径 | 范围 |
| --- | --- |
| WebGL / WebGPU 标准 Graphics | 普通文字、UI2 文字、整句/逐字文字、富文本的同节点文字段、位图字体、图片、换帧、九宫格，包括网格生成路径；同一 Graphics 中其他几何也随统一平移移动 |
| 字距与尺寸 | 不逐字/逐顶点取整；同一 Text 的文字段和字形共用偏移，九宫格各块共用偏移，长度、形状与接缝不被拉伸 |
| 裁剪 | scrollRect 的后续平移参与对齐；裁剪/命中区域仍遵循原始布局，边界本身可能位于小数像素；不把裁剪边界额外取整 |
| bitmap / mask / 滤镜合成 | 子节点在各自 RT 像素空间绘制，最终缓存/滤镜纹理也在外层 pass 对齐。已扁平化内容的最终整体偏移由缓存根节点控制，内部子节点无法撤销该次整体平移。模糊滤镜仍有意产生软边 |
| 旋转、斜切、非整数缩放 | 只平移参考点，保留完整仿射形状；不保证所有边、字形、九宫格内部线或缩放后的缓存都像素完美。奇异/非有限的后续变换不吸附 |
| 富文本内嵌图片 | 独立子节点继承模式，各绘制节点分别对齐；不保证其与文字共用一个偏移 |
| 自定义 shader / Mesh2D、Spine、粒子、3D、DOM 输入框 | 不作为本功能的标准 UI 支持范围。自定义 shader 若追加位置变换，需要自行接入对齐计算 |
| Native GLES / LayaX | 使用配套的 LayaNative3.0 共用 C++ 提交路径，覆盖单四边形、Graphics 命令流和缓存合成。按当前 pass、相机、裁剪偏移和实际 viewport 计算平移。共享文字编译器保留精确尺寸 |
| NoRender | 保留属性与继承语义，没有 GPU 对齐行为 |

开关只改变渲染位置，不改变布局、原始矩阵或命中测试。缓慢移动可能逐像素跳动，动画容器应关闭。对齐只能消除位置引起的额外重采样；源纹理分辨率不足、CSS 拉伸或非整数采样比例仍可能模糊。

## 文字尺寸精度修复

这一修复始终生效，与新开关无关。移除了 GraphicsCompileContext、writeTextQuad 和旧 GraphicsRunner 中对文字纹理顶点的提前取整；TextRender 不再请求这种局部吸附。

二倍文字纹理宽 157 texel 时，逻辑宽度始终保留为 **78.5**，最终在二倍倍率下保持 **157** 像素，不再拉伸为 158。斜体顶点同样保留精度。

兼容性变化：即使新开关关闭，旧项目文字的宽高、字距或视觉边缘也可能与以前略有不同，因为原先被取整后的错误拉伸与局部吸附被移除。开启位置对齐只平移整段文字，不恢复旧的尺寸拉伸。

## 验证记录

2026-12-08，macOS Chrome，本地实际 GPU 渲染和像素读回。倍率通过离屏目标的实际渲染变换产生，覆盖 1、1.25、1.5、2、3；它们验证采样机制，不代表 Windows 字体显示验证。

- 引擎 `npm run build`、引擎与 IDE TypeScript 检查通过。
- `text-dimensions.test.cjs`：独立验证开/关两种状态下 157 texel 精度、局部矩阵与斜体尺寸。
- `math.test.cjs`：20 组倍率、相机、pass 逆变换和 viewport 组合，以及实际 RT 尺寸、负坐标、关闭、奇异矩阵、scrollRect 后续偏移和 scratch 复用。
- `ide-config.test.cjs`：一个默认关闭的项目开关、节点三态、旧项目缺失配置、预览应用开/关配置、中英文 JSON。
- 新 GPU 回归：WebGL / WebGPU 各 96 项均通过；详情见 `results/webgl.json` 与 `results/webgpu.json`。覆盖自身/父节点小数位移、居中布局、逐帧移动、非整数缩放与旋转、更新文字/换帧、默认关闭时避免单图与命令流重复更新顶点、关闭时只清除一次残留偏移及再次开启、逐字/富文本/位图字体、九宫格、裁剪、位图缓存、滤镜、相机单独移动和未结算变换版本。
- 原生的 CPU 对齐回归可在 LayaNative3.0 运行 `python3 test/render/pixel-snap/run.py`，覆盖五档实际倍率、相机、离屏 pass、裁剪和尺寸精度。
- 五种倍率下，关闭时的像素读回与整数位置基准明显不同；开启时与基准最大通道差不超过 1。对比图为 `results/webgl.png`、`results/webgpu.png`。
- 32 个兼容图片在关闭、开启和混合覆盖模式下均保持 **1 个批次**。静止帧未重复改写顶点，并复用同一对齐 scratch 对象。没有新增逐帧对象/数组创建；首次启用每个绘制 handle 时会惰性分配持久 scratch。另保留 1100 个 UI 绘制节点的 CPU 热路径基准工具；未做完整游戏长时间性能压测。
- 既有 Graphics GPU 回归：WebGL 66 项、WebGPU 75 项通过；retained batch 12 项和 atlas batch 12,000 个确定性序列通过。
- **Windows Chrome：按用户要求暂时跳过，尚未实际验证。**


## 继承、重绘与状态精简

- 取消全局继承版本号；Sprite 相关实例状态从 4 个字段减为 2 个。直接保存最近祖先的有效模式，项目默认值仍在读取时应用。读取开关是 O(1)，不遍历祖先。
- 设置模式和重挂节点时，只同步受影响的继承分支；显式覆盖分支被跳过，相同有效模式不使缓存重绘。保留 ADDED / REMOVED 回调中的正确继承语义。
- 取消逐节点 repaint、变换置脏和 Graphics 更新入队。只使相关离屏 pass、祖先缓存及 mask 使用者失效；嵌套缓存仍能实际重绘，显式覆盖缓存保持复用。
- 后续变换在每次提交时直接计算，读取当前 pass、相机和实际渲染目标；没有 pass 级 WeakMap、提交版本号或失效钩子。相机变化、多个 Area2D 和临时离屏 pass 都使用当次状态。
- 每个启用对齐的绘制 handle 复用结果矩阵计算参考点，删除独立参考点 Matrix；viewport 使用模块级同步 scratch，只复用临时对象，不缓存 pass 数据。没有新增逐帧数组或对象。
- 新增检查确认：不广播 repaint、不重建 live pass、只重绘受影响缓存、跳过显式覆盖及无关分支、重挂事件语义、mask 缓存失效，以及同一 pass 的两个相机区域互不干扰。

曾使用 1000 张图片、100 个 Text 和五层容器评估 pass 级矩阵缓存。它没有提供足以抵消额外失效逻辑的稳定收益，因此已按用户要求撤掉。`results/optimization.json` 仅保留当时的历史评估数据，不代表当前实现或当前构建。

基准工具衡量绘制 handle 的 CPU 提交路径，不代表实际游戏 FPS；每项预热后取 7 次测量中位数。当前工具不再包含 pass 缓存刷新钩子。

基准可用 `node tests/ui-pixel-snap/run-gpu.cjs webgl --benchmark` 或 `webgpu --benchmark` 复跑；`LAYA_TEST_LIBS` 可指向对照构建的 libs 目录。

## 复跑

在引擎仓库根目录运行：

```sh
npm run build
node tests/ui-pixel-snap/text-dimensions.test.cjs
node tests/ui-pixel-snap/math.test.cjs
node tests/ui-pixel-snap/ide-config.test.cjs /path/to/LayaAirIDE-3.4
node tests/ui-pixel-snap/run-gpu.cjs webgl
node tests/ui-pixel-snap/run-gpu.cjs webgpu
```

GPU runner 创建临时本地服务和无头 Chrome，输出 JSON 报告与截图位置。Windows 上自动查找 Program Files 下的 Chrome，也可通过 `CHROME` 环境变量指定可执行文件。Windows 验收除了运行回归，还应使用项目实际字体，检查中文、小字号、粗体、描边、富文本与系统缩放 100% / 125% / 150% / 200% / 300%，记录 Chrome 版本、GPU、字体与系统缩放。系统缩放与 canvas 实际像素倍率应分别记录。
