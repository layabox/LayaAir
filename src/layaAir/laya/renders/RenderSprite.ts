import { ILaya } from "../../ILaya";
import { LayaEnv } from "../../LayaEnv";
import { NodeFlags } from "../Const";
import { RenderTargetFormat } from "../RenderEngine/RenderEnum/RenderTargetFormat";
import { Sprite } from "../display/Sprite";
import { SpriteConst } from "../display/SpriteConst";
import { SpriteStyle } from "../display/css/SpriteStyle";
import { Filter } from "../filters/Filter";
import { Matrix } from "../maths/Matrix";
import { Rectangle } from "../maths/Rectangle";
import { RenderTexture2D } from "../resource/RenderTexture2D";
import { HitArea } from "../utils/HitArea";
import { Stat } from "../utils/Stat";
import { Context } from "./Context";
import { LayaGLQuickRunner } from "./LayaGLQuickRunner";
import { Render2DSimple } from "./Render2D";
import { SpriteCache } from "./SpriteCache";

/**
 * @ignore
 */
export interface _RenderFunction {
    (sp: Sprite, ctx: Context, x: number, y: number): void;
}

const INIT = 0x11111;
/**
 * @ignore
 * @en Sprite renderer.
 * @zh 精灵渲染器
 */
export class RenderSprite {
    /** @private*/
    static cacheNormalEnable = true;
    /** @private */
    static renders: RenderSprite[] = [];
    /** @private */
    protected static NORENDER = new RenderSprite(0, null);
    /** @internal */
    _next: RenderSprite;
    /** @internal */
    _fun: (sp: Sprite, ctx: Context, x: number, y: number) => void;

    /** @internal */
    static __init__(): void {
        LayaGLQuickRunner.__init__();
        var initRender = new RenderSprite(INIT, null);
        //总共的组合数量
        let len = RenderSprite.renders.length = SpriteConst.CHILDS * 2;
        for (let i = 0; i < len; i++)
            RenderSprite.renders[i] = initRender;

        RenderSprite.renders[0] = new RenderSprite(0, null);
    }

    //初始化，这个函数是一个引导函数，主要是用来构建每个type对应的函数链
    private static _initRenderFun(sprite: Sprite, context: Context, x: number, y: number): void {
        var type = sprite._renderType;
        var r = RenderSprite.renders[type] = RenderSprite._getTypeRender(type);
        r._fun(sprite, context, x, y);
    }

    private static _getTypeRender(type: number): RenderSprite {
        if (LayaGLQuickRunner.map[type] && LayaEnv.isPlaying) return new RenderSprite(type, null);
        var rst: RenderSprite | null = null;
        var tType = SpriteConst.CHILDS;
        while (tType > 0) {
            if (tType & type)
                rst = new RenderSprite(tType, rst);
            tType = tType >> 1;
        }
        return rst;
    }

    constructor(type: number, next: RenderSprite | null) {
        if (LayaGLQuickRunner.map[type] && LayaEnv.isPlaying) {
            this._fun = LayaGLQuickRunner.map[type];
            this._next = RenderSprite.NORENDER;
            return;
        }
        this._next = next || RenderSprite.NORENDER;
        switch (type) {
            case 0:
                this._fun = this._no;
                return;
            case SpriteConst.ALPHA:
                this._fun = this._alpha;
                return;
            case SpriteConst.TRANSFORM:
                this._fun = this._transform;
                return;
            case SpriteConst.BLEND:
                this._fun = this._blend;
                return;
            case SpriteConst.CANVAS:
                this._fun = this._canvas;
                return;
            case SpriteConst.MASK:
                this._fun = this._mask;
                return;
            case SpriteConst.CLIP:
                this._fun = this._clip;
                return;
            case SpriteConst.GRAPHICS:
                this._fun = this._graphics;
                return;
            case SpriteConst.CHILDS:
                this._fun = this._children;
                return;
            case SpriteConst.CUSTOM:
                this._fun = this._custom;
                return;
            case SpriteConst.TEXTURE:
                this._fun = this._texture;
                return;
            case SpriteConst.FILTERS:
                this._fun = Filter._filter;
                return;
            case SpriteConst.HITAREA:
                this._fun = this._hitarea;
                return;
            case SpriteConst.RENDERNODE2D:
                this._fun = this._renderNode2D;
                break;
            case INIT:
                this._fun = RenderSprite._initRenderFun;
                return;
        }
    }

