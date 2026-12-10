import { Sprite3D } from "../../../d3/core/Sprite3D";
import { Transform3D } from "../../../d3/core/Transform3D";
import { Event } from "../../../events/Event";
import { Matrix3x3 } from "../../../maths/Matrix3x3";
import { Matrix4x4 } from "../../../maths/Matrix4x4";
import { Quaternion } from "../../../maths/Quaternion";
import { Vector3 } from "../../../maths/Vector3";
import { NativeMemory } from "../../RenderModuleData/RuntimeModuleData/NativeMemory";
import { LayaXChunkPages, LayaXChunkRow } from "./LayaXChunkPages";
import { Diag4399 } from "../../../utils/Diag4399";

const enum Property { LocalPosition, LocalRotation, LocalScale, Position, Rotation, LocalEuler, WorldEuler, WorldScale }
const inverseRotation = new Quaternion();
const inverseRotationMatrix = new Matrix3x3();
const worldRotationScale = new Matrix3x3();
const scaleMatrix = new Matrix3x3();
const composedMatrix = new Matrix4x4();
function storeRotation(q: Quaternion, key: Float32Array): void {
    key[0] = q.x; key[1] = q.y; key[2] = q.z; key[3] = q.w;
}
function sameRotation(q: Quaternion, key: Float32Array): boolean {
    return q.x === key[0] && q.y === key[1] && q.z === key[2] && q.w === key[3];
}
const componentNames = ["x", "y", "z", "w"] as const;
const rowData = Symbol("chunk");
const rowRevision = Symbol("bound version");
const componentOffset = Symbol("component offset");
const clocks = new WeakMap<ArrayBufferLike, Map<number, Uint32Array>>();
function pageClock(page: ArrayBufferLike, offset: number): Uint32Array {
    let byOffset = clocks.get(page);
    if (!byOffset) clocks.set(page, byOffset = new Map());
    let clock = byOffset.get(offset);
    if (!clock) byOffset.set(offset, clock = new Uint32Array(page, offset, 1));
    return clock;
}
const editState = Symbol("transform edit");
const worldPositionOwner = Symbol("world position owner");
const animationListenerRoots = new WeakMap<Transform3D, { revision: number }>();

function invalidateAnimationListeners(transform: Transform3D): void {
    for (let node = transform; node; node = node._parent) {
        const watch = animationListenerRoots.get(node);
        if (watch) watch.revision++;
    }
}
const noRow = new DataView(new ArrayBuffer(4));
const chunkData = new WeakMap<Uint32Array, DataView>();
let structureEpoch: Uint32Array;
let animationEpoch = new Uint32Array(1); // Listener delivery only. Values always come from the row.
const worldPositionFlag = Transform3D.TRANSFORM_WORLDPOSITION;

/** Indexed fallback for a staged edit, a moved row, or a derived world value. */
class EditState {
    pending: number[] | undefined = undefined;

    constructor(private readonly read: (axis: number) => number) {}

    private value(axis: number): number {
        const pending = this.pending;
        return pending && axis in pending ? pending[axis] : this.read(axis);
    }

    get 0(): number { return this.value(0); }
    get 1(): number { return this.value(1); }
    get 2(): number { return this.value(2); }
    get 3(): number { return this.value(3); }
}

interface EditHandle {
    [worldPositionOwner]?: LayaXTransform3D;
    [rowData]: DataView;
    [rowRevision]: number;
    [componentOffset]: number;
    [editState]: EditState;
}

// Keep each axis read a guarded load. The fallback resolves only the requested axis.
function readX(this: EditHandle): number {
    return this[rowRevision] === this[rowData].getUint32(0, true)
        ? this[rowData].getFloat32(this[componentOffset], true) : this[editState][0];
}
function readY(this: EditHandle): number {
    return this[rowRevision] === this[rowData].getUint32(0, true)
        ? this[rowData].getFloat32(this[componentOffset] + 4, true) : this[editState][1];
}
function readZ(this: EditHandle): number {
    return this[rowRevision] === this[rowData].getUint32(0, true)
        ? this[rowData].getFloat32(this[componentOffset] + 8, true) : this[editState][2];
}
function readW(this: EditHandle): number {
    return this[rowRevision] === this[rowData].getUint32(0, true)
        ? this[rowData].getFloat32(this[componentOffset] + 12, true) : this[editState][3];
}

function axisDescriptor(axis: number, get: () => number): PropertyDescriptor {
    return {
        get, enumerable: true, configurable: true,
        set(this: EditHandle, value: number) {
            const state = this[editState];
            (state.pending || (state.pending = []))[axis] = value;
            this[rowRevision] = -1;
        }
    };
}
const vectorAxes = { x: axisDescriptor(0, readX), y: axisDescriptor(1, readY), z: axisDescriptor(2, readZ) };
const childPositionAxes = {
    x: axisDescriptor(0, function(this: EditHandle) {
        const pending = this[editState].pending;
        return pending && 0 in pending ? pending[0] : this[worldPositionOwner]._readChildPosition(0);
    }),
    y: axisDescriptor(1, function(this: EditHandle) {
        const pending = this[editState].pending;
        return pending && 1 in pending ? pending[1] : this[worldPositionOwner]._readChildPosition(1);
    }),
    z: axisDescriptor(2, function(this: EditHandle) {
        const pending = this[editState].pending;
        return pending && 2 in pending ? pending[2] : this[worldPositionOwner]._readChildPosition(2);
    })
};
const quaternionAxes = { ...vectorAxes, w: axisDescriptor(3, readW) };
const ALL_WORLD_FLAGS = Transform3D.TRANSFORM_WORLDMATRIX | Transform3D.TRANSFORM_WORLDPOSITION
    | Transform3D.TRANSFORM_WORLDQUATERNION | Transform3D.TRANSFORM_WORLDEULER | Transform3D.TRANSFORM_WORLDSCALE;

