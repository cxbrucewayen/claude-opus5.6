// Path tracer + 2D shader for the film. 16-wide SPMD; one SceneU per shutter slice gives true motion blur.
typedef float<3> V;

struct Prim {            // sphere / rounded box under any affine map, or a textured decal quad
  float inv[12];         // world -> local (rows)
  float c[3], br;        // bounding sphere
  float col[3], rough, spec, metal, emi, rr;
  int kind;              // 0 solid, 1 decal
  int tw, th; float * uniform tex; float slide, clipx, noshadow;
};
struct Glyph { float inv[12]; float col[3]; float rough, spec, metal, emi, depth, bevel; int kind; int res; float * uniform sd; float * uniform u; float usc; };
struct SceneU {
  int mode;              // 0 curve set, 1 pin field, 2 glass room
  float cp[3], cr[3], cu[3], cf[3], tf, lens, focus;
  float lit, bg[3], fog, fogs;
  float sun[3], sunE[3], sunA;
  float top[3], hor[3], bot[3];
  float b1[3], b1c[3], b1s, b1w, b2[3], b2c[3], b2s, b2w;
  // curve set
  float * uniform cv; int cvN; float cvX, cvLen, cvW, cvT, cvY0, cvY1, y0, zw, road[3], wall[3], rulP, rulA, ink[3], floorR;
  float * uniform bar; int barN; float barH, barA;
  // pins
  float * uniform hgt; float * uniform hw; float * uniform pcol; int gn; float cx, cz, hmax, bev, prough, pspec;
  int * uniform cellF; uint8 * uniform thumb; int tw, th; uint8 * uniform full; int fw, fh, cell0; float side[3];
  // glass
  float gc[3], gr[9]; float balls[32]; int nb; float gk, w0, w1, w2, w3, gs, ior, disp, gtint[3];
  int np; Prim * uniform prim; int ng; Glyph * uniform gly; int maxe, maxd;
};
struct Hit { float t; V n; V alb; float rough, spec, metal, emi, glass; };
struct Rng { uint h; };

static inline float dot(V a, V b) { return a.x*b.x + a.y*b.y + a.z*b.z; }
static inline V mk(float x, float y, float z) { V v; v.x=x; v.y=y; v.z=z; return v; }
static inline V select(bool c, V a, V b) { V r; r.x=select(c,a.x,b.x); r.y=select(c,a.y,b.y); r.z=select(c,a.z,b.z); return r; }
static inline V min(V a, V b) { return mk(min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)); }
static inline V mku(const uniform float a[]) { V v; v.x=a[0]; v.y=a[1]; v.z=a[2]; return v; }
static inline float len(V a) { return sqrt(dot(a,a)); }
static inline V norm(V a) { return a*(1.0f/sqrt(max(dot(a,a),1e-20f))); }
static inline V cross(V a, V b) { return mk(a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x); }
static inline float sat(float x) { return clamp(x,0.0f,1.0f); }
static inline float ss(float a, float b, float x) { float t=sat((x-a)/(b-a)); return t*t*(3-2*t); }
static inline V mixv(V a, V b, float t) { return a+(b-a)*t; }
static inline V xp(const uniform float m[], V p) { return mk(m[0]*p.x+m[1]*p.y+m[2]*p.z+m[3], m[4]*p.x+m[5]*p.y+m[6]*p.z+m[7], m[8]*p.x+m[9]*p.y+m[10]*p.z+m[11]); }
static inline V xv(const uniform float m[], V p) { return mk(m[0]*p.x+m[1]*p.y+m[2]*p.z, m[4]*p.x+m[5]*p.y+m[6]*p.z, m[8]*p.x+m[9]*p.y+m[10]*p.z); }
static inline V xn(const uniform float m[], V n) { return norm(mk(m[0]*n.x+m[4]*n.y+m[8]*n.z, m[1]*n.x+m[5]*n.y+m[9]*n.z, m[2]*n.x+m[6]*n.y+m[10]*n.z)); }
static inline uint pcg(uint v) { uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }

// (0,2)-sequence points, xor-scrambled per pixel per dimension
static inline void rnd2(Rng &r, uniform int s, uniform int d, const uniform uint tab[], float &a, float &b) {
  uint h1=pcg(r.h+(uniform uint)d*2654435769u); uint h2=pcg(h1^0x5bd1e995u);
  uniform int k=((d&31)*128+(s&127))*2;
  a=((tab[k]^h1)>>8)*(1.0f/16777216.0f); b=((tab[k+1]^h2)>>8)*(1.0f/16777216.0f);
}
static inline float tex(const uniform float * uniform d, uniform int w, uniform int h, float x, float y) {
  x=clamp(x-0.5f,0.0f,w-1.001f); y=clamp(y-0.5f,0.0f,h-1.001f);
  int i=(int)x; int j=(int)y; float fx=x-i; float fy=y-j; int k=j*w+i;
  float a=d[k]; float b=d[k+1]; float c=d[k+w]; float e=d[k+w+1];
  return (a+(b-a)*fx)*(1-fy)+(c+(e-c)*fx)*fy;
}

