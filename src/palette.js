import { srgb } from './math.js';
export const HEX = { field: '#FF4119', bone: '#FFF2E0', ink: '#140A1E' };
export const FIELD = srgb(HEX.field), BONE = srgb(HEX.bone), INK = srgb(HEX.ink);
export const GLSL_COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float PI=3.14159265,TAU=6.2831853;
const vec3 FIELD=vec3(${FIELD.map((v) => v.toFixed(5))}),BONE=vec3(${BONE.map((v) => v.toFixed(5))});
uniform vec2 uRes,uJit;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
`;