/** Local TRS belongs to the ECS row. Public vector handles stage edits until the property setter commits them. */
export class LayaXTransform3D extends Transform3D {

    /** @internal The animation dispatcher observes only the common ancestor of an active state's owners. */
    static _watchAnimationListeners(root: Transform3D): { revision: number } {
        let watch = animationListenerRoots.get(root);
        if (!watch) animationListenerRoots.set(root, watch = { revision: 0 });
        return watch;
    }

    static TRANSFORM_LOCALQUATERNION_DATAOFFSET: number = 0;
    static TRANSFORM_LOCALEULER_DATAOFFSET: number = 4;
    static TRANSFORM_LOCALPOS_DATAOFFSET: number = 7;
    static TRANSFORM_LOCALSCALE_DATAOFFSET: number = 10;
    static TRANSFORM_LOCALMATRIX_DATAOFFSET: number = 13;
    static TRANSFORM_WORLDQUATERNION_DATAOFFSET: number = 29;
    static TRANSFORM_WORLDEULER_DATAOFFSET: number = 33;
    static TRANSFORM_WORLDPOS_DATAOFFSET: number = 36;
    static TRANSFORM_WORLDSCALE_DATAOFFSET: number = 39;
    static TRANSFORM_WORLDMATRIX_DATAOFFSET: number = 42;
    static TRANSFORM_CHANGEFLAG_DATAOFFSET: number = 58;
    static TRANSFORM_RT_SYNC_FLAG_DATAOFFSET: number = 59;
    static TRANSFORM_SHARE_MEMORY_SIZE: number = 60;

    private static _syncEpochView: Uint32Array;
    private static _epochProbed = false;
    private static _zeroCopyProbed = false;
    private static _hasZeroCopy = false;
    private static _sharedNativeMemory: NativeMemory;
    private _nativeFloat32Buffer: Float32Array;
    /** @internal */
    _nativeObj: any;
    private _viewsBound = false;
    private _boundEpoch = -1;
    // Declare binding fields on every instance so loading, subscribing and
    // reading a detached node in different orders keep the same field offsets.
    private _rowIdentity: LayaXChunkRow = null;
    private _rowVersion: Uint32Array = null;
    private _posView: Float32Array = null;
    private _rotView: Float32Array = null;
    private _scaleView: Float32Array = null;
    private _worldView: Float32Array = null;
    private _worldPosView: Float32Array = null;
    _dirtyWordView: Uint32Array = null;
    _dirtyMask = 0;
    private _edits: (Vector3 | Quaternion)[] = null;
    // An ECS quaternion cannot distinguish 90° from 450°, and TRS cannot encode shear.
    // Keep the script representation only while its corresponding ECS inputs still match.
    private _explicitEulerRotation: Float32Array = null;
    private _explicitMatrixTRS: Float32Array = null;
    private _eventEpoch = -1;
    private _legacyFlags: Uint32Array = null;
    // Clock 0 advances for every native animation publication. Clock 1 only
    // advances when a transform receives its first native write.
    private _animationClock = 0;
    private _worldPositionEdit: Vector3 = null;
    // A root has no parent dependencies. Re-poll listeners when native animation publishes.
    private _rootReadEpoch = -1;
    _subtreeListenerTotal = 0;

    constructor(owner: Sprite3D) {
        super(owner);
        if (!this._nativeObj.takeLocalChanges) {
            this._legacyFlags = new Uint32Array(2);
            this._nativeObj.bindChangeFlagBuffer(this._legacyFlags.buffer);
        }
    }

    protected _initProperty(): void {
        let mem = LayaXTransform3D._sharedNativeMemory;
        if (!mem)
            mem = LayaXTransform3D._sharedNativeMemory =
                new NativeMemory(LayaXTransform3D.TRANSFORM_SHARE_MEMORY_SIZE * 4, false);
        this._nativeFloat32Buffer = mem.float32Array;
        this._nativeObj = new (window as any).conchLayaXTransform(mem._buffer);
        super._initProperty();
    }

    protected onStartListeningToType(type: string): void {
        super.onStartListeningToType(type);
        if (type === Event.TRANSFORM_CHANGED) {
            invalidateAnimationListeners(this);
            this._hasTransformChangedListener = true;
            this._rootReadEpoch = -1;
            let p: any = this._parent;
            while (p) {
                if (p instanceof LayaXTransform3D) {
                    p._rootReadEpoch = -1;
                    p._subtreeListenerTotal++;
                }
                p = p._parent;
            }
        }
    }

    createEntity(): void {
        LayaXChunkPages.ensureForEntityCreate(this._nativeObj);
        this._nativeObj.createEntity();
        this._bindSubtree();
    }

    private _bindSubtree(): void {
        if (this._viewsBound) this._checkViewStale();
        else {
            this._bindViews();
            if (this._explicitMatrixTRS) this._publishExplicitMatrix();
        }
        for (const child of this._children) {
            if (child instanceof LayaXTransform3D) child._bindSubtree();
        }
    }

    destroyEntity(): void {
        this._dropSubtree();
        this._nativeObj.destroyEntity();
    }

