import { ILaya } from "../../ILaya";
import { NodeFlags } from "../Const";
import { Filter } from "../filters/Filter";
import { Matrix } from "../maths/Matrix";
import { Point } from "../maths/Point";
import { Rectangle } from "../maths/Rectangle";
import { Texture } from "../resource/Texture";
import { Handler } from "../utils/Handler";
import { Graphics } from "./Graphics";
import { Node } from "./Node";
import { PixelSnapMode, RepaintFlag, SpriteConst, SubPassFlag, TransformKind } from "./SpriteConst";
import { RenderTexture2D } from "../resource/RenderTexture2D";
import { Event } from "../events/Event";
import { DragSupport } from "../utils/DragSupport";
import { URL } from "../net/URL";
import { LayaEnv } from "../../LayaEnv";
import { SpriteUtils } from "../utils/SpriteUtils";
import { IHitArea } from "../utils/IHitArea";
import type { Material } from "../resource/Material";
import { RenderTargetFormat } from "../RenderEngine/RenderEnum/RenderTargetFormat";
import { BaseRenderNode2D } from "../NodeRender2D/BaseRenderNode2D";
import { Component } from "../components/Component";
import { SpriteGlobalTransform } from "./SpriteGlobaTransform";
import { Transform2DStore } from "./transform2d/Transform2DStore";
import { SlotConst } from "./transform2d/Transform2DLayout";
import { IRenderStruct2D } from "../RenderDriver/RenderModuleData/Design/2D/IRenderStruct2D";
import { LayaGL } from "../layagl/LayaGL";
import { ShaderData } from "../RenderDriver/DriverDesign/RenderDevice/ShaderData";
import { IRender2DPass } from "../RenderDriver/RenderModuleData/Design/2D/IRender2DPass";
import { BlendMode, BlendModeHandler } from "../webgl/canvas/BlendMode";
import { Stat } from "../utils/Stat";
import { Scene } from "./Scene";
import { SubStructRender } from "./Scene2DSpecial/GraphicsRenderPipeline/SubStructRender";
import { GraphicsRenderer } from "./Scene2DSpecial/GraphicsRenderPipeline/GraphicsRenderer";
import { PostProcess2D } from "./PostProcess2D";
import { Render2DProcessor } from "./Render2DProcessor";
import { Color } from "../maths/Color";
import { ShaderFeatureType } from "../RenderEngine/RenderShader/Shader3D";
import { Config } from "../../Config";
import { MathUtil } from "../maths/MathUtil";
import { FilterMode } from "../RenderEngine/RenderEnum/FilterMode";
import { RenderCapable } from "../RenderEngine/RenderEnum/RenderCapable";
import { StatElement } from "../layagl/StatisticsContext";
import { ShaderDefines2D } from "../webgl/shader/d2/ShaderDefines2D";

const hiddenBits = NodeFlags.NOT_IN_PAGE;

/** @internal _updateStruct 中从 store 读 world 推给渲染结构的模块级 scratch(无 per-call 分配) */
const _structMat = new Matrix();
const _structWM6 = new Float32Array(6);

/**
 * @en Sprite is a basic display list node for displaying graphical content. By default, Sprite does not accept mouse events. Through the graphics API, images or vector graphics can be drawn, supporting operations like rotation, scaling, translation, and more. Sprite also functions as a container class, allowing the addition of multiple child nodes.
 * @zh Sprite是基本的显示图形的显示列表节点。Sprite默认不接受鼠标事件。通过graphics可以绘制图片或者矢量图，支持旋转，缩放，位移等操作。Sprite同时也是容器类，可用来添加多个子节点。
 * @blueprintInheritable
 */
export class Sprite extends Node {
    /**
     * @internal 
     */
    _x: number = 0;
    /**
     * @internal 
     */
    _y: number = 0;
    /**
     * @internal
     */
    _width: number = 0;
    /**
     * @internal
     */
    _height: number = 0;
    /**
     * @internal
     * @en Horizontal scaling
     * @zh 水平缩放
     */
    _scaleX: number = 1;
    /**
     * @internal
     * @en Vertical scaling
     * @zh 垂直缩放
     */
    _scaleY: number = 1;
    /**
     * @internal
     * @en Horizontal skew angle
     * @zh 水平倾斜角度
     */
    _skewX: number = 0;
    /**
     * @internal
     * @en Vertical skew angle
     * @zh 垂直倾斜角度
     */
    _skewY: number = 0;
    /**
     * @internal
     * @en X-axis pivot point
     * @zh X轴心点
     */
    _pivotX: number = 0;
    /**
     * @internal
     * @en Y-axis pivot point
     * @zh Y轴心点
     */
    _pivotY: number = 0;
    /**
     * @internal
     * @en X anchor point, value ranges from 0 to 1. Setting anchorX ultimately changes the node's pivot point through the pivotX value.
     * @zh X锚点，值为0-1，设置anchorX值最终通过pivotX值来改变节点轴心点。
     */
    _anchorX: number = 0;
    /**
     * @internal
     * @en Y anchor point, value ranges from 0 to 1. Setting anchorY ultimately changes the node's pivot point through the pivotY value.
     * @zh Y锚点，值为0-1，设置anchorY值最终通过pivotY值来改变节点轴心点。
     */
    _anchorY: number = 0;
    /**
     * @internal
     * @en Rotation angle
     * @zh 旋转角度
     */
    _rotation: number = 0;
    /**
     * @internal
     * @en Transparency
     * @zh 透明度
     */
    _alpha: number = 1;
    /**
     * @internal
     * @en Scroll area
     * @zh 滚动区域
     */
    _scrollRect: Rectangle;
    /**
     * @internal
     * @en Hit area
     * @zh 点击区域
     */
    _hitArea: IHitArea;
    /**
     * @internal
     * @en Dragging
     * @zh 滑动
     */
    _dragSupport: DragSupport;
    /**
     * @internal
     * @en Blend mode
     * @zh 混合模式
     */
    _blendMode: BlendMode = BlendMode.invalid;
    /**
     * @internal
     */
    _visible: boolean = true;
    /**
     * @internal
     * @en Mouse state, 0: auto, 1: mouseEnabled=false, 2: mouseEnabled=true.
     * @zh 鼠标状态，0:auto，1:mouseEnabled=false，2:mouseEnabled=true。
     */
    _mouseState: number = 0;
    /**
     * @internal
     * @en Z-order for sorting, higher values are displayed in front.
     * @zh z排序，数值越大越靠前。
     */
    _zOrder: number = 0;
    /**
     * @internal 
     */
    _transform: Matrix;
    /**
     * @internal
     */
    _globalTrans: SpriteGlobalTransform;

    //以下变量为系统调用，请不要直接使用

    /**@internal */
    _renderType: number = 0;
    /**@internal */
    _graphics: Graphics;
    /**@internal */
    _renderNode: BaseRenderNode2D;
    /**@internal */
    _struct: IRenderStruct2D;
    /**@internal */
    _subpassUpdateFlag: number = 0;

    /**
     * @en For non-UI component display object nodes (container objects or display objects without image resources), specifies whether the mouse events penetrate this object's collision detection. `true` means the object is penetrable, `false` means it is not penetrable.
     * When penetrable, the engine will no longer detect this object and will recursively check its child objects until it finds the target object or misses all objects.
     * When not penetrable, the node's width and height define the mouse collision area (a non-penetrable rectangular area). If the rectangular collision area does not meet the requirements, you can use the drawing area of the hit area as the collision area. The hit area takes precedence over width and height of node as the non-penetrable mouse collision area.
     * Note that for UI object nodes with a set skin property, once a skin texture resource is set, this property becomes ineffective, and the rectangular area drawn by the texture will always be non-penetrable unless it does not accept mouse events or a non-clickable area is set.
     * @zh 用于非UI组件显示对象节点（容器对象或没有设置图像资源的显示对象），鼠标事件与此对象在碰撞检测时，是否穿透。ture为可穿透，false为不可穿透。
     * 可穿透时，引擎不再检测本对象，而会递归检测子对象，直到找到命中的目标对象或者未命中任何对象。
     * 不可穿透时，以节点宽高为鼠标碰撞区（矩形的不可穿透区域）。如果矩形碰撞区不能满足需求，可以将点击区域的绘制图形作为碰撞区，绘制区域优先于宽高作为不可穿透的鼠标碰撞区域。
     * 注意，可以设置skin属性的UI对象节点，当设置了skin纹理资源之后，该属性设置失效，纹理绘制的矩形区域内会始终处于不可穿透状态。除非不接受鼠标事件或设置不可点击区域。
     */
    mouseThrough: boolean = false;
    /**
     * @en Under the premise that this object is non-penetrable (mouseThrough is false), specify whether the mouse event capture detection prioritizes this object.  When set to true, the object itself is prioritized for detection.  When set to false, the child objects are prioritized.
     * When set to prioritize the object itself, the object is detected first.  If the object itself is not hit, the detection is directly interrupted, indicating that no target was hit.  If the object itself is hit, further recursive detection is performed on its child objects until the final mouse hit target is found or all child nodes have been checked.
     * When set to prioritize child objects, the child objects are recursively detected first.  If a child object is hit, the detection is interrupted and the hit target is obtained.  If all child nodes have been checked and no child object is hit, then the detection checks if the object itself is hit.
     * In most cases, prioritizing the detection of child objects is advisable unless the developer does not care about the mouse event detection results of the current node's child nodes.  For example, when child nodes are certainly within the width and height range of the parent node's container, there is no need for recursive detection layer by layer if the mouse click does not occur within the parent node's area.
     * Using this property appropriately can reduce the nodes for mouse event detection and improve performance.
     * @zh 在本对象为不可穿透（mouseThrough为false）的前提下，指定鼠标事件捕获检测是否优先检测本对象。为`true`时优先检测本对象，为`false`时优先检测子对象。
     * 优先检测本对象时，如果本对象没有被检测命中，会中断检测，表示没有命中目标；如果本对象被检测命中，则进一步递归检测其子对象，直到找到鼠标最终的命中目标或所有子节点都检测完毕。
     * 优先检测子对象时，先递归检测其子对象，如果子对象被检测命中，则中断检测，获得命中目标。如果所有子节点都检测完毕，仍未检测命中任何子对象，最后再检测本对象是否被命中；
     * 大多数情况下需要优先检测子对象，除非开发者并不关心当前节点的子节点的鼠标事件检测结果，也就是以当前节点作为其子节点的鼠标事件检测依据。例如，子节点肯定在父节点的容器宽高范围内，当鼠标点击不发生在父节点范围内的区域时，就不必层层递归检测了。
     * 合理使用本属性，能减少鼠标事件检测的节点，提高性能。
     */
    hitTestPrior: boolean = false;

    /** 
     * @en If the node needs to load related skins but placed in different domains, you can set it here.
     * @zh 如果节点需要加载相关的皮肤，但放在不同域，这里可以设置。
     */
    _skinBaseUrl: string;

    private _autosize: boolean = false;
    private _tfChanged: boolean;
    private _repaint: number = -1;
    private _repaintCount: number = -1;
    private _previousType: number = 0;
    private _sizeFlag: number = 0;
    private _filterArr: Filter[];
    private _userBounds: Rectangle;
    private _ownGraphics: boolean;
    private _mask: Sprite;
    /** @internal */
    _maskParent: Sprite;
    private _cacheAsBmp: boolean = false;
    private _layer: number = 0;

    private _pixelSnap: PixelSnapMode = PixelSnapMode.Inherit;
    // Keep Inherit unresolved here so the project default can be read without walking ancestors.
    private _pixelSnapInherited: PixelSnapMode = PixelSnapMode.Inherit;

    /** @internal */
    declare _children: Sprite[];
    /** @internal */
    declare _$children: Sprite[];
    /** @internal */
    declare _parent: Sprite;
    /** @internal */
    declare _scene: Scene;

    /** @internal */
    _texture: Texture;
    /** @internal */
    _ownerArea: Sprite;
    /** @internal */
    _subStructRender: SubStructRender;
    /** @internal */
    _ownPostProcess: boolean = false;
    /** @internal 渲染真实spritet的pass，在启用后处理，cacheAsBitmap和mask的时候生效 */
    _oriRenderPass: IRender2DPass;
    /** @internal 渲染真实sprite所需的rt大小 */
    _drawOriRT: RenderTexture2D;
    /** @internal 片，代替的结构 ，真正的结构划到了rt上 */
    _subStruct: IRenderStruct2D;
    /** @internal */
    _manualRender: boolean = false;
    /** @internal */
    _shaderData: ShaderData;

    /** @ignore */
    constructor() {
        super();
        this._struct = LayaGL.render2DRenderPassFactory.createRenderStruct2D();
        this._struct.owner = this;
        // SoA slot 由 SpriteGlobalTransform 持有(构造里 alloc)；渲染底层经 struct.transSlot 拿同一个值。
        this._globalTrans = new SpriteGlobalTransform(this);
        this._struct.transSlot = this._globalTrans.slot;
    }

    protected _onActive(): void {
        super._onActive();
        LayaGL.statAgent.recordCountData(StatElement.C_Sprite2DCount, 1);
    }

    protected _onInActive(): void {
        super._onInActive();
        LayaGL.statAgent.recordCountData(StatElement.C_Sprite2DCount, -1);
    }