    _renderNode2D(sprite: Sprite, context: Context, x: number, y: number): void {

        if (sprite._renderNode.addCMDCall)
            sprite._renderNode.addCMDCall(context, x, y);

        context.drawLeftData();//强制渲染之前的遗留
        if (context._render2DManager._renderEnd) {
            context._render2DManager._renderEnd = false;
            context._render2DManager.addRenderObject(sprite._renderNode);
        } else {
            context._render2DManager.addRenderObject(sprite._renderNode);
        }

        if (this._next != RenderSprite.NORENDER)
            this._next._fun(sprite, context, x, y);
    }

    /**@internal */
    _no(sprite: Sprite, context: Context, x: number, y: number): void {
    }

    /**@internal */
    _custom(sprite: Sprite, context: Context, x: number, y: number): void {
        sprite.customRender(context, x, y);
        this._next._fun(sprite, context, 0, 0);
    }

    /**@internal */
    _clip(sprite: Sprite, context: Context, x: number, y: number): void {
        let next = this._next;
        if (next == RenderSprite.NORENDER) return;

        if (sprite._getBit(NodeFlags.DISABLE_INNER_CLIPPING) && !context._drawingToTexture) {
            next._fun(sprite, context, x, y);
            return;
        }

        let r = sprite._style.scrollRect;
        let width = r.width;
        let height = r.height;
        if (width === 0)
            width = 0.001;
        if (height === 0)
            height = 0.001;
        context.save();
        context.clipRect(x, y, width, height);
        next._fun(sprite, context, x - r.x, y - r.y);
        context.restore();
    }

    /**@internal */
    _texture(sprite: Sprite, context: Context, x: number, y: number): void {
        if (!sprite._getBit(NodeFlags.HIDE_BY_EDITOR)) {
            var tex = sprite.texture;
            if (tex._getSource()) {
                var width = sprite._isWidthSet ? sprite._width : tex.sourceWidth;
                var height = sprite._isHeightSet ? sprite._height : tex.sourceHeight;
                var wRate = width / tex.sourceWidth;
                var hRate = height / tex.sourceHeight;
                width = tex.width * wRate;
                height = tex.height * hRate;
                if (width > 0 && height > 0) {
                    let px = x - sprite.pivotX + tex.offsetX * wRate;
                    let py = y - sprite.pivotY + tex.offsetY * hRate;
                    context._material = sprite.graphics.material;
                    context.drawTexture(tex, px, py, width, height, 0xffffffff);
                    context._material = null;
                }
            }
        }
        if (this._next != RenderSprite.NORENDER)
            this._next._fun(sprite, context, x, y);
    }

    /**@internal */
    _graphics(sprite: Sprite, context: Context, x: number, y: number): void {
        if (!sprite._getBit(NodeFlags.HIDE_BY_EDITOR)) {
            let style = sprite._style;
            let g = sprite._graphics;
            g && g._render(sprite, context, x - style.pivotX, y - style.pivotY);
        }

        if (this._next != RenderSprite.NORENDER)
            this._next._fun(sprite, context, x, y);
    }

    /**@internal IDE only*/
    _hitarea(sprite: Sprite, context: Context, x: number, y: number): void {
        if (!context._drawingToTexture && sprite.hitArea) {
            var style = sprite._style;
            var g = (<HitArea>sprite.hitArea)._hit;
            var temp = context.globalAlpha;
            context.globalAlpha *= 0.5;
            g && g._render(sprite, context, x - style.pivotX, y - style.pivotY);
            g = (<HitArea>sprite.hitArea)._unHit;
            g && g._render(sprite, context, x - style.pivotX, y - style.pivotY);
            context.globalAlpha = temp;
        }
        if (this._next != RenderSprite.NORENDER)
            this._next._fun(sprite, context, x, y);
    }