    private _dropSubtree(): void {
        if (this._explicitMatrixTRS && this.isEntityValid && !this._nativeObj.hasExplicitLocalMatrix?.())
            this._explicitMatrixTRS = null;
        this._dropViews();
        for (const child of this._children) {
            if (child instanceof LayaXTransform3D) child._dropSubtree();
        }
    }

    private _dropViews(): void {
        this._rootReadEpoch = -1;
        this._rowIdentity = null;
        this._viewsBound = false;
        this._posView = this._rotView = this._scaleView = this._worldView = this._worldPosView = null;
        this._rowVersion = this._dirtyWordView = null;
        this._updateEditRows();
    }

    private _bindViews(): void {
        const idx: number = this._nativeObj.getSlotIndex();
        if (idx === 0xFFFFFFFF) return; // entity 未创建
        if (this._bindPageViews(idx)) return;
        this._bindExternalViews(idx);
    }

    /**
     * 路径①（全平台，含 V8 沙箱/OHOS——必须在 external-AB 探测之前）：chunk 在
     * JS 供页内 → 用 (pageId, offset) 在自家页 buffer 上建普通 TypedArray，
     * 零 external-ArrayBuffer API（§7.1/§8.1）。
     * Transform 布局（repr(C)）：pos f32×3 @+0 / rot f32×4 @+12 / scale f32×3 @+28。
     */
    private _bindPageViews(idx: number): boolean {
        const tLoc: number = this._nativeObj.getChunkViewLoc(0);
        const wLoc: number = this._nativeObj.getChunkViewLoc(2);
        if (tLoc < 0 || wLoc < 0) return false; // native 页 / 不可定位
        const tPid = Math.floor(tLoc / 0x100000000), tOff = tLoc - tPid * 0x100000000;
        const wPid = Math.floor(wLoc / 0x100000000), wOff = wLoc - wPid * 0x100000000;
        const tBuf = LayaXChunkPages.page(tPid);
        const wBuf = LayaXChunkPages.page(wPid);
        if (!tBuf || !wBuf) return false;
        this._posView = new Float32Array(tBuf, tOff, 3);
        this._rotView = new Float32Array(tBuf, tOff + 12, 4);
        this._scaleView = new Float32Array(tBuf, tOff + 28, 3);
        this._dirtyWordView = new Uint32Array(wBuf, wOff, 1);
        // WorldMat 只读视图（propagate 产物，容忍 1 帧；禁写——见 worldMatrix getter）
        const mLoc: number = this._nativeObj.getChunkViewLoc(1);
        if (mLoc >= 0) {
            const mPid = Math.floor(mLoc / 0x100000000), mOff = mLoc - mPid * 0x100000000;
            const mBuf = LayaXChunkPages.page(mPid);
            if (mBuf) this._worldView = new Float32Array(mBuf, mOff, 16);
        }
        const versionLoc = this._nativeObj.getChunkViewLoc(3);
        if (versionLoc >= 0) {
            this._rowVersion = pageClock(tBuf, versionLoc - tPid * 0x100000000);
            this._rowIdentity = new LayaXChunkRow(this._rowVersion, idx);
        }
        this._dirtyMask = (1 << (idx & 31)) >>> 0;
        this._viewsBound = true;
        this._bindEpoch();
        return true;
    }

    /**
     * 路径②（回退：native fallback 页 / 异常）：external ArrayBuffer——仅非沙箱可用；
     * 探测失败保持未绑定，写 local 走 C++ 推（路径③）。
     */
    private _bindExternalViews(idx: number): void {
        if (!LayaXTransform3D._zeroCopyProbed) {
            const probe: ArrayBuffer = this._nativeObj.getOwnLocalPos();
            LayaXTransform3D._hasZeroCopy = !!probe && probe.byteLength > 0; // 沙箱/OHOS: 空 buffer → false
            LayaXTransform3D._zeroCopyProbed = true;
        }
        if (!LayaXTransform3D._hasZeroCopy) return;
        // 每个视图只覆盖本 slot：pos[3] / rot[4] / scale[3] / dirtyWord[1]
        this._posView = new Float32Array(this._nativeObj.getOwnLocalPos());
        this._rotView = new Float32Array(this._nativeObj.getOwnLocalRot());
        this._scaleView = new Float32Array(this._nativeObj.getOwnLocalScale());
        this._dirtyWordView = new Uint32Array(this._nativeObj.getOwnDirtyWord());
        this._dirtyMask = (1 << (idx & 31)) >>> 0; // slot 在脏字内的位 = 低 5 位
        this._viewsBound = true;
        this._bindEpoch();
        // WorldMat 只读视图（禁写禁换绑 elements——TS 写穿组件会让 propagate
        // 误判"值未变"漏标脏，断 Changed<WorldMat> 链）
        const wbuf: ArrayBuffer = this._nativeObj.getOwnWorldMat();
        if (wbuf && wbuf.byteLength > 0) {
            this._worldView = new Float32Array(wbuf);
        }
        // C++ createEntity 已把 m_localXxx push 进 chunk；JS 字段与之同源（构造期同步），无需重复写。
    }

    /** @internal 记录解析时的结构 epoch；写前与全局值比对，失配即重绑（行可能已搬家） */

    private _bindEpoch(): void {
        if (!LayaXTransform3D._epochProbed) {
            LayaXTransform3D._epochProbed = true;
            const structure = this._nativeObj.getEpochView();
            if (structure && structure.byteLength >= 4) structureEpoch = new Uint32Array(structure);
            const changes = this._nativeObj.getSyncEpochView();
            if (changes && changes.byteLength >= 4) animationEpoch = LayaXTransform3D._syncEpochView = new Uint32Array(changes);
        }
        this._boundEpoch = this._structureEpoch();
        this._updateEditRows();
    }