    /** @internal */
    _initShaderData() {
        if (this._shaderData)
            return;

        this._shaderData = LayaGL.renderDeviceFactory.createShaderData();
        BlendModeHandler.initBlendMode(this._shaderData);
        BlendModeHandler.setShaderData(this._struct.blendMode, this._shaderData);
        this._struct.spriteShaderData = this._shaderData;
        this._struct.isRenderStruct = true;
    }

    /**
     * @en Destroy the sprite.
     * @param destroyChild Whether to destroy child nodes. Default is true.
     * @zh 销毁精灵。
     * @param destroyChild 是否删除子节点。默认为 true。
     */
    destroy(destroyChild: boolean = true): void {
        if (this._destroyed)
            return;

        // 先解除遮罩双向引用，避免子节点移除或 slot 释放后仍使用遮罩所属对象的变换。
        if (this._mask)
            this.mask = null;
        if (this._maskParent)
            this._maskParent.mask = null;

        super.destroy(destroyChild);
        if (this._texture) {
            this._texture._removeReference();
            this._texture = null;
        }
        if (this._oriRenderPass) {
            ILaya.stage.passManager.removePass(this._oriRenderPass);
            if (this._oriRenderPass.postProcess) {
                this._oriRenderPass.postProcess.destroy();
                this._oriRenderPass.postProcess = null;
            }
            this._oriRenderPass.destroy();
            this._oriRenderPass = null;
        }
        if (this._subStructRender) {
            this._subStructRender.destroy();
            this._subStructRender = null;
        }
        if (this._graphicsRenderer) {
            this._graphicsRenderer.destroy();
            this._graphicsRenderer = null;
        }

        if (this._drawOriRT) {
            if (this._drawOriRT !== RenderTexture2D._empty) {
                RenderTexture2D.recoverToPool(this._drawOriRT);
            }
            this._drawOriRT = null;
        }

        this.setGraphics(null);
        if (this._struct) {
            this._struct.destroy();
            this._struct = null;
        }
        if (this._shaderData) {
            this._shaderData.destroy();
            this._shaderData = null;
        }
        if (this._globalTrans) {
            this._globalTrans.destroy(); // 释放 SoA slot
            this._globalTrans = null;
        }
    }

    /**
     * @en The parent node.
     * @zh 父节点。
     */
    get parent(): Sprite {
        return <Sprite>this._$parent;
    }

    /**
     * @en Get the scene the sprite belongs to.
     * @returns The scene object.
     * @zh 获取所属的场景。
     * @returns 场景对象。
     */
    get scene(): Scene {
        return <Scene>this._scene;
    }

    /**
     * @en The x coordinate value relative to the parent container.
     * @zh 显示对象相对于父容器的水平方向坐标值。
     */
    get x(): number {
        return this._x;
    }

    set x(value: number) {
        this.pos(value, this._y);
    }

    /**
     * @en The y coordinate value relative to the parent container.
     * @zh 显示对象相对于父容器的垂直方向坐标值。
     */
    get y(): number {
        return this._y;
    }

    set y(value: number) {
        this.pos(this._x, value);
    }

    /**
     * @en The width of the Node, in pixels
     * @zh 节点的宽度，单位为像素。
     */
    get width(): number {
        if (this._autosize)
            return this.getSelfBounds(tmpRect).width;
        else if ((this._sizeFlag & 1) == 0)
            return this.measureWidth();
        else
            return this._width;
    }

    set width(value: number) {
        this.size(value, (this._sizeFlag & 2) == 0 ? null : this._height);
    }

    /**
     * @en The height of the Node, in pixels.
     * @zh 节点的高度，单位为像素。
     */
    get height(): number {
        if (this._autosize)
            return this.getSelfBounds(tmpRect).height;
        else if ((this._sizeFlag & 2) == 0)
            return this.measureHeight();
        else
            return this._height;
    }

    set height(value: number) {
        this.size((this._sizeFlag & 1) == 0 ? null : this._width, value);
    }

    /**
     * @en Check if the width is set.
     * @returns True if the width is set, otherwise false.
     * @zh 检查是否设置了宽度。
     * @returns True 表示宽度已设置，否则为 False。
     */
    get _isWidthSet() {
        return (this._sizeFlag & 1) != 0;
    }

    /**
     * @en Check if the height is set.
     * @returns True if the height is set, otherwise false.
     * @zh 检查是否设置了高度。
     * @returns True 表示高度已设置，否则为 False。
     */
    get _isHeightSet() {
        return (this._sizeFlag & 2) != 0;
    }

    /**
     * @zh 如果节点的宽度未设置，则每次获取节点宽度时都会调用这个方法获得显示宽度。
     * @en If the size of the node is not set, this method will be called to obtain the display width each time the node width is obtained.
     */
    protected measureWidth(): number {
        return this._texture ? this._texture.width : 0;
    }

    /**
     * @zh 如果节点的高度未设置，则每次获取节点高度时都会调用这个方法获得显示高度。
     * @en If the height of the node is not set, this method will be called to obtain the display height each time the node height is obtained.
     */
    protected measureHeight(): number {
        return this._texture ? this._texture.height : 0;
    }

    protected _isMaterialVaild(value: Material): boolean {
        return value.checkType(ShaderFeatureType.D2_TextureSV);
    }

    /**
     * @en The display width of the object, in pixels, including X axis scaling.
     * @returns The display width.
     * @zh 对象的显示宽度（以像素为单位），包含X轴缩放。
     * @returns 显示宽度。
     */
    get displayWidth(): number {
        return this.width * this.scaleX;
    }

    /**
    * @en The display height of the object, in pixels, including Y axis scaling.
    * @returns The display height.
    * @zh 对象的显示高度（以像素为单位），包含Y轴缩放。
    * @returns 显示高度。
    */
    get displayHeight(): number {
        return this.height * this.scaleY;
    }

    /**
     * @en The scale factor on the X axis, with a default value of 1. Setting a negative value can achieve a horizontal flip effect, e.g., scaleX=-1.
     * @zh X轴缩放值，默认值为1。设置为负数可以实现水平反转效果，例如scaleX=-1。
     */
    get scaleX(): number {
        return this._scaleX;
    }

    set scaleX(value: number) {
        this.scale(value, this._scaleY);
    }

    /**
     * @en The scale factor on the Y axis, with a default value of 1. Setting a negative value can achieve a vertical flip effect, e.g., scaleY=-1.
     * @zh Y轴缩放值，默认值为1。设置为负数可以实现垂直反转效果，例如scaleY=-1。
     */
    get scaleY(): number {
        return this._scaleY;
    }

    set scaleY(value: number) {
        this.scale(this._scaleX, value);
    }

    /**
     * @en The rotation angle, in degrees, with a default value of 0.
     * @zh 旋转角度，默认值为0。以角度为单位。
     */
    get rotation(): number {
        return this._rotation;
    }

    set rotation(value: number) {
        if (this._rotation !== value) {
            this._rotation = value;
            this._transChanged(TransformKind.Rotation);
        }
    }

    /**
     * @en The horizontal skew angle, in degrees, with a default value of 0.
     * @zh 水平倾斜角度，默认值为0。以角度为单位。
     */
    get skewX(): number {
        return this._skewX;
    }

    set skewX(value: number) {
        this.skew(value, this._skewY);
    }

    /**
      * @en The vertical skew angle, in degrees, with a default value of 0.
      * @zh 垂直倾斜角度,默认值为0。以角度为单位。
      */
    get skewY(): number {
        return this._skewY;
    }

    set skewY(value: number) {
        this.skew(this._skewX, value);
    }

    /**
     * @en The matrix information of the object. By setting the matrix, node rotation, scaling, and displacement effects can be achieved.
     * @zh 对象的矩阵信息。通过设置矩阵可以实现节点旋转，缩放，位移效果。
     */
    get transform(): Matrix {
        if (!this._tfChanged)
            return this._transform;

        this._tfChanged = false;
        let m = this._transform || (this._transform = new Matrix());
        let sx = this._scaleX, sy = this._scaleY;
        let sskx = this._skewX;
        let ssky = this._skewY;
        let rot = this._rotation;

        if (rot || sx !== 1 || sy !== 1 || sskx !== 0 || ssky !== 0) {
            m._bTransform = true;
            let skx = (rot - sskx) * 0.0174532922222222;//laya.CONST.PI180;
            let sky = (rot + ssky) * 0.0174532922222222;
            let cx = Math.cos(sky);
            let ssx = Math.sin(sky);
            let cy = Math.sin(skx);
            let ssy = Math.cos(skx);
            m.a = sx * cx;
            m.b = sx * ssx;
            m.c = -sy * cy;
            m.d = sy * ssy;
            m.tx = m.ty = 0;
        } else {
            m.identity();
        }
        return m;
    }

    set transform(value: Matrix) {
        this._tfChanged = false;
        let m = this._transform || (this._transform = new Matrix());
        if (value !== m)
            value.copyTo(m);
        if (value) { //设置transform时重置x,y
            let out = Matrix.extractTransformInfo(value);
            this._x = out.x;
            this._y = out.y;
            this._scaleX = out.scaleX;
            this._scaleY = out.scaleY;
            this._skewX = out.skewX;
            this._skewY = out.skewY;
            this._rotation = out.rotation;
            m.tx = m.ty = 0;
            this._transChanged(TransformKind.TRS);
        }
        this.parentRepaint();
    }

    /**
     * @en The global transformation information of the object.
     * @zh 对象的全局变换信息。
     */
    get globalTrans(): SpriteGlobalTransform {
        return this._globalTrans;
    }

    /**
     * @en The x-axis pivot point position, in pixels, with a default value of 0. The pivot point affects the object's position, scaling center, and rotation center.
     * @zh X 轴轴心点的位置，以像素为单位，默认为 0。轴心点会影响对象的位置、缩放中心和旋转中心。
     */
    get pivotX(): number {
        return this._pivotX;
    }

    set pivotX(value: number) {
        this.pivot(value, this._pivotY);
    }

    /**
     * @en The y-axis pivot point position, in pixels, with a default value of 0. The pivot point affects the object's position, scaling center, and rotation center.
     * @zh Y 轴轴心点的位置，以像素为单位，默认为 0。轴心点会影响对象的位置、缩放中心和旋转中心。
     */
    get pivotY(): number {
        return this._pivotY;
    }

    set pivotY(value: number) {
        this.pivot(this._pivotX, value);
    }

    /**
     * @en The anchor point's x-coordinate, ranging from 0 to 1. Setting anchorX will ultimately change the node's pivot point through the pivotX value. The anchor point affects the object's position, scaling center, and rotation center. The object's position calculation within the parent element is based on the anchor point. However, the position calculation of the object's child nodes is still based on the top-left corner.
     * @zh X 轴锚点,值为 0-1。设置 anchorX 值最终会通过 pivotX 值来改变节点的轴心点。锚点会影响对象的位置、缩放中心和旋转中心。对象在父元件中的位置计算是基于锚点的。但对象的子节点位置计算仍然是基于左上角。
     */
    get anchorX(): number {
        return this._anchorX;
    }

    set anchorX(value: number) {
        this.anchor(value, this._anchorY);
    }

    /**
     * @en The anchor point's y-coordinate, ranging from 0 to 1. Setting anchorY will ultimately change the node's pivot point through the pivotY value.
     * @zh Y 轴锚点，值为 0-1。设置 anchorY 值最终会通过 pivotY 值来改变节点的轴心点。
     */
    get anchorY(): number {
        return this._anchorY;
    }

    set anchorY(value: number) {
        this.anchor(this._anchorX, value);
    }

    /**
     * @en The transparency value, ranging from 0 to 1, with a default value of 1 (opaque). Changing the alpha value will affect the drawcall.
     * @zh 透明度,值为 0-1,默认值为 1(不透明)。更改 alpha 值会影响 drawcall。
     */
    get alpha(): number {
        return this._alpha;
    }

    set alpha(value: number) {
        value = value < 0 ? 0 : (value > 1 ? 1 : value);
        if (this._alpha !== value) {
            this._alpha = value;
            // 写穿 Transform2DStore 的 Alpha 通道(worldAlpha 帧末 sweep 级联，渲染按 slot 直读)。
            // struct.alpha 直接读同一 slot，无需再单独同步一份。
            Transform2DStore.instance.writeAlpha(this._globalTrans.slot, value);
            this.repaint();
        }
    }

    /**
     * @en Indicates whether the object is visible. The default value is true. If set to false, the node will not be rendered.
     * @zh 表示对象是否可见,默认为 true。如果设置为 false,节点将不会被渲染。
     */
    get visible(): boolean {
        return this._visible;
    }

    set visible(value: boolean) {
        if (this._visible !== value) {
            this._visible = value;
            this._processVisible();
        }
    }

    /**
     * @en Specifies the blending mode to be used. 
     * @zh 指定要使用的混合模式.
     */
    get blendMode(): keyof typeof BlendMode | null {
        return this._blendMode === 0 ? null : <any>BlendMode[this._blendMode];
    }