    /**@internal */
    _alpha(sprite: Sprite, context: Context, x: number, y: number): void {
        var style = sprite._style;
        var alpha = style.alpha;
        if (alpha > 0.01 || sprite._needRepaint()) {
            //save alpha to temp
            var temp = context.globalAlpha;
            context.globalAlpha *= alpha;
            if (this._next != RenderSprite.NORENDER)
                this._next._fun(sprite, context, x, y);
            //restore alpha
            context.globalAlpha = temp;
        }
    }

    /**@internal */
    _transform(sprite: Sprite, context: Context, x: number, y: number): void {
        var transform = sprite.transform, _next = this._next;
        if (transform && _next != RenderSprite.NORENDER) {
            context.save();
            context.transform(transform.a, transform.b, transform.c, transform.d, transform.tx + x, transform.ty + y);
            _next._fun(sprite, context, 0, 0);
            context.restore();
        } else {
            if (_next != RenderSprite.NORENDER)
                _next._fun(sprite, context, x, y);
        }
    }

    /**@internal */
    _children(sprite: Sprite, context: Context, x: number, y: number): void {
        let style: SpriteStyle = sprite._style;
        let childs = <Sprite[]>sprite._children, n = childs.length;
        x = x - sprite.pivotX;
        y = y - sprite.pivotY;
        let textLastRender: boolean = sprite._getBit(NodeFlags.DRAWCALL_OPTIMIZE) && context.drawCallOptimize(true);
        let drawingToTexture = context._drawingToTexture;
        let rect: Rectangle;
        let left: number, top: number, right: number, bottom: number, x2: number, y2: number;

        if (style.viewport) {
            rect = style.viewport;
            left = rect.x;
            top = rect.y;
            right = rect.right;
            bottom = rect.bottom;
        }

        for (let i = 0; i < n; ++i) {
            let ele = childs[i];
            let visFlag: boolean;
            if (drawingToTexture)
                visFlag = ele._visible && !ele._getBit(NodeFlags.ESCAPE_DRAWING_TO_TEXTURE);
            else
                visFlag = ele._visible || ele._getBit(NodeFlags.DISABLE_VISIBILITY);
            if (visFlag) {
                if (rect && ((x2 = ele._x) >= right || (x2 + ele.width) <= left || (y2 = ele._y) >= bottom || (y2 + ele.height) <= top))
                    visFlag = false;
                else if (sprite._cacheStyle.mask == ele && (!ele._getBit(NodeFlags.DISABLE_VISIBILITY) || drawingToTexture))
                    visFlag = false;
            }

            if (visFlag) {
                if (ele._getBit(NodeFlags.DISABLE_OUTER_CLIPPING))
                    context.clipRect(0, 0, 1, 1, true);

                ele.render(context, x, y);
            }
        }
        textLastRender && context.drawCallOptimize(false);
    }

