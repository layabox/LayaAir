
#if defined(PRIMITIVEMESH)
    struct vertexInfo {
        vec4 color;
        #if !defined(NO_CLIP) || !defined(LAYA_BUILTIN_2D_SHADER)
            vec2 cliped;
        #endif
    };
#elif defined(TEXTUREVS)
   struct vertexInfo {
        vec4 color;
        #if !defined(NO_CLIP) || !defined(LAYA_BUILTIN_2D_SHADER)
            vec2 cliped;
        #endif
        #if defined(MEDIUMP_2D) && defined(LAYA_BUILTIN_2D_SHADER)
            vec2 texcoordAlpha;
        #else
            vec4 texcoordAlpha;
        #endif
        float useTex;
    };
#endif