    // Page-backed rows expose ChunkHeader.version directly, including in the Android V8 sandbox.
    private _structureEpoch(): number {
        const view = this._rowVersion || structureEpoch;
        return view ? view[0] : this._legacyFlags ? 0 : this._nativeObj.getStructureEpoch();
    }

    private _checkViewStale(): void {
        if (!this._viewsBound) return;
        if (this._legacyFlags && (this._legacyFlags[1] & 0x80000000)) {
            this._legacyFlags[1] &= 0x7fffffff;
            this._dropViews();
            this._bindViews();
            return;
        }
        const version = this._structureEpoch();
        if (this._boundEpoch !== version) {
            Diag4399.staleCheck++;
            if (this._rowIdentity && this._rowIdentity.isCurrent()) {
                this._boundEpoch = version;
                this._updateEditRows();
                return;
            }
            Diag4399.rebind++;
            this._dropViews();
            this._bindViews();
        }
    }

    activeInScene(): void { this.createEntity(); }
    inActiveInScene(): void { this.destroyEntity(); }
    get isEntityValid(): boolean { return this._nativeObj.isEntityValid(); }

    // Animation listeners are notified on demand, including listeners below an
    // animated parent. Notifications never determine whether values are fresh.
    private _pollChanges(): void {
        if (!this._hasTransformChangedListener && !this._subtreeListenerTotal) return;
        const epoch = LayaXTransform3D._syncEpochView;
        if (epoch && this._eventEpoch === epoch[this._animationClock]) return;
        const bits = this._legacyFlags ? this._legacyFlags[1] & 7 : this._nativeObj.takeLocalChanges();
        if (this._legacyFlags) this._legacyFlags[1] &= ~bits;
        if (epoch) {
            const clock = epoch.length > 1 && !(bits & 8) ? 1 : 0;
            if (clock !== this._animationClock) this._rootReadEpoch = -1;
            this._animationClock = clock;
            this._eventEpoch = epoch[this._animationClock];
        }
        if (bits & 1) this._onWorldPositionTransform();
        if (bits & 2) this._onWorldRotationTransform();
        if (bits & 4) this._onWorldScaleTransform();
    }

    private _pollHierarchy(): void {
        for (let p: Transform3D = this; p instanceof LayaXTransform3D; p = p._parent)
            p._pollChanges();
    }

    private _edit(kind: Property): Vector3 | Quaternion {
        const edits = this._edits || (this._edits = []);
        let handle = edits[kind];
        if (!handle) {
            const quat = kind === Property.LocalRotation || kind === Property.Rotation;
            const childPosition = kind === Property.Position && !!this._parent;
            const axes = childPosition ? childPositionAxes : quat ? quaternionAxes : vectorAxes;
            handle = Object.create(quat ? Quaternion.prototype : Vector3.prototype, axes);
            const h = handle as unknown as EditHandle;
            if (childPosition) h[worldPositionOwner] = this;
            h[editState] = new EditState(axis => this._component(kind, axis));
            this._bindEdit(h, kind);
            edits[kind] = handle;
        }
        return handle;
    }

    private _editRow(kind: Property): Float32Array {
        switch (kind) {
            case Property.Position: return this._parent ? null : this._posView;
            case Property.LocalPosition: return this._posView;
            case Property.LocalRotation: return this._rotView;
            case Property.LocalScale: return this._scaleView;
            default: return null;
        }
    }

    private _bindEdit(handle: EditHandle, kind: Property): void {
        const row = this._editRow(kind);
        const clock = this._rowVersion;
        let chunk = noRow;
        if (row && clock) {
            chunk = chunkData.get(clock);
            if (!chunk) {
                chunk = new DataView(clock.buffer, clock.byteOffset);
                chunkData.set(clock, chunk);
            }
        }
        handle[rowData] = chunk;
        handle[componentOffset] = row && clock ? row.byteOffset - clock.byteOffset : 0;
        handle[rowRevision] = row && clock && !handle[editState].pending ? this._boundEpoch : -1;
    }

    private _updateEditRows(): void {
        const edits = this._edits;
        if (!edits) return;
        for (let kind = 0; kind < edits.length; kind++)
            if (edits[kind]) this._bindEdit(edits[kind] as unknown as EditHandle, kind);
    }

    private _clearEdit(kind: Property): void {
        const handle = this._edits && this._edits[kind] as unknown as EditHandle;
        if (handle && handle[editState].pending) {
            handle[editState].pending = undefined;
            this._bindEdit(handle, kind);
        }
    }

    /** @internal Read one live world component. Each axis rechecks its ancestors so writes to a destination can reenter. */
    _readChildPosition(axis: number): number {
        const world = this._worldView;
        if (world && this._parent) {
            let node: Transform3D = this;
            while (node instanceof LayaXTransform3D) {
                const clock = node._rowVersion;
                if (!clock || node._boundEpoch !== clock[0]
                    || (node._dirtyWordView[0] & node._dirtyMask) !== 0) break;
                node = node._parent;
                if (!node) return world[12 + axis];
            }
        }
        Diag4399.childPositionFallback++;
        return this._component(Property.Position, axis);
    }

