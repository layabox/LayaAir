#define SHADER_NAME TextureFS2D
#define LAYA_BUILTIN_2D_SHADER
//texture和fillrect使用的。
#if defined(MEDIUMP_2D)
precision mediump float;
#elif defined(GL_FRAGMENT_PRECISION_HIGH) // 原来的写法会被我们自己的解析流程处理，而我们的解析是不认内置宏的，导致被删掉，所以改成 if defined 了
precision highp float;
#else
precision mediump float;
#endif

#include "Sprite2DFrag.glsl";

void main()
{
    clip();
    #if defined(MEDIUMP_2D)
        #if defined(BLUR_FILTER) || defined(GLOW_FILTER)
            setglColor(vec4(1.0));
        #else
            vec4 color = vec4(1.0);
            if (v_useTex > 0.0) {
                color = getSpriteTextureColor();
            }
            setglColor(color);
        #endif
    #else
        vec4 color = getSpriteTextureColor();
        setglColor(color);
    #endif
}