    set blendMode(value: keyof typeof BlendMode | null) {
        let t = BlendMode[value];
        if (typeof (t) !== "number")
            t = (value as any) === "destination-out" ? BlendMode.destinationOut : 0;
        if (this._blendMode != t) {
            this._blendMode = t;
            this._initShaderData();
            this._struct.blendMode = this._blendMode;
            this.repaint(RepaintFlag.Graphics);
        }
    }

    /**
     * @en Mask layer.
     * @zh 蒙版层。
     */
    get layer(): number {
        return this._layer;
    }

    set layer(value: number) {
        if (this._layer !== value) {
            if (value >= 0 && value <= 30) {
                this._layer = value;
                this._struct.renderLayer = 1 << value;
            } else {
                throw new Error("Layer value must be 0-30.");
            }
        }
    }

    /** @internal */
    _graphicsRenderer: GraphicsRenderer;

    /** @internal */
    _ensureGraphicsRenderer(): GraphicsRenderer {
        if (!this._graphicsRenderer) {
            this._graphicsRenderer = new GraphicsRenderer(this);
            if (this._graphics)
                this._graphicsRenderer.setGraphics(this._graphics);
        }
        return this._graphicsRenderer;
    }

    /**
     * @en The drawing object, which encapsulates the interfaces for drawing bitmaps and vector graphics. All drawing operations of Sprite are implemented through Graphics.
     * @zh 绘图对象。封装了绘制位图和矢量图的接口,Sprite 的所有绘图操作都是通过 Graphics 实现的。
     */
    get graphics(): Graphics {
        if (!this._graphics) {
            this.graphics = new Graphics();
            this._ownGraphics = true;
        }
        return this._graphics;
    }

    set graphics(value: Graphics) {
        this.setGraphics(value, false);
    }

    /**
     * @en Set the Graphics object for drawing.
     * @param value The Graphics object to set.
     * @param transferOwnership Whether to set the Graphics object to the belonging node (i.e., transfer the ownership of the Graphics object to the Sprite). If true, the Sprite will be responsible for destroying the Graphics object when it's no longer needed.
     * @zh 设置用于绘制的 Graphics 对象。
     * @param value 要设置的 Graphics 对象。
     * @param transferOwnership 是否将 Graphics 对象设置到所属节点上(即将 Graphics 对象的所有权转移给 Sprite)。如果为 true,则 Sprite 将负责在不再需要 Graphics 对象时销毁它。
     */
    setGraphics(value: Graphics, transferOwnership?: boolean) {
        let g = this._graphics;
        this._graphics = null; //避免graphics.destroy时重复进入这个函数
        if (g) {
            if (this._ownGraphics)
                g.destroy();
            else {
                g.owner = null;
                g._ownerSizeChanged();
            }
        }
        this._ownGraphics = transferOwnership;
        this._graphics = value;

        if (value) {
            value.owner = this;
            value._ownerSizeChanged();
            value._commandsCommitted();
            if (this._graphicsRenderer) {
                this._graphicsRenderer.setGraphics(value);
            } else if (value.cmds.length > 0 || this._texture) {
                this._ensureGraphicsRenderer();
            }
        }
        else {
            if (this._graphicsRenderer) {
                if (this._texture) {
                    this._graphicsRenderer.setGraphics(null);
                } else {
                    this._graphicsRenderer.destroy();
                    this._graphicsRenderer = null;
                }
            }
            if (!this._texture)
                this._renderType &= ~SpriteConst.GRAPHICS;
        }

        this.repaint(RepaintFlag.Graphics);
    }

    /**
     * @deprecated use post2DProcess
     * @en The filter collection. Multiple filters can be combined.
     * @zh 滤镜集合。可以设置多个滤镜组合。
     */
    get filters(): Filter[] {
        return this._filterArr;
    }

    /** @deprecated */
    set filters(value: Filter[]) {
        if (value === this._filterArr) return;
        value && value.length === 0 && (value = null);

        this._filterArr = value;
        if (value) {
            let postProcess = this.getPostProcess(true);
            postProcess.clear();
            for (let f of this._filterArr) {
                postProcess.addEffect(f.getEffect());
            }
        }
        else
            this.postProcess = null;
        this.repaint();
    }

    protected getPostProcess(create: boolean = true): PostProcess2D {
        if (!this._oriRenderPass || !this._oriRenderPass.postProcess) {
            if (create) {
                this.postProcess = new PostProcess2D();
                this._ownPostProcess = true;
            } else {
                return null;
            }
        }
        return this._oriRenderPass.postProcess;
    }

    /**
     * @en The post-processing effect of the sprite.
     * @zh 精灵的后处理效果。
     */
    get postProcess(): PostProcess2D {
        return this.getPostProcess(false);
    }

    set postProcess(value: PostProcess2D) {
        if (this._oriRenderPass?.postProcess) {
            if (this._oriRenderPass.postProcess === value)
                return;

            if (this._ownPostProcess) {
                this._oriRenderPass.postProcess.destroy();
                this._ownPostProcess = false;
            } else {
                this._oriRenderPass.postProcess.owner = null;
            }
            this._oriRenderPass.postProcess = null;
            this.setSubpassFlag(SubPassFlag.PostProcess);
        }

        if (value) {
            if (this._manualRender) this._setManualRender(false);
            if (!this._oriRenderPass) {
                this.createSubRenderPass();
            }
            value.owner = this;
            this._oriRenderPass.postProcess = value;
            this.setSubpassFlag(SubPassFlag.PostProcess);
        }
    }

    /**
    * @en Specifies whether the display object is cached as a static image. When cacheAs is set, changes in child objects will automatically update the cache. You can also manually call the reCache method to update the cache.
    * It is recommended to cache "complex content" that does not change frequently as a static image to greatly improve rendering performance. 
    * The default is "none," which does not perform any caching.
    * When set to "bitmap," renderTarget caching is used.
    * Disadvantages of the renderTarget caching mode: it creates additional renderTarget objects, increasing memory overhead, has a maximum cache area limit of 2048, and can increase CPU overhead with constant redrawing. Advantages: it significantly reduces draw calls and provides the highest rendering performance.
    * @zh 指定显示对象是否缓存为静态图像，cacheAs 时，子对象发生变化，会自动重新缓存，同时也可以手动调用 reCache 方法更新缓存。
    * 建议把不经常变化的“复杂内容”缓存为静态图像，能极大提高渲染性能。
    * 默认为 "none"，不做任何缓存。
    * 当值为 "bitmap" 时，使用 renderTarget 缓存。
    * renderTarget 缓存模式缺点：会额外创建 renderTarget 对象，增加内存开销，缓存面积有最大 2048 限制，不断重绘时会增加 CPU 开销。优点：大幅减少 drawcall，渲染性能最高。
    */
    get cacheAs(): string {
        return this._cacheAsBmp ? 'bitmap' : 'none';
    }

    set cacheAs(value: string) {
        let b = value === "bitmap";
        if (b === this._cacheAsBmp)
            return;

        if (b && this._manualRender) this._setManualRender(false);

        this._cacheAsBmp = b;

        if (b) {
            this._renderType |= SpriteConst.CANVAS;
        } else {
            this._renderType &= ~SpriteConst.CANVAS;
        }
        this.setSubpassFlag(SubPassFlag.CacheAsBitmap);

        this.repaint(RepaintFlag.Graphics);
    }

    /**
     * @en Masking allows setting an object (bitmap or vector graphic) as a mask, displaying content based on the object's shape. 
     * @zh 遮罩，可以设置一个对象（支持位图和矢量图），根据对象形状进行遮罩显示。
     */
    get mask(): Sprite {
        return this._mask;
    }

    set mask(value: Sprite) {
        if (value == this || (value && this._mask == value && value._maskParent == this))
            return;

        if (value && value.isAncestorOf(this))
            throw new Error("Mask cannot be ancestor of the masked object");

        if (value && this._manualRender) this._setManualRender(false);

        let oldMask = this._mask;
        // 遮罩可能已转移给其他节点，只解除仍属于当前节点的关系。
        if (oldMask && oldMask._maskParent === this) {
            oldMask.cacheAs = "none";
            oldMask._maskParent = null;
        }

        this._mask = value;

        if (value) {
            // 转移遮罩时清理旧所属对象，避免其继续渲染已转移或已销毁的遮罩。
            if (value._maskParent && value._maskParent !== this)
                value._maskParent.mask = null;
            value._maskParent = this;
            value.cacheAs = "bitmap";

            this._renderType |= SpriteConst.MASK;
        }
        else {
            this._renderType &= ~SpriteConst.MASK;
        }
        // _maskParent 变化可能改变 Transform2DStore 的有效父(无 _parent 时走 _maskParent)
        value && value._syncTransParent();
        oldMask && oldMask._syncTransParent();
        this.setSubpassFlag(SubPassFlag.Mask);
        this.repaint();
    }

    /**
     * @en Pixel alignment for Graphics images and text. Inherit the nearest ancestor override or Config.pixelSnap.
     * Use PixelSnapMode.Off on an animation container for smooth subpixel motion. Only rendering is adjusted;
     * coordinates, layout and hit testing retain their original precision.
     * @zh Graphics 图片和文字的像素对齐模式。继承最近祖先的设置，无覆盖时使用项目默认值。动画容器可设为 PixelSnapMode.Off。
     * 只调整绘制位置，不修改坐标、布局或命中测试。旋转、斜切和非整数缩放不保证所有边缘像素完美。
     */
    get pixelSnap(): PixelSnapMode {
        return this._pixelSnap;
    }

    set pixelSnap(value: PixelSnapMode) {
        if (value !== PixelSnapMode.Inherit && value !== PixelSnapMode.On && value !== PixelSnapMode.Off)
            value = PixelSnapMode.Inherit;
        if (this._pixelSnap === value)
            return;
        this._pixelSnap = value;
        this._updatePixelSnapInherited(value === PixelSnapMode.Inherit
            ? (this._parent instanceof Sprite ? this._parent._pixelSnapInherited : PixelSnapMode.Inherit) : value);
    }

    /** @internal Resolved in O(1); UI2 internal Text nodes inherit through the real Sprite tree. */
    get _resolvedPixelSnap(): boolean {
        return this._pixelSnapInherited === PixelSnapMode.Inherit ? Config.pixelSnap : this._pixelSnapInherited === PixelSnapMode.On;
    }

    private _updatePixelSnapInherited(value: PixelSnapMode, notifyParents: boolean = true): void {
        if (this._pixelSnapInherited === value)
            return;
        const previous = this._resolvedPixelSnap;
        this._pixelSnapInherited = value;
        this._struct?.setPixelSnapMode?.(value);
        this._subStruct?.setPixelSnapMode?.(value);
        if (previous !== this._resolvedPixelSnap) {
            // Live passes already update every drawn handle. Only flattened content must be redrawn;
            // do not enqueue ordinary Graphics updates, dirty transforms or rebuild live batches.
            const pass = this._struct?.pass;
            if (pass?.renderTexture)
                pass.repaint = true;
            if (this._oriRenderPass?.enable)
                this._oriRenderPass.repaint = true;
            if (notifyParents)
                this._invalidatePixelSnapParentCaches();
            else if (this._maskParent)
                this._maskParent._invalidatePixelSnapParentCaches();
        }
        for (let i = 0, n = this.numChildren; i < n; i++) {
            const child = this.getChildAt(i);
            // An explicit override shields its entire subtree from this ancestor's change.
            if (child instanceof Sprite && child._pixelSnap === PixelSnapMode.Inherit)
                child._updatePixelSnapInherited(value, false);
        }
    }

    private _invalidatePixelSnapParentCaches(): void {
        for (let node: Sprite = this; node; node = node._parent) {
            if (node._oriRenderPass?.enable)
                node._oriRenderPass.repaint = true;
            // A mask may also belong to a separate display subtree; invalidate both consumers.
            if (node._maskParent)
                node._maskParent._invalidatePixelSnapParentCaches();
        }
    }

    /** @internal */
    _setManualRender(value: boolean): void {
        if (value === this._manualRender) return;
        this._manualRender = value;
        value ? this._enableManualRender() : this._disableManualRender();
    }

    private _enableManualRender(): void {
        if (this._renderType & SpriteConst.DRAW2RT) {
            if (this._cacheAsBmp) this.cacheAs = "none";
            if (this._mask) this.mask = null;
        }

        this._ensureSubPassBase();

        this._subStruct.manualRender = true;
        this._struct.subStruct = this._subStruct;
        this._subStruct.enabled = true;
        this._oriRenderPass.enable = false;
    }

    private _disableManualRender(): void {
        if (!this._subStruct) return;
        this._subStruct.manualRender = false;
        this._subStruct.enabled = false;
        this._struct.subStruct = null;
        this._struct.setRepaint();
    }

    /** @ignore @blueprintIgnore */
    clearSubpassFlag(flag: SubPassFlag) {
        this._subpassUpdateFlag &= ~flag;
    }

    /**
     * @ignore
     * @blueprintIgnore
     * @param flag 
     */
    setSubpassFlag(flag: SubPassFlag) {
        this._subpassUpdateFlag |= flag;
        if (this._needUpdateSubpass()) {
            this.stage._subpassUpdateList.add(this);
            this._globalTrans._notifyRenderSpriteTransChange();
        }
    }

