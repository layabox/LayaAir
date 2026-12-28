#if !defined(SpineFragment_lib)
        #define SpineFragment_lib

#if defined(MEDIUMP_2D) && defined(LAYA_BUILTIN_2D_SHADER)
    #if defined(GL_FRAGMENT_PRECISION_HIGH)
        varying highp vec2 vUv;
    #else
        varying vec2 vUv;
    #endif
    varying mediump vec4 vColor;
#else
    varying vec2 vUv;
    varying vec4 vColor;
#endif
#if !defined(NO_CLIP) || !defined(LAYA_BUILTIN_2D_SHADER)
    #if defined(MEDIUMP_2D) && defined(LAYA_BUILTIN_2D_SHADER) && defined(GL_FRAGMENT_PRECISION_HIGH)
        varying highp vec2 v_cliped;
    #else
        varying vec2 v_cliped;
    #endif
#endif


vec3 gammaToLinear(in vec3 value)
{
    return pow((value + 0.055) / 1.055, vec3(2.4));
}

vec4 gammaToLinear(in vec4 value)
{
    return vec4(gammaToLinear(value.rgb), value.a);
}

vec3 linearToGamma(in vec3 value)
{
    return vec3(mix(pow(value.rgb, vec3(0.41666)) * 1.055 - vec3(0.055), value.rgb * 12.92, vec3(lessThanEqual(value.rgb, vec3(0.0031308)))));

    // return pow(value, vec3(1.0 / 2.2));
    // return pow(value, vec3(0.455));
}

vec4 linearToGamma(in vec4 value)
{
    return vec4(linearToGamma(value.rgb), value.a);
}

vec4 getColor(){
    vec4 color = texture2D(u_spineTexture, vUv.xy);//vec4(1.0,0.0,0.0,1.0);
    #ifndef GAMMATEXTURE
        //是linear数据
        #ifdef GAMMASPACE
            color.xyz = linearToGamma(color.xyz);    
        #endif
    #else
        //gamma数据
        #ifndef GAMMASPACE
            color.xyz = gammaToLinear(color.xyz);
        #endif
    #endif
    return color*vColor;
}

#ifdef NO_CLIP
void clip(){}
#else
void clip(){
    if(v_cliped.x<0.) discard;
    if(v_cliped.x>1.) discard;
    if(v_cliped.y<0.) discard;
    if(v_cliped.y>1.) discard;
}
#endif

#endif //SpineFragment_lib