    /**
     * 把sprite的下一步渲染到缓存的rt上
     * 要求外面可以直接使用，不用考虑图集的偏移之类的问题
     * @param sprite 
     * @param context 
     * @returns 
     */
    _renderNextToCacheRT(sprite: Sprite, context: Context, marginLeft = 0, marginTop = 0, marginRight = 0, marginBottom = 0) {
        var _cacheStyle = sprite._getCacheStyle();
        if (sprite._needRepaint() || !_cacheStyle.renderTexture || ILaya.stage.isGlobalRepaint()) {
            let oldRT = _cacheStyle.renderTexture;
            let canReuseRT = !!oldRT && !oldRT.destroyed
                && marginLeft === 0 && marginTop === 0 && marginRight === 0 && marginBottom === 0
                && !sprite.mask
                && (!sprite.filters || sprite.filters.length === 0);
            //如果需要构造RenderTexture
            // 先计算需要的texuture的大小。
            let scaleInfo = sprite._cacheStyle._calculateCacheRect(sprite, "bitmap"/*sprite._cacheStyle.cacheAs*/, 0, 0);
            //tRec相当于贴图在sprite坐标系下的位置
            let tRec = _cacheStyle.cacheRect;
            if (tRec.width <= 0 || tRec.height <= 0) {
                if (oldRT && !oldRT.destroyed) {
                    oldRT.destroy();
                }
                //什么也没渲染，注意设置rt为null，后面会判断
                _cacheStyle.renderTexture = null;
                return false;
            }
            //计算cache画布的大小
            Stat.canvasBitmap++;

            //overscan: _calculateCacheRect 会对小数 bounds 做 floor，内容右/下沿最多可被裁 ~2px，
            //且抗锯齿/描边外延会紧贴 RT 边界。四周各补 2px 透明边避免内容被裁切，
            //同时 tRec 同步平移，保证 blit 回贴仍为 1:1 像素映射。
            const cachePad = 2;
            let w = tRec.width * scaleInfo.x + marginLeft + marginRight + cachePad * 2;
            let h = tRec.height * scaleInfo.y + marginTop + marginBottom + cachePad * 2;
            let rt: RenderTexture2D;
            if (canReuseRT && oldRT.width === w && oldRT.height === h && oldRT.getColorFormat() === RenderTargetFormat.R8G8B8A8) {
                rt = oldRT;
            } else {
                if (oldRT && !oldRT.destroyed) {
                    oldRT.destroy();
                }
                rt = new RenderTexture2D(w, h, RenderTargetFormat.R8G8B8A8);
            }
            let ctx = new Context();
            ctx.copyState(context);
            ctx.size(w, h);
            ctx.clearBG(0, 0, 0, 0);
            ctx.render2D = new Render2DSimple(rt);
            let tempY = Render2DSimple.rendercontext2D.invertY;
            Render2DSimple.rendercontext2D.invertY = true;
            ctx.startRender();
            /*
                由于tRec与rt的原点并不重合：
                1. 图集中的小图可能有被裁掉的空白，这时候tRec.x>0 ，rt的原点就在节点原点的右边
                2. 节点下的子可能在负的位置渲染，这时候rt的原点就在原点的左边
                所以为了rt能正确的包含节点的渲染效果，应该偏移一下节点再渲染，具体就是取节点在rt坐标系下的值
                当使用这个rt的时候，要反向偏移，即偏移rt在节点坐标系下的值
            */
            let offX = tRec.x - marginLeft - cachePad;   //margin和cachePad要算到偏移中
            let offY = tRec.y - marginTop - cachePad;
            this._next._fun(sprite, ctx, -offX, -offY);
            /*
                注意：若当前节点同时带有 mask，_next._fun 执行的正是 _mask。
                _mask 内部会重新调用 _calculateCacheRect 并直接修改 _cacheStyle.cacheRect，
                会将前面减去的 cachePad 偏移冲掉，导致后续 blit 回贴时丢失补偿，使得整体向右下偏移 cachePad(2px)。
                因此必须在 _next 执行完毕后，强制将计算好的 offX/offY 写回 _cacheStyle.cacheRect。
            */
            _cacheStyle.cacheRect.x = offX;
            _cacheStyle.cacheRect.y = offY;
            ctx.endRender();
            Render2DSimple.rendercontext2D.invertY = tempY;
            //临时，恢复
            ctx.render2D.setRenderTarget(context.render2D.out);
            ctx.destroy();
            _cacheStyle.renderTexture = rt;
            return true;    //重绘
        }
        return false;
    }

