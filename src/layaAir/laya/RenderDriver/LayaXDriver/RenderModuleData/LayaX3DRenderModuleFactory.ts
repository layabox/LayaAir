import { Laya } from "../../../../Laya";
import { LayaEnv } from "../../../../LayaEnv";
import { Laya3DRender } from "../../../d3/RenderObjs/Laya3DRender";
import { Sprite3D } from "../../../d3/core/Sprite3D";
import { Vector3 } from "../../../maths/Vector3";
import { IPointLightData, ISimpleSkinRenderNode, ISkinRenderNode } from "../../RenderModuleData/Design/3D/I3DRenderModuleData";
import { I3DRenderModuleFactory } from "../../RenderModuleData/Design/3D/I3DRenderModuleFactory";
import { DecalManagerImpl } from "../../RenderModuleData/Shared/3D/DecalManagerImpl";
import { LayaXBounds } from "./LayaXBounds";
import type { Bounds } from "../../../d3/math/Bounds";
import { LayaXTransform3D } from "./LayaXTransform3D";
import { AnimatorManager } from "../../../d3/component/Animator/manager/AnimatorManager";
import { RTAnimatorFactory } from "../../../d3/component/Animator/factory/runtime/RTAnimatorFactory";
import type { AnimatorState } from "../../../d3/component/Animator/AnimatorState";
import type { Transform3D } from "../../../d3/core/Transform3D";
import type { FastSinglelist } from "../../../utils/SingletonList";
import { LayaXCameraNodeData } from "./LayaXCameraNodeData";
import { LayaXSceneNodeData } from "./LayaXSceneNodeData";
import { LayaXBaseRenderNode } from "./LayaXBaseRenderNode";
import { LayaXMeshRenderNode } from "./LayaXMeshRenderNode";
import { LayaXSkinRenderNode } from "./LayaXSkinRenderNode";
import { LayaXSimpleSkinRenderNode } from "./LayaXSimpleSkinRenderNode";
import { LayaXDirectLight } from "./LayaXDirectLight";
import { LayaXPointLight } from "./LayaXPointLight";
import { LayaXSpotLight } from "./LayaXSpotLight";
import { LayaXLightmapData } from "./LayaXLightmapData";
import { LayaXReflectionProbe } from "./LayaXReflectionProbe";
import { LayaXVolumetricGI } from "./LayaXVolumetricGI";

/**
 * LayaX 3D RenderModule factory.
 *
 * Creates LayaX-specific bridge objects that wrap `conchLayaX*` native classes.
 * All rendering is driven by the C++ RenderFeature; these objects serve as
 * the TS-side data bridge.
 */
export class LayaX3DRenderModuleFactory implements I3DRenderModuleFactory {

    createTransform(owner: Sprite3D): LayaXTransform3D {
        return new LayaXTransform3D(owner);
    }

    createBounds(min: Vector3, max: Vector3): LayaXBounds {
        return new LayaXBounds(min, max);
    }
    setBoundsMinMaxBatch(targets: readonly Bounds[], values: Float64Array, count: number): boolean {
        return LayaXBounds.setMinMaxBatch(targets, values, count);
    }

    createVolumetricGI(): LayaXVolumetricGI {
        return new LayaXVolumetricGI();
    }

    createReflectionProbe(): LayaXReflectionProbe {
        return new LayaXReflectionProbe();
    }

    createLightmapData(): LayaXLightmapData {
        return new LayaXLightmapData();
    }

    createDirectLight(): LayaXDirectLight {
        return new LayaXDirectLight();
    }

    createSpotLight(): LayaXSpotLight {
        return new LayaXSpotLight();
    }

    createPointLight(): IPointLightData {
        return new LayaXPointLight();
    }

    createCameraModuleData(): LayaXCameraNodeData {
        return new LayaXCameraNodeData();
    }

    createSceneModuleData(): LayaXSceneNodeData {
        return new LayaXSceneNodeData();
    }

    createDecalManager(): DecalManagerImpl {
        return new DecalManagerImpl();
    }