static void traceprims(const uniform SceneU &S, V ro, V rd, Hit &h, uniform bool sh) {
  for (uniform int i=0;i<S.np;i++) {
    const uniform Prim * uniform p=&S.prim[i];
    if (sh && p->noshadow>0) continue;
    V oc=ro-mk(p->c[0],p->c[1],p->c[2]);
    float b=dot(oc,rd); float c=dot(oc,oc)-p->br*p->br; float q=b*b-c;
    cif (q>0) {
      float sq=sqrt(q);
      cif (-b+sq>1e-4f && -b-sq<h.t) {
        V o=xp(p->inv,ro); V d=xv(p->inv,rd);
        if (p->kind==1) {
          float t=-o.z/d.z; float u=o.x+d.x*t; float v=o.y+d.y*t;
          cif (t>1e-3f && t<h.t && abs(u)<1 && abs(v)<1 && u<p->clipx) {
            float vv=v+p->slide;
            cif (abs(vv)<1) {
              float s=tex(p->tex,p->tw,p->th,(u*0.5f+0.5f)*p->tw,(0.5f-vv*0.5f)*p->th);
              cif (s<0) { h.t=t; h.n=xn(p->inv,mk(0,0,1)); h.alb=mku(p->col); h.rough=p->rough; h.spec=p->spec; h.metal=0; h.emi=p->emi; h.glass=0; }
            }
          }
        } else if (p->rr>0.995f) {
          float a=dot(d,d); float bb=dot(o,d); float cc=dot(o,o)-1; float qq=bb*bb-a*cc;
          cif (qq>0) {
            float s=sqrt(qq); float t=(-bb-s)/a; t=select(t>1e-3f,t,(-bb+s)/a);
            cif (t>1e-3f && t<h.t) { h.t=t; if(!sh){ h.n=xn(p->inv,o+d*t); h.alb=mku(p->col); h.rough=p->rough; h.spec=p->spec; h.metal=p->metal; h.emi=p->emi; h.glass=0; } }
          }
        } else {
          V di=mk(1/d.x,1/d.y,1/d.z);
          float ax=(-1-o.x)*di.x; float bx=(1-o.x)*di.x; float ay=(-1-o.y)*di.y; float by=(1-o.y)*di.y; float az=(-1-o.z)*di.z; float bz=(1-o.z)*di.z;
          float t0=max(max(min(ax,bx),min(ay,by)),min(az,bz)); float t1=min(min(max(ax,bx),max(ay,by)),max(az,bz));
          cif (t0<t1 && t1>1e-3f && t0<h.t) {
            float t=max(t0,1e-3f); float il=1.0f/len(d); uniform float rr=max(p->rr,0.002f); uniform float inr=1-rr; bool hit=false;
            for (uniform int k=0;k<28;k++) {
              V x=o+d*t; float qx=abs(x.x)-inr; float qy=abs(x.y)-inr; float qz=abs(x.z)-inr;
              float mx=max(qx,0.0f); float my=max(qy,0.0f); float mz=max(qz,0.0f);
              float s=sqrt(mx*mx+my*my+mz*mz)+min(max(qx,max(qy,qz)),0.0f)-rr;
              if (s<0.0006f) { hit=true; break; }
              t+=s*il; if (t>t1) break;
            }
            cif (hit && t<h.t && t>1.1e-3f) {
              h.t=t;
              if (!sh) { V x=o+d*t; V q3=mk(max(abs(x.x)-inr,0.0f),max(abs(x.y)-inr,0.0f),max(abs(x.z)-inr,0.0f));
                q3=mk(select(x.x<0,-q3.x,q3.x),select(x.y<0,-q3.y,q3.y),select(x.z<0,-q3.z,q3.z));
                h.n=xn(p->inv,q3); h.alb=mku(p->col); h.rough=p->rough; h.spec=p->spec; h.metal=p->metal; h.emi=p->emi; h.glass=0; }
            }
          }
        }
      }
    }
  }
}

static void traceglyphs(const uniform SceneU &S, V ro, V rd, Hit &h, uniform bool sh) {
  for (uniform int i=0;i<S.ng;i++) {
    const uniform Glyph * uniform g=&S.gly[i];
    V o=xp(g->inv,ro); V d=xv(g->inv,rd); uniform float D=g->depth; uniform float R2=g->res*0.5f; uniform int R=g->res;
    float ix=1/d.x; float iy=1/d.y; float iz=1/d.z;
    float ax=(-1-o.x)*ix; float bx=(1-o.x)*ix; float ay=(-1-o.y)*iy; float by=(1-o.y)*iy; float az=(-D-o.z)*iz; float bz=(D-o.z)*iz;
    float t0=max(max(min(ax,bx),min(ay,by)),min(az,bz)); float t1=min(min(max(ax,bx),max(ay,by)),max(az,bz));
    cif (t0<t1 && t1>1e-3f && t0<h.t) {
      float t=max(t0,2e-3f); float il=1.0f/len(d); bool hit=false; float st=t;
      t1=min(t1,h.t);
      if (g->kind==0) {
        uniform float r=g->bevel;
        for (uniform int k=0;k<80;k++) {
          V x=o+d*t; float s2=tex(g->sd,R,R,(x.x+1)*R2,(1-x.y)*R2);
          float a=s2+r; float b=abs(x.z)-D+r; float ma=max(a,0.0f); float mb=max(b,0.0f);
          float s=sqrt(ma*ma+mb*mb)+min(max(a,b),0.0f)-r;
          if (s<0.0007f) { hit=true; break; }
          t+=max(s*0.95f,0.0006f)*il; if (t>t1) break;
        }
        cif (hit && t<h.t && t>2.1e-3f) {
          h.t=t;
          if (!sh) { V x=o+d*t; float px=(x.x+1)*R2; float py=(1-x.y)*R2;
            float s2=tex(g->sd,R,R,px,py); float gx=tex(g->sd,R,R,px+1.5f,py)-tex(g->sd,R,R,px-1.5f,py); float gy=tex(g->sd,R,R,px,py-1.5f)-tex(g->sd,R,R,px,py+1.5f);
            float gl=1.0f/sqrt(gx*gx+gy*gy+1e-9f); float a=max(s2+r,0.0f); float b=max(abs(x.z)-D+r,0.0f);
            V n=mk(gx*gl*a,gy*gl*a,select(x.z<0,-b,b));
            h.n=xn(g->inv,n+mk(0,0,1e-6f)); h.alb=mku(g->col); h.rough=g->rough; h.spec=g->spec; h.metal=g->metal; h.emi=g->emi; h.glass=0; }
        }
      } else {
        uniform float k2=g->usc*g->usc; uniform float e=2.0f/R2; V n=mk(0,0,1);
        for (uniform int k=0;k<70;k++) {
          V x=o+d*t; float px=(x.x+1)*R2; float py=(1-x.y)*R2;
          float u=tex(g->u,R,R,px,py); float gx=(tex(g->u,R,R,px+2,py)-tex(g->u,R,R,px-2,py))/(2*e); float gy=(tex(g->u,R,R,px,py-2)-tex(g->u,R,R,px,py+2))/(2*e);
          float F=x.z*x.z-k2*u; n=mk(-k2*gx,-k2*gy,2*x.z); float s=F/sqrt(dot(n,n)+1e-5f);
          if (s<0.0008f) { hit=true; break; }
          t+=clamp(s*0.6f,0.0008f,0.12f)*il; if (t>t1) break;
        }
        cif (hit && t<h.t && t>2.1e-3f) { h.t=t; if (!sh) { h.n=xn(g->inv,n); h.alb=mku(g->col); h.rough=g->rough; h.spec=g->spec; h.metal=g->metal; h.emi=g->emi; h.glass=0; } }
      }
    }
  }
}

