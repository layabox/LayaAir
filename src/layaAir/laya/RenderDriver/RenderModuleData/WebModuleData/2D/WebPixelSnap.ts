import { Matrix } from "../../../../maths/Matrix";
import { Vector4 } from "../../../../maths/Vector4";
import { ShaderDefines2D } from "../../../../webgl/shader/d2/ShaderDefines2D";
import type { IRenderContext2D } from "../../../DriverDesign/2DRenderPass/IRenderContext2D";
import type { WebRenderStruct2D } from "./WebRenderStruct2D";

// Synchronous scratch only; no pass/camera state is cached between submissions.
const viewport = new Vector4();

/**
 * @internal Shared by WebGL and WebGPU Graphics submission (including cached composites).
 * Mirrors TextureVS2D / Sprite2DVertex.getViewPos; never changes authoritative transforms.
 * A single anchor supplies a translation for the entire Graphics, preserving glyph advances,
 * texture extents and nine-grid seams. Rotated/skewed geometry keeps its shape.
 */
export class WebPixelSnap {
    readonly matrix = new Matrix();
    changed: boolean = false;
    private _offsetX: number = 0;
    private _offsetY: number = 0;

    get hasOffset(): boolean {
        return this._offsetX !== 0 || this._offsetY !== 0;
    }

    /** All submitted vertices have just been replaced with unaligned geometry. */
    resetOffset(): void {
        this._offsetX = this._offsetY = 0;
    }

    update(owner: WebRenderStruct2D, context: IRenderContext2D, source: Matrix,
        anchorX: number, anchorY: number, enabled: boolean): Matrix {
        let dx = 0, dy = 0;
        if (enabled) {
            // Match the shader's global -> pass inverse -> camera -> projection -> viewport path.
            let a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0;
            const pass = context.passData;
            if (pass?.hasDefine(ShaderDefines2D.RENDERTEXTURE)) {
                const x = pass.getVector3(ShaderDefines2D.UNIFORM_INVERTMAT_0);
                const y = pass.getVector3(ShaderDefines2D.UNIFORM_INVERTMAT_1);
                a = x.x; c = x.y; tx = x.z;
                b = y.x; d = y.y; ty = y.z;
            }
            const global = owner.globalRenderData?.globalShaderData;
            const size = pass?.getVector2(ShaderDefines2D.UNIFORM_SIZE);
            if (size && global?.hasDefine(ShaderDefines2D.SHADERDEFINE_CAMERA2D)) {
                const e = global.getMatrix3x3(ShaderDefines2D.VIEW2D).elements;
                const na = e[0] * a + e[3] * b;
                const nb = e[1] * a + e[4] * b;
                const nc = e[0] * c + e[3] * d;
                const nd = e[1] * c + e[4] * d;
                const nx = e[0] * tx + e[3] * ty + e[6] + size.x / 2;
                ty = e[1] * tx + e[4] * ty + e[7] + size.y / 2;
                a = na; b = nb; c = nc; d = nd; tx = nx;
            }
            context.getOffscreenView(viewport);
            const texture = context.getRenderTarget()?._textures[0];
            const width = texture ? texture.width : viewport.z;
            const height = texture ? texture.height : viewport.w;
            if (size && size.x > 0 && size.y > 0 && width > 0 && height > 0) {
                const sx = width / size.x, sy = height / size.y;
                a *= sx; c *= sx; tx *= sx;
                b *= sy; d *= sy; ty *= sy;
                const det = a * d - b * c;
                const spriteData = owner.spriteShaderData;
                const clipOffset = spriteData?.hasDefine(ShaderDefines2D.UNIFORMCLIP)
                    ? spriteData.getVector2(ShaderDefines2D.UNIFORM_CLIPOFFSET) : null;
                const x = source.a * anchorX + source.c * anchorY + source.tx + (clipOffset ? clipOffset.x : 0);
                const y = source.b * anchorX + source.d * anchorY + source.ty + (clipOffset ? clipOffset.y : 0);
                const px = a * x + c * y + tx;
                const py = b * x + d * y + ty;
                if (Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(det) && Math.abs(det) > 1e-12) {
                    const ex = Math.round(px + 1e-6) - px;
                    const ey = Math.round(py + 1e-6) - py;
                    dx = (d * ex - c * ey) / det;
                    dy = (a * ey - b * ex) / det;
                    if (Math.abs(dx) < 1e-7) dx = 0;
                    if (Math.abs(dy) < 1e-7) dy = 0;
                }
            }
        }
        this.changed = dx !== this._offsetX || dy !== this._offsetY;
        this._offsetX = dx;
        this._offsetY = dy;
        source.copyTo(this.matrix);
        this.matrix.tx += dx;
        this.matrix.ty += dy;
        return this.matrix;
    }
}