    /** @internal */
    _needUpdateSubpass(): boolean {
        let sprite = this._maskParent || this;
        return sprite.displayedInStage && sprite._struct.enabled;
    }

    /**
     * @en The scroll rectangle range of the display object, with a clipping effect (if you only want to limit the rendering area of child objects, please use viewport).
     * Differences between srollRect and viewport:
     * 1. srollRect has a clipping effect, viewport only affects whether child objects are rendered, and does not have a clipping effect (higher performance).
     * 2. Setting the x and y properties of the rect can achieve scrolling effect, but scrollRect will keep the position of point 0,0 unchanged.
     * @zh 显示对象的滚动矩形范围，具有裁剪效果(如果只想限制子对象渲染区域，请使用viewport)
     * srollRect和viewport的区别：
     * 1.srollRect自带裁剪效果，viewport只影响子对象渲染是否渲染，不具有裁剪效果（性能更高）。
     * 2.设置rect的x,y属性均能实现区域滚动效果，但scrollRect会保持0,0点位置不变。
     */
    get scrollRect(): Rectangle {
        return this._scrollRect;
    }

    set scrollRect(value: Rectangle) {
        if (this._scrollRect == null && value == null)
            return;

        this._scrollRect = value;
        if (value)
            this._renderType |= SpriteConst.CLIP;
        else
            this._renderType &= ~SpriteConst.CLIP;
        this._struct.setClipRect(value);
        if (this._oriRenderPass)
            this._oriRenderPass.repaint = true;
        this._globalTrans._spTransChanged(TransformKind.Layout);
        this.repaint();
    }

    /**
     * @deprecated
     */
    get viewport(): Rectangle {
        return null;
    }

    set viewport(value: Rectangle) {
    }

    /**
     * @en Automatically optimize DrawCall. When enabled, all rendering elements contained in the children and grandchildren of this node will be merged into as few DrawCalls as possible without affecting the actual display effect, such as images from the same texture atlas or text. They will be adjusted to a continuous rendering order so that they can be merged into the same DrawCall.
     * 
     * Note that if the number of elements is large (e.g., greater than 500), it may significantly consume CPU performance. Developers need to balance the number of DrawCalls and CPU performance consumption.
     * @zh 自动优化DrawCall。开启后，本节点的所有孩子节点和孙子节点包含的渲染元素，在不影响实际显示效果的前提下，会通过调整渲染顺序的手段尽可能进行DrawCall合并，例如同图集的图片，又或者文本，调整到连续渲染的渲染顺序后它们可以合并为同一个DrawCall。
     * 
     * 注意，如果元素数量巨大（例如大于500)，可能会显著消耗CPU性能。开发者需要均衡考虑DrawCall数量和CPU性能消耗。
     */
    set drawCallOptimize(value: boolean) {
        if (this._struct.dcOptimize === value)
            return;

        this._struct.dcOptimize = value;
        this._struct.setRepaint();
        this.parentRepaint();
        value && this._globalTrans._spTransChanged(TransformKind.Layout);
    }

    get drawCallOptimize(): boolean {
        return this._struct.dcOptimize;
    }

    /**
     * @en Whether to enable culling.
     * @zh 是否启用裁剪。
     */
    set enableCulling(value: boolean) {
        if (this._struct.enableCulling === value)
            return;

        this._struct.enableCulling = value;
        this._struct.setRepaint();
        this.parentRepaint();
        value && this._globalTrans._spTransChanged(TransformKind.Layout);
    }

    get enableCulling(): boolean {
        return this._struct.enableCulling;
    }

    /**
     * @en You can set a rectangular area as the clickable region, or set a HitArea instance as the clickable region. The HitArea can have both clickable and non-clickable areas defined. If the hitArea is not set, the mouse collision detection will be based on the area formed by the width and height of the object.
     * @zh 可以设置一个矩形区域作为点击区域，或者设置一个 `HitArea` 实例作为点击区域，HitArea 内可以设置可点击和不可点击区域。如果不设置 hitArea，则根据宽高形成的区域进行鼠标碰撞检测。
     */
    get hitArea(): IHitArea {
        return this._hitArea;
    }

    set hitArea(value: IHitArea) {
        this._hitArea = value;
    }

    /**
     * @en The explicit mouse hit-testing setting. A Sprite defaults to Auto and returns false. In Auto mode, registering a mouse event listener enables hit testing for the node and relevant ancestors in Auto mode while the property still returns false. Setting this property to true enables hit testing. Setting it to false explicitly disables hit testing for the node and its descendants. The getter returns true for the enabled mode and false for both Auto and the disabled mode.
     * @zh 鼠标命中检测的显式配置。Sprite 默认为自动模式，读取值为 false。在自动模式下注册鼠标事件监听会开启本节点及相关自动模式祖先节点的命中检测，属性读取值仍为 false。设置为 true 开启命中检测，设置为 false 显式关闭本节点及其所有子节点的命中检测。开启模式返回 true，自动和关闭模式均返回 false。
     */
    get mouseEnabled(): boolean {
        return this._mouseState === 2;
    }

    set mouseEnabled(value: boolean) {
        let i = value ? 2 : 1;
        if (this._mouseState !== i) {
            this._mouseState = i;
            if (i === 2)
                this.setMouseEnabledUp();
        }
    }

    private setMouseEnabledUp() {
        let p = this._parent;
        while (p && p !== ILaya.stage) {
            if (p._mouseState !== 0 || !p._setBit(NodeFlags.CHECK_INPUT, true))
                break;

            p = p._parent;
        }
    }

    /**
     * @en Get the mouse coordinates relative to this object.
     * @returns The screen point information.
     * @zh 获得相对于本对象上的鼠标坐标信息。
     * @returns 屏幕点信息。
     */
    getMousePoint(): Readonly<Point> {
        return this.globalToLocal(tmpPoint.setTo(ILaya.stage.mouseX, ILaya.stage.mouseY));
    }

    /**
     * @en The X-axis coordinate of the mouse in this object's coordinate system.
     * @zh 鼠标在此对象坐标系上的 X 轴坐标信息。
     */
    get mouseX(): number {
        return this.getMousePoint().x;
    }

    /**
     * @en The Y-axis coordinate of the mouse in this object's coordinate system.
     * @zh 鼠标在此对象坐标系上的 Y 轴坐标信息。
     */
    get mouseY(): number {
        return this.getMousePoint().y;
    }

    /**
     * @en Gets the global X-axis scale relative to the stage (this value includes the scaling of parent nodes).
     * @returns The global X-axis scale.
     * @zh 获得相对于stage的全局X轴缩放值（会叠加父亲节点的缩放值）。
     * @returns 全局X轴缩放值。
     */
    get globalScaleX(): number {
        return this.globalTrans.scaleX;
    }

    /**
     * @en Gets the global Y-axis scale relative to the stage (this value includes the scaling of parent nodes).
     * @returns The global Y-axis scale.
     * @zh 获得相对于stage的全局Y轴缩放值（会叠加父亲节点的缩放值）。
     * @returns 全局Y轴缩放值。
     */
    get globalScaleY(): number {
        return this.globalTrans.scaleY;
    }

    /**
     * @en The z-order. If this value is changed, all objects of the same container will be re-sorted according to the value. The larger the value, the higher it is. The default is 0, which is sorted according to the order of addition.
     * @zh z排序，更改此值，则会按照值的大小对同一容器的所有对象重新排序。值越大，越靠上。默认为0，则根据添加顺序排序。
     */
    get zOrder(): number {
        return this._zOrder;
    }

    set zOrder(value: number) {
        if (this._zOrder != value) {
            this._zOrder = value;
            if (this._parent) {
                value && this._parent._setBit(NodeFlags.HAS_ZORDER, true);
                ILaya.systemTimer.callLater(this._parent, this.updateZOrder);
            }
        }
    }

    /**
     * @en z rendering sort, which will modify the rendering order of the current object. The larger the value, the higher it is. The default is 0.
     * @zh z渲染排序，会修改当前对象的渲染顺序。值越大，越靠上。默认值为 0。
     */
    get zIndex(): number {
        return this._struct.zIndex;
    }

    set zIndex(value: number) {
        if (this._struct.zIndex !== value) {
            this._struct.zIndex = value;
            this.parentRepaint();
        }
    }

    /**
     * @en Whether it is a stacking root node. When a node is set as a stacking root node, the rendering order of all child nodes will be sorted within this node without affecting the outside.
     * @zh 是否为堆叠根节点。当一个节点设置为堆叠根节点时，所有子节点的渲染顺序将在此节点内部排序，而不会影响外部。
     */
    get stackingRoot(): boolean {
        return this._struct.stackingRoot;
    }

    set stackingRoot(value: boolean) {
        this._struct.stackingRoot = value;
    }

    /**
     * @en Re-sort by zOrder.
     * @zh 根据 zOrder 进行重新排序。
     */
    protected updateZOrder(): void {
        let array = this._$children;
        if (!array || array.length < 2)
            return;
        let i: number = 1, j: number, len: number = array.length, key: number, c: Sprite, d: IRenderStruct2D;
        let structArray = this._struct.children;
        while (i < len) {
            j = i;
            c = array[j];
            d = structArray[j];
            key = array[j]._zOrder;
            while (--j > -1) {
                if (array[j]._zOrder > key) {
                    array[j + 1] = array[j];
                    structArray[j + 1] = structArray[j];
                }
                else break;
            }
            array[j + 1] = c;
            structArray[j + 1] = d;
            i++;
        }

        this._struct.children = structArray;
        //临时关闭，否则childChanged会重复调用updateZOrder
        let flag = this._setBit(NodeFlags.HAS_ZORDER, false);
        this._childChanged();
        if (flag)
            this._setBit(NodeFlags.HAS_ZORDER, true);
    }

    /**
     * @en Set a Texture instance and display it through the optimized single-quad path. Existing Graphics commands remain and are rendered together with the texture.
     * You can also assign an image address, which will automatically load the image and then display it.
     * @zh 设置一个 Texture 实例，并通过优化的单四边形路径显示。已有 Graphics 命令会保留，并与该纹理一起渲染。
     */
    get texture(): Texture {
        return this._texture;
    }

    set texture(value: Texture) {
        if (this._texture == value)
            return;

        this._texture && this._texture._removeReference();
        this._texture = value;
        if (value) {
            value._addReference();
        }

        let renderer = value ? this._ensureGraphicsRenderer() : this._graphicsRenderer;
        let graphicsPatched = renderer && renderer._spriteTextureChanged();
        this.repaint(graphicsPatched ? 0 : RepaintFlag.Graphics);
    }

    /**
     * @en 2D sprite material
     * @zh 2D精灵材质
     */
    get material() {
        return this._graphics?.material;
    }

    set material(value: Material) {
        if (value && !this._isMaterialVaild(value))
            return;

        if (this._graphics == null && value == null)
            return;

        this.graphics.material = value;
    }

    /**
     * @en The rendering component node of the sprite.
     * @zh 精灵的渲染组件节点。
     */
    get renderNode2D() {
        return this._renderNode;
    }

    set renderNode2D(value: BaseRenderNode2D) {
        this._renderNode = value;
        if (value) {
            value.renderUpdate && this._struct.setRenderUpdateCallback(value.renderUpdate.bind(value));
            this._renderType |= SpriteConst.RENDERNODE2D;
        } else {
            this._struct.setRenderUpdateCallback(null);
            this._renderType &= ~SpriteConst.RENDERNODE2D;
        }

        if (this._graphics) {
            this._graphics.repaint();
        }
    }

    /**
     * @en Whether to automatically calculate the width and height of the node. The default value is `false`, which does not automatically calculate and offers better performance.
     * If you want to get the width and height based on the drawn content, you can set this property to `true`, or use the getBounds method to obtain them, which has some impact on performance.
     * @zh 是否自动计算节点的宽高数据。默认值为 false，不自动计算，性能更佳。
     * 如果想根据绘制内容获取宽高，可以设置本属性为true，或者通过getBounds方法获取，对性能有一定影响。
     */
    get autoSize(): boolean {
        return this._autosize;
    }

    set autoSize(value: boolean) {
        this._autosize = value;
    }

    /**
     * @en Set the position. Equivalent to setting the x and y properties separately.
     * Since the return value is the Sprite object itself, you can use the following syntax: spr.pos(...).scale(...);
     * @param x X-axis coordinate.
     * @param y Y-axis coordinate.
     * @returns The object itself.
     * @zh 设置坐标位置。相当于分别设置x和y属性。
     * 因为返回值为Sprite对象本身，所以可以使用如下语法：spr.pos(...).scale(...);
     * @param x X轴坐标。
     * @param y Y轴坐标。
     * @returns 返回对象本身。
     */
    pos(x: number, y: number): this;
    /**
     * @deprecated speedMode参数已经弃用。
     */
    pos(x: number, y: number, speedMode: boolean): this;
    pos(x: number, y: number): this {
        if (this._x != x || this._y != y) {
            this._x = x;
            this._y = y;

            this._transChanged(TransformKind.Pos);
        }
        return this;
    }