static inline float cvf(const uniform SceneU &S, float x, float &fp) {
  uniform float sc=(S.cvN-1)/(2*S.cvX); float u=clamp((x+S.cvX)*sc,0.0f,S.cvN-1.001f); int i=(int)u; float f=u-i;
  float a=S.cv[i]; float b=S.cv[i+1]; fp=(b-a)*sc; return a+(b-a)*f;
}
static inline float sdcurve(const uniform SceneU &S, V p) {
  float fp; float f=cvf(S,p.x,fp); float a=(p.y-f)/sqrt(1+fp*fp); float b=abs(p.x)-S.cvLen; float c=abs(p.z)-S.cvW; uniform float r=0.03f;
  float ma=max(a+r,0.0f); float mb=max(b+r,0.0f); float mc=max(c+r,0.0f);
  return sqrt(ma*ma+mb*mb+mc*mc)+min(max(a,max(b,c))+r,0.0f)-r;
}
static inline void surf(Hit &h, float t, V n, V alb, uniform float rough, uniform float spec) { h.t=t; h.n=n; h.alb=alb; h.rough=rough; h.spec=spec; h.metal=0; h.emi=0; h.glass=0; }

static inline V ruler(const uniform SceneU &S, float x, float y, V a) {   // 61 ticks popping in from the first key to the second
  float i=round((x+5)*6); 
  cif (S.rulP>0 && i>=0 && i<=60) {
    float k=sat((S.rulP*82-i)/18); float e=1-(1-k)*(1-k)*(1-k); e*=1+0.9f*sin(k*PI)*(1-k);
    int ii=(int)i; float L=select(ii%20==0,0.36f,select(ii%4==0,0.21f,0.11f))*e*S.rulA;
    if (abs(x+5-i/6)<select(ii%4==0,0.0125f,0.0075f) && y<-0.42f && y>-0.42f-L) a=mku(S.ink);
  }
  return a;
}
static void tracecurve(const uniform SceneU &S, V ro, V rd, Hit &h, uniform bool sh) {
  // cyclorama: floor, wall, quarter-round
  uniform float R=S.floorR; uniform float cy=S.y0+R; uniform float cz=S.zw+R;
  float tf=(S.y0-ro.y)/rd.y; float tw=(S.zw-ro.z)/rd.z;
  cif (tf>1e-3f && tf<h.t && ro.z+rd.z*tf>=cz) surf(h,tf,mk(0,1,0),mku(S.wall),0.55f,0.02f);
  cif (tw>1e-3f && tw<h.t && ro.y+rd.y*tw>=cy) {
    V a=mku(S.wall); 
    surf(h,tw,mk(0,0,1),a,0.55f,0.02f);
  }
  { float oy=ro.y-cy; float oz=ro.z-cz; float a=rd.y*rd.y+rd.z*rd.z; float b=oy*rd.y+oz*rd.z; float c=oy*oy+oz*oz-R*R; float q=b*b-a*c;
    cif (q>0) { float t=(-b+sqrt(q))/a; float y=oy+rd.y*t; float z=oz+rd.z*t; cif (t>1e-3f && t<h.t && y<0 && z<0) surf(h,t,mk(0,-y/R,-z/R),mku(S.wall),0.55f,0.02f); } }
  // film barcode, painted between the keys
  if (S.barH>0 && !sh) { float t=(0.02f-ro.z)/rd.z; float x=ro.x+rd.x*t; float y=ro.y+rd.y*t;
    cif (t>1e-3f && t<h.t && abs(x)<S.cvLen && abs(y-S.barA)<S.barH) {
      int k=clamp((int)((x+S.cvLen)/(2*S.cvLen)*S.barN),0,S.barN-1);
      { surf(h,t,mk(0,0,1),mk(S.bar[k*3],S.bar[k*3+1],S.bar[k*3+2]),0.5f,0); h.emi=1; } } }
  // the graph is a solid: the line you saw was only the edge of a road
  if (S.cvLen>0.01f && S.cvW>0) {
    V lo=mk(-S.cvLen,S.y0-1,-S.cvW); V hi=mk(S.cvLen,S.cvY1+0.02f,S.cvW);
    float ax=(lo.x-ro.x)/rd.x; float bx=(hi.x-ro.x)/rd.x; float ay=(lo.y-ro.y)/rd.y; float by=(hi.y-ro.y)/rd.y; float az=(lo.z-ro.z)/rd.z; float bz=(hi.z-ro.z)/rd.z;
    float t0=max(max(min(ax,bx),min(ay,by)),min(az,bz)); float t1=min(min(max(ax,bx),max(ay,by)),min(max(az,bz),h.t));
    cif (t0<t1 && t1>2e-3f) {
      float t=max(t0-0.001f,2e-3f); bool hit=false;
      for (uniform int k=0;k<72;k++) { float s=sdcurve(S,ro+rd*t); if (s<0.0008f) { hit=true; break; } t+=max(s*0.78f,0.0008f); if (t>t1) break; }
      cif (hit && t<h.t && t>2.1e-3f) {
        if (sh) h.t=t; else {
          V p=ro+rd*t; uniform float e=0.002f; float s=sdcurve(S,p);
          V n=norm(mk(sdcurve(S,p+mk(e,0,0))-s,sdcurve(S,p+mk(0,e,0))-s,sdcurve(S,p+mk(0,0,e))-s));
          float fp; float f=cvf(S,p.x,fp); float dep=(f-p.y)/sqrt(1+fp*fp);
          V a=select(dep<S.cvT,mku(S.road),mku(S.wall)); if (S.rulP>0) a=ruler(S,p.x,p.y,a); surf(h,t,n,a,0.42f,0.035f);
        }
      }
    }
  }
}

