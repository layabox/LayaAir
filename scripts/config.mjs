/**
 * @en Define the bundles of the engine.
 * - name: the name of the bundle. It will be used as the output file name. e.g. the output file name of the `core` bundle is `laya.core.js`.
 * - input: the list of files that will be compiled into the bundle. The path is relative to the src/layaAir directory. Patterns are supported.
 * - copy: (Optional) the list of files that will be directly copied to the output directory. The path is relative to the src/layaAir directory.
 * - output: (Optional) If specified, the original output file will be merged with the specified files and re-output. The key is the output file name, and the value is the list of files that will be merged with the original output file. The path is relative to the src/layaAir directory.
 * @zh
 * 定义引擎的分包。
 * - name：包的名称。它将被用作输出文件名。例如 `core` 包的输出文件名称是 `laya.core.js`。
 * - input：将编译进包的文件列表。路径是相对于 src/layaAir 目录的。支持模式。
 * - copy：（可选）将直接复制到输出目录的文件列表。路径是相对于 src/layaAir 目录的。
 * - output：（可选）如果指定，原始输出文件将与指定的文件列表合并再输出。键是输出文件名，值是将与原始输出文件合并的文件列表。路径是相对于 src/layaAir 目录的。
 */
export const allBundles = [{
    name: 'core',
    input: [
        'Decorators.ts',
        'Config.ts',
        'laya/Const.ts',
        'laya/ModuleDef.ts',
        'ILaya.ts',
        'Laya.ts',
        'LayaEnv.ts',
        'laya/components/**/*.*',
        'laya/display/**/*.*',
        'laya/effect/**/*.*',
        'laya/events/**/*.*',
        'laya/filters/**/*.*',
        'laya/layagl/**/*.*',
        'laya/webgl/**/*.*',

        'laya/RenderDriver/DriverDesign/RenderDevice/**/*.*',

        'laya/RenderDriver/DriverDesign/2DRenderPass/**/*.*',

        'laya/RenderEngine/RenderEnum/**/*.*',
        'laya/RenderEngine/RenderInterface/**/*.*',
        'laya/RenderEngine/RenderShader/**/*.*',
        'laya/RenderEngine/*.*',

        'laya/RenderDriver/RenderModuleData/Design/**/*.*',

        'laya/loaders/**/*.*',
        'laya/maths/**/*.*',
        'laya/media/**/*.*',
        'laya/net/**/*.*',
        'laya/NodeRender2D/**/*.*',

        'laya/renders/**/*.*',
        'laya/resource/**/*.*',
        'laya/system/**/*.*',
        'laya/utils/**/*.*',
        'laya/tween/**/*.*',
        'laya/tools/**/*.*',
        'laya/html/**/*.*',
        'laya/large/**/*.*',
        'Config3D.ts',
        "laya/bt/**/*.*",
        'laya/physics/IPhysiscs2DFactory.ts',
        'laya/large/**/*.*',
        'laya/platform/**/*.*',
    ],
    copy: ['jsLibs/laya.workerloader.js']
},
{
    name: 'd3',
    input: [
        'laya/d3/animation/**/*.*',
        'laya/d3/component/**/*.*',
        'laya/d3/core/**/*.*',
        'laya/d3/depthMap/*.*',
        'laya/d3/graphics/**/*.*',
        'laya/d3/loaders/**/*.*',
        'laya/d3/math/**/*.*',
        'laya/d3/resource/**/*.*',
        'laya/d3/shader/**/*.*',
        'laya/d3/shadowMap/**/*.*',
        'laya/d3/text/**/*.*',
        'laya/d3/utils/**/*.*',
        'laya/d3/WebXR/**/*.*',
        'laya/d3/Input3D.ts',
        'laya/d3/MouseTouch.ts',
        'laya/d3/Touch.ts',
        'laya/d3/ModuleDef.ts',

        // 'laya/RenderDriver/DriverDesign/RenderDevice/**/*.*',
        'laya/RenderDriver/DriverDesign/3DRenderPass/**/*.*',
        'laya/RenderDriver/RenderModuleData/Shared/3D/**/*.*',
        // 'laya/RenderDriver/RenderModuleData/Design/**/*.*',

        'laya/d3/RenderObjs/NativeOBJ/*.*',
        'laya/d3/RenderObjs/RenderObj/*.*',
        'laya/d3/RenderObjs/IRenderEngine3DOBJFactory.ts',
        'laya/d3/RenderObjs/Laya3DRender.ts',
        'laya/d3/ModuleDef.ts',
        'ILaya3D.ts',
        'Laya3D.ts',
        // interface and enum
        'laya/Physics3D/interface/**/*.*',
        'laya/Physics3D/physicsEnum/**/*.*',
        'laya/d3/physics/HitResult.ts',
        'laya/d3/physics/PhysicsSettings.ts',
        'laya/d3/physics/Collision.ts',
        'laya/d3/physics/ContactPoint.ts',
    ],
},

{
    name: 'no-render',
    input: [
        'laya/RenderDriver/NoRenderDriver/**/*.*',
    ],
},

{
    name: 'opengl_2D',
    input: [
        'laya/RenderDriver/OpenGLESDriver/RenderDevice/**/*.*',
        'laya/RenderDriver/OpenGLESDriver/2DRenderPass/**/*.*',
        'laya/RenderDriver/RenderModuleData/RuntimeModuleData/*.*',
        'laya/RenderDriver/RenderModuleData/RuntimeModuleData/2D/*.*',
    ],
},
{
    name: 'opengl_3D',
    input: [
        'laya/RenderDriver/OpenGLESDriver/3DRenderPass/**/*.*',
        'laya/RenderDriver/RenderModuleData/RuntimeModuleData/3D/*.*',
        'laya/RenderDriver/RenderModuleData/RuntimeModuleData/3D/3DRenderProcess/*.*',
    ],
},
{
    name: 'modernAPIs_2D',
    input: [
        'laya/RenderDriver/LayaXDriver/RenderDevice/**/*.*',
        'laya/RenderDriver/LayaXDriver/ShaderCompile/**/*.*',
        'laya/RenderDriver/LayaXDriver/2DRenderPass/**/*.*',
        // 共用 shader 数据类（被 RenderDevice 反向依赖，必须随 2D base 一起加载）
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXDefineDatas.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXRenderState.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXShaderPass.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXSubShader.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXUnitRenderModuleDataFactory.ts',
        //引擎核心
        'laya/RenderDriver/RenderModuleData/RuntimeModuleData/*.*',
        'laya/RenderDriver/RenderModuleData/RuntimeModuleData/2D/*.*',
    ],
},
{
    name: 'modernAPIs_3D',
    input: [
        'laya/RenderDriver/LayaXDriver/3DRenderPass/**/*.*',
        // 3D 节点数据（不含上面已放入 LayaX_2D 的共用 shader 类）
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaX3DRenderModuleFactory.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXBaseRenderNode.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXBounds.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXCameraNodeData.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXDirectLight.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXLightmapData.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXMeshRenderNode.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXPointLight.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXReflectionProbe.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXSceneNodeData.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXSimpleSkinRenderNode.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXSkinRenderNode.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXSpotLight.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXTransform3D.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXVolumetricGI.ts',
        'laya/RenderDriver/LayaXDriver/RenderModuleData/LayaXChunkPages.ts',
		//引擎核心
        'laya/RenderDriver/RenderModuleData/RuntimeModuleData/3D/*.*',
        'laya/RenderDriver/RenderModuleData/RuntimeModuleData/3D/3DRenderProcess/*.*',
    ],
},
{
    name: 'webgl_2D',
    input: [
        'laya/RenderDriver/WebGLDriver/RenderDevice/**/*.*',
        'laya/RenderDriver/WebGLDriver/2DRenderPass/**/*.*',
        'laya/RenderDriver/RenderModuleData/WebModuleData/*.*',
        'laya/RenderDriver/RenderModuleData/WebModuleData/2D/*.*',
    ],
},
{
    name: 'webgl_3D',
    input: [
        'laya/RenderDriver/DriverCommon/**/*.*',
        'laya/RenderDriver/WebGLDriver/3DRenderPass/**/*.*',
        'laya/RenderDriver/RenderModuleData/WebModuleData/3D/**/*.*',
    ],
},
{
    name: 'webgpu_2D',
    input: [
        'laya/RenderDriver/WebGPUDriver/RenderDevice/**/*.*',
        'laya/RenderDriver/WebGPUDriver/ShaderCompile/**/*.*',
        'laya/RenderDriver/WebGPUDriver/2DRenderPass/**/*.*',
        'laya/RenderDriver/RenderModuleData/WebModuleData/*.*',
        'laya/RenderDriver/RenderModuleData/WebModuleData/2D/*.*',
    ],
    copy: ['jsLibs/nagabind_bg.wasm', 'jsLibs/nagabind.js', 'jsLibs/shader_compiler_web.wasm', 'jsLibs/shader_compiler_web.js', 'jsLibs/laya.shaderCompiler.worker.js']
},
{
    name: 'webgpu_3D',
    input: [
        'laya/RenderDriver/DriverCommon/**/*.*',
        'laya/RenderDriver/WebGPUDriver/ShaderCompile/**/*.*',
        'laya/RenderDriver/WebGPUDriver/3DRenderPass/**/*.*',
        'laya/RenderDriver/RenderModuleData/WebModuleData/3D/**/*.*',
    ],
},
{
    name: 'physics3D',
    input: [
        'laya/d3/physics/constraints/**/*.*',
        'laya/d3/physics/shape/**/*.*',
        'laya/d3/physics/ModuleDef.ts',
        'laya/d3/physics/CharacterController.ts',
        'laya/d3/physics/Constraint3D.ts',
        'laya/d3/physics/PhysicsCollider.ts',
        'laya/d3/physics/PhysicsColliderComponent.ts',
        'laya/d3/physics/PhysicsUpdateList.ts',
        'laya/d3/physics/PhysicsVehicleComponent.ts',
        'laya/d3/physics/VehicleConfigResolver.ts',
        'laya/d3/physics/Rigidbody3D.ts',
        'laya/d3/physics/WheelCollider.ts',
    ],
},
{
    name: 'bullet',
    input: [
        'laya/Physics3D/Bullet/**/*.*',
    ],
    copy: ['jsLibs/bullet.wasm'],
    output: {
        'laya.bullet.js': ['jsLibs/bullet.js'],
        'laya.bullet.wasm.js': ['jsLibs/bullet.wasm.js'],
    }
},
{
    name: 'physX',
    input: [
        'laya/Physics3D/PhysX/**/*.*',
    ],
    copy: ['jsLibs/physx.release.wasm'],
    output: {
        'laya.physX.js': ['jsLibs/physx.release.js'],
        'laya.physX.wasm.js': ['jsLibs/physx.wasm.js'],
    }
},
{
    name: 'physics2D',
    input: [
        'laya/physics/Collider2D/*.*',
        'laya/physics/factory/IPhysics2DFactory.ts',
        'laya/physics/Shape/*.*',
        'laya/physics/joint/*.*',
        'laya/physics/Render/**/*.*',

        'laya/physics/ModuleDef.ts',
        'laya/physics/Physics2D.ts',
        'laya/physics/Physics2DOption.ts',
        'laya/physics/RigidBody.ts',
        'laya/physics/StaticCollider.ts',
        'laya/physics/Physics2DWorldManager.ts',
        'laya/physics/RigidBody2DInfo.ts',
        'laya/physics/Physics2DDebugDraw.ts',
    ],
},
{
    name: 'box2D',
    input: [
        'laya/physics/factory/physics2DwasmFactory.ts',
    ],
    output: {
        'laya.box2D.js': ['jsLibs/laya.Box2D.js'],
    }
},
{
    name: 'box2D.wasm',
    input: [
        'laya/physics/factory/physics2DwasmFactory.ts',
    ],
    copy: ['jsLibs/laya.Box2D.wasm.wasm'],
    output: {
        'laya.box2D.wasm.js': ['jsLibs/laya.Box2D.wasm.js'],
    }
},
{
    name: 'gltf',
    input: [
        'laya/gltf/**/*.*',
    ],
},
{
    name: 'device',
    input: [
        'laya/device/**/*.*'
    ],
},
{
    name: 'ui',
    input: [
        'laya/ui/**/*.*',
        'UIConfig.ts',
    ],
},
//// SPINE
{
    name: 'spine',
    input: [
        'laya/spine/interface/*.*',
        'laya/spine/shader/SpineShaderInit.ts',
        'laya/spine/web/**/*.*',
        'laya/spine/handle/*.*',
        'laya/spine/ExternalSkin.ts',
        'laya/spine/ExternalSkinItem.ts',
        'laya/spine/ModuleDef.ts',
        'laya/spine/ModuleDefWeb.ts',
        'laya/spine/Spine2DRenderNode.ts',
        'laya/spine/SpineBakeScript.ts',
        'laya/spine/SpineConst.ts',
        'laya/spine/SpineSkeleton.ts',
        'laya/spine/SpineTemplet.ts',
        'laya/spine/SpineTempletLoader.ts',
    ],
    copy: ['jsLibs/spine-core-*.js']
},
{
    name: 'spine3D',
    input: [
        'laya/spine/shader/Spine3DShaderInit.ts',
        'laya/spine/ModuleDef3D.ts',
        'laya/spine/Spine3DRenderer.ts',
    ]
},
{
    name: 'native-spine42',
    input: [
        'laya/spine/interface/*.*',
        'laya/spine/shader/**/*.*',
        'laya/spine/web/**/*.*',
        'laya/spine/native/**/*.*',
        'laya/spine/handle/*.*',
        'laya/spine/ExternalSkin.ts',
        'laya/spine/ExternalSkinItem.ts',
        'laya/spine/ModuleDef.ts',
        'laya/spine/ModuleDefNative.ts',
        'laya/spine/Spine2DRenderNode.ts',
        'laya/spine/SpineBakeScript.ts',
        'laya/spine/SpineConst.ts',
        'laya/spine/SpineSkeleton.ts',
        'laya/spine/SpineTemplet.ts',
        'laya/spine/SpineTempletLoader.ts',
    ]
},
/////
{
    name: 'ani',
    input: [
        'laya/ani/**/*.*'
    ],
},
{
    name: 'navMeshCommon',
    input: [
        'laya/navigation/common/**/*.ts'
    ],
    copy: ['jsLibs/recast-navigation-wasm.wasm'],
    output: {
        'laya.navMeshCommon.js': ['jsLibs/recast-navigation.js'],
        'laya.navMeshCommon_wasm.js': ['jsLibs/recast-navigation-wasm.js'],
    }
},
{
    name: 'navMesh2d',
    input: [
        'laya/navigation/2D/**/*.ts'
    ]
},
{
    name: 'navMesh3d',
    input: [
        'laya/navigation/3D/**/*.ts'
    ]
},
{
    name: 'legacyParser',
    input: [
        'laya/legacy/*.ts'
    ],
},
{
    name: 'tiledmap_discarded',
    input: [
        'laya/legacy/tiledmap/**/*.ts'
    ],
},
{
    name: "trailCommon",
    input: [
        'laya/trail/trailCommon/**/*.*',
    ],
},
{
    name: "trail2D",
    input: [
        'laya/trail/trail2D/**/*.*',
    ],
},
{
    name: "trail3D",
    input: [
        'laya/trail/trail3D/**/*.*',
    ],
},
{
    name: "particleCommon",
    input: [
        'laya/particle/common/**/*.*',
    ]
},
{
    name: "particle",
    input: [
        'laya/particle/d2/**/*.*',
    ]
},
{
    name: "particle3D",
    input: [
        'laya/particle/d3/**/*.*'
    ]
},
{
    name: 'ui2',
    input: [
        'laya/ui2/**/*.ts'
    ],
},
{
    name: 'tilemap',
    input: [
        'laya/tilemap/**/*.*'
    ],
},
{
    name: 'light2D',
    input: [
        'laya/Light2D/**/*.*'
    ],
},
{
    name: 'line2D',
    input: [
        'laya/Line2D/**/*.*'
    ],
},
{
    name: 'postProcess',
    input: [
        'laya/d3/postProcessEffect/**/*.*'
    ]
},
//Adaptation libraries
{
    name: 'adapter-native',
    input: [
        'platforms/native/**/*.*',
        'platforms/minigame/WasmUtils.ts',
    ],
},
{
    name: 'adapter-alipay',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/alipay/**/*.*'
    ],
},
{
    name: 'adapter-huawei',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/huawei/**/*.*'
    ],
},
{
    name: 'adapter-bilibili',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/bilibili/**/*.*'
    ],
},
{
    name: 'adapter-bytedance',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/bytedance/**/*.*'
    ],
},
{
    name: 'adapter-oppo',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/oppo/**/*.*'
    ],
},
{
    name: 'adapter-taobao',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/taobao/**/*.*'
    ],
},
{
    name: 'adapter-vivo',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/vivo/**/*.*'
    ],
},
{
    name: 'adapter-weixin',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/weixin/*.ts'
    ]
},
{
    name: 'adapter-weixin.worker',
    input: ['platforms/weixin/workers/WxWorker.ts']
},
{
    name: 'adapter-xiaomi',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/xiaomi/**/*.*'
    ],
},
{
    name: 'adapter-bilibili',
    input: [
        'platforms/minigame/**/*.*',
        'platforms/bilibili/**/*.*'
    ],
},
{
    name: 'ik',
    input: [
        'laya/ik/**/*.ts'
    ]
},
{
    name: 'bridge',
    input: [
        'laya/bridge/**/*.ts'
    ]
},
{
    name: 'vfx',
    input: [
        'laya/vfx/**/*.*'
    ]
},

];
