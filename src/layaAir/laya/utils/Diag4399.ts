/**
 * @internal
 * 4399 粒子开销诊断（仅诊断分支）。热点处只做累加，
 * 每帧开头由 Stage 调用 flush，用 Tracy plot 写出上一帧的值并清零。
 * 没有 conchProfiler.Plot 时只清零。
 */
export class Diag4399 {
    /** 粒子渲染前回调 _renderUpdate 次数、JS 本体累计 ms */
    static cbCount = 0;
    static cbMs = 0;
    /** 其中进入 transform uniform 分支的次数、该分支累计 ms */
    static cbDirtyCount = 0;
    static cbDirtyMs = 0;
    /** ShurikenParticleSystem._prepareRender 次数、累计 ms */
    static prepareCount = 0;
    static prepareMs = 0;
    /** LayaXTransform3D：_worldRotation 调用（含父链递归） */
    static worldRotation = 0;
    /** LayaXTransform3D：worldMatrix 走父矩阵相乘重算 */
    static worldMatrixMultiply = 0;
    /** LayaXTransform3D：子节点位置读取离开快路径 */
    static childPositionFallback = 0;
    /** LayaXTransform3D：子节点位置经父 worldMatrix 计算 */
    static positionFromParent = 0;
    /** LayaXTransform3D：chunk 版本变化后的视图检查、实际重绑 */
    static staleCheck = 0;
    static rebind = 0;

    private static _profiler: any;
    private static _inited = false;

    static flush(): void {
        if (!Diag4399._inited) {
            Diag4399._inited = true;
            const g: any = typeof window !== "undefined" ? window : globalThis;
            const p = g && g.conchProfiler;
            Diag4399._profiler = p && p.Plot && (!p.isEnabled || p.isEnabled()) ? p : null;
        }
        const p = Diag4399._profiler;
        if (p) {
            p.Plot("diag/particle/cb_count", Diag4399.cbCount);
            p.Plot("diag/particle/cb_ms", Diag4399.cbMs);
            p.Plot("diag/particle/cb_dirty_count", Diag4399.cbDirtyCount);
            p.Plot("diag/particle/cb_dirty_ms", Diag4399.cbDirtyMs);
            p.Plot("diag/particle/prepare_count", Diag4399.prepareCount);
            p.Plot("diag/particle/prepare_ms", Diag4399.prepareMs);
            p.Plot("diag/transform/world_rotation", Diag4399.worldRotation);
            p.Plot("diag/transform/world_matrix_multiply", Diag4399.worldMatrixMultiply);
            p.Plot("diag/transform/child_position_fallback", Diag4399.childPositionFallback);
            p.Plot("diag/transform/position_from_parent", Diag4399.positionFromParent);
            p.Plot("diag/transform/stale_check", Diag4399.staleCheck);
            p.Plot("diag/transform/rebind", Diag4399.rebind);
        }
        Diag4399.cbCount = Diag4399.cbMs = Diag4399.cbDirtyCount = Diag4399.cbDirtyMs = 0;
        Diag4399.prepareCount = Diag4399.prepareMs = 0;
        Diag4399.worldRotation = Diag4399.worldMatrixMultiply = 0;
        Diag4399.childPositionFallback = Diag4399.positionFromParent = 0;
        Diag4399.staleCheck = Diag4399.rebind = 0;
    }
}