static void tracepins(const uniform SceneU &S, V ro, V rd, Hit &h, uniform bool sh) {
  float tm=0; float tx=h.t; rd.x=select(abs(rd.x)<1e-6f,1e-6f,rd.x); rd.z=select(abs(rd.z)<1e-6f,1e-6f,rd.z);
  bool go=true;
  if (ro.y>S.hmax) { if (rd.y>=-1e-5f) go=false; else tm=(S.hmax-ro.y)/rd.y; }
  if (rd.y>1e-5f) tx=min(tx,(S.hmax-ro.y)/rd.y+1e-3f);
  cif (go && tm<tx) {
    uniform float icx=1/S.cx; uniform float icz=1/S.cz; uniform int G=S.gn; uniform int G2=G/2;
    float idx=1/rd.x; float idz=1/rd.z; V p=ro+rd*tm; int ix=(int)floor(p.x*icx); int iz=(int)floor(p.z*icz);
    int sx=select(rd.x>0,1,-1); int sz=select(rd.z>0,1,-1);
    float nx=((ix+select(rd.x>0,1,0))*S.cx-ro.x)*idx; float nz=((iz+select(rd.z>0,1,0))*S.cz-ro.z)*idz;
    float dx=abs(S.cx*idx); float dz=abs(S.cz*idz); int face=-1; float th=0; int ck=0; float lx=0; float lz=0; float hh=0; float hw=0;
    for (uniform int k=0;k<260;k++) {
      int c=clamp(iz+G2,0,G-1)*G+clamp(ix+G2,0,G-1);
      hh=S.hgt[c];
      hw=S.hw[c];
      float te=min(nx,nz);
      float cxp=(ix+0.5f)*S.cx-ro.x; float czp=(iz+0.5f)*S.cz-ro.z; float wx=hw*S.cx; float wz=hw*S.cz;
      float a0=(cxp-wx)*idx; float a1=(cxp+wx)*idx; float b0=(czp-wz)*idz; float b1=(czp+wz)*idz;
      float ea=min(a0,a1); float eb=min(b0,b1); float tn=max(ea,eb); float tf=min(max(a0,a1),max(b0,b1));
      if (tn<tf && tf>1e-4f) {
        float y=ro.y+rd.y*tn;
        if (tn>1e-3f && y<=hh && tn>=tm-1e-3f) { face=select(ea>eb,1,2); th=tn; ck=c; break; }
        float tt=(hh-ro.y)/rd.y;
        if (rd.y<0 && tt>1e-3f && tt>=tn-1e-4f && tt<=tf+1e-4f) { face=0; th=tt; ck=c; break; }
      }
      if (te>tx) break;
      if (rd.y<0 && ro.y+rd.y*te<-9.0f) { face=3; th=te; ck=c; break; }
      if (nx<nz) { ix+=sx; nx+=dx; } else { iz+=sz; nz+=dz; }
    }
    if (face<0 && rd.y<-1e-5f && ro.y>0) { float tt=-ro.y/rd.y; if (tt<tx && tt>150) { face=4; th=tt; ck=clamp((int)floor((ro.z+rd.z*tt)*icz)+G2,0,G-1)*G+clamp((int)floor((ro.x+rd.x*tt)*icx)+G2,0,G-1); } }
    cif (face>=0 && th<h.t && th<900) {
      if (sh) h.t=th; else {
        V q=ro+rd*th; lx=q.x-(ix+0.5f)*S.cx; lz=q.z-(iz+0.5f)*S.cz; float wx=hw*S.cx; float wz=hw*S.cz;
        uniform float b=S.bev; V n;
        float ex=clamp((abs(lx)-wx+b)/b,0.0f,1.0f)*0.92f; float ez=clamp((abs(lz)-wz+b)/b,0.0f,1.0f)*0.92f; float ey=clamp(1-(hh-q.y)/b,0.0f,1.0f)*0.92f;
        if (hw>0.497f) { ex=0; ez=0; }
        ex=select(lx<0,-ex,ex); ez=select(lz<0,-ez,ez);
        if (face==0) n=mk(ex,sqrt(max(1-ex*ex-ez*ez,0.02f)),ez);
        else if (face==1) n=mk(select(rd.x>0,-1.0f,1.0f)*sqrt(max(1-ey*ey-ez*ez,0.02f)),ey,ez);
        else n=mk(ex,ey,select(rd.z>0,-1.0f,1.0f)*sqrt(max(1-ey*ey-ex*ex,0.02f)));
        n=norm(n); if (dot(n,rd)>-0.02f) n=norm(n-rd*(dot(n,rd)+0.03f));
        V a=mk(S.pcol[ck*3],S.pcol[ck*3+1],S.pcol[ck*3+2]);
        if (face==3) a=mk(0,0,0); if (face>=3) n=mk(0,1,0);
        surf(h,th,n,a,S.prough,S.pspec);
        if (S.mode==3) {
          if (face==0 && S.cellF[ck]>=0) {
            float u=lx/(2*wx)+0.5f; float v=lz/(2*wz)+0.5f; u=clamp(u,0.0f,0.9999f); v=clamp(v,0.0f,0.9999f); int r,g,bb;
            if (S.full!=NULL && ck==S.cell0) { int o=((int)(v*S.fh)*S.fw+(int)(u*S.fw))*3;
              { r=S.full[o]; g=S.full[o+1]; bb=S.full[o+2]; } }
            else {
              int fr=S.cellF[ck]; int64 o=((int64)fr*S.th*S.tw+(int)(v*S.th)*S.tw+(int)(u*S.tw))*3;
              { r=S.thumb[o]; g=S.thumb[o+1]; bb=S.thumb[o+2]; } }
            V c=mk(r,g,bb)*(1.0f/255); c=c*(c*(c*0.305306011f+0.682171111f)+0.012522878f); h.alb=c; h.emi=1; h.n=mk(0,1,0);
          } else if (face!=0) h.alb=mku(S.side);
        }
      }
    }
  }
}

