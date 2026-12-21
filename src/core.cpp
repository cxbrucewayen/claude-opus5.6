#include "core.h"
std::map<string,Tex> T; Pool pool; vector<uint32_t> TAB;
static uint32_t rev(uint32_t x){x=(x>>16)|(x<<16);x=((x&0xff00ff00)>>8)|((x&0xff00ff)<<8);x=((x&0xf0f0f0f0)>>4)|((x&0xf0f0f0f)<<4);x=((x&0xcccccccc)>>2)|((x&0x33333333)<<2);return((x&0xaaaaaaaa)>>1)|((x&0x55555555)<<1);}
void maketab(){ // 32 dimension pairs x 128 samples of a (0,2)-sequence; order shuffled inside power-of-two blocks so prefixes stay stratified
  TAB.resize(32*128*2);uint32_t dir[32];dir[0]=1u<<31;for(int i=1;i<32;i++)dir[i]=dir[i-1]^(dir[i-1]>>1);
  for(int d=0;d<32;d++){uint32_t m=(uint32_t)(hash1(d*3.3)*128);for(int s=0;s<128;s++){uint32_t i=d?(s^(m&15)):s,b=0;for(int k=0;k<32;k++)if(i>>k&1)b^=dir[k];TAB[(d*128+s)*2]=rev(i);TAB[(d*128+s)*2+1]=b;}}}
// Intel Open Image Denoise through its C ABI (library ships inside the bpy wheel)
typedef void*H;static H lib,dev;
#define FN(r,n,...) static r(*n)(__VA_ARGS__)
FN(H,oNewDevice,int);FN(void,oCommitDevice,H);FN(H,oNewFilter,H,const char*);FN(void,oImg,H,const char*,void*,int,size_t,size_t,size_t,size_t,size_t);FN(void,oBool,H,const char*,bool);FN(void,oInt,H,const char*,int);FN(void,oCommit,H);FN(void,oExec,H);FN(void,oRelease,H);FN(int,oErr,H,const char**);
void denoise(Img&im){
  if(!lib){const char*p=getenv("OIDN_LIB");lib=dlopen(p?p:"libOpenImageDenoise.so.2",RTLD_NOW|RTLD_GLOBAL);if(!lib){fprintf(stderr,"oidn: %s\n",dlerror());exit(1);}
    #define L(v,s) *(void**)&v=dlsym(lib,s);if(!v){fprintf(stderr,"missing %s\n",s);exit(1);}
    L(oNewDevice,"oidnNewDevice")L(oCommitDevice,"oidnCommitDevice")L(oNewFilter,"oidnNewFilter")L(oImg,"oidnSetSharedFilterImage")L(oBool,"oidnSetFilterBool")L(oInt,"oidnSetFilterInt")L(oCommit,"oidnCommitFilter")L(oExec,"oidnExecuteFilter")L(oRelease,"oidnReleaseFilter")L(oErr,"oidnGetDeviceError")
    dev=oNewDevice(1);oCommitDevice(dev);}
  static vector<float>out;out.resize(im.c.size());
  static H f=nullptr;static float*key=nullptr;if(!f||key!=im.c.data()){f=oNewFilter(dev,"RT");key=im.c.data();oImg(f,"color",im.c.data(),3,im.w,im.h,0,0,0);oImg(f,"albedo",im.a.data(),3,im.w,im.h,0,0,0);oImg(f,"normal",im.n.data(),3,im.w,im.h,0,0,0);oImg(f,"output",out.data(),3,im.w,im.h,0,0,0);oBool(f,"hdr",true);oCommit(f);}
  oExec(f);const char*m;if(oErr(dev,&m)){fprintf(stderr,"oidn: %s\n",m);exit(1);}im.c=out;}
static void blur(vector<float>&b,int w,int h,int r){vector<float>t(b.size());for(int p=0;p<3;p++){
  pool.run(h,[&](int y){for(int c=0;c<3;c++){float s=0;for(int x=-r;x<=r;x++)s+=b[(y*w+std::clamp(x,0,w-1))*3+c];for(int x=0;x<w;x++){t[(y*w+x)*3+c]=s/(2*r+1);s+=b[(y*w+min(x+r+1,w-1))*3+c]-b[(y*w+max(x-r,0))*3+c];}}});
  pool.run(w,[&](int x){for(int c=0;c<3;c++){float s=0;for(int y=-r;y<=r;y++)s+=t[(std::clamp(y,0,h-1)*w+x)*3+c];for(int y=0;y<h;y++){b[(y*w+x)*3+c]=s/(2*r+1);s+=t[(min(y+r+1,h-1)*w+x)*3+c]-t[(max(y-r,0)*w+x)*3+c];}}});}}