    /**
     * @en Set the pivot point. Equivalent to setting the pivotX and pivotY properties separately.
     * Since the return value is the Sprite object itself, you can use the following syntax: spr.pivot(...).pos(50, 100);
     * @param x X-axis pivot point.
     * @param y Y-axis pivot point.
     * @returns The object itself.
     * @zh 设置轴心点。相当于分别设置pivotX和pivotY属性。
     * 因为返回值为Sprite对象本身，所以可以使用如下语法：spr.pivot(...).pos(50, 100);
     * @param x X轴心点。
     * @param y Y轴心点。
     * @returns 返回对象本身。
     */
    pivot(x: number, y: number): this {
        if (this._pivotX != x || this._pivotY != y) {
            this._pivotX = x;
            this._pivotY = y;
            let t = this.width;
            if (t != 0) this._anchorX = x / t;
            t = this.height;
            if (t != 0) this._anchorY = y / t;

            this._transChanged(TransformKind.Anchor);
        }
        return this;
    }

    /**
     * @en Set the anchor coordinate
     * @param x The x coordinate of the anchor.
     * @param y The y coordinate of the anchor.
     * @zh 设置锚点坐标
     * @param x 锚点的X坐标
     * @param y 锚点的Y坐标
     */
    anchor(x: number, y: number): this {
        if (this._anchorX != x || this._anchorY != y) {
            this._anchorX = x;
            this._anchorY = y;

            this._pivotX = x * this.width;
            this._pivotY = y * this.height;

            this._transChanged(TransformKind.Anchor);
        }
        return this;
    }

    /**
     * @en Set the size. Equivalent to setting the width and height properties separately.
     * Since the return value is the Sprite object itself, you can use the following syntax: spr.size(...).pos(50, 100);
     * @param width Width value.
     * @param height Height value.
     * @returns The object itself.
     * @zh 设置宽高。相当于分别设置width和height属性。
     * 因为返回值为Sprite对象本身，所以可以使用如下语法：spr.size(...).pos(50, 100);
     * @param width 宽度值。
     * @param height 高度值。
     * @returns 返回对象本身。
     */
    size(width: number, height: number): this {
        let bw: boolean, bh: boolean;

        if (width == null) {
            bw = (this._sizeFlag & 1) != 0;
            this._sizeFlag &= ~1;
        }
        else {
            bw = this._width != width || (this._sizeFlag & 1) == 0;
            this._width = width;
            this._pivotX = this._anchorX * width;
            this._sizeFlag |= 1;
        }

        if (height == null) {
            bh = (this._sizeFlag & 2) != 0;
            this._sizeFlag &= ~2;
        }
        else {
            bh = this._height != height || (this._sizeFlag & 2) == 0;
            this._height = height;
            this._pivotY = this._anchorY * height;
            this._sizeFlag |= 2;
        }

        if (bw || bh)
            this._transChanged((bw ? TransformKind.Width : 0) | (bh ? TransformKind.Height : 0));

        return this;
    }

    /**
     * @en Set the scale. Equivalent to setting the scaleX and scaleY properties separately.
     * Since the return value is the Sprite object itself, you can use the following syntax: spr.scale(...).pos(50, 100);
     * @param x X-axis scale ratio.
     * @param y Y-axis scale ratio.
     * @returns The object itself.
     * @zh 设置缩放。相当于分别设置scaleX和scaleY属性。
     * 因为返回值为Sprite对象本身，所以可以使用如下语法：spr.scale(...).pos(50, 100);
     * @param x X轴缩放比例。
     * @param y Y轴缩放比例。
     * @returns 返回对象本身。
     */
    scale(x: number, y: number): this;
    /**
     * @deprecated speedMode参数已经弃用。
     */
    scale(x: number, y: number, speedMode: boolean): this;
    scale(x: number, y: number): this {
        if (this._scaleX !== x || this._scaleY !== y) {
            const restoreRT = (this._renderType & SpriteConst.DRAW2RT) !== 0
                && (this._scaleX === 0 || this._scaleY === 0) && x !== 0 && y !== 0;
            this._scaleX = x;
            this._scaleY = y;

            this._transChanged(TransformKind.Scale);
            if (restoreRT && !this._destroyed) {
                // The cached offsets may have been computed from a singular world matrix.
                this.setSubpassFlag(SubPassFlag.RenderTexture);
                if (this._mask && this._mask.transform)
                    this._mask.setSubpassFlag(SubPassFlag.RenderTexture);
            }
        }
        return this;
    }

    /**
     * @en Set the skew angle. Equivalent to setting the skewX and skewY properties separately.
     * Since the return value is the Sprite object itself, you can use the following syntax: spr.skew(...).pos(50, 100);
     * @param x Horizontal skew angle.
     * @param y Vertical skew angle.
     * @returns The object itself.
     * @zh 设置倾斜角度。相当于分别设置skewX和skewY属性。
     * 因为返回值为Sprite对象本身，所以可以使用如下语法：spr.skew(...).pos(50, 100);
     * @param x 水平倾斜角度。
     * @param y 垂直倾斜角度。
     * @returns 返回对象本身。
     */
    skew(x: number, y: number): this {
        if (this._skewX !== x || this._skewY !== y) {
            this._skewX = x;
            this._skewY = y;

            this._transChanged(TransformKind.Skew);
        }
        return this;
    }

    /**
     * @zh Transform改变时的通知，包括坐标，尺寸等，详见TransChangeType定义。
     * @param kind 通知类型
     * @en Notify when the transform changes, including coordinates, size, etc., see TransChangeType for details.
     * @param kind Notify type
     */
    protected _transChanged(kind: TransformKind) {
        if (this._destroyed) return;

        if (this._oriRenderPass)
            this._oriRenderPass.repaint = true;

        const parentPassRepaint = this._struct.inheritedEnableCulling || this._struct.inheritedDcOptimize;
        let parent = this._parent as Sprite;
        let parentPass = parent && parent._struct ? parent._struct.pass : null;
        let hasEffectiveParentRepaint = parentPassRepaint || !!(parentPass && parentPass.renderTexture);

        if (kind !== TransformKind.Pos && kind !== TransformKind.Anchor) {
            this._tfChanged = true;
            if ((this._renderType & SpriteConst.DRAW2RT) !== 0)
                this.repaint();
            else if (hasEffectiveParentRepaint) {
                this.parentRepaint(parentPassRepaint);
            }
        }
        else if (hasEffectiveParentRepaint) {
            this.parentRepaint(parentPassRepaint);
        }

        this._maskParent?.repaint(RepaintFlag.ChildChange);

        if ((kind & TransformKind.Size) !== 0) {
            if (this._graphicsRenderer)
                this._graphicsRenderer._ownerSizeChanged();
            else
                this._graphics?._ownerSizeChanged();
        }

        if (
            (kind & TransformKind.TRS) !== 0
            || (kind & TransformKind.Anchor) !== 0
            || ((kind & TransformKind.Size) !== 0 && (this._anchorX !== 0 || this._anchorY !== 0 || this._struct.inheritedDcOptimize))
        ) {
            this._globalTrans._spTransChanged(kind);

            if (this._getBit(NodeFlags.DEMAND_TRANS_EVENT))
                notifyTransChanged(this);
        }
    }

    /**
     * @deprecated
     * @en Draws the current object to a Texture object.
     * @param canvasWidth The width of the canvas.
     * @param canvasHeight The height of the canvas.
     * @param offsetX The X-axis offset for drawing.
     * @param offsetY The Y-axis offset for drawing.
     * @param rt The render target.
     * @param isDrawRenderRect A boolean indicating whether to draw the render rectangle. When true, it starts drawing from (0,0) of the render texture and subtracts the offset of the cache rectangle. When false, it keeps the sprite's original relative position for drawing.
     * @returns The drawn Texture or RenderTexture2D object.
     * @zh 绘制当前对象到一个 Texture 对象上。
     * @param canvasWidth 画布宽度。
     * @param canvasHeight 画布高度。
     * @param offsetX 绘制的 X 轴偏移量。
     * @param offsetY 绘制的 Y 轴偏移量。
     * @param rt 渲染目标。
     * @param isDrawRenderRect 表示是否绘制渲染矩形。为 true 时，从渲染纹理的(0,0)点开始绘制，但要减去缓存矩形的偏移；为 false 时，保持精灵的原始相对位置进行绘制。
     * @returns 绘制的 Texture 或 RenderTexture2D 对象。
     */
    drawToTexture(canvasWidth: number, canvasHeight: number, offsetX: number, offsetY: number, rt: RenderTexture2D | null = null, isDrawRenderRect: boolean = true): Texture | RenderTexture2D {
        let res = Sprite.drawToTexture(this, canvasWidth, canvasHeight, offsetX, offsetY, rt, isDrawRenderRect);
        return res;
    }

    /**
     * @deprecated
     * @ignore
     * @en Draws the specified Sprite to a Texture or RenderTexture2D object.
     * @param sprite The Sprite to draw.
     * @param canvasWidth The width of the canvas.
     * @param canvasHeight The height of the canvas.
     * @param offsetX The X-axis offset for drawing.
     * @param offsetY The Y-axis offset for drawing.
     * @param rt The render target. If not provided, a new RenderTexture2D will be created.
     * @param isDrawRenderRect A boolean indicating whether to draw the render rectangle. When true, it starts drawing from (0,0) of the render texture and subtracts the offset of the cache rectangle. When false, it keeps the sprite's original relative position for drawing.
     * @returns The drawn Texture or RenderTexture2D object.
     * @zh 将指定的 Sprite 绘制到 Texture 或 RenderTexture2D 对象上。
     * @param sprite 要绘制的 Sprite。
     * @param canvasWidth 画布宽度。
     * @param canvasHeight 画布高度。
     * @param offsetX 绘制的 X 轴偏移量。
     * @param offsetY 绘制的 Y 轴偏移量。
     * @param rt 渲染目标。如果未提供,将创建一个新的 RenderTexture2D。
     * @param isDrawRenderRect 表示是否绘制渲染矩形。为 true 时，从渲染纹理的(0,0)点开始绘制，但要减去缓存矩形的偏移；为 false 时，保持精灵的原始相对位置进行绘制。
     * @returns 绘制的 Texture 或 RenderTexture2D 对象。
     */
    static drawToTexture(sprite: Sprite, canvasWidth: number, canvasHeight: number, offsetX: number, offsetY: number, rt: RenderTexture2D | null = null, isDrawRenderRect: boolean = true): Texture | RenderTexture2D {
        return Sprite.drawToRenderTexture2D(sprite, canvasWidth, canvasHeight, offsetX, offsetY, rt, isDrawRenderRect);
    }

    /**
     * @en Draws the current object to a RenderTexture2D object.
     * @param canvasWidth The width of the canvas.
     * @param canvasHeight The height of the canvas.
     * @param offsetX The X-axis offset for drawing.
     * @param offsetY The Y-axis offset for drawing.
     * @param rt The render target.
     * @param isDrawRenderRect A boolean indicating whether to draw the render rectangle. When true, it starts drawing from (0,0) of the render texture and subtracts the offset of the cache rectangle. When false, it keeps the sprite's original relative position for drawing.
     * @param flipY Optional. If true, the texture will be flipped vertical. Default is false.
     * @param clearColor Optional. If provided, the texture will be cleared to this color before drawing. Default is null.
     * @returns The drawn RenderTexture2D object.
     * @zh 绘制当前对象到一个 Texture 对象上。
     * @param canvasWidth 画布宽度。
     * @param canvasHeight 画布高度。
     * @param offsetX 绘制的 X 轴偏移量。
     * @param offsetY 绘制的 Y 轴偏移量。
     * @param rt 渲染目标。
     * @param isDrawRenderRect 表示是否绘制渲染矩形。为 true 时，从渲染纹理的(0,0)点开始绘制，但要减去缓存矩形的偏移；为 false 时，保持精灵的原始相对位置进行绘制。
     * @param flipY 可选。如果为 true，则垂直翻转纹理。默认为 false。
     * @param clearColor 可选。如果提供，则在绘制前清除纹理为该颜色。默认为 null。
     * @param renderScaleX 可选。渲染缩放 X。默认为 1。
     * @param renderScaleY 可选。渲染缩放 Y。默认为 1。
     * @returns 绘制的 RenderTexture2D 对象。
     */
    drawToRenderTexture2D(canvasWidth: number, canvasHeight: number, offsetX: number, offsetY: number, rt?: RenderTexture2D, isDrawRenderRect?: boolean, flipY?: boolean, clearColor?: Color, renderScaleX = 1, renderScaleY = 1): RenderTexture2D {
        let res = Sprite.drawToRenderTexture2D(this, canvasWidth, canvasHeight, offsetX, offsetY, rt, isDrawRenderRect, flipY, clearColor, renderScaleX, renderScaleY);
        return res;
    }