    /**@internal */
    _canvas(sprite: Sprite, context: Context, x: number, y: number): void {
        var _cacheStyle = sprite._cacheStyle;
        var _next = this._next;

        if (!context._drawingToTexture && _cacheStyle.mask && _cacheStyle.mask._getBit(NodeFlags.DISABLE_VISIBILITY)) {
            //虽然有mask但是mask不可见，则不走这个流程。
            _next._fun(sprite, context, x, y);
            return;
        }

        let isbmp = sprite.cacheAs === 'bitmap';
        if (isbmp) {
            //temp
            context.drawLeftData();
            this._renderNextToCacheRT(sprite, context);
            // RenderSprite.RenderToCacheTexture(sprite,context,x,y)
            var tRec = _cacheStyle.cacheRect;
            context._material = sprite.graphics.material;
            let rt = _cacheStyle.renderTexture;
            if (rt) {
                // 回贴按设备像素对齐（与文本直绘的 drawTexAlign 一致），
                // 避免节点/父链位于小数坐标时整张 RT 被双线性重采样导致模糊。
                let preAlign = context.drawTexAlign;
                context.drawTexAlign = true;
                context._drawRenderTexture(rt, x + tRec.x, y + tRec.y, rt.width, rt.height, null, 1, [0, 1, 1, 1, 1, 0, 0, 0]);
                context.drawTexAlign = preAlign;
            }
            context._material = null;
        } else {
            if (!RenderSprite.cacheNormalEnable) {
                _next._fun(sprite, context, x, y);
                return;
            } else {
                context.drawLeftData();
                SpriteCache.renderCacheAsNormal(context, sprite, this._next, x, y);
            }
        }
    }