static inline float smin(float a, float b, uniform float k) { float h=max(k-abs(a-b),0.0f)/k; return min(a,b)-h*h*h*k*(1.0f/6); }
static inline float sdglass(const uniform SceneU &S, V p) {
  V w=p-mku(S.gc); const uniform float * uniform g=S.gr; V q=mk(g[0]*w.x+g[1]*w.y+g[2]*w.z,g[3]*w.x+g[4]*w.y+g[5]*w.z,g[6]*w.x+g[7]*w.y+g[8]*w.z)*(1/S.gs);
  float d=0;
  if (S.w0>0) d+=S.w0*(len(q)-1.0f);
  if (S.w1>0) { float a=sqrt(q.x*q.x+q.y*q.y)-0.86f; d+=S.w1*(sqrt(a*a+q.z*q.z)-0.36f); }
  if (S.w2>0) { float a=max(abs(q.x)-0.62f,0.0f); float b=max(abs(q.y)-0.62f,0.0f); float c=max(abs(q.z)-0.62f,0.0f); d+=S.w2*(sqrt(a*a+b*b+c*c)+min(max(abs(q.x),max(abs(q.y),abs(q.z)))-0.62f,0.0f)-0.16f); }
  d*=S.gs;
  for (uniform int i=0;i<S.nb;i++) { V c=mk(S.balls[i*4],S.balls[i*4+1],S.balls[i*4+2]); d=smin(d,len(p-c)-S.balls[i*4+3],S.gk); }
  return d;
}
static void traceglass(const uniform SceneU &S, V ro, V rd, Hit &h) {
  uniform float R=4.2f; V oc=ro-mku(S.gc); float b=dot(oc,rd); float c=dot(oc,oc)-R*R; float q=b*b-c;
  cif (q>0) { float s=sqrt(q); float t=max(-b-s,0.004f); float t1=min(-b+s,h.t);
    cif (t<t1) {
      float sg=select(sdglass(S,ro+rd*0.004f)<0,-1.0f,1.0f); bool hit=false;
      for (uniform int k=0;k<96;k++) { float d=sg*sdglass(S,ro+rd*t); if (d<0.0005f) { hit=true; break; } t+=max(d*0.9f,0.0008f); if (t>t1) break; }
      cif (hit) { V p=ro+rd*t; uniform float e=0.0015f; float d=sdglass(S,p);
        V n=norm(mk(sdglass(S,p+mk(e,0,0))-d,sdglass(S,p+mk(0,e,0))-d,sdglass(S,p+mk(0,0,e))-d));
        h.t=t; h.n=n; h.alb=mk(1,1,1); h.glass=1; h.emi=0; h.rough=0; h.spec=1; h.metal=0; }
    } }
}