    createBaseRenderNode(): LayaXBaseRenderNode {
        return new LayaXBaseRenderNode();
    }

    createMeshRenderNode(): LayaXMeshRenderNode {
        return new LayaXMeshRenderNode();
    }

    createSkinRenderNode(): ISkinRenderNode {
        return new LayaXSkinRenderNode();
    }

    createSimpleSkinRenderNode(): ISimpleSkinRenderNode {
        return new LayaXSimpleSkinRenderNode();
    }
}

interface AnimationListeners {
    owners: FastSinglelist<Transform3D>;
    watch: { revision: number };
    revision: number;
    listeners: LayaXTransform3D[];
}

function containsTransform(root: Transform3D, node: Transform3D): boolean {
    for (; node; node = node._parent) if (node === root) return true;
    return false;
}

function collectAnimationListeners(owners: FastSinglelist<Transform3D>): AnimationListeners | null {
    let root = owners.elements[0];
    for (let i = 1; root && i < owners.length; i++)
        while (root && !containsTransform(root, owners.elements[i])) root = root._parent;
    if (!(root instanceof LayaXTransform3D)) return null;

    const watch = LayaXTransform3D._watchAnimationListeners(root);
    const seen = new Set<Transform3D>();
    const listeners: LayaXTransform3D[] = [];
    function visit(node: Transform3D): boolean {
        if (seen.has(node)) return true;
        seen.add(node);
        if (!(node instanceof LayaXTransform3D)) return false;
        if (node._hasTransformChangedListener) listeners.push(node);
        const children = node._children;
        if (children) for (const child of children) if (!visit(child)) return false;
        return true;
    }
    for (let i = 0; i < owners.length; i++) if (!visit(owners.elements[i])) return null;
    return { owners, watch, revision: watch.revision, listeners };
}

// Install the collector on the per-scene native factory so the existing dispatcher still
// controls frame stamps, event flags, callback ordering and reentrant delivery.
function installAnimationListeners(factory: RTAnimatorFactory): void {
    const dispatcher = factory["_web"]["_transformEventDispatcher"];
    const standard = dispatcher["_collectStateSubtrees"];
    const rebuild = dispatcher.rebuildState;
    const records = new WeakMap<AnimatorState, AnimationListeners>();
    dispatcher.rebuildState = function(state) {
        records.delete(state); // rebuildState reuses the owners list and mutates it in place.
        rebuild.call(this, state);
    };
    dispatcher["_collectStateSubtrees"] = function(state, buffer) {
        let owners = this["_stateTransformOwnersCache"].get(state);
        if (!owners) {
            this.registerState(state);
            owners = this["_stateTransformOwnersCache"].get(state)!;
        }
        if (!owners.length) return;
        let entry = records.get(state);
        if (!entry || entry.owners !== owners || entry.revision !== entry.watch.revision) {
            entry = collectAnimationListeners(owners);
            if (!entry) return standard.call(this, state, buffer);
            records.set(state, entry);
        }
        for (const transform of entry.listeners) {
            if (!transform._hasTransformChangedListener || transform._lastAnimatorNotifyFrame === buffer.frame) continue;
            transform._lastAnimatorNotifyFrame = buffer.frame;
            transform._animatorNotifyIndex = buffer.transforms.length;
            buffer.transforms.add(transform);
            buffer.flags.add(transform._getAnimatorTransformChangeFlag());
        }
    };
}

Laya.addBeforeInitCallback(() => {
    if (LayaEnv.isModernAPIs) {
        const create = AnimatorManager.factoryCreator;
        AnimatorManager.factoryCreator = () => {
            const factory = create();
            if (factory instanceof RTAnimatorFactory && Laya3DRender.Render3DModuleDataFactory?.constructor === LayaX3DRenderModuleFactory)
                installAnimationListeners(factory);
            return factory;
        };
    }
    if (LayaEnv.isModernAPIs && !Laya3DRender.Render3DModuleDataFactory)
        Laya3DRender.Render3DModuleDataFactory = new LayaX3DRenderModuleFactory();
});