    /**
     * @en Renders a sprite to a RenderTexture2D. Determines the render target based on the provided parameters. If a render texture is provided, it uses that. Otherwise, it creates a new one based on the sprite's cache rect and other factors. Optionally, can draw a render rectangle based on the isDrawRenderRect parameter.
     * @param sprite The sprite to be rendered.
     * @param context The context for rendering.
     * @param x The x-coordinate for rendering.
     * @param y The y-coordinate for rendering.
     * @param renderTexture The optional RenderTexture2D to render to. If not provided, a new one will be created if needed.
     * @param isDrawRenderRect A boolean indicating whether to draw the render rectangle. When true, it starts drawing from (0,0) of the render texture and subtracts the offset of the cache rectangle. When false, it keeps the sprite's original relative position for drawing.
     * @returns The RenderTexture2D that the sprite is rendered to.
     * @zh 将一个精灵渲染到一个渲染纹理上。根据提供的参数确定渲染目标。如果提供了渲染纹理，则使用该纹理。否则，根据精灵的缓存矩形和其他因素创建一个新的。可以根据 isDrawRenderRect 参数选择是否绘制渲染矩形。
     * @param sprite 要被渲染的精灵。
     * @param context 用于渲染的上下文。
     * @param x 渲染的 x 坐标。
     * @param y 渲染的 y 坐标。
     * @param renderTexture 可选的渲染纹理。如果未提供，在需要时会创建一个新的。
     * @param isDrawRenderRect 一个布尔值，表示是否绘制渲染矩形。为 true 时，从渲染纹理的(0,0)点开始绘制，但要减去缓存矩形的偏移；为 false 时，保持精灵的原始相对位置进行绘制。
     * @returns 渲染的 RenderTexture2D。
     */
    static RenderToRenderTexture(sprite: Sprite, context: Context | null, x: number, y: number, renderTexture: RenderTexture2D = null, isDrawRenderRect: boolean = true) {
        //如果需要构造RenderTexture
        // 先计算需要的texuture的大小。
        let scaleInfo = sprite._getCacheStyle()._calculateCacheRect(sprite, "bitmap"/*sprite._cacheStyle.cacheAs*/, 0, 0);

        //需要应用自己的transform？
        this._transBound(sprite._cacheStyle.cacheRect, sprite.transform);

        let tRec = sprite._cacheStyle.cacheRect;
        let ctx = new Context();
        ctx._drawingToTexture = true;
        context && ctx.copyState(context);
        let rt = renderTexture;
        if (rt) {
            ctx.size(rt.width, rt.height);
            ctx.clearBG(RenderTexture2D._clearColor.r, RenderTexture2D._clearColor.g, RenderTexture2D._clearColor.b, RenderTexture2D._clearColor.a);
        } else {
            //计算cache画布的大小

            let w = tRec.width * scaleInfo.x + (isDrawRenderRect ? 0 : tRec.x);
            let h = tRec.height * scaleInfo.y + (isDrawRenderRect ? 0 : tRec.y);
            rt = new RenderTexture2D(w, h, RenderTargetFormat.R8G8B8A8);
            ctx.size(w, h);
            ctx.clearBG(0, 0, 0, 0);
        }
        ctx.render2D = ctx.render2D.clone(rt);

        ctx.startRender();
        //把位置移到0，所以要-sprite.xy, 考虑图集空白，所以要-tRec.xy,因为tRec.xy是sprite空间的，所以转到贴图空间是取反
        if (isDrawRenderRect) {
            sprite.render(ctx, x - sprite.x - tRec.x, y - sprite.y - tRec.y);
        } else {
            sprite.render(ctx, x - sprite.x, y - sprite.y);
        }

        ctx.endRender();
        ctx._drawingToTexture = false;
        //临时，恢复
        context && ctx.render2D.setRenderTarget(context.render2D.out);
        ctx.destroy();
        return rt;
    }
    /**
     * @en Renders a sprite to a cache texture. Checks if the sprite needs repainting or if the cache texture is missing or if there is a global repaint. If so, creates a new cache texture by rendering the sprite to a RenderTexture2D. 
     * @param sprite The sprite to be rendered.
     * @param context The context for rendering.
     * @param x The x-coordinate for rendering.
     * @param y The y-coordinate for rendering.
     * @param isDrawRenderRect A boolean indicating whether to draw the render rectangle. When true, it starts drawing from (0,0) of the render texture and subtracts the offset of the cache rectangle. When false, it keeps the sprite's original relative position for drawing.
     * @returns A boolean indicating whether a new cache texture was created (true for repaint, false otherwise).
     * @zh 将精灵画在当前贴图的 x,y 位置。检查精灵是否需要重绘、缓存纹理是否缺失或者是否有全局重绘。如果是，则通过将精灵渲染到一个渲染纹理来创建新的缓存纹理。
     * @param sprite 要被渲染的精灵。
     * @param context 用于渲染的上下文。
     * @param x 渲染的 x 坐标。
     * @param y 渲染的 y 坐标。
     * @param isDrawRenderRect 一个布尔值，表示是否绘制渲染矩形。为 true 时，从渲染纹理的(0,0)点开始绘制，但要减去缓存矩形的偏移；为 false 时，保持精灵的原始相对位置进行绘制。
     * @returns 一个布尔值，表示是否创建了新的缓存纹理（true 表示重绘，false 表示未重绘）。
     */
    static RenderToCacheTexture(sprite: Sprite, context: Context | null, x: number, y: number, isDrawRenderRect: boolean = true) {
        var _cacheStyle = sprite._getCacheStyle();
        if (sprite._needRepaint() || !_cacheStyle.renderTexture || ILaya.stage.isGlobalRepaint()) {
            if (_cacheStyle.renderTexture) {
                _cacheStyle.renderTexture.destroy();//TODO 优化， 如果大小相同，可以重复利用
            }
            _cacheStyle.renderTexture = RenderSprite.RenderToRenderTexture(sprite, context, x, y, null, isDrawRenderRect);
            return true;    //重绘
        }
        return false;
    }

    /**@internal */
    _blend(sprite: Sprite, context: Context, x: number, y: number): void {
        var style = sprite._style;
        context.save();
        context.globalCompositeOperation = style.blendMode;
        this._next._fun(sprite, context, x, y);
        context.restore();
    }