static void trace(const uniform SceneU &S, V ro, V rd, Hit &h, uniform bool sh) {
  if (S.np>0) traceprims(S,ro,rd,h,sh);
  if (S.ng>0) traceglyphs(S,ro,rd,h,sh);
  if (S.mode==0) tracecurve(S,ro,rd,h,sh);
  else if (S.mode==1 || S.mode==3) tracepins(S,ro,rd,h,sh);
  else {
    if (!sh) traceglass(S,ro,rd,h);
    float t=(S.y0-ro.y)/rd.y; cif (t>1e-3f && t<h.t && t<300) surf(h,t,mk(0,1,0),mku(S.wall),S.prough,S.pspec);
  }
}

static inline V env(const uniform SceneU &S, V d) {
  V c=select(d.y>0,mixv(mku(S.hor),mku(S.top),sqrt(sat(d.y))),mixv(mku(S.hor),mku(S.bot),sqrt(sat(-d.y))));
  c+=mku(S.b1c)*ss(S.b1s-S.b1w,S.b1s+S.b1w,dot(d,mku(S.b1)));
  c+=mku(S.b2c)*ss(S.b2s-S.b2w,S.b2s+S.b2w,dot(d,mku(S.b2)));
  return c;
}
static inline V basis(V n, V l) { float s=select(n.z>=0,1.0f,-1.0f); float a=-1/(s+n.z); float b=n.x*n.y*a; return mk(1+s*n.x*n.x*a,s*b,-s*n.x)*l.x+mk(b,s+n.y*n.y*a,-n.y)*l.y+n*l.z; }
static inline float it1(float y) { return select(y<=0.7f,y,0.7f-0.3f*log(1-(min(y,0.995f)-0.7f)/0.3f)); }
static inline V invtm(V c) { return mk(it1(c.x),it1(c.y),it1(c.z)); }   // flat graphics survive the tone curve exactly

static V path(const uniform SceneU &S, V ro, V rd, Rng &rg, uniform int s, const uniform uint tab[], V &A, V &N) {
  V L=mk(0,0,0); V T=mk(1,1,1); A=mk(0,0,0); N=mk(0,0,0); int diff=0; bool auxset=false; uniform int dm=2;
  float wl,wj; rnd2(rg,s,2,tab,wl,wj); bool spectral=false; float eta0=S.ior+S.disp*(wl-0.5f);
  for (uniform int e=0;e<S.maxe;e++) {
    Hit h; h.t=1e9f; h.n=mk(0,0,0); h.alb=mk(0,0,0); h.rough=0; h.spec=0; h.metal=0; h.emi=0; h.glass=0; trace(S,ro,rd,h,false);
    if (h.t>=1e8f) { V c=select(e==0,mku(S.bg),env(S,rd)); L+=T*c; if (!auxset) A=min(c,mk(1,1,1)); break; }
    V p=ro+rd*h.t;
    if (h.glass>0) {
      if (!auxset) { A=mk(1,1,1); N=h.n; auxset=true; }
      bool inside=dot(rd,h.n)>0; V n=select(inside,-h.n,h.n); float ci=-dot(rd,n);
      if (!spectral && S.disp>0) { spectral=true;  // hero-wavelength dispersion: one lambda per path
        V w=mk(max(0.0f,1-abs(wl-0.17f)*3.0f),max(0.0f,1-abs(wl-0.5f)*3.0f),max(0.0f,1-abs(wl-0.83f)*3.0f)); T*=w*3.0f; }
      float eta=select(inside,eta0,1/eta0); float k=1-eta*eta*(1-ci*ci); float F=1;
      if (inside) T*=mk(exp(-S.gtint[0]*h.t),exp(-S.gtint[1]*h.t),exp(-S.gtint[2]*h.t));
      float ct=sqrt(max(k,0.0f));
      if (k>0) { float r1=(eta*ci-ct)/(eta*ci+ct); float r2=(ci-eta*ct)/(ci+eta*ct); F=0.5f*(r1*r1+r2*r2); }
      float u,v; rnd2(rg,s,3+e*2,tab,u,v);
      if (u<F) { rd=norm(rd+n*(2*ci)); ro=p+n*0.0025f; } else { rd=norm(rd*eta+n*(eta*ci-ct)); ro=p-n*0.0025f; }
      continue;
    }
    if (!auxset) { A=h.alb; N=h.n; auxset=true;
      if (S.fog>0) { float f=1-exp(-min(max(h.t-S.fogs,0.0f)*S.fog,30.0f)); L+=T*mku(S.bg)*f; T*=1-f; A=mixv(A,mku(S.bg),f); }
      if (S.lit<1) { L+=T*invtm(h.alb)*(1-S.lit); T*=S.lit; if (S.lit<=0) break; }
    }
    if (h.emi>0) { L+=T*select(h.emi==1.0f,invtm(h.alb),h.alb*h.emi); break; }
    V n=h.n; float cv=max(-dot(rd,n),0.02f); n=select(dot(rd,n)>0,-n,n);
    V F0=mixv(mk(h.spec,h.spec,h.spec),h.alb,h.metal); float fr=pow(1-min(abs(cv),1.0f),5.0f)*(1-h.rough*0.85f); V F=F0+(mk(1,1,1)-F0)*fr;
    V da=h.alb*(1-h.metal);
    ro=p+n*0.0022f;
    if (S.sunE[0]>0) {
      float u,v; rnd2(rg,s,4+e*4,tab,u,v); float a=sqrt(u)*S.sunA; float ph=2*PI*v;
      V l=norm(mku(S.sun)+basis(mku(S.sun),mk(a*cos(ph),a*sin(ph),0))); float nl=dot(n,l);
      cif (nl>0) {
        Hit q; q.t=1e9f; trace(S,ro,l,q,true);
        cif (q.t>=1e8f) { V hv=norm(l-rd); float nh=max(dot(n,hv),0.0f); float r=max(h.rough,0.16f); float a2=r*r*r*r; float dd=nh*nh*(a2-1)+1; float D=a2/(PI*dd*dd);
          float vis=0.25f/max(0.1f,(cv*(1-r*r*.5f)+r*r*.5f)*(nl*(1-r*r*.5f)+r*r*.5f)); V sp=F*min(D*vis,30.0f)*PI*0.35f;
          L+=T*mku(S.sunE)*(da*(mk(1,1,1)-F)+sp)*nl; }
      }
    }
    diff++; if (diff>S.maxd) break;
    float u,v,w,x; rnd2(rg,s,5+e*4,tab,u,v); rnd2(rg,s,6+e*4,tab,w,x);
    float fl=max(F.x,max(F.y,F.z)); float pd=max(da.x,max(da.y,da.z))*(1-fl); float ps=select(h.metal>0.5f,1.0f,clamp(fl/(fl+pd+1e-4f),0.06f,0.95f));
    if (w<ps) { float a=max(h.rough*h.rough,0.0008f); float c2=(1-u)/(1+(a*a-1)*u); float st=sqrt(max(1-c2,0.0f)); float ph=2*PI*v;
      V m=basis(n,mk(st*cos(ph),st*sin(ph),sqrt(c2))); float d=dot(rd,m); rd=rd-m*(2*d); T*=F*(1/ps); if (dot(rd,n)<=0.001f) break; }
    else { float r=sqrt(u); float ph=2*PI*v; rd=norm(basis(n,mk(r*cos(ph),r*sin(ph),sqrt(max(1-u,0.0f))))); T*=da*(mk(1,1,1)-F)*(1/(1-ps)); }
  }
  return min(L,mk(14,14,14));
}