    private _component(kind: Property, axis: number): number {
        this._checkViewStale();
        if (kind === Property.Position && this._parent) {
            if (this._worldView && !this._hierarchyDirty()) return this._worldView[12 + axis];
            Diag4399.positionFromParent++;
            const e = this._parent.worldMatrix.elements;
            const p = this._posView;
            if (p) return e[axis] * p[0] + e[axis + 4] * p[1] + e[axis + 8] * p[2] + e[axis + 12];
            return this.worldMatrix.elements[12 + axis];
        }
        if (kind === Property.Rotation)
            return this._worldRotation()[componentNames[axis]];
        if (kind === Property.LocalEuler || kind === Property.WorldEuler) {
            const local = kind === Property.LocalEuler;
            const q = local ? this._readRotation() : this._worldRotation();
            const e = local ? this._localRotationEuler : this._rotationEuler;
            if (local && this._explicitEulerRotation) {
                if (sameRotation(q, this._explicitEulerRotation))
                    return axis === 0 ? e.x : axis === 1 ? e.y : e.z;
                this._explicitEulerRotation = null;
            }
            // Invert createFromYawPitchRoll (Y-X-Z) using the quaternion's
            // squared norm. A quarter turn stored as float32 is not exactly unit length.
            const { x, y, z, w } = q;
            const norm = x*x + y*y + z*z + w*w;
            const yawSin = 2 * (x*z + w*y), yawCos = norm - 2 * (x*x + y*y);
            const horizontal = Math.hypot(yawSin, yawCos);
            let angle: number;
            if (axis === 0) angle = Math.atan2(2 * (w*x - y*z), horizontal);
            else if (horizontal <= norm * 1e-7)
                angle = axis === 1 ? Math.atan2(2 * (w*y - x*z), norm - 2 * (y*y + z*z)) : 0;
            else angle = axis === 1 ? Math.atan2(yawSin, yawCos) : Math.atan2(2 * (x*y + w*z), norm - 2 * (x*x + z*z));
            return angle * Transform3D._angleToRandin;
        }
        if (kind === Property.WorldScale)
            return this._worldScale()[axis === 0 ? "x" : axis === 1 ? "y" : "z"];
        if (kind === Property.LocalRotation) {
            if (this._rotView) return this._rotView[axis];
            this._nativeObj.getLocalRotation();
            return this._nativeFloat32Buffer[LayaXTransform3D.TRANSFORM_LOCALQUATERNION_DATAOFFSET + axis];
        }
        if (kind === Property.LocalScale) {
            if (this._scaleView) return this._scaleView[axis];
            this._nativeObj.getLocalScale();
            return this._nativeFloat32Buffer[LayaXTransform3D.TRANSFORM_LOCALSCALE_DATAOFFSET + axis];
        }
        if (this._posView) return this._posView[axis];
        this._nativeObj.getLocalPosition();
        return this._nativeFloat32Buffer[LayaXTransform3D.TRANSFORM_LOCALPOS_DATAOFFSET + axis];
    }

    private _hierarchyDirty(): boolean {
        for (let p: Transform3D = this; p; p = p._parent) {
            if (!(p instanceof LayaXTransform3D)) return true;
            p._checkViewStale();
            if (!p._dirtyWordView || (p._dirtyWordView[0] & p._dirtyMask)) return true;
        }
        return false;
    }

    /** @internal View of the last propagated world position. Reacquire after structural changes. */
    get worldPositionView(): Float32Array | null {
        this._checkViewStale();
        const w = this._worldView;
        if (!w) return null;
        return this._worldPosView || (this._worldPosView = w.subarray(12, 15));
    }

    private _writeLocal(kind: Property, value: Vector3 | Quaternion): void {
        const x = value.x, y = value.y, z = value.z;
        const w = kind === Property.LocalRotation ? (value as Quaternion).w : 0;
        this._clearEdit(kind);
        if (this._explicitMatrixTRS) {
            this._explicitMatrixTRS = null;
            this._nativeObj.setExplicitLocalMatrix?.(false);
        }
        this._checkViewStale();
        let row = this._posView, offset = LayaXTransform3D.TRANSFORM_LOCALPOS_DATAOFFSET;
        if (kind === Property.LocalRotation) {
            this._explicitEulerRotation = null;
            row = this._rotView;
            offset = LayaXTransform3D.TRANSFORM_LOCALQUATERNION_DATAOFFSET;
        } else if (kind === Property.LocalScale) {
            row = this._scaleView;
            offset = LayaXTransform3D.TRANSFORM_LOCALSCALE_DATAOFFSET;
        }
        // Older Native restores detached TRS from its setter-side copy.
        if (this._legacyFlags) row = null;
        const target = row || this._nativeFloat32Buffer, i = row ? 0 : offset;
        target[i] = x;
        target[i + 1] = y;
        target[i + 2] = z;
        if (kind === Property.LocalRotation) target[i + 3] = w;
        if (row) this._dirtyWordView[0] |= this._dirtyMask;
        else if (kind === Property.LocalPosition) this._nativeObj.setLocalPosition();
        else if (kind === Property.LocalRotation) this._nativeObj.setLocalRotation();
        else this._nativeObj.setLocalScale();
        this._setTransformFlag(Transform3D.TRANSFORM_LOCALMATRIX, true);
    }

