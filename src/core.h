// Host side: maths, easing, scene arena, threading, denoise, grading, output.
#pragma once
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cstdint>
#include <vector>
#include <string>
#include <map>
#include <thread>
#include <atomic>
#include <functional>
#include <algorithm>
#include <fstream>
#include <chrono>
#include <dlfcn.h>
#include "../build/film_ispc.h"
using namespace ispc; using std::max; using std::min; using std::vector; using std::string;
typedef const double cd;
const double PI = 3.14159265358979;
struct V3 { double x=0,y=0,z=0; V3(){} V3(double a,double b,double c):x(a),y(b),z(c){} };
inline V3 operator+(V3 a,V3 b){return{a.x+b.x,a.y+b.y,a.z+b.z};} inline V3 operator-(V3 a,V3 b){return{a.x-b.x,a.y-b.y,a.z-b.z};}
inline V3 operator*(V3 a,double k){return{a.x*k,a.y*k,a.z*k};} inline double dot(V3 a,V3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline V3 cross(V3 a,V3 b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};} inline V3 nrm(V3 a){return a*(1/sqrt(dot(a,a)));}
inline double sat(double x){return x<0?0:x>1?1:x;} inline double mix(double a,double b,double t){return a+(b-a)*t;} inline V3 mix(V3 a,V3 b,double t){return a+(b-a)*t;}
inline double lin(double a,double b,double x){return sat((x-a)/(b-a));} inline double smooth(double a,double b,double x){double t=lin(a,b,x);return t*t*(3-2*t);}
// easing
inline double inP(double t,double p){return pow(sat(t),p);} inline double outP(double t,double p){return 1-pow(1-sat(t),p);}
inline double ioP(double t,double p){t=sat(t);return t<.5?.5*pow(2*t,p):1-.5*pow(2-2*t,p);}
inline double outBack(double t,double s=1.7){t=sat(t)-1;return 1+t*t*((s+1)*t+s);}
inline double spring(double t,double f,double z){if(t<=0)return 0;double w=2*PI*f,wd=w*sqrt(1-z*z);return 1-exp(-z*w*t)*(cos(wd*t)+z/sqrt(1-z*z)*sin(wd*t));}
inline double bez(double x,double x1,double y1,double x2,double y2){ // css cubic-bezier
  x=sat(x);double t=x;for(int i=0;i<24;i++){double u=1-t,f=3*u*u*t*x1+3*u*t*t*x2+t*t*t-x,d=3*u*u*x1+6*u*t*(x2-x1)+3*t*t*(1-x2);t=sat(t-f/max(d,1e-3));}
  double u=1-t;return 3*u*u*t*y1+3*u*t*t*y2+t*t*t;}
typedef vector<std::pair<double,double>> K;
inline double kf(const K&k,double t){ // monotone cubic through keys: smooth, no overshoot
  size_t n=k.size(); if(t<=k[0].first)return k[0].second; if(t>=k[n-1].first)return k[n-1].second;
  size_t i=0;while(t>k[i+1].first)i++;
  auto sl=[&](size_t j){return(k[j+1].second-k[j].second)/(k[j+1].first-k[j].first);};
  auto tg=[&](size_t j)->double{if(j==0||j==n-1)return 0;double a=sl(j-1),b=sl(j);if(a*b<=0)return 0;double h0=k[j].first-k[j-1].first,h1=k[j+1].first-k[j].first;return 3*(h0+h1)/((2*h1+h0)/a+(h1+2*h0)/b);};
  double h=k[i+1].first-k[i].first,u=(t-k[i].first)/h,a=tg(i)*h,b=tg(i+1)*h,p=k[i].second,q=k[i+1].second,u2=u*u,u3=u2*u;
  return (2*u3-3*u2+1)*p+(u3-2*u2+u)*a+(-2*u3+3*u2)*q+(u3-u2)*b;}
inline double hash1(double n){double s=sin(n*127.1+11.7)*43758.5453;return s-floor(s);} inline double hash2(int a,int b){return hash1(a*1.37+b*57.31);}
inline double vnoise(double x,int s){double i=floor(x),f=x-i;f=f*f*(3-2*f);return mix(hash1(i+s*91.7),hash1(i+1+s*91.7),f)*2-1;}
// colour
inline double s2l(double c){return c<=.04045?c/12.92:pow((c+.055)/1.055,2.4);} inline double l2s(double c){return c<=.0031308?c*12.92:1.055*pow(c,1/2.4)-.055;}
inline V3 hex(int h){return{s2l((h>>16&255)/255.),s2l((h>>8&255)/255.),s2l((h&255)/255.)};}
const double KN=.7; inline double itm(double y){return y<=KN?y:KN-(1-KN)*log(1-(min(y,.995)-KN)/(1-KN));} inline V3 itm(V3 c){return{itm(c.x),itm(c.y),itm(c.z)};}
const V3 BLUSH=hex(0xFFBFD2), INK=hex(0x150A22), COBALT=hex(0x2B3BFF), VERM=hex(0xFF431C), MARI=hex(0xFFB100), ICE=hex(0xEFF3FF), DEEP=hex(0x3A0F5C), MAG=hex(0xFF4F9A), VIO=hex(0x7A3BFF);
inline void put(float*d,V3 v){d[0]=v.x;d[1]=v.y;d[2]=v.z;}
struct M3{V3 c[3];}; // columns
inline M3 I3(){return{{V3(1,0,0),V3(0,1,0),V3(0,0,1)}};}
inline V3 operator*(const M3&m,V3 v){return m.c[0]*v.x+m.c[1]*v.y+m.c[2]*v.z;} inline M3 operator*(const M3&a,const M3&b){return{{a*b.c[0],a*b.c[1],a*b.c[2]}};}
inline M3 rotX(double a){double c=cos(a),s=sin(a);return{{V3(1,0,0),V3(0,c,s),V3(0,-s,c)}};} inline M3 rotY(double a){double c=cos(a),s=sin(a);return{{V3(c,0,-s),V3(0,1,0),V3(s,0,c)}};}
inline M3 rotZ(double a){double c=cos(a),s=sin(a);return{{V3(c,s,0),V3(-s,c,0),V3(0,0,1)}};} inline M3 scl(double x,double y,double z){return{{V3(x,0,0),V3(0,y,0),V3(0,0,z)}};}
inline void invert(const M3&m,V3 p,float*o){V3 a=m.c[0],b=m.c[1],c=m.c[2],r0=cross(b,c),r1=cross(c,a),r2=cross(a,b);double d=1/dot(a,r0);r0=r0*d;r1=r1*d;r2=r2*d;
  V3 r[3]={r0,r1,r2};for(int i=0;i<3;i++){o[i*4]=r[i].x;o[i*4+1]=r[i].y;o[i*4+2]=r[i].z;o[i*4+3]=-dot(r[i],p);}}
