#define SHADER_NAME PrimitiveFS2D
#define LAYA_BUILTIN_2D_SHADER
precision mediump float;

#include "Sprite2DFrag.glsl";

void main(){
	clip();
	gl_FragColor = getGlColor(v_color);
	gl_FragColor.rgb*=gl_FragColor.a;
}