    get localPosition(): Vector3 {
        this._pollChanges();
        return this._edit(Property.LocalPosition) as Vector3;
    }
    set localPosition(value: Vector3) {
        this._writeLocal(Property.LocalPosition, value);
        this._clearEdit(Property.Position);
        this._onWorldPositionTransform();
    }
    get localScale(): Vector3 {
        this._pollChanges();
        return this._edit(Property.LocalScale) as Vector3;
    }
    set localScale(value: Vector3) {
        this._writeLocal(Property.LocalScale, value);
        this._clearEdit(Property.WorldScale);
        this._onWorldScaleTransform();
    }
    get localRotation(): Quaternion {
        this._pollChanges();
        return this._edit(Property.LocalRotation) as Quaternion;
    }
    set localRotation(value: Quaternion) {
        this._localRotation.setValue(value.x, value.y, value.z, value.w);
        this._localRotation.normalize(this._localRotation);
        this._writeLocal(Property.LocalRotation, this._localRotation);
        this._clearRotationEdits();
        this._onWorldRotationTransform();
    }

    get localRotationEuler(): Vector3 {
        this._pollChanges();
        return this._edit(Property.LocalEuler) as Vector3;
    }
    set localRotationEuler(value: Vector3) {
        const x = value.x, y = value.y, z = value.z;
        const rotationKey = this._explicitEulerRotation || new Float32Array(4);
        Quaternion.createFromYawPitchRoll(y / Transform3D._angleToRandin, x / Transform3D._angleToRandin,
            z / Transform3D._angleToRandin, this._localRotation);
        this._writeLocal(Property.LocalRotation, this._localRotation);
        // A detached native transform normalizes the quaternion when it is stored.
        storeRotation(this._readRotation(), rotationKey);
        this._explicitEulerRotation = rotationKey;
        this._localRotationEuler.setValue(x, y, z);
        this._clearRotationEdits();
        this._onWorldRotationTransform();
    }

    private _clearRotationEdits(): void {
        this._clearEdit(Property.LocalEuler);
        this._clearEdit(Property.WorldEuler);
        this._clearEdit(Property.Rotation);
    }

    private _readRotation(): Quaternion {
        const q = this._localRotation;
        this._checkViewStale();
        const r = this._rotView;
        if (r) q.setValue(r[0], r[1], r[2], r[3]);
        else {
            this._nativeObj.getLocalRotation();
            const f = this._nativeFloat32Buffer;
            q.setValue(f[0], f[1], f[2], f[3]);
        }
        return q;
    }

    private _readLocalTRS(): void {
        this._readRotation();
        const p = this._posView, s = this._scaleView;
        if (p) {
            this._localPosition.setValue(p[0], p[1], p[2]);
            this._localScale.setValue(s[0], s[1], s[2]);
        } else {
            const f = this._nativeFloat32Buffer;
            this._nativeObj.getLocalPosition();
            this._localPosition.setValue(f[7], f[8], f[9]);
            this._nativeObj.getLocalScale();
            this._localScale.setValue(f[10], f[11], f[12]);
        }
    }

    get localMatrix(): Matrix4x4 {
        this._pollChanges();
        this._readLocalTRS();
        const p = this._localPosition, q = this._localRotation, s = this._localScale;
        const key = this._explicitMatrixTRS;
        if (key) {
            if (sameRotation(q, key) && p.x === key[4] && p.y === key[5] && p.z === key[6]
                && s.x === key[7] && s.y === key[8] && s.z === key[9]
                && (!this.isEntityValid || this._nativeObj.hasExplicitLocalMatrix?.()))
                return this._localMatrix;
            this._explicitMatrixTRS = null;
        }
        Matrix4x4.createAffineTransformation(p, q, s, this._localMatrix);
        this._setTransformFlag(Transform3D.TRANSFORM_LOCALMATRIX, false);
        return this._localMatrix;
    }
    set localMatrix(value: Matrix4x4) {
        const previousKey = this._explicitMatrixTRS;
        // Replace an existing override in its current row after all three TRS writes.
        this._explicitMatrixTRS = null;
        value.cloneTo(this._localMatrix);
        this._localMatrix.decomposeTransRotScale(this._localPosition, this._localRotation, this._localScale);
        this._writeLocal(Property.LocalPosition, this._localPosition);
        this._writeLocal(Property.LocalRotation, this._localRotation);
        this._writeLocal(Property.LocalScale, this._localScale);
        this._readLocalTRS();
        const p = this._localPosition, q = this._localRotation, s = this._localScale;
        Matrix4x4.createAffineTransformation(p, q, s, composedMatrix);
        if (!this._localMatrix.elements.every((v, i) => v === composedMatrix.elements[i])) {
            const key = previousKey || new Float32Array(10);
            storeRotation(q, key);
            p.writeTo(key, 4);
            s.writeTo(key, 7);
            this._explicitMatrixTRS = key;
            if (this.isEntityValid) this._publishExplicitMatrix();
        } else if (previousKey) {
            this._nativeObj.setExplicitLocalMatrix?.(false);
        }
        this._setTransformFlag(Transform3D.TRANSFORM_LOCALMATRIX, false);
        this._clearEdit(Property.Position);
        this._clearEdit(Property.WorldScale);
        this._clearRotationEdits();
        this._onWorldTransform();
    }

    get isDefaultMatrix(): boolean { return this.localMatrix.isIdentity(); }

    private _publishExplicitMatrix(): void {
        if (this._nativeObj.setExplicitLocalMatrix) {
            this._nativeFloat32Buffer.set(this._localMatrix.elements, LayaXTransform3D.TRANSFORM_LOCALMATRIX_DATAOFFSET);
            this._nativeObj.setExplicitLocalMatrix(true);
            this._checkViewStale();
        } else {
            // Older renderers can only consume decomposed TRS from the chunk.
            this._explicitMatrixTRS = null;
        }
    }
    get worldNeedUpdate(): boolean { return super.worldNeedUpdate || this._hierarchyDirty(); }