export void render_rows(const uniform SceneU Sc[], uniform int nS, const uniform uint tab[], uniform int W, uniform int H, uniform int y0, uniform int y1, uniform uint seed,
                        uniform float img[], uniform float alb[], uniform float nrm[]) {
  foreach_tiled (y=y0...y1, x=0...W) {
    V L=mk(0,0,0); V A=L; V N=L; Rng rg; rg.h=pcg((uint)(y*W+x)+seed*7919u);
    for (uniform int s=0;s<nS;s++) {
      const uniform SceneU &S=Sc[s]; float u,v,a,b; rnd2(rg,s,0,tab,u,v); rnd2(rg,s,1,tab,a,b);
      float px=((x+u)/W*2-1)*S.tf*W/H; float py=(1-(y+v)/H*2)*S.tf;
      V d=mku(S.cf)+mku(S.cr)*px+mku(S.cu)*py; V ro=mku(S.cp);
      if (S.lens>0) { float r=sqrt(a)*S.lens; float ph=2*PI*b; V o=mku(S.cr)*(r*cos(ph))+mku(S.cu)*(r*sin(ph)); ro+=o; d=d*S.focus-o; }
      V aa,nn; L+=path(S,ro,norm(d),rg,s,tab,aa,nn); A+=aa; N+=nn;
    }
    uniform float k=1.0f/nS; int o=(y*W+x)*3;
    { img[o]=L.x*k; img[o+1]=L.y*k; img[o+2]=L.z*k; }
    if (alb!=NULL) {
      { alb[o]=A.x*k; alb[o+1]=A.y*k; alb[o+2]=A.z*k; nrm[o]=N.x*k; nrm[o+1]=N.y*k; nrm[o+2]=N.z*k; } }
  }
}