    /**
     * @en Draws the specified Sprite to a RenderTexture2D object.
     * @param sprite The Sprite to draw.
     * @param canvasWidth The width of the canvas.
     * @param canvasHeight The height of the canvas.
     * @param offsetX The X-axis offset for drawing.
     * @param offsetY The Y-axis offset for drawing.
     * @param rt The render target. If not provided, a new RenderTexture2D will be created.
     * @param isDrawRenderRect A boolean indicating whether to draw the render rectangle. When true, it starts drawing from (0,0) of the render texture and subtracts the offset of the cache rectangle. When false, it keeps the sprite's original relative position for drawing.
     * @param flipY Optional. If true, the texture will be flipped vertical. Default is false.
     * @param clearColor Optional. If provided, the texture will be cleared to this color before drawing. Default is null.
     * @param renderScaleX Optional. The scale of the render texture. Default is 1.
     * @param renderScaleY Optional. The scale of the render texture. Default is 1.
     * @returns The drawn RenderTexture2D object.
     * @zh 将指定的 Sprite 绘制到 RenderTexture2D 对象上。
     * @param sprite 要绘制的 Sprite。
     * @param canvasWidth 画布宽度。
     * @param canvasHeight 画布高度。
     * @param offsetX 绘制的 X 轴偏移量。
     * @param offsetY 绘制的 Y 轴偏移量。
     * @param rt 渲染目标。如果未提供,将创建一个新的 RenderTexture2D。
     * @param isDrawRenderRect 表示是否绘制渲染矩形。为 true 时，从渲染纹理的(0,0)点开始绘制，但要减去缓存矩形的偏移；为 false 时，保持精灵的原始相对位置进行绘制。
     * @param flipY 可选。如果为 true，则垂直翻转纹理。默认为 false。
     * @param clearColor 可选。如果为 true，则清除颜色。默认为 null。
     * @param renderScaleX 可选。渲染缩放 X。默认为 1。
     * @param renderScaleY 可选。渲染缩放 Y。默认为 1。
     * @returns 绘制的 RenderTexture2D 对象。
     */
    static drawToRenderTexture2D(sprite: Sprite, canvasWidth: number, canvasHeight: number, offsetX: number, offsetY: number, rt?: RenderTexture2D, isDrawRenderRect?: boolean, flipY?: boolean, clearColor?: Color, renderScaleX = 1, renderScaleY = 1): RenderTexture2D {
        let renderout = rt || new RenderTexture2D(canvasWidth, canvasHeight, RenderTargetFormat.R8G8B8A8);
        renderout._invertY = flipY;

        if (LayaGL.renderEngine._screenInvertY) {
            renderout._invertY = !renderout._invertY;
        }
        let processor = new Render2DProcessor();

        let pass = processor.basePass;

        if (clearColor) {
            pass.setClearColor(clearColor.r, clearColor.g, clearColor.b, clearColor.a);
            pass.doClearColor = true;
        }

        let { root, subPasses } = sprite.prepareOSR();
        for (let subPass of subPasses) {
            processor.addPass(subPass);
        }

        pass.renderTexture = renderout;
        pass.root = root;

        let matrix = pass.offsetMatrix;
        matrix.identity();

        let local = sprite.transform;
        if (local)
            local.copyTo(matrix);

        matrix.scale(renderScaleX, renderScaleY);

        matrix.invert();
        matrix.tx = -offsetX;
        matrix.ty = -offsetY;
        pass.offsetMatrix = matrix;

        // 临时清理 Camera2D，避免 RT 内渲染受相机影响
        let globalSD = sprite._struct.globalRenderData?.globalShaderData;
        let hadCamera2D = false;
        if (globalSD && globalSD.hasDefine(ShaderDefines2D.SHADERDEFINE_CAMERA2D)) {
            hadCamera2D = true;
            globalSD.removeDefine(ShaderDefines2D.SHADERDEFINE_CAMERA2D);
        }

        processor.apply(Render2DProcessor.rendercontext2D);

        // 恢复 Camera2D
        if (hadCamera2D) {
            globalSD.addDefine(ShaderDefines2D.SHADERDEFINE_CAMERA2D);
        }

        processor.clear();
        pass.destroy();

        return renderout;
    }

    /**
     * @en Prepare for off-screen rendering. This method will update the render texture of the current Sprite and its child nodes, and return the root node and sub-pass information for the current Sprite. This method is used internally when rendering to a texture, and generally does not need to be called externally.
     * @returns An object containing the root node and an array of sub-pass information.
     * @zh 准备离屏渲染。此方法会更新当前 Sprite 及其子节点的渲染纹理，并返回当前 Sprite 的根节点和子通道信息。此方法在渲染到纹理时内部使用，一般不需要外部调用。
     * @return 包含根节点和子通道信息的对象。
     */
    prepareOSR(): { root: IRenderStruct2D, subPasses: Array<IRender2DPass> } {
        let runner = Render2DProcessor.runner;
        let passSet = new Set<IRender2DPass>();

        const updateSprites = function (sprite: Sprite): void {
            if (!sprite._struct || !sprite._struct.enabled)
                return;
            if (sprite._subpassUpdateFlag) {
                if (sprite._manualRender) {
                    sprite._subpassUpdateFlag = 0;
                } else {
                    sprite.updateSubRenderPassState();
                    if (sprite._oriRenderPass) {
                        let result = sprite.updateRenderTexture();

                        let destrt = sprite._drawOriRT;
                        if (destrt) {
                            sprite._oriRenderPass.renderTexture = destrt;
                            if (sprite.mask) {
                                sprite._oriRenderPass.mask = sprite.mask._struct;
                            } else
                                sprite._oriRenderPass.mask = null;

                            if (result) {
                                sprite._oriRenderPass.renderTexture = destrt;
                            }

                            let process = sprite._renderType & SpriteConst.POSTPROCESS ? sprite.postProcess : null;
                            if (
                                process
                                && destrt != RenderTexture2D._empty
                            ) {

                                if (
                                    result ||
                                    (sprite._subpassUpdateFlag & SubPassFlag.UPDATE_POSTPROCESS)
                                ) {
                                    process.setResource(destrt);
                                    process.clearCMD();
                                    process._render();
                                }

                                if (process.enabled) {
                                    destrt = process._context.destination;
                                }
                            }

                            sprite._subStructRender._updateRenderTexture(sprite._drawOriRT, destrt);
                            sprite._subpassUpdateFlag = 0;

                        } else {
                            sprite.setSubRenderPassState(false);
                        }
                    }
                }
            }

            if (sprite._struct) {
                sprite._updateStruct();
                if (sprite._struct.pass)
                    passSet.add(sprite._struct.pass);
            }

            if (sprite._graphicsRenderer) {
                sprite._graphicsRenderer._render(runner);
            }

            for (let i = 0, len = sprite._children.length; i < len; i++)
                updateSprites(sprite._children[i]);
        }

        updateSprites(this);

        let root = this._oriRenderPass && this._oriRenderPass.enable ? this._subStruct : this._struct;
        let subPasses = Array.from(passSet).filter(pass => pass.priority > 0);

        return { root, subPasses };
    }

    /**
     * @en Checks whether a point is within this object.
     * @param x Global x-coordinate.
     * @param y Global y-coordinate.
     * @returns Indicates whether the point is inside the object.
     * @zh 检测某个点是否在此对象内。
     * @param x 全局x坐标。
     * @param y 全局y坐标。
     * @returns 表示是否在对象内。
     */
    hitTestPoint(x: number, y: number): boolean {
        let point = this.globalToLocal(tmpPoint.setTo(x, y));
        x = point.x;
        y = point.y;
        var rect: IHitArea = this._hitArea ? this._hitArea :
            (this._isWidthSet && this._isHeightSet) ? tmpRect.setTo(0, 0, this._width, this._height) : this.getGraphicBounds(false, tmpRect);
        return rect.contains(x, y, this);
    }


    /**
     * @en Set the bounds of the object. If set, getBounds will not be used to calculate the bounds. Proper use can improve performance.
     * @param bound The bounds rectangle.
     * @zh 设置对象的边界大小，如果设置，则不再通过getBounds计算边界。合理使用能提高性能。
     * @param bound 边界矩形区域
     */
    setSelfBounds(bound: Rectangle): void {
        this._userBounds = bound;
    }

    /**
     * @en Get the rectangle display area of the object in the parent container's coordinate system.
     * Note: This calculation is complex, use sparingly.
     * @return The rectangle area.
     * @zh 获取本对象在父容器坐标系的矩形显示区域。
     * 注意：计算量较大，尽量少用。
     * @returns 矩形区域。
     */
    getBounds(out?: Rectangle): Rectangle {
        out = this.getSelfBounds(out, true);
        return SpriteUtils.transformRect(this, out, this._parent, out);
    }

    /**
     * @en Get the rectangle display area of the object in its own coordinate system.
     * Note: This calculation is complex, use sparingly.
     * @returns The rectangle area.
     * @zh 获取本对象在自己坐标系的矩形显示区域。
     * 注意：计算量较大，尽量少用。
     * @returns 矩形区域。
     */
    getSelfBounds(out?: Rectangle, recursive?: boolean): Rectangle {
        if (recursive == null) recursive = true;

        if (this._userBounds != null)
            return this._userBounds.clone(out);
        else if (this._scrollRect != null && !this._getBit(NodeFlags.DISABLE_INNER_CLIPPING))
            return this._scrollRect.clone(out);
        else if (!recursive && this._oriRenderPass?.enable)
            return this._subStructRender._rtRect.clone(out);
        else {
            out = this.getGraphicBounds(false, out);

            if (recursive && this._children.length > 0) {
                let rect = Rectangle.create(); //会递归调用，所以不能用全局临时变量
                for (let child of this._children) {
                    if (child._struct.enabled && child._maskParent != this) {
                        child.getBounds(rect);
                        out.union(rect, out);
                    }
                }
                rect.recover();
            }

            return out;
        }
    }

    /**
     * @en Get the rectangle display area of the drawn content of the object in its own coordinate system.
     * @param realSize This parameter is reserved for future use.
     * @param out The output rectangle object.
     * @zh 获取本对象在自己坐标系的矩形显示区域，只计算绘制的内容。
     * @param realSize 此参数预留以后使用。
     * @param out 输出的矩形对象。
     * @returns 矩形区域。
     */
    getGraphicBounds(realSize?: boolean, out?: Rectangle): Rectangle {
        if (out)
            out.setTo(0, 0, 0, 0);
        else
            out = new Rectangle();
        if (this._graphics != null)
            out.union(this._graphics.getBounds(), out);

        if (this._texture != null) {
            let tex = this._texture;
            let width = this._isWidthSet ? this._width : tex.sourceWidth;
            let height = this._isHeightSet ? this._height : tex.sourceHeight;
            if (tex.sourceWidth !== 0 && tex.sourceHeight !== 0) {
                let wRate = width / tex.sourceWidth;
                let hRate = height / tex.sourceHeight;
                out.union(tmpRect.setTo(tex.offsetX * wRate, tex.offsetY * hRate, tex.width * wRate, tex.height * hRate), out);
            }
            else {
                out.union(tmpRect.setTo(0, 0, width, height), out);
            }
        }

        if (this._renderNode != null) {
            let rect = this._renderNode.rect;
            Rectangle.minMaxRect(rect.x, rect.y, rect.z, rect.w, tmpRect);
            out.union(tmpRect, out);
            tmpRect.setTo(0, 0, this._width, this._height);
            out.union(tmpRect, out);
        }

        return out;
    }

    /**
     * @en Converts the local coordinates to the global coordinates relative to the stage.
     * @param point The local coordinate point.
     * @param createNewPoint (Optional) Whether to create a new Point object as the return value. The default is false, which uses the input point object as the return value to reduce object creation overhead.
     * @param globalNode The global node, default is Laya.stage.
     * @return The converted global coordinate point.
     * @zh 把本地坐标转换为相对stage的全局坐标。
     * @param point 本地坐标点。
     * @param createNewPoint （可选）是否创建一个新的Point对象作为返回值，默认为false，使用输入的point对象返回，减少对象创建开销。
     * @param globalNode global节点，默认为Laya.stage。
     * @return 转换后的坐标的点。
     */
    localToGlobal(point: Point, createNewPoint?: boolean, globalNode?: Sprite): Point {
        if (createNewPoint) {
            point = new Point(point.x, point.y);
        }
        let ele: Sprite = this;
        globalNode = globalNode || ILaya.stage;
        while (ele && !ele._destroyed) {
            if (ele == globalNode)
                break;
            point = ele.toParentPoint(point);
            ele = ele._parent;
        }

        return point;
    }

    /**
     * @en Converts the global coordinates relative to the stage to the local coordinates.
     * @param point The global coordinate point.
     * @param createNewPoint (Optional) Whether to create a new Point object as the return value. The default is false, which uses the input point object as the return value to reduce object creation overhead.
     * @param globalNode The global node, default is Laya.stage.
     * @return The converted local coordinate point.
     * @zh 把stage的全局坐标转换为本地坐标。
     * @param point 全局坐标点。
     * @param createNewPoint （可选）是否创建一个新的Point对象作为返回值，默认为false，使用输入的point对象返回，减少对象创建开销。
     * @param globalNode global节点，默认为Laya.stage。
     * @return 转换后的坐标的点。
     */
    globalToLocal(point: Point, createNewPoint?: boolean, globalNode?: Sprite): Point {
        if (createNewPoint) {
            point = new Point(point.x, point.y);
        }
        let ele: Sprite = this;
        tmpSpriteList.length = 0;
        globalNode = globalNode || ILaya.stage;
        while (ele && !ele._destroyed) {
            if (ele == globalNode) break;
            tmpSpriteList.push(ele);
            ele = ele._parent;
        }
        let i: number = tmpSpriteList.length - 1;
        while (i >= 0) {
            ele = tmpSpriteList[i];
            point = ele.fromParentPoint(point);
            i--;
        }
        return point;
    }