    get worldMatrix(): Matrix4x4 {
        this._pollHierarchy();
        if (!this._hierarchyDirty() && this._worldView) this._worldMatrix.elements.set(this._worldView);
        else if (this._parent) {
            Diag4399.worldMatrixMultiply++;
            Matrix4x4.multiply(this._parent.worldMatrix, this.localMatrix, this._worldMatrix);
        }
        else this.localMatrix.cloneTo(this._worldMatrix);
        this._setTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX, false);
        return this._worldMatrix;
    }
    set worldMatrix(value: Matrix4x4) { super.worldMatrix = value; }

    protected _setTransformFlag(type: number, value: boolean): void {
        if (value) {
            this._transformFlag |= type;
            if (type & worldPositionFlag) this._rootReadEpoch = -1;
        } else {
            this._transformFlag &= ~type;
        }
    }

    get position(): Vector3 {
        if (this._rootReadEpoch === animationEpoch[this._animationClock])
            return this._worldPositionEdit;
        return this._readPositionHandle();
    }

    private _readPositionHandle(): Vector3 {
        const writes = animationEpoch[0], firstWrites = animationEpoch[1];
        this._pollHierarchy();
        this._rootReadEpoch = !this._parent && LayaXTransform3D._syncEpochView
            ? (this._animationClock === 0 ? writes : firstWrites) : -1;
        this._transformFlag &= ~worldPositionFlag;
        return this._worldPositionEdit || (this._worldPositionEdit = this._edit(Property.Position) as Vector3);
    }
    set position(value: Vector3) {
        // Snapshot the input before a listener can re-enter or replace the pending edit.
        if (this._parent) {
            value.cloneTo(this._position);
            super.position = this._position;
        } else {
            this.localPosition = value;
            this._transformFlag &= ~worldPositionFlag;
        }
    }

    private _worldRotation(): Quaternion {
        Diag4399.worldRotation++;
        const parent = this._parent;
        if (parent) {
            const rotation = parent instanceof LayaXTransform3D ? parent._worldRotation() : parent.rotation;
            Quaternion.multiply(rotation, this._readRotation(), this._rotation);
        } else this._readRotation().cloneTo(this._rotation);
        return this._rotation;
    }

    get rotation(): Quaternion {
        this._pollHierarchy();
        this._setTransformFlag(Transform3D.TRANSFORM_WORLDQUATERNION, false);
        return this._edit(Property.Rotation) as Quaternion;
    }
    set rotation(value: Quaternion) {
        this._rotation.setValue(value.x, value.y, value.z, value.w);
        const parent = this._parent;
        if (parent) {
            const q = parent instanceof LayaXTransform3D ? parent._worldRotation() : parent.rotation;
            q.invert(this._localRotation);
            Quaternion.multiply(this._localRotation, this._rotation, this._localRotation);
        } else this._rotation.cloneTo(this._localRotation);
        this.localRotation = this._localRotation;
        this._setTransformFlag(Transform3D.TRANSFORM_WORLDQUATERNION, false);
    }
    get rotationEuler(): Vector3 {
        this._pollHierarchy();
        this._setTransformFlag(Transform3D.TRANSFORM_WORLDEULER, false);
        return this._edit(Property.WorldEuler) as Vector3;
    }
    set rotationEuler(value: Vector3) {
        Quaternion.createFromYawPitchRoll(value.y / Transform3D._angleToRandin,
            value.x / Transform3D._angleToRandin, value.z / Transform3D._angleToRandin, this._rotation);
        this.rotation = this._rotation;
    }

    _getScaleMatrix(): Matrix3x3 {
        Matrix3x3.createFromMatrix4x4(this.worldMatrix, worldRotationScale);
        this._worldRotation().invert(inverseRotation);
        Matrix3x3.createRotationQuaternion(inverseRotation, inverseRotationMatrix);
        Matrix3x3.multiply(inverseRotationMatrix, worldRotationScale, scaleMatrix);
        return scaleMatrix;
    }

    private _worldScale(): Vector3 {
        if (!this._parent)
            this._localScale.setValue(this._component(Property.LocalScale, 0), this._component(Property.LocalScale, 1),
                this._component(Property.LocalScale, 2));
        this._setTransformFlag(Transform3D.TRANSFORM_WORLDSCALE, true);
        return super.getWorldLossyScale();
    }

    getWorldLossyScale(): Vector3 {
        this._pollHierarchy();
        this._setTransformFlag(Transform3D.TRANSFORM_WORLDSCALE, false);
        return this._edit(Property.WorldScale) as Vector3;
    }
    setWorldLossyScale(value: Vector3): void {
        this._scale.setValue(value.x, value.y, value.z);
        super.setWorldLossyScale(this._scale);
    }
    get _isFrontFaceInvert(): boolean { this._worldScale(); return this._faceInvert; }
    getFrontFaceValue(): number { this._worldScale(); return this._frontFaceValue; }

    get localPositionX(): number { return this.localPosition.x; }
    set localPositionX(value: number) {
        const v = this.localPosition;
        v.x = value;
        this.localPosition = v;
    }
    get localPositionY(): number { return this.localPosition.y; }
    set localPositionY(value: number) {
        const v = this.localPosition;
        v.y = value;
        this.localPosition = v;
    }
    get localPositionZ(): number { return this.localPosition.z; }
    set localPositionZ(value: number) {
        const v = this.localPosition;
        v.z = value;
        this.localPosition = v;
    }
    get localScaleX(): number { return this.localScale.x; }
    set localScaleX(value: number) {
        const v = this.localScale;
        v.x = value;
        this.localScale = v;
    }
    get localScaleY(): number { return this.localScale.y; }
    set localScaleY(value: number) {
        const v = this.localScale;
        v.y = value;
        this.localScale = v;
    }
    get localScaleZ(): number { return this.localScale.z; }
    set localScaleZ(value: number) {
        const v = this.localScale;
        v.z = value;
        this.localScale = v;
    }
    protected _onWorldPositionTransform(): void {
        if (!this._viewsBound) { super._onWorldPositionTransform(); return; }
        if (!this._getTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDPOSITION)) {
            this._setTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX | Transform3D.TRANSFORM_WORLDPOSITION, true);
            this._notifyTransformChanged();
        }
        this._notifySubscribedChildren(0);
    }

    protected _onWorldRotationTransform(): void {
        if (!this._viewsBound) { super._onWorldRotationTransform(); return; }
        if (!this._getTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDQUATERNION) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDEULER)) {
            this._setTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX | Transform3D.TRANSFORM_WORLDQUATERNION | Transform3D.TRANSFORM_WORLDEULER, true);
            this._notifyTransformChanged();
        }
        this._notifySubscribedChildren(1);
    }

    protected _onWorldScaleTransform(): void {
        if (!this._viewsBound) { super._onWorldScaleTransform(); return; }
        if (!this._getTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDSCALE)) {
            this._setTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX | Transform3D.TRANSFORM_WORLDSCALE, true);
            this._notifyTransformChanged();
        }
        this._notifySubscribedChildren(2);
    }

    protected _onWorldPositionRotationTransform(): void {
        if (!this._viewsBound) { super._onWorldPositionRotationTransform(); return; }
        if (!this._getTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDPOSITION) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDQUATERNION) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDEULER)) {
            this._setTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX | Transform3D.TRANSFORM_WORLDPOSITION | Transform3D.TRANSFORM_WORLDQUATERNION | Transform3D.TRANSFORM_WORLDEULER, true);
            this._notifyTransformChanged();
        }
        this._notifySubscribedChildren(1);
    }

    protected _onWorldPositionScaleTransform(): void {
        if (!this._viewsBound) { super._onWorldPositionScaleTransform(); return; }
        if (!this._getTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDPOSITION) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDSCALE)) {
            this._setTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX | Transform3D.TRANSFORM_WORLDPOSITION | Transform3D.TRANSFORM_WORLDSCALE, true);
            this._notifyTransformChanged();
        }
        this._notifySubscribedChildren(2);
    }

    _onWorldTransform(): void {
        if (!this._viewsBound) { super._onWorldTransform(); return; }
        if (!this._getTransformFlag(Transform3D.TRANSFORM_WORLDMATRIX) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDPOSITION) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDQUATERNION) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDEULER) || !this._getTransformFlag(Transform3D.TRANSFORM_WORLDSCALE)) {
            this._setTransformFlag(ALL_WORLD_FLAGS, true);
            this._notifyTransformChanged();
        }
        this._notifySubscribedChildren(3);
    }

    /**
     * @internal 订阅剪枝派发:只深入"自身有监听 或 子树含监听 或 非本类/未绑定(保守全递归)"
     * 的子分支。mode 对齐基类的子级传播形态:0=Position,1=PositionRotation,2=PositionScale,3=All。
     * 子节点若为绑定实体,进入其覆写版继续剪枝;若为降级/非实体,进入基类全递归(保守正确)。
     */
    private _notifySubscribedChildren(mode: number): void {
        if (this._subtreeListenerTotal <= 0) return;
        const cs = this._children;
        for (let i = 0, n = cs.length; i < n; i++) {
            const c: any = cs[i];
            if (!(c instanceof LayaXTransform3D) || !c._viewsBound
                || c._hasTransformChangedListener || c._subtreeListenerTotal > 0) {
                switch (mode) {
                    case 0: c._onWorldPositionTransform(); break;
                    case 1: c._onWorldPositionRotationTransform(); break;
                    case 2: c._onWorldPositionScaleTransform(); break;
                    default: c._onWorldTransform(); break;
                }
            }
        }
    }

    /** @internal */
    _setParent(value: Transform3D): void {
        const previous = this._parent;
        if (previous !== value) {
            invalidateAnimationListeners(previous);
            invalidateAnimationListeners(value);
        }
        this._rootReadEpoch = -1;
        // 订阅计数迁移:重挂带走的是整棵子树的订阅总量(只迁移监听者本人是错的——
        // 中间节点重挂会带走含订阅者的子树)。须在 super 改链前按旧链减、按新链加。
        const delta = this._subtreeListenerTotal + (this._hasTransformChangedListener ? 1 : 0);
        if (delta > 0 && this._parent !== value) {
            let p: any = this._parent;
            while (p) {
                if (p._subtreeListenerTotal !== undefined) p._subtreeListenerTotal -= delta;
                p = p._parent;
            }
            let q: any = value;
            while (q) {
                if (q._subtreeListenerTotal !== undefined) q._subtreeListenerTotal += delta;
                q = q._parent;
            }
        }
        super._setParent(value);
        // _onWorldTransform can dispatch user callbacks while the base class changes the links.
        if (previous !== value) {
            invalidateAnimationListeners(previous);
            invalidateAnimationListeners(this);
        }
        this._nativeObj.setParent(value ? (value as any)._nativeObj : null);
        this._updateEditRows();
    }
}