// ------------------------------------------------------------------ bar 6: endless zoom through nested keyframes
struct ZoomU { float Z, b, beat; float pal[21]; float * uniform kuai; int kw, kh; float rot; };
static inline V pal(const uniform ZoomU &U, uniform int i) { return mk(U.pal[i*3],U.pal[i*3+1],U.pal[i*3+2]); }
static inline float fr(float x) { return x-floor(x); }
static inline float h21(float x, float y) { return fr(sin(x*127.1f+y*311.7f)*43758.547f); }
static V layer(const uniform ZoomU &U, uniform int k, float x, float y, float a1) {   // x,y local, |x|+|y|<1 ; colours: 0 blush 1 ink 2 cobalt 3 vermilion 4 marigold 5 ice 6 deep
  uniform float t=U.b; uniform int m=k%9; V c;
  if (m==0) { // concentric keys, breathing
    float r=(abs(x)+abs(y))*9-t*3; int i=(int)floor(r); c=select((i&1)==0,pal(U,2),pal(U,5)); }
  else if (m==1) { // halftone
    uniform float n=13; float u=(x+y)*n; float v=(x-y)*n; float iu=floor(u)+0.5f; float iv=floor(v)+0.5f; float w=sin(iu*0.42f+t*5)*cos(iv*0.38f-t*4)*0.5f+0.5f; float d=sqrt((u-iu)*(u-iu)+(v-iv)*(v-iv));
    c=select(d<0.1f+0.44f*w,pal(U,1),pal(U,4)); }
  else if (m==2) { // rows of type, counter-scrolling
    uniform float n=4.0f; float row=floor(y*n); float u=x*n*1.0f+select((((int)row)&1)==0,1.0f,-1.0f)*t*2.6f+row*0.37f; float tu=fr(u); float tv=fr(y*n);
    float s=tex(U.kuai,U.kw,U.kh,(tu*1.06f-0.03f)*U.kw,(1-(tv*1.1f-0.05f))*U.kh); c=select(s<0 && tu>0.02f && tu<0.98f && tv>0.03f && tv<0.97f,pal(U,5),pal(U,3)); }
  else if (m==3) { // truchet
    uniform float n=7; float u=(x+y)*n; float v=(x-y)*n; float iu=floor(u); float iv=floor(v); float fu=u-iu; float fv=v-iv; if (h21(iu,iv+floor(t*2+h21(iv,iu)))>0.5f) fu=1-fu;
    float d1=abs(sqrt(fu*fu+fv*fv)-0.5f); float d2=abs(sqrt((1-fu)*(1-fu)+(1-fv)*(1-fv))-0.5f); c=select(min(d1,d2)<0.17f,pal(U,0),pal(U,6)); }
  else if (m==4) { // sunburst
    float a=atan2(y,x)/(2*PI)*28+t*2.2f; float r=sqrt(x*x+y*y); c=select(fr(a+0.6f*sin(r*7-t*6))<0.5f,pal(U,4),pal(U,3)); }
  else if (m==5) { // contour map
    float f=sin(x*4.1f+t*2)+sin(y*5.3f-t*1.7f)+sin((x+y)*3.7f+t)+0.7f*sin((x-y)*7+t*2.3f); float g=fr(f*2.4f); float dx=4.1f*cos(x*4.1f+t*2)+3.7f*cos((x+y)*3.7f+t)+4.9f*cos((x-y)*7+t*2.3f); float dy=5.3f*cos(y*5.3f-t*1.7f)+3.7f*cos((x+y)*3.7f+t)-4.9f*cos((x-y)*7+t*2.3f);
    float w=min(g,1-g)/(2.4f*sqrt(dx*dx+dy*dy)+0.1f); c=select(w<0.0065f,pal(U,1),pal(U,0)); }
  else if (m==6) { // keyframe grid, each on its own delay
    uniform float n=5; float u=(x+y)*n; float v=(x-y)*n; float iu=floor(u)+0.5f; float iv=floor(v)+0.5f; float ph=t*2.0f-(abs(iu)+abs(iv))*0.16f; float s=fr(ph); s=s*s*(3-2*s); float a=(floor(ph)+s)*PI*0.5f; float du=u-iu; float dv=v-iv; float ru=du*cos(a)-dv*sin(a); float rv=du*sin(a)+dv*cos(a);
    float sz=0.2f+0.15f*(1-abs(2*s-1)*1.0f); c=select(max(abs(ru),abs(rv))<sz,pal(U,3),pal(U,5)); }
  else if (m==7) { // woven bars
    uniform float n=9; float iu=floor(x*n*1.4f); float w=0.5f+0.46f*sin(iu*0.9f+t*6); c=select(abs(y)<w*(1-abs(x)),select((((int)iu)&1)==0,pal(U,5),pal(U,0)),pal(U,2)); }
  else c=pal(U,0);
  return c;
}
export void zoom_rows(const uniform ZoomU Uc[], uniform int nS, const uniform uint tab[], uniform int W, uniform int H, uniform int y0, uniform int y1, uniform int nl, uniform float diaR, uniform float img[]) {
  foreach_tiled (y=y0...y1, x=0...W) {
    V L=mk(0,0,0); Rng rg; rg.h=pcg((uint)(y*W+x)); int o=(y*W+x)*3; V under=mk(img[o],img[o+1],img[o+2]);
    for (uniform int s=0;s<nS;s++) {
      const uniform ZoomU &U=Uc[s]; float u,v; rnd2(rg,s,0,tab,u,v); float px=((x+u)/W*2-1)*W/H; float py=1-(y+v)/H*2;
      V c=mk(0,0,0); bool dn=false; V sh=mk(1,1,1);
      for (uniform int k=nl-1;k>=0;k--) {            // deepest key that contains the sample wins
        uniform float R=pow(2.0f,(U.Z-k)*1.5f)*0.5f; if (R<0.0015f) continue; if (R>400) { cif(!dn){ c=layer(U,k,px/R,py/R,0); dn=true;} break; }
        uniform float a=max(0.0f,1-(U.Z-k)*(1.0f/1.2f))*1.5707963f; /* a quarter turn per level: keys line up again on every beat */ uniform float ca=cos(a); uniform float sa=sin(a);
        float X=(px*ca-py*sa)/R; float Y=(px*sa+py*ca)/R; float d=abs(X)+abs(Y);
        cif (!dn) {
          cif (d<1) { dn=true;
            if (k==nl-1) { uniform float q=diaR*min(1.0f,R*0.35f); uniform float rr=q*0.14f; float e1=max(abs((px+py)*0.70710678f)-(q-rr),0.0f); float e2=max(abs((px-py)*0.70710678f)-(q-rr),0.0f); c=select(e1*e1+e2*e2<rr*rr,pal(U,3),pal(U,0)); } else c=layer(U,k,X,Y,0);
          } else { float X2=X+0.05f/1.0f; float Y2=Y; float q=d-1; sh=sh*(1-0.42f*exp(-min(q*max(9.0f,5.0f/R*0.2f),30.0f))*min(1.0f,R*6)); }
        }
      }
      L+=select(dn,invtm(c),under)*sh;
    }
    uniform float k=1.0f/nS; { img[o]=L.x*k; img[o+1]=L.y*k; img[o+2]=L.z*k; }
  }
}