struct Tex{vector<float>d;int w=0,h=0;}; extern std::map<string,Tex> T;
struct Slice{ SceneU S; vector<Prim> pr; vector<Glyph> gl; vector<float> cv,hgt,hw,pcol; vector<int> cf;
  Slice(){memset(&S,0,sizeof S);S.maxe=8;S.maxd=2;S.lit=1;}
  Prim& solid(V3 p,const M3&m,V3 col,double rr,double rough=.3,double spec=.04){Prim q;memset(&q,0,sizeof q);invert(m,p,q.inv);put(q.c,p);
    double a=dot(m.c[0],m.c[0]),b=dot(m.c[1],m.c[1]),c=dot(m.c[2],m.c[2]);q.br=(rr>.995?sqrt(max(a,max(b,c))):sqrt(a+b+c))*1.001;put(q.col,col);q.rr=rr;q.rough=rough;q.spec=spec;pr.push_back(q);return pr.back();}
  Prim& decal(const string&t,V3 p,const M3&r,double hh,V3 col,double slide=0){Tex&x=T[t];M3 m=r*scl(hh*x.w/x.h,hh,1); if(slide<0){p=p-m.c[1]*slide;slide=0;} /* overshoot moves the card, not the crop */ Prim q;memset(&q,0,sizeof q);invert(m,p,q.inv);put(q.c,p);
    q.br=sqrt(dot(m.c[0],m.c[0])+dot(m.c[1],m.c[1]))*1.001;put(q.col,col);q.kind=1;q.tw=x.w;q.th=x.h;q.tex=x.d.data();q.slide=slide;q.clipx=2;q.noshadow=1;q.rough=.5;q.spec=.03;pr.push_back(q);return pr.back();}
  Glyph& glyph(const string&t,V3 p,const M3&m,V3 col,double depth,double bevel){Glyph g;memset(&g,0,sizeof g);invert(m,p,g.inv);put(g.col,col);g.depth=depth;g.bevel=bevel;g.res=T[t].w;g.sd=T[t].d.data();g.rough=.35;g.spec=.045;gl.push_back(g);return gl.back();}
  void cam(V3 pos,V3 tgt,double tanhalf,double roll=0,double lens=0,double focus=0){V3 f=nrm(tgt-pos),up=fabs(f.y)>.9999?V3(0,0,-1):V3(0,1,0),r=nrm(cross(f,up)),u=cross(r,f);V3 r2=r*cos(roll)+u*sin(roll),u2=u*cos(roll)-r*sin(roll);
    put(S.cp,pos);put(S.cf,f);put(S.cr,r2);put(S.cu,u2);S.tf=tanhalf;S.lens=lens;V3 d=tgt-pos;S.focus=focus>0?focus:sqrt(dot(d,d));}
  void orbit(V3 tgt,double az,double el,double D,double tanhalf,double roll=0,double lens=0,double focus=0){az*=PI/180;el*=PI/180;V3 d(sin(az)*cos(el),sin(el),cos(az)*cos(el));
    V3 pos=tgt+d*D,f=d*-1,r=V3(cos(az),0,-sin(az)),u=cross(r,f);V3 r2=r*cos(roll)+u*sin(roll),u2=u*cos(roll)-r*sin(roll);put(S.cp,pos);put(S.cf,f);put(S.cr,r2);put(S.cu,u2);S.tf=tanhalf;S.lens=lens;S.focus=focus>0?focus:D;}
  void done(){S.np=pr.size();S.prim=pr.data();S.ng=gl.size();S.gly=gl.data();S.cv=cv.data();S.cvN=cv.size();S.hgt=hgt.data();S.hw=hw.data();S.pcol=pcol.data();S.cellF=cf.data();}
};
struct Pool{int n=max(1u,std::thread::hardware_concurrency());void run(int N,const std::function<void(int)>&f){std::atomic<int>i{0};vector<std::thread>t;for(int k=0;k<n;k++)t.emplace_back([&]{int j;while((j=i++)<N)f(j);});for(auto&x:t)x.join();}};
extern Pool pool;
struct Img{int w,h;vector<float>c,a,n;Img(int W,int H):w(W),h(H),c(W*H*3),a(W*H*3),n(W*H*3){}};
void denoise(Img&); void shafts(Img&,double cx,double cy,double amt);
void finish(Img&,vector<uint8_t>&,double bloom,uint32_t seed);
extern vector<uint32_t> TAB; void maketab();