void shafts(Img&im,double cx,double cy,double amt){ int q=4,W=im.w/q,H=im.h/q; vector<float>a(W*H*3),b(W*H*3);
  pool.run(H,[&](int y){for(int x=0;x<W;x++)for(int c=0;c<3;c++){float s=0;for(int j=0;j<q;j++)for(int i=0;i<q;i++)s+=min(im.c[((y*q+j)*im.w+x*q+i)*3+c],2.5f);s/=q*q;a[(y*W+x)*3+c]=max(s-.22f,0.f);}});
  double X=cx*W,Y=cy*H; for(int pass=0;pass<2;pass++){ double L=pass?.12:.72; int N=pass?10:40; pool.run(H,[&](int y){for(int x=0;x<W;x++){float s[3]={0,0,0},ws=0;for(int k=0;k<N;k++){double u=(k+.5)/N; float wt=pass?1:(float)pow(1-u,1.4); double f=1-L*u; int i=(int)std::clamp(X+(x-X)*f,0.,W-1.),j=(int)std::clamp(Y+(y-Y)*f,0.,H-1.);for(int c=0;c<3;c++)s[c]+=wt*a[(j*W+i)*3+c];ws+=wt;}for(int c=0;c<3;c++)b[(y*W+x)*3+c]=s[c]/ws;}}); a.swap(b); }
  pool.run(im.h,[&](int y){for(int x=0;x<im.w;x++){float fx=std::clamp((x+.5f)/q-.5f,0.f,W-1.001f),fy=std::clamp((y+.5f)/q-.5f,0.f,H-1.001f);int i=fx,j=fy;fx-=i;fy-=j;for(int c=0;c<3;c++){int k=(j*W+i)*3+c;im.c[(y*im.w+x)*3+c]+=amt*((a[k]*(1-fx)+a[k+3]*fx)*(1-fy)+(a[k+W*3]*(1-fx)+a[k+W*3+3]*fx)*fy);}}}); }
void finish(Img&im,vector<uint8_t>&o,double bloom,uint32_t seed){
  int w=im.w,h=im.h;o.resize(w*h*3);
  if(bloom>0){int q=4,W=w/q,HH=h/q;vector<float>a(W*HH*3);pool.run(HH,[&](int y){for(int x=0;x<W;x++)for(int c=0;c<3;c++){float s=0;for(int j=0;j<q;j++)for(int i=0;i<q;i++)s+=min(im.c[((y*q+j)*w+x*q+i)*3+c],6.f);a[(y*W+x)*3+c]=s/(q*q);}});
    vector<float>b=a;blur(a,W,HH,max(1,h/540));blur(b,W,HH,max(2,h/90));
    pool.run(h,[&](int y){for(int x=0;x<w;x++){float fx=std::clamp((x+.5f)/q-.5f,0.f,W-1.001f),fy=std::clamp((y+.5f)/q-.5f,0.f,HH-1.001f);int i=fx,j=fy;fx-=i;fy-=j;for(int c=0;c<3;c++){auto S=[&](vector<float>&v){int k=(j*W+i)*3+c;return(v[k]*(1-fx)+v[k+3]*fx)*(1-fy)+(v[k+W*3]*(1-fx)+v[k+W*3+3]*fx)*fy;};im.c[(y*w+x)*3+c]+=bloom*(.5f*S(a)+S(b));}}});}
  static vector<float>lut;if(lut.empty()){lut.resize(4097);for(int i=0;i<=4096;i++)lut[i]=l2s(i/4096.)*255;}
  pool.run(h,[&](int y){uint32_t r=(y+1)*2654435761u^seed*40503u;for(int x=0;x<w;x++){r^=r<<13;r^=r>>17;r^=r<<5;float g=((r&0xffff)-(float)(r>>16))/65536.f*.85f;for(int c=0;c<3;c++){float v=im.c[(y*w+x)*3+c];if(!(v>0.f))v=0;if(v>50)v=50;if(v>KN)v=KN+(1-KN)*(1-expf(-(v-KN)/(1-KN)));
    float z=min(v,1.f)*4096;int i=min((int)z,4095);float s=lut[i]+(lut[i+1]-lut[i])*(z-i);if(z<2)s=v*12.92f*255;o[(y*w+x)*3+c]=(uint8_t)std::clamp(s+g*.9f+.5f,0.f,255.f);}}});}