    /**
     * @en Converts the coordinates in the local coordinate system to the coordinates in the parent container coordinate system.
     * @param point The local coordinate point.
     * @return The converted point in the parent container coordinate system.
     * @zh 将本地坐标系坐标转换到父容器坐标系。
     * @param point 本地坐标点。
     * @return 转换后的点。
     */
    toParentPoint(point: Point): Point {
        if (!point) return point;
        point.x -= this.pivotX;
        point.y -= this.pivotY;
        this.transform?.transformPoint(point);
        point.x += this._x;
        point.y += this._y;
        let scroll = this._scrollRect;
        if (scroll) {
            point.x -= scroll.x * this._scaleX;
            point.y -= scroll.y * this._scaleY;
        }
        return point;
    }

    /**
     * @en Converts the coordinates in the parent container coordinate system to the coordinates in the local coordinate system.
     * @param point The point in the parent container coordinate system.
     * @return The converted point in the local coordinate system.
     * @zh 将父容器坐标系坐标转换到本地坐标系。
     * @param point 父容器坐标点。
     * @return 转换后的点。
     */
    fromParentPoint(point: Point): Point {
        if (!point) return point;
        point.x -= this._x;
        point.y -= this._y;
        var scroll: Rectangle = this._scrollRect;
        if (scroll) {
            point.x += scroll.x * this._scaleX;
            point.y += scroll.y * this._scaleY;
        }
        this.transform?.invertTransformPoint(point);
        point.x += this.pivotX;
        point.y += this.pivotY;
        return point;
    }

    /**
     * @en Load and display an image. Equivalent to loading the image and then setting the texture property. Note: calling this method multiple times will only display one image.
     * @param url The image URL.
     * @param complete (Optional) The callback function when loading is complete.
     * @returns Returns the Sprite object itself.
     * @zh 加载并显示一个图片。相当于加载图片后，设置texture属性。注意：多次调用，只会显示一个图片。
     * @param url 图片地址。
     * @param complete （可选）加载完成回调。
     * @returns 返回精灵对象本身。
     */
    loadImage(url: string, complete?: Handler): this {
        if (!url) {
            this.texture = null;
            complete && complete.run();
        } else {
            let tex = ILaya.loader.getRes(url);
            if (tex) {
                this.texture = tex;
                complete && complete.run();
            }
            else {
                if (this._skinBaseUrl)
                    url = URL.formatURL(url, this._skinBaseUrl);
                ILaya.loader.load(url).then((tex: Texture) => {
                    this.texture = tex;
                    complete && complete.run();
                });
            }
        }
        return this;
    }

    /**
     * @en Create a new `Sprite` object based on the image URL to load and display the image.
     * @param url The image URL.
     * @returns Returns a new `Sprite` object.
     * @zh 根据图片地址创建一个新的 `Sprite` 对象用于加载并显示此图片。
     * @param url 图片地址。
     * @returns 返回新的 `Sprite`  对象。
     */
    static fromImage(url: string): Sprite {
        return new Sprite().loadImage(url);
    }

    /**
     * @en Call this method to refresh the cache when cacheAs is set.
     * @zh 在设置 cacheAs 的情况下，调用此方法会重新刷新缓存。
     */
    reCache(): void {
        if (this._cacheAsBmp || this._mask)
            this.repaint();
    }

    /**
     * @en Get the repaint type.
     * @returns The repaint type.
     * @zh 获取重绘类型。
     * @returns 重绘类型。
     */
    getRepaint(): number {
        return this._repaint;
    }

    /**
    * @en Redraw the Sprite and invalidate its own and parent's cache after setting cacheAs.
    * @param flag repaint flag
    * @zh 重新绘制，cacheAs后，设置自己和父对象缓存失效。
    * @param flag 重绘类型。
    */
    repaint(flag?: number): void {
        if (this._destroyed) return;

        if (
            this._repaint < Stat.loopCount
            || (this._repaint === Stat.loopCount && this._repaintCount < Stat.render2DCount)
            || !this._previousType
        ) {
            this._repaint = Stat.loopCount;
            this._repaintCount = Stat.render2DCount;
            this._previousType = this._renderType;
            this._struct.setRepaint();
            this.stage._graphicUpdateList.add(this);
            this.parentRepaint();

            if (this._renderType & SpriteConst.DRAW2RT) {
                if (
                    !this._drawOriRT
                    || this._drawOriRT === RenderTexture2D._empty
                    || this._subpassUpdateFlag
                    || flag & RepaintFlag.UpdateRT
                    // 遮罩的绘图命令变化也会改变纹理边界，即使没有变换矩阵。
                    || this._maskParent
                ) {
                    this.setSubpassFlag(SubPassFlag.RenderTexture);
                }
            }

            if (this._renderType & SpriteConst.GRAPHICS) {
                if (flag & RepaintFlag.Graphics) {
                    if (this._graphicsRenderer)
                        this._graphicsRenderer.invalidateGraphicsState();
                }
                this._globalTrans._notifyRenderSpriteTransChange();
            }
        }

        if (this._maskParent) {
            this._maskParent.setSubpassFlag(SubPassFlag.Mask);
            this._maskParent.repaint(flag);
        }
    }

    /** @internal */
    _needGraphicsUpdate(): boolean {
        return !this._destroyed
            && this._struct.enabled
            && !!this._graphicsRenderer?.getNeedRenderUpdate()
            && !!(this.displayedInStage || this._maskParent);
    }

    /**
     * @en Clear the repaint flag.
     * @zh 清除重绘标志。
     */
    clearRepaint() {
        this._repaint = -1;
        this._repaintCount = -1;
    }

    /**
     * @internal
     * @en Check if it is re-cached.
     * @returns True if it is re-cached, otherwise false.
     * @zh 检查是否重新缓存。
     * @returns 如果重新缓存值为 true，否则值为 false。
     */
    _needRepaint(): boolean {
        //return (this._repaint & SpriteConst.REPAINT_CACHE) && this._cacheenableCanvasRender && this._cachereCache;
        return !!(this._repaint >= Stat.loopCount && this._repaintCount >= LayaGL.renderEngine._framePassCount && this._previousType === 0);
    }

    /**
     * @en Repaint the parent node. When `cacheAs` is enabled, set all parent object caches to invalid.
     * @zh 重新绘制父节点。启用 `cacheAs` 时，设置所有父对象缓存失效。
     */
    parentRepaint(repaintPass: boolean = true): void {
        let p: Sprite = this._parent;
        if (!p)
            return;

        let pStruct = p._struct;
        let pass = pStruct ? pStruct.pass : null;
        if (pStruct && pass) {
            if (pass.renderTexture) {
                p.parentRepaint();
                if (p._renderType & SpriteConst.DRAW2RT && !p._needRepaint()) {
                    // 自动生成宽高需要刷新rt尺寸
                    p.setSubpassFlag(SubPassFlag.RenderTexture);
                    pStruct.setRepaint();
                }
            }
            else if (repaintPass)
                pStruct.setRepaint();

        }
    }

    /**
     * @en Get the drag support object.
     * @return The drag support object (DragSupport).
     * @zh 获取拖拽支持对象。
     * @return 拖拽支持对象 (DragSupport)。
     */
    get dragSupport(): DragSupport {
        return this._dragSupport || (this._dragSupport = new DragSupport(this));
    }

    /**
     * @en Starts dragging this object.
     * @param area (Optional) The drag area, which is the active area of the object's registration point (excluding the object's width and height).
     * @param hasInertia (Optional) Whether the object has inertia when the mouse is released. The default is false.
     * @param elasticDistance (Optional) The distance value of the elastic effect. A value of 0 means no elastic effect. The default is 0.
     * @param elasticBackTime (Optional) The bounce-back time for the elastic effect in milliseconds. The default is 300 milliseconds.
     * @param data (Optional) The data carried by the drag event. 
     * @param ratio (Optional) The inertia damping coefficient, which affects the strength and duration of inertia.
     * @zh 开始拖动此对象。
     * @param area （可选）拖动区域，此区域为当前对象注册点活动区域（不包括对象宽高） 。
     * @param hasInertia （可选）鼠标松开后，是否还惯性滑动，默认为false。
     * @param elasticDistance （可选）橡皮筋效果的距离值，0为无橡皮筋效果，默认为0。
     * @param elasticBackTime （可选）橡皮筋回弹时间，单位为毫秒，默认为300毫秒。
     * @param data （可选）拖动事件携带的数据。
     * @param ratio （可选）惯性阻尼系数，影响惯性力度和时长。
     */
    startDrag(area?: Rectangle, hasInertia?: boolean, elasticDistance?: number, elasticBackTime?: number, data?: any, ratio?: number): void {
        let d = this.dragSupport;
        if (area != null)
            d.area.copyFrom(area);
        else
            d.area.reset();
        d.hasInertia = !!hasInertia;
        elasticDistance != null && (d.elasticDistance = elasticDistance);
        elasticBackTime != null && (d.elasticBackTime = elasticBackTime);
        ratio != null && (d.ratio = ratio);
        d.start(data);
    }

    /**
     * @en Stops dragging this object.
     * @zh 停止拖动此对象。
     */
    stopDrag(): void {
        this._dragSupport && this._dragSupport.stop();
    }

    /**
     * @ignore
     */
    onAfterDeserialize() {
        super.onAfterDeserialize();

        if (LayaEnv.isPlaying) {
            if ((<any>this)._gcmds) {
                this.graphics.cmds = (<any>this)._gcmds;
                delete (<any>this)._gcmds;
            }

            if ((<any>this)._filters) {
                this.filters = (<any>this)._filters;
                delete (<any>this)._filters;
            }
        }

        if (this._mouseState === 2)
            this.setMouseEnabledUp();
    }

    protected onStartListeningToType(type: string) {
        super.onStartListeningToType(type);

        if (Event.isMouseEvent(type)) {
            if (this._mouseState === 0) {
                this._setBit(NodeFlags.CHECK_INPUT, true);
                this.setMouseEnabledUp();
            }
        }
        else if (type === Event.TRANSFORM_CHANGED) {
            this._setDemandTransEvent();
        }
        else if (type === SpriteGlobalTransform.CHANGED) {
            this._globalTrans._hasChangedListener = true;
        }
    }

    /**
     * @internal
     * @en Ensures transform events propagate through this Sprite's ancestor branch.
     * @zh 确保变换事件沿此 Sprite 的祖先分支按需传播。
     */
    _setDemandTransEvent(): void {
        this._setBit(NodeFlags.DEMAND_TRANS_EVENT, true);
        this.setDemandTransEventUp();
    }

    private setDemandTransEventUp() {
        let p = this._parent;
        while (p && p !== ILaya.stage) {
            if (!p._setBit(NodeFlags.DEMAND_TRANS_EVENT, true))
                break;

            p = p._parent;
        }
    }

    /**
     * @internal
     * @en Removes stale transform propagation flags after an internal listener is detached.
     * @zh 内部监听解绑后，移除祖先分支上不再需要的变换传播标记。
     */
    _refreshDemandTransEventUp(): void {
        let current: Sprite = this;
        while (current && current !== ILaya.stage) {
            let demand = current.hasListener(Event.TRANSFORM_CHANGED);
            if (!demand) {
                for (let child of current._children) {
                    if (child instanceof Sprite && child._getBit(NodeFlags.DEMAND_TRANS_EVENT)) {
                        demand = true;
                        break;
                    }
                }
            }

            if (!current._setBit(NodeFlags.DEMAND_TRANS_EVENT, demand))
                break;
            current = current._parent instanceof Sprite ? current._parent : null;
        }
    }

    /**
     * @internal
     * @en This method should be called when all variable state determining factors change, typically such as the visible property.
     * @return Whether the visible status is actually changed.
     * @zh 这个方法在所有可变状态决定因子改变时都应调用，典型的如visible属性。
     * @return 可见状态是否真正改变了。
     */
    _processVisible(parentVisible?: boolean): boolean {
        if (parentVisible == null)
            parentVisible = !(this._parent instanceof Sprite) || this._parent._struct.enabled;

        const visible = this._visible || (!LayaEnv.isPlaying
            && (<any>this._extra).forceVisible && !this._getBit(NodeFlags.FORCE_HIDDEN));
        const b = parentVisible && !!visible && !this._getBit(hiddenBits);
        let changed = false;
        if (this._struct && this._struct.enabled !== b) {
            changed = true;
            this._struct.enabled = b;
            if (b) {
                //visible = false 会清理 rt
                this.repaint();
            } else {
                this._struct.setRepaint();
            }
            this.parentRepaint();
            this._checkSubRenderPass();
            this._refreshRenderPass();
            this._processChildrenVisible(b);
        }
        return changed;
    }

    private _processChildrenVisible(parentVisible: boolean): void {
        for (let child of this._children) {
            if (child instanceof Sprite)
                child._processVisible(parentVisible);
        }
    }

    /**
     * @ignore
     */
    _setUnBelongScene(): void {
        if (this._ownerArea != null) {
            this._ownerArea = null;
        }
        super._setUnBelongScene();
    }