    private static  _transBound(bound: Rectangle, trans: Matrix) {
        if(!trans || !bound)
            return;
        // 获取变换矩阵的分量
        let a = trans.a, b = trans.b, c = trans.c, d = trans.d;

        // 计算变换后的左上角和右下角
        let x1 = bound.x;
        let y1 = bound.y;
        let x2 = x1 + bound.width;
        let y2 = y1 + bound.height;

        // 预计算四个基础变换值
        let tx1 = x1 * a;
        let tx2 = x2 * a;
        let ty1 = y1 * c;
        let ty2 = y2 * c;

        let px1 = x1 * b;
        let px2 = x2 * b;
        let py1 = y1 * d;
        let py2 = y2 * d;

        // 计算包围盒
        let minX = Math.min(tx1 + ty1, tx1 + ty2, tx2 + ty1, tx2 + ty2);
        let maxX = Math.max(tx1 + ty1, tx1 + ty2, tx2 + ty1, tx2 + ty2);
        let minY = Math.min(px1 + py1, px1 + py2, px2 + py1, px2 + py2);
        let maxY = Math.max(px1 + py1, px1 + py2, px2 + py1, px2 + py2);

        // 设置新的包围盒,加上mask的位置偏移
        bound.setTo(
            minX,
            minY,
            maxX - minX,
            maxY - minY
        );
    }