    /**
     * @ignore
     * @param scene 
     */
    _setBelongScene(scene: Node): void {
        super._setBelongScene(scene);
        this._findOwnerArea();
    }

    protected _findOwnerArea() {
        let ele = this as any;
        while (ele) {
            if (ele === this._scene || ele === ILaya.stage) break;
            if (ele._globalRenderData) {
                this._ownerArea = ele;
                break;
            }
            ele = ele._parent;
        }
    }

    protected _setStructParent(value: Sprite, index: number) {
        let struct = this._struct;

        if (struct && struct.parent) {
            struct.parent.removeChild(struct);
            struct.parent = null;
        }

        if (value && value._struct) {
            value._struct.addChild(struct, index);
        }
    }

    private _ensureSubPassBase(): void {
        if (this._oriRenderPass) return;

        let subPass = LayaGL.render2DRenderPassFactory.createRender2DPass();
        subPass.root = this._struct;
        subPass.enable = false;
        subPass.setClearColor(0, 0, 0, 0);

        let subStruct = LayaGL.render2DRenderPassFactory.createRenderStruct2D();
        subStruct.owner = this;
        if (this._pixelSnapInherited !== PixelSnapMode.Inherit)
            subStruct.setPixelSnapMode?.(this._pixelSnapInherited);
        subStruct.pass = subPass;

        this._subStruct = subStruct;
        this._oriRenderPass = subPass;

        // subStruct 与本节点共享 slot：renderMatrix getter 按 slot 直读 store(不经 SpriteGlobalTransform)
        subStruct.transSlot = this._globalTrans.slot;
    }

    private _ensureSubStructRender(): void {
        if (this._subStructRender) return;
        this._subStructRender = new SubStructRender();
        this._subStructRender.bind(this, this._oriRenderPass, this._subStruct);
    }

    private createSubRenderPass() {
        this._ensureSubPassBase();
        this._ensureSubStructRender();
    }

    /** @internal */
    updateRenderTexture() {
        //计算方式调整
        let rect = Rectangle.create();
        let oriRect = Rectangle.create();

        if (this._mask) {
            SpriteUtils.getRect(this._mask, false, rect);
            if (this._mask.transform) {
                rect.transform(this._mask.transform, rect);
            }
            rect.x += this._mask._pivotX;
            rect.y += this._mask._pivotY;
        }
        else {
            SpriteUtils.getRect(this, false, rect);
            if (this._maskParent && this.transform) {
                rect.transform(this.transform, rect);
            }
            rect.x += this._pivotX;
            rect.y += this._pivotY;
        }

        let scaleX = 1, scaleY = 1;
        let oldRT = this._drawOriRT;
        let maskRect = this._subStructRender._rtRect;
        let multiSamples = Config.isSpriteRenderTextureAntialias && LayaGL.renderEngine.getCapable(RenderCapable.MSAA) ? 4 : 1;

        rect.width = MathUtil.roundTo(rect.width);
        rect.height = MathUtil.roundTo(rect.height);
        rect.cloneTo(oriRect);

        if (Config.useRetinalCanvas) {
            scaleX = ILaya.stage._scaleX;
            scaleY = ILaya.stage._scaleY;
            rect.x = rect.x * scaleX;
            rect.y = rect.y * scaleY;
        }

        // RT 尺寸必须是整数像素。保留逻辑尺寸在 oriRect 中，物理尺寸向上取整以避免裁剪边缘。
        rect.width = Math.ceil(rect.width * scaleX);
        rect.height = Math.ceil(rect.height * scaleY);

        //判断待考虑
        if (oldRT) {
            if (maskRect.width === rect.width && maskRect.height === rect.height && (oldRT === RenderTexture2D._empty || oldRT.samples === multiSamples)) {
                this._subStructRender._updateRenderOffset(rect, oriRect, scaleX, scaleY);
                rect.recover();
                oriRect.recover();
                return false;
            }

            if (oldRT !== RenderTexture2D._empty)
                RenderTexture2D.recoverToPool(oldRT);
        }

        this._subStructRender._updateRenderOffset(rect, oriRect, scaleX, scaleY);

        if (rect.width === 0 || rect.height === 0) {
            this._drawOriRT = RenderTexture2D._empty;
        } else {
            let renderTexture = RenderTexture2D.createFromPool(rect.width, rect.height, RenderTargetFormat.R8G8B8A8, RenderTargetFormat.DEPTHSTENCIL_24_8, multiSamples);
            renderTexture._invertY = LayaGL.renderEngine._screenInvertY;
            this._drawOriRT = renderTexture;
        }
        rect.recover();
        oriRect.recover();

        return true;
    }

    /** @internal */
    updateSubRenderPassState() {
        this.setSubRenderPassState((this._renderType & SpriteConst.DRAW2RT) !== 0);
    }

    /** @internal */
    _updateStruct() {
        if (this._destroyed)
            return;

        let struct = this._struct;
        let rect = struct.rect;
        if (this._struct.inheritedEnableCulling || this._struct.inheritedDcOptimize) {
            let matrix = struct.renderMatrix;
            this.getSelfBounds(rect, false);
            rect.transform(matrix, rect);
            struct.rect = rect;
        } else {
            struct.rect.reset();
        }

        if (this._subStruct) {
            rect.cloneTo(this._subStruct.rect);
            this._subStruct.rect = this._subStruct.rect;
        }
    }

    /**
     * @en Set the state of the sub-render pass.
     * @param enable Whether to enable the sub-render pass.
     * @zh 设置子渲染通道的状态。
     * @param enable 是否启用子渲染通道。
     */
    setSubRenderPassState(enable: boolean) {
        if (!this._oriRenderPass) {
            if (!enable) return;
            this.createSubRenderPass();
        }

        if (enable && !this._oriRenderPass.enable) {
            this._struct.pass = this._oriRenderPass;
            this._struct.subStruct = this._subStruct;
            this._subStruct.enabled = true;

            if (this._maskParent) {
                this._subStruct.blendMode = BlendMode.mask;
            }
        }
        else if (!enable && this._oriRenderPass && this._oriRenderPass.enable) {
            this._subStruct.enabled = false;
            this._subStruct.blendMode = this._blendMode;
            // Restore inherited render data before propagating the parent pass to children.
            this._struct.subStruct = null;
            this._struct.pass = null;
            //主Pass 需要重绘
            this._struct.setRepaint();
        }

        this._oriRenderPass.enable = enable;

        this._refreshRenderPass();
    }

    /**
     * @ignore
     */
    protected _setParent(value: Node, index: number = -1): void {
        let oldParent = this._parent instanceof Sprite ? this._parent : null;
        this._globalTrans._spTransChanged(TransformKind.TRS);

        this._setStructParent(value as Sprite, index);
        // ADDED/onEnable observers must see the new inherited value; REMOVED observers retain
        // the old parent's value until Node has completed its removal callbacks.
        if (value && this._pixelSnap === PixelSnapMode.Inherit)
            this._updatePixelSnapInherited(value instanceof Sprite ? value._pixelSnapInherited : PixelSnapMode.Inherit);
        super._setParent(value, index);
        if (!value && this._pixelSnap === PixelSnapMode.Inherit)
            this._updatePixelSnapInherited(PixelSnapMode.Inherit);

        this._syncTransParent();
        this._processVisible();

        if (value && (this._mouseState === 2 || this._mouseState === 0 && this._getBit(NodeFlags.CHECK_INPUT))
            && !value._getBit(NodeFlags.CHECK_INPUT)) {
            this.setMouseEnabledUp();
        }

        if (oldParent && oldParent !== value && this._getBit(NodeFlags.DEMAND_TRANS_EVENT))
            oldParent._refreshDemandTransEventUp();

        if (value && this._getBit(NodeFlags.DEMAND_TRANS_EVENT) && !value._getBit(NodeFlags.DEMAND_TRANS_EVENT))
            this.setDemandTransEventUp();
    }

    /**
     * @internal
     * @zh 把本节点在 Transform2DStore 中的父 slot 同步为当前 _parent(或 _maskParent 兜底)。
     * 与旧 getMatrix 取父逻辑一致：优先 _parent，其次 _maskParent，否则为根。
     */
    _syncTransParent(): void {
        const slot = this._globalTrans?.slot ?? SlotConst.None;
        if (slot === SlotConst.None) return;
        const p = this._parent instanceof Sprite ? this._parent : this._maskParent;
        const ps = p?._globalTrans?.slot ?? SlotConst.None;
        Transform2DStore.instance.setParent(slot, ps);
    }

    private _checkSubRenderPass() {
        if (this._needUpdateSubpass()) {
            if (this._subpassUpdateFlag
                || (this._renderType & SpriteConst.DRAW2RT && (!this._drawOriRT || this._drawOriRT === RenderTexture2D._empty))) {
                this.setSubpassFlag(SubPassFlag.RenderTexture);
            }
        } else if (this._subpassUpdateFlag) {
            ILaya.stage._subpassUpdateList.delete(this);
        }

        if (this._mask) {
            this._mask._checkSubRenderPass();
        }
    }

    private _refreshRenderPass() {

        if (this._oriRenderPass) {
            let result = this._needUpdateSubpass() && this._oriRenderPass.enable && this._renderType & SpriteConst.DRAW2RT;
            if (result) {
                ILaya.stage.passManager.addPass(this._oriRenderPass);
            }
            else {
                if (this._oriRenderPass.postProcess) {
                    this._oriRenderPass.postProcess.recoverAllRTS();
                }
                if (this._drawOriRT && this._drawOriRT !== RenderTexture2D._empty) {
                    this._oriRenderPass.renderTexture = RenderTexture2D._empty;
                    this._subStructRender._clearRenderTexture();
                    RenderTexture2D.recoverToPool(this._drawOriRT);
                }
                this._drawOriRT = null;
                this._oriRenderPass.repaint = true;
                ILaya.stage.passManager.removePass(this._oriRenderPass);
            }
        }

        if (this._mask) {
            this._mask._refreshRenderPass();
            //mask 不显示时，需要重绘
            if (!this._mask.displayedInStage) {
                this._mask.repaint(RepaintFlag.Graphics);
            }
        }
    }

    /** @ignore */
    _setDisplay(value: boolean): void {
        super._setDisplay(value);
        //默认有父节点改变，需要重绘 graphics
        if (this._needGraphicsUpdate()) {
            this.stage._graphicUpdateList.add(this);
            this._globalTrans._notifyRenderSpriteTransChange();
        }
        this._checkSubRenderPass();
        this._refreshRenderPass();
    }

    /**
     * @ignore
     */
    _setChildIndex(node: Sprite, oldIndex: number, index: number): number {
        let out = super._setChildIndex(node, oldIndex, index);
        if (node._struct)
            node._parent._struct.updateChildIndex(node._struct, oldIndex, out);
        return out;
    }

    /**
     * @ignore
     */
    protected _childChanged(child?: Sprite): void {
        super._childChanged(child);

        if (child) {
            if (child._zOrder)
                this._setBit(NodeFlags.HAS_ZORDER, true);
        }
        if (this._getBit(NodeFlags.HAS_ZORDER))
            ILaya.systemTimer.callLater(this, this.updateZOrder);
        this.repaint(RepaintFlag.ChildChange);
    }

    /**
     * @ignore
     */
    protected _addComponentInstance(comp: Component): void {
        if (
            comp instanceof BaseRenderNode2D &&
            this._components?.some((c) => c instanceof BaseRenderNode2D)
        ) {
            console.warn(`${this.name} add RenderNode2D invalid, one sprite can only add one RenderNode`);
            return;
        }
        super._addComponentInstance(comp);
    }

    /** @internal @blueprintEvent */
    Sprite_bpEvent: {
        [Event.MOUSE_DOWN]: (event: Event) => void;
        [Event.MOUSE_UP]: (event: Event) => void;
        [Event.MOUSE_MOVE]: (event: Event) => void;
        [Event.MOUSE_OVER]: (event: Event) => void;
        [Event.MOUSE_OUT]: (evente: Event) => void;
        [Event.MOUSE_DRAG]: (event: Event) => void;
        [Event.MOUSE_DRAG_END]: (event: Event) => void;
        [Event.CLICK]: (event: Event) => void;
        [Event.RIGHT_MOUSE_DOWN]: (event: Event) => void;
        [Event.RIGHT_MOUSE_UP]: (event: Event) => void;
        [Event.RIGHT_CLICK]: (event: Event) => void;
        [Event.DOUBLE_CLICK]: (event: Event) => void;
        [Event.DRAG_START]: (data: any) => void;
        [Event.DRAG_MOVE]: (data: any) => void;
        [Event.DRAG_END]: (data: any) => void;
        [Event.DROP]: (source: Sprite, data: any) => void;

        [SpriteGlobalTransform.CHANGED]: (type: number) => void;
        [Event.TRANSFORM_CHANGED]: () => void;
    };
}

const tmpRect = new Rectangle();
const tmpPoint = new Point();
const tmpSpriteList: Array<Sprite> = [];

function notifyTransChanged(sp: Sprite) {
    sp.event(Event.TRANSFORM_CHANGED);

    for (let child of sp._children) {
        if (child._getBit(NodeFlags.DEMAND_TRANS_EVENT))
            notifyTransChanged(child as Sprite);
    }
}