    //保存rect，避免被修改。例如 RenderSprite.RenderToCacheTexture 会修改cache的rect
    private _spriteRect_TextureSpace = new Rectangle();
    private _maskRect_TextureSpace = new Rectangle();
    _mask(sprite: Sprite, ctx: Context, x: number, y: number): void {
        let mask = sprite.mask;
        if (mask._getBit(NodeFlags.DISABLE_VISIBILITY) && !ctx._drawingToTexture) {
            if (this._next != RenderSprite.NORENDER)
                this._next._fun(sprite, ctx, x, y);
            return;
        }

        let cache = sprite._getCacheStyle();
        //由于mask必须是sprite的子，因此mask变了必然导致sprite的重绘，所以就不缓存多个rt了
        if (sprite._needRepaint() || !cache.renderTexture || cache.renderTexture.destroyed || ILaya.stage.isGlobalRepaint()) {
            let oldRT = cache.renderTexture;
            let canReuseRT = !!oldRT && !oldRT.destroyed
                && cache.userSetCache !== "bitmap"
                && !cache.maskParent
                && (!sprite.filters || sprite.filters.length === 0);

            /**
             * 这里比较绕，需要解释一下
             * 目前的做法是把sprite的rect和mask的rect都转到sprite的原始原点（左上角）空间，这里叫做TextureSpace，简称t空间
             * 然后在t空间做rect交集
             */
            sprite._cacheStyle._calculateCacheRect(sprite, "bitmap", 0, 0);
            let spRect_TS = this._spriteRect_TextureSpace.copyFrom(cache.cacheRect);
            if (spRect_TS.width <= 0 || spRect_TS.height <= 0) {
                if (oldRT && !oldRT.destroyed) {
                    cache.renderTexture = null;
                }
                return;
            }
            //转到sprite的原始空间
            spRect_TS.x += sprite.pivotX;
            spRect_TS.y += sprite.pivotY;

            //这个时候获得的rect是包含pivot的。下面的mask按照规则是作为sprite的子来计算，但是，他的位置是相对于原始位置
            //而不是pivot，所以需要根据mask的pivot调整mask的rect的位置

            //TODO mask如果非常简单，就不要先渲染到texture上
            let maskcache = mask._getCacheStyle();
            maskcache._calculateCacheRect(mask, "bitmap", 0, 0);  //后面的参数传入mask.xy没有效果，只能后面自己单独加上
            //可能有旋转，所以把mask应用一下自己的变换
            RenderSprite._transBound(maskcache.cacheRect,mask.transform);
            let maskRect_TS = this._maskRect_TextureSpace.copyFrom(maskcache.cacheRect);
            //maskRect是mask自己的,相对于自己的锚点，要转到sprite原始空间
            //把mask的xy应用一下，就是在sprite原始空间（t空间）的位置
            maskRect_TS.x += mask._x;
            maskRect_TS.y += mask._y;

            //计算cache画布的大小，就是两个rect的交集，这个交集作为渲染区域。t空间
            let x1 = Math.max(spRect_TS.x, maskRect_TS.x);
            let y1 = Math.max(spRect_TS.y, maskRect_TS.y);
            let x2 = Math.min(spRect_TS.x + spRect_TS.width, maskRect_TS.x + maskRect_TS.width);
            let y2 = Math.min(spRect_TS.y + spRect_TS.height, maskRect_TS.y + maskRect_TS.height);

            let width1 = x2 - x1;
            let height1 = y2 - y1;
            if (width1 <= 0 || height1 <= 0) {
                if (oldRT && !oldRT.destroyed) {
                    cache.renderTexture = null;
                }
                return;
            }

            let rtW = Math.ceil(width1 - 1e-6);
            let rtH = Math.ceil(height1 - 1e-6);
            if (rtW <= 0 || rtH <= 0) {
                if (oldRT && !oldRT.destroyed) {
                    cache.renderTexture = null;
                }
                return;
            }

            //先渲染mask，避免rt混乱的可能性。这里的ctx目前只是用来恢复rt的
            RenderSprite.RenderToCacheTexture(mask, ctx, 0, 0);
            let rt: RenderTexture2D;
            if (canReuseRT && oldRT.width === rtW && oldRT.height === rtH && oldRT.getColorFormat() === RenderTargetFormat.R8G8B8A8) {
                rt = oldRT;
            } else {
                if (oldRT && !oldRT.destroyed) {
                    cache.renderTexture = null;
                }
                rt = new RenderTexture2D(rtW, rtH, RenderTargetFormat.R8G8B8A8);
            }
            let ctx1 = new Context();
            ctx1.clearBG(0, 0, 0, 0);
            ctx1.size(rtW, rtH);
            ctx1.render2D = new Render2DSimple(rt);
            ctx1.startRender();
            ctx1._drawingToTexture = ctx._drawingToTexture;
            //由于是t空间，需要抵消掉pivot的设置（_fun会应用pivot），-x1y1是为了对齐到裁剪的rt
            this._next._fun(sprite, ctx1, sprite.pivotX - x1, sprite.pivotY - y1);
            ctx1._drawingToTexture = false;
            let maskRT = maskcache.renderTexture;
            ctx1.globalCompositeOperation = 'mask';
            ctx1._drawRenderTexture(maskRT,
                maskRect_TS.x - x1,     //maskRect_TS已经考虑了mask的位置了，所以不要加mask.x。-x1y1是对齐到裁剪rt
                maskRect_TS.y - y1,
                maskRect_TS.width, maskRect_TS.height, null, 1,
                [0, 1, 1, 1, 1, 0, 0, 0])

            ctx1.endRender();
            //临时，恢复
            ctx1.render2D.setRenderTarget(ctx.render2D.out);
            ctx1.destroy();

            cache.renderTexture = rt;
            cache.cacheRect.x = x1 - sprite.pivotX;   //x1是t空间的，要转回sprite空间，所以-pivot
            cache.cacheRect.y = y1 - sprite.pivotY;
            cache.cacheRect.width = rt.width;
            cache.cacheRect.height = rt.height;
        }

        let tex = cache.renderTexture;
        let rect = cache.cacheRect;
        let preAlign = ctx.drawTexAlign;
        ctx.drawTexAlign = true;
        ctx._drawRenderTexture(tex,
            x + rect.x, y + rect.y, tex.width, tex.height, null, 1, [0, 1, 1, 1, 1, 0, 0, 0])
        ctx.drawTexAlign = preAlign;
    }
}

