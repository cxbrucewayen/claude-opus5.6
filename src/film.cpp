// "Between keyframes" — 15 s, 128 BPM, 8 bars, one take. All timing below is written in beats.
#include "core.h"
const double SPB = 60./128; const int FPS = 60, NF = 900;
static vector<float> bar;                              // the film's own colour barcode
static vector<uint8_t> thumb, mini, full; static int fullW=0, fullH=0; const int TW=640, TH=360, MW=64, MH=36;

// ---- light rigs ---------------------------------------------------------------------------------------------
static void rig(SceneU&S, V3 sun, double sunE, V3 sunC, double ang, V3 top, V3 hor, V3 bot){ put(S.sun,nrm(sun)); put(S.sunE,sunC*sunE); S.sunA=ang; put(S.top,top);put(S.hor,hor);put(S.bot,bot);
  put(S.b1,nrm(V3(-.55,.75,.45)));put(S.b1c,V3(2.3,2.25,2.2));S.b1s=.935;S.b1w=.025; put(S.b2,nrm(V3(.85,.35,.35)));put(S.b2c,V3(1.0,1.05,1.2));S.b2s=.95;S.b2w=.02; }

// ---- bars 1-2 : the line, the curve, the road ------------------------------------------------------------------
const double VH=7.2, KEY=.26, KX=5, RB=.36;           // view height, key half-size, key x, ball radius
static double easeS(double x){ return bez((x+KX)/(2*KX),.62,.02,.38,.98)*3.5-1.75; }
static double line(double x,double b){
  double u=sat((x+KX)/(2*KX)), f=0;
  if(b>1.45&&b<3.6){ double pull=.62*outP((b-1.5)/.5,2.2)*(b<2), t=max(b-2.,0.);
    for(int n=1;n<=9;n+=2){ double a=8/(PI*PI*n*n)*((n/2)%2?-1:1)*sin(n*PI*u); f-= b<2? pull*a : .62*a*cos(n*2*PI*2.*t)*exp(-(1.5+.55*n)*t); } }
  double s=spring((b-3)*SPB,2.6,.42); return f+easeS(x)*s; }
static V3 ramp(double u){ static const V3 c[]={MARI,VERM,MAG,VIO,COBALT}; double x=sat(u)*4; int i=min((int)x,3); return mix(c[i],c[i+1],smooth(0,1,x-i)); }
static void key(Slice&s,V3 p,double sc,double stx,double sty,double spin,V3 col=VERM){ s.solid(p,scl(stx,sty,1)*rotY(spin)*rotZ(PI/4)*scl(KEY*sc,KEY*sc,KEY*sc),col,.14,.28,.05); }

static void sceneA(Slice&s,double b){ SceneU&S=s.S; S.mode=0;
  double lit=smooth(3.8,4.5,b)*(1-smooth(7.3,7.47,b)); S.lit=lit; put(S.bg,itm(BLUSH));put(S.wall,BLUSH);put(S.ink,INK);
  put(S.road,mix(INK,COBALT,smooth(3.85,4.2,b))); S.y0=-3.2;S.zw=-6;S.floorR=3; S.cvY0=-3.2;S.cvW=1.15;S.cvT=mix(.05,.10,smooth(3.9,4.4,b));
  rig(S,V3(-.66,.70,.42),1.02,V3(1,.95,.88),.085,V3(.36,.36,.44),V3(.46,.40,.43),V3(.28,.20,.24));
  // split
  double x= b<1? KX*bez((b-.16)/.84,.72,0,.22,1) : KX+.20*exp(-(b-1)*6.5)*sin((b-1)*15); if(b<.16)x=0;
  S.cvX=KX+1.2;S.cvLen=max(x,.0001)+(b>1?.03*(1-smooth(3.2,3.6,b)):0)+(b>3.9?.55*smooth(3.9,4.3,b):0); s.cv.resize(1024); double ymax=-9; for(int i=0;i<1024;i++){double X=(i/1023.*2-1)*S.cvX;s.cv[i]=line(X*(x>.1?KX/x:1),b);ymax=max(ymax,(double)s.cv[i]);} S.cvY1=ymax;
  if(x<.05)S.cvW=0;
  double sp=b<1? (bez((b-.16+.02)/.84,.72,0,.22,1)-bez((b-.16-.02)/.84,.72,0,.22,1))/.04 : 0, st=1+.42*sat(sp*.42), ant=smooth(0,.15,b)*(1-smooth(.15,.24,b));
  double land=b>1?exp(-(b-1)*7)*cos((b-1)*17)*.3:0, sx=st*(1-.3*ant)*(1-land), sy=(1/sqrt(st))*(1+.28*ant)*(1+land), sc=mix(1.25,1,smooth(.1,.9,b));
  double yA=line(-KX,b), yB=line(KX,b), zk=1.55, turn=smooth(3.8,7,b)*PI*1.5;
  key(s,V3(-x,yA,zk),sc,sx,sy,turn); if(b>.16)key(s,V3(x,yB,zk),sc,sx,sy,-turn);
  // ruler and labels
  S.rulP=sat((b-1)/.8)*(b<3.7); S.rulA=1-inP((b-2.75)/.4,2);
  for(int k=0;k<2;k++){ double q=b-1.12-k*.12; if(q>0&&b<3.55){ double sl=2.2*(1-outP(q/.42,4))-2.2*inP((b-3.05-k*.08)/.35,3); s.decal(k?"kb":"ka",V3((k?1:-1)*KX,(k?yB:yA)+.68,1.7),I3(),.18,INK,sl).noshadow=1; } }
  // the word "between" is thrown up by the string
  for(int k=0;k<2;k++){ double q=(b-2.02-k*.13)*SPB; if(q>0&&b<3.75){ double X=(k?.66:-.66), r=spring(q,2.3,.36), out=inP((b-3.0-k*.1)/.42,3); double y=line(X,b); 
      double a=.22*(1-min(r,1.))*(k?-1:1)+atan((line(X+.05,b)-line(X-.05,b))/.1)*.8; s.decal(k?"jian":"zhi",V3(X*(1+.1*(1-r)),y+.66+.02,1.7),rotZ(a)*scl(1,1,1),.6,INK,2.05*(1-r)+2.05*out); } }
  // handles
  for(int k=0;k<2;k++){ double g=b>3?outBack((b-3.02)/.55,1.6):0; g*=1-inP((b-4.55)/.5,3); if(g>.01){ double L=3.3*g, d=k?-1:1, X=d*-KX, y=k?yB:yA; s.solid(V3(X+d*L/2,y,1.5),scl(L/2,.016,.016),INK,0,.4); s.solid(V3(X+d*L,y,1.5),scl(.1,.1,.1),INK,1,.3); } }
  // onion skins: forty in-betweens, spaced by the curve
  const int G=26; double uB=lin(3.98,6.45,b); uB=mix(uB,smooth(0,1,uB),.25); auto on=[&](double u,double r){ double X=mix(-4.62,4.7,u), y=line(X,b), d=(line(X+.01,b)-y)/.01, k=1/sqrt(1+d*d); return V3(X-d*k*r,y+k*r,0); };
  if(b>3.9) for(int i=0;i<G;i++){ double u=(i+.5)/G, t0=3.98+(6.45-3.98)*u; double a=spring((b-t0-.02)*SPB,3.4,.40)*(1-inP((b-6.62-u*.36)/.26,3)); if(a<.02)continue; double hop=sin(PI*sat((b-6.42-u*.36)/.42)); double r=.235*a; V3 p=on(u,r); p.y+=hop*.55; s.solid(p,scl(r,r*(1+.25*hop),r),ramp(u),1,.16,.05); }
  // hero
  double ay=kf({{3.75,0},{4.5,-16},{5.4,-34},{6.4,-50},{7.5,-58}},b), el=kf({{3.75,0},{4.6,20},{5.6,22},{6.7,13},{7.5,8}},b), lD=kf({{3.6,log(200)},{4.5,log(17)},{5.5,log(12.5)},{6.7,log(11)},{7.5,log(10.5)}},b);
  double vh=kf({{3.8,VH},{4.8,6.4},{6.6,5.2},{7.5,5.0}},b); V3 tg(kf({{3.8,0},{4.8,-1.0},{6.6,3.2},{7.5,3.6}},b),kf({{3.8,0},{4.8,-.3},{6.6,1.2},{7.5,2.0}},b),0);
  double D=exp(lD); s.orbit(tg,ay,el,D,vh/2/D,0,b>4.2&&b<7.3?.05*smooth(4.2,5.2,b):0);
  if(b>3.72){ double born=outBack((b-3.72)/.3,2.2); V3 p0=on(uB,RB); if(b<3.98)p0=mix(V3(-KX,yA,zk),p0,smooth(3.72,3.98,b))+V3(0,.5*sin(PI*lin(3.72,3.98,b)),0);
    double sq=smooth(6.5,6.92,b)*(1-smooth(6.93,7.02,b)), v=uB>0&&uB<1?.10:0; double e=inP((b-6.96)/.46,2.4); V3 cp(S.cp[0],S.cp[1],S.cp[2]),cf(S.cf[0],S.cf[1],S.cf[2]); V3 p=mix(p0-V3(0,RB*.45*sq,0),cp+cf*(RB*1.13),e); p.y+=1.1*sin(PI*sat(e))*(1-e);
    double str=(b>6.96&&b<7.3)?.3*sin(PI*lin(6.96,7.3,b)):0; double an=uB*24; s.solid(p,scl((1+.32*sq-str*.4+v)*RB*born,(1-.45*sq+str-v*.6)*RB*born,(1+.32*sq-str*.4)*RB*born)*rotZ(-an),VERM,1,.14,.05); }
}

// ---- bars 3-4 : pin field, then weight ---------------------------------------------------------------------------
const int GN=176; const V3 CC(6,0,4); const double AZF=112;     // stage centre and final azimuth for the characters
struct Hitp{double t;V3 p;double A,v,dec;}; static const Hitp HP[]={{8,V3(.5,0,.5),4.6,17,.045},{9,V3(5.5,0,-3.5),4.2,17,.05},{10,V3(9.5,0,2.5),4.2,17,.05},{11,V3(6.5,0,4.5),3.4,20,.06},{14,CC,2.6,16,.07}};
static double bottomZ(double b){ // height of the heavy character's underside
  if(b<13.62)return 26; if(b<14)return mix(26,.12,inP((b-13.62)/.38,1.9)); return .12+.22*exp(-(b-14)*9)*fabs(sin((b-14)*13)); }
static void pins(Slice&s,double b){ SceneU&S=s.S; S.gn=GN;S.cx=S.cz=1;S.bev=.055;S.prough=.34;S.pspec=.045; s.hgt.resize(GN*GN);s.hw.resize(GN*GN);s.pcol.resize(GN*GN*3);
  static const V3 C[]={COBALT,ICE,BLUSH*1.0,hex(0x451687),MARI}; float mx=-9; double by=0; (void)by;
  for(int j=0;j<GN;j++)for(int i=0;i<GN;i++){ int k=j*GN+i; double x=i-GN/2+.5,z=j-GN/2+.5,h1=hash2(i,j),h2=hash2(j+7,i+3); double flat=0,h=0,open=0; V3 c=C[0]*(.90+.2*h2);
    for(int q=0;q<5;q++){ const Hitp&P=HP[q]; double r=hypot(x-P.p.x,z-P.p.z)+ (q<4?.5*(h1-.5):.0), t=b-P.t-r/P.v; if(b<P.t||t<0)continue; double A=P.A*exp(-r*P.dec)*(q<4?.72+.56*h1:smooth(2.6,5.5,r));
      if(r<2.2&&q<4)A*=mix(1.2,1,r/2.2); double w=exp(-t*2.7)*sin(t*2*PI*1.18)*(r<1.6&&q<4?-1:1); if(q<3)h+=A*w; else if(q==3){h=h*(1-smooth(0,.55,t))+A*w*exp(-t*1.5);flat=smooth(.25,.8,t);} else {h+=A*w; open=exp(-t*2.2)*smooth(0,.03,t);} 
      if(q<4){ static const int ci[]={1,2,3,4}; V3 n=C[ci[q]]*(q==3?1:(.92+.16*h2)); c=mix(c,n,smooth(0,.09,t)); if(q==3)c=mix(c,MARI,flat);} else c=mix(MARI,VERM,smooth(0,.10,t)); }
    double base=(.55*h1-.3)*(1-flat); h+=base; double gap=.462; s.hw[k]=mix(gap,.5005,sat(flat*1.0-open*1.0)); if(flat>=.999&&open<.004)s.hw[k]=.5005; s.hgt[k]=h; mx=max(mx,(float)h); put(&s.pcol[k*3],c); }
  S.hmax=mx+.02; }

static void sceneBC(Slice&s,double b){ SceneU&S=s.S; S.mode=1; pins(s,b); put(S.bg,itm(MARI)); S.fog=.07*smooth(10.2,11.7,b);S.fogs=mix(60,30,smooth(10.2,11.7,b));
  S.lit=smooth(7.5,7.66,b)*(1-smooth(15.62,15.95,b)); double c=smooth(11,12,b);
  rig(S,mix(V3(-.75,.62,-.25),V3(sin((AZF-52)*PI/180),1.05,cos((AZF-52)*PI/180)),c),mix(1.12,.98,c),V3(1,.95,.88),.07,mix(V3(.26,.30,.46),V3(.34,.33,.31),c),mix(V3(.36,.36,.44),V3(.44,.36,.24),c),V3(.15,.15,.2));
  if(c>.5){ double a=(AZF-40)*PI/180; put(S.b1,nrm(V3(sin(a),.9,cos(a)))); double a2=(AZF+75)*PI/180; put(S.b2,nrm(V3(sin(a2),.45,cos(a2)))); }
  // camera
  double az=kf({{7.5,0},{8.1,4},{9.5,40},{11,84},{12,106},{13.2,AZF},{16,AZF}},b), el=kf({{7.5,88},{8.05,84},{9.3,44},{10.6,30},{11.8,11},{13,6.5},{14,6},{15.2,4},{16,1}},b);
  double D=kf({{7.5,25},{8,27},{9.4,25},{11,23},{12,16},{13.6,12.6},{14.15,14.4},{15.15,12.8}},b), th=tan(17*PI/180);
  V3 t(kf({{7.6,.5},{8.2,1},{9.5,5},{10.5,7},{11.5,CC.x},{16,CC.x}},b),kf({{7.5,0},{8,.3},{10,1.2},{11.4,1.6},{12.3,3.5},{13.4,3.8},{14.1,3.0}},b),kf({{7.6,.5},{8.2,.2},{9.3,-2.4},{10.3,1},{11.5,CC.z},{16,CC.z}},b));
  M3 F=rotY(AZF*PI/180); V3 f=F*V3(0,0,1), rt=F*V3(1,0,0);
  double push=inP((b-15.02)/.93,2.6); const double Z=3.35, DZ=.30; static double lx=0,ly=0; static bool got=false; if(!got){ Tex&x=T["zhong"]; double m=9; for(int j=0;j<x.h;j++)for(int i=0;i<x.w;i++){ double X=(i+.5)/x.w*2-1,Y=1-(j+.5)/x.h*2,v=x.d[j*x.w+i]+.12*fabs(X)+.05*fabs(Y); if(v<m){m=v;lx=X;ly=Y;} } got=true; }
  double yZ=bottomZ(b)+.89*Z; V3 face=V3(CC.x,yZ,CC.z)+rt*(lx*Z)+V3(0,ly*Z,0)+f*(DZ*Z);
  t=mix(t,face,smooth(0,.7,push)); D=exp(mix(log(D),log(.62),push));
  double sh=b>14?.42*exp(-(b-14)*3.4):0; for(int q=0;q<4;q++)if(b>HP[q].t)sh+=.16*exp(-(b-HP[q].t)*7); t=t+rt*(sh*vnoise(b*17,1))+V3(0,sh*vnoise(b*19,2),0); if(b>14)t.y-=.5*exp(-(b-14)*6)*cos((b-14)*9);
  double lens=b<8?0:kf({{8,.05},{9.4,.22},{11,.22},{12.4,.10},{14.8,.10},{15.4,0}},b); s.orbit(t,az,el,D,th,.02*sin(b*1.3)+sh*.05*vnoise(b*13,3),lens);
  // hero ball
  if(b<12.1){ const double R=1.15; V3 p; double sq=0,str=0; if(b<8){ V3 cp(S.cp[0],S.cp[1],S.cp[2]),cf(S.cf[0],S.cf[1],S.cf[2]); double e=inP((b-7.5)/.5,2.3); p=mix(cp+cf*(R*1.12),HP[0].p+V3(0,R*.9,0),e); str=.22*e; }
    else { int q=min((int)(b-8),3); double u=b-HP[q].t; V3 a=HP[q].p, n=q<3?HP[q+1].p:V3(a.x-4,0,a.z+9); double H=q<3?5.4:16; p=mix(a,n,q<3?u:u*1.0)+V3(0,R*.86+H*4*u*(1-u)*(q<3?1:1),0); if(q==3)p.y=R*.86+30*u-6*u*u; double ex=min(u,q<3?1-u:9.); sq=.40*exp(-ex*16); str=.24*exp(-pow((ex-.16)/.09,2)); }
    double k=1-sq+str, w=1/sqrt(k); s.solid(p-V3(0,R*sq*.9,0),scl(R*w,R*k,R*w),VERM,1,.13,.05); }
  // LIGHT: a foil balloon that is glad to be here. HEAVY: isn't.
  if(b>11.86){ const double Q=2.6, HH=.86; double g=spring((b-11.9)*SPB,1.9,.5), puff=.35+2.1*spring((b-12.02)*SPB,2.1,.34); double cy=mix(.15,4.15,outBack((b-11.95)/1.15,1.1))+.27*sin((b-12)*PI*1.15)-.55*smooth(13.42,13.8,b), sc=Q*max(g,.02); if(b<11.92)sc=Q*.02;
    double fear=smooth(13.35,13.62,b), hh=HH*sc*(1-.10*fear), top=cy+hh, bot=cy-hh, lim=bottomZ(b); if(top>lim){ top=lim; bot=max(.03,min(bot,lim-2*hh*.92)); if(lim-bot<2*hh*.999&&bot>.031)bot=max(.03,lim-2*hh*mix(1,.8,sat((cy-lim)/3+.5))); }
    double H=max((top-bot)/2,.05), k=H/(HH*sc), wide=min(pow(1/k,.75),1.80); if(b>14)wide=1.80+.25*exp(-(b-14)*7)*cos((b-14)*16);
    double free=smooth(1,.8,0)*0+sat((k-.55)/.4); double rz=(.13*sin((b-12)*PI*.95)-.05+.035*fear*sin(b*78))*free, ry=(.50*sin((b-11.8)*PI*.62)+.12)*free; 
    M3 m=F*rotZ(rz)*rotY(ry)*scl(sc*wide,H/HH,sc*min(wide,1.25)); Glyph&gl=s.glyph("qing",V3(CC.x,(top+bot)/2,CC.z),m,MAG,.5,0); gl.kind=1; gl.u=T["qing_u"].d.data(); gl.usc=puff*mix(1,.8,1-sat(k)); gl.rough=.13; gl.spec=.10; }
  if(b>14&&b<15.7){ // what is left of LIGHT
    for(int i=0;i<30;i++){ double a=i*2.39996+.4, u=b-14, sp=5.5+8.5*hash1(i+1), vy=9+13*hash1(i+40), g=19, R=.13+.22*hash1(i+80), x=2.6+sp*(1-exp(-u*1.5))/1.5, y=R+vy*u-g*u*u; double tl=vy/g; if(u>tl){ double w=u-tl, v2=vy*.42; y=R+max(0.,v2*w-g*w*w); }
      double st=min(.35,fabs(vy-2*g*u)*.012); s.solid(V3(CC.x,y,CC.z)+rt*(cos(a)*x)+f*(sin(a)*x*.75+.9),scl(R*(1-st*.4),R*(1+st),R*(1-st*.4)),i%4==0?COBALT:i%4==2?ICE:MAG,1,.13,.06); } }
  if(b>13.5){ double tilt=b>14?.055*exp(-(b-14)*3.2)*sin((b-14)*10.5):.03*(1-smooth(13.6,14,b)), sq=b>14?.07*exp(-(b-14)*11):-.10*smooth(13.7,13.95,b); M3 m=F*rotZ(tilt)*scl(Z*(1+sq*.7),Z*(1-sq),Z);
    Glyph&g=s.glyph("zhong",V3(CC.x,bottomZ(b)+.89*Z*(1-sq),CC.z),m,INK*.75,DZ,.028); g.rough=.42; g.spec=.035; }
}

// ---- bar 5 : light through glass -----------------------------------------------------------------------------------
static void sceneD(Slice&s,double b){ SceneU&S=s.S; S.mode=2; S.maxe=14; S.maxd=1; put(S.bg,itm(INK));put(S.wall,INK*.8);S.prough=.16;S.pspec=.05;S.y0=-2.35;
  put(S.sun,V3(0,1,0));put(S.sunE,V3(0,0,0)); V3 a=INK*.55; put(S.top,a);put(S.hor,INK*.9);put(S.bot,INK*.3); S.lit=1; S.fog=.05;S.fogs=15;
  double off=1-smooth(20.0,20.7,b), rim=smooth(16.0,16.4,b);
  put(S.b1,nrm(V3(-.5,.8,.35)));put(S.b1c,V3(2.6,2.6,3.)*rim);S.b1s=.93;S.b1w=.02; put(S.b2,nrm(V3(.9,.25,.45)));put(S.b2c,mix(BLUSH,ICE,.3)*(2.2*rim));S.b2s=.955;S.b2w=.012;
  double fl=b<16.02?0:(b<16.12?1.2:(b<16.2?.25:(b<16.3?1.3:.9+.5*exp(-(b-16.3)*2)))); fl*=1+.18*exp(-fmod(b,1.)*5);
  if(fl*off>.004){ Glyph&g=s.glyph("guang",V3(0,.95,-5.6),scl(3.15,3.15,3.15),mix(ICE,BLUSH,.12),.05,.012); g.emi=1.32*fl*off+.0001; if(g.emi==1)g.emi=1.001; }
  static const V3 bc[]={VERM,MARI,COBALT,MAG,VIO,VERM}; for(int i=0;i<6;i++){ double q=spring((b-16.9-i*.09)*SPB,1.7,.5)*off; if(q<.01)continue; double sd=i<3?-1:1; int j=i%3; double X=sd*(4.1+j*1.15), w=.16; s.solid(V3(X,.9,-6.2-.5*j),scl(w,3.6*q,.05),bc[i],.3).emi=1.7*(1+.25*exp(-fmod(b,1.)*4)); }
  // liquid beads burst, orbit, merge into a sphere -> ring -> cube -> key
  double m1=spring((b-17)*SPB,2.,.42), m2=spring((b-18)*SPB,2.,.42), out=1-smooth(16.75,17.05,b); (void)out;
  S.w0=max(0.,1-m1); S.w1=m1*(1-m2); S.w2=m2; if(b>17.95&&S.w0<.02)S.w0=0; if(b>18.95)S.w1=0,S.w2=1; double sum=S.w0+S.w1+S.w2; S.w0/=sum;S.w1/=sum;S.w2/=sum;
  double grow=spring((b-16.05)*SPB,1.6,.5); S.gs=1.5*max(.02,grow)*(1+.05*exp(-fmod(b,1.)*6)); S.gk=.55; S.ior=1.42;S.disp=.11; put(S.gtint,V3(.05,.035,.02));
  double cx=kf({{16,0},{16.6,-1.5},{17.5,1.35},{18.5,-1.0},{19.3,0},{20,0}},b), cy=kf({{16,.7},{17,.9},{18.2,.75},{19.3,.35},{19.95,0}},b); put(S.gc,V3(cx,cy,0));
  double lock=ioP((b-18.9)/.9,3), yaw=(b-16)*1.35+.9*ioP(b-17.2,3)+.8*ioP(b-18.1,3), pit=.55*sin((b-16)*1.5)+.35;
  M3 free=rotY(yaw)*rotX(pit)*rotZ(.4*b); // slerp-ish: blend columns then orthonormalise towards the key pose
  M3 tgt=rotZ(PI/4); V3 c0=nrm(mix(free.c[0],tgt.c[0],lock)),c1=mix(free.c[1],tgt.c[1],lock); c1=nrm(c1-c0*dot(c0,c1)); V3 c2=cross(c0,c1); put(S.gr,c0);put(S.gr+3,c1);put(S.gr+6,c2);
  S.nb=0; for(int i=0;i<7;i++){ double q=outP((b-16.05-.02*i)/.7,3.2), back=ioP((b-18.55-.05*i)/.6,3); double an=i*2.399+b*(1.1+.12*(i%3)), e=.5*sin(i*1.7+b*.8), R=(2.55+.35*sin(i*2.1))*q*(1-back); double r=(.20+.13*hash1(i+3))*(1-smooth(.75,1,back)); if(r<.02||q<.01)continue; int k=S.nb++; S.balls[k*4]=cx+R*cos(an)*cos(e);S.balls[k*4+1]=cy+R*sin(an)*.82;S.balls[k*4+2]=R*sin(e)*1.1; S.balls[k*4+3]=r; }
  double az=kf({{16,-9},{17.5,10},{19,-5},{19.8,0}},b), el=kf({{16,5},{18,2.5},{19.8,0}},b), D=kf({{16,12.2},{16.5,11.2},{18.5,10.4},{20,10.0}},b); V3 t(0,kf({{16,.7},{18.5,.6},{19.8,0}},b),0); s.orbit(t,az,el,D,tan(18*PI/180));
}

// ---- bar 6 : endless keys ----------------------------------------------------------------------------------------------
const int NL=9; const double DIA=KEY*1.25*sqrt(2.)/(VH/2);
static void zoomU(ZoomU&U,double b){ double x=b-20; U.b=x; auto seg=[&](double a,double p,double q,double e){double u=sat(x-a);return mix(p,q,mix(u,ioP(u,2.2),e));};
  double z= x<0? -3.2*(1-outP((x+.42)/.42,2.4))+.18*sin(PI*sat((x+.42)/.42)) : x<1? seg(0,0,2,.55) : x<2? seg(1,2,4,.55) : x<3? seg(2,4,6.6,.4) : 6.6+3.4*bez((x-3)/.9,.35,.45,.25,1);
  U.Z=z; U.rot=0; V3 p[]={BLUSH,INK,COBALT,VERM,MARI,ICE,DEEP}; for(int i=0;i<7;i++)put(U.pal+i*3,p[i]); U.kuai=T["kuai"].d.data();U.kw=T["kuai"].w;U.kh=T["kuai"].h; }

// ---- bar 7 : nine hundred frames -------------------------------------------------------------------------------------------
const int WG=48; static double dispf(double b){ return (b-24)*SPB*FPS; }
static void sceneF(Slice&s,double b){ SceneU&S=s.S; S.mode=3; S.gn=WG;S.cx=16./9;S.cz=1;S.bev=.02;S.prough=.5;S.pspec=.03; put(S.bg,itm(BLUSH));put(S.side,INK*1.6); S.thumb=thumb.data();S.tw=TW;S.th=TH;S.full=full.empty()?nullptr:full.data();S.fw=fullW;S.fh=fullH;S.cell0=(WG/2)*WG+WG/2;
  s.hgt.assign(WG*WG,-.0);s.hw.assign(WG*WG,.5005);s.pcol.assign(WG*WG*3,0);s.cf.assign(WG*WG,-1); double tilt=kf({{24.62,0},{25.4,1},{26.05,1},{26.84,0}},b), mx=-9; int f0=(int)floor(dispf(b)+1e-6);
  for(int j=0;j<WG;j++)for(int i=0;i<WG;i++){ int k=j*WG+i,cx=i-WG/2,cz=j-WG/2; put(&s.pcol[k*3],BLUSH); bool in=cx>=-15&&cx<15&&cz>=-15&&cz<15; double h=-1.2*tilt;
    if(in){ int n=(cz+15)*30+cx+15; s.cf[k]=((n-465+f0)%NF+NF)%NF; double r=hypot((cx+.5)*16/9.,(cz+.5)); double h1=hash2(i,j); double w=0; for(int q=0;q<3;q++){ double t=b-(24.95+q*.5)-r/22; if(t>0)w+=(q==1?3.0:2.3)*exp(-t*2.8)*sin(t*2*PI*1.25); } h=tilt*(w+.5*h1); s.hw[k]=mix(.5005,.478,smooth(24.2,24.7,b)*(1-smooth(26.55,26.88,b))); }
    s.hgt[k]=h; mx=max(mx,h); } S.hmax=mx+.01;
  rig(S,V3(-.6,.8,.35),1.0,V3(1,.96,.9),.09,V3(.36,.35,.4),V3(.42,.36,.4),V3(.22,.17,.2)); S.lit=smooth(24.6,25.0,b)*(1-smooth(26.6,26.86,b));
  double z=kf({{24,0},{24.12,-.012},{24.42,.30},{25.0,2.22},{25.5,2.52},{26.1,2.72},{26.88,log(30)}},b), vh=exp(z); V3 c0(8/9.,0,.5); double w=1-smooth(24.3,25.2,b); double th=tan(15*PI/180), D=vh/2/th;
  V3 t=V3(c0.x*w,0,c0.z*w)+V3(kf({{24.7,-3},{26.8,4.5}},b)*tilt,.6*tilt,5.2*tilt); s.orbit(t,kf({{24.6,-40},{26.8,-22}},b)*tilt,90-55*tilt,D,th,-.04*tilt,.010*D*tilt);
}
static void sort2d(Img&im,double t0,double dt,int ns){ // cells peel off the wall and file themselves into the timeline, in order
  int W=im.w,H=im.h; double U=H/VH; vector<vector<float>> acc(ns); pool.run(ns,[&](int s){ vector<float>&A=acc[s]; A.resize(W*H*3); V3 bg=itm(BLUSH); for(int i=0;i<W*H;i++)put(&A[i*3],bg);
    double b=t0+dt*(s+.5)/ns, jx=hash1(s*1.7),jy=hash1(s*2.9+4); double fd=dispf(26.9); struct R{double x,y,w,h;int f;double q;}; vector<R> r(NF);
    for(int n=0;n<NF;n++){ int f=((n-465+(int)floor(fd))%NF+NF)%NF; double gx=(n%30+.5)*W/30.,gy=(n/30+.5)*H/30., ex=W/2+((f+.5)/NF*2-1)*KX*U, ey=H/2-.85*U; double dl=.34*(f/900.)+.05*hash1(n); double q=(b-26.92-dl)/.62; double qx=bez(q,.55,0,.15,1), qy=bez(q,.7,0,.2,1), qs=bez(q,.4,0,.1,1);
      double bulge=sin(PI*sat(q)); r[n]={mix(gx,ex,qx),mix(gy,ey,qy)-bulge*H*.05*((n%30-15)/15.),mix(W/30.,2*KX*U/NF*1.06,qs),mix(H/30.,.84*U*(1+.35*sin(PI*lin(.55,1,q))),qs*.85+.15*qy),f,q}; }
    vector<int> o(NF); for(int i=0;i<NF;i++)o[i]=i; std::sort(o.begin(),o.end(),[&](int a,int c){return r[a].q<r[c].q;}); // least advanced underneath
    for(int n:o){ R&c=r[n]; int x0=max(0,(int)ceil(c.x-c.w/2-jx)),x1=min(W-1,(int)floor(c.x+c.w/2-jx-1e-9)),y0=max(0,(int)ceil(c.y-c.h/2-jy)),y1=min(H-1,(int)floor(c.y+c.h/2-jy-1e-9)); double nar=sat((c.w-3)/12); const uint8_t*m=&mini[(size_t)c.f*MW*MH*3]; static float l[256]; static bool li=false; if(!li){for(int i=0;i<256;i++)l[i]=itm(s2l(i/255.));li=true;}
      for(int y=y0;y<=y1;y++){ int v=min(MH-1,(int)((y+jy-c.y+c.h/2)/c.h*MH)); for(int x=x0;x<=x1;x++){ int u=min(MW-1,(int)((x+jx-c.x+c.w/2)/c.w*MW)); for(int k=0;k<3;k++)A[(y*W+x)*3+k]=mix(itm(bar[c.f*3+k]),l[m[(v*MW+u)*3+k]],nar); } } } });
  pool.run(H,[&](int y){for(int i=y*W*3;i<(y+1)*W*3;i++){float v=0;for(int s=0;s<ns;s++)v+=acc[s][i];im.c[i]=v/ns;}}); }

// ---- bar 8 : signature ----------------------------------------------------------------------------------------------------------
static void sceneG(Slice&s,double b){ SceneU&S=s.S; S.mode=0;S.lit=0;put(S.bg,itm(BLUSH));put(S.wall,BLUSH);put(S.ink,INK);S.y0=-60;S.zw=-6;S.floorR=3;S.cvW=0;
  double x=KX*(1-inP((b-29.5)/.5,3.2))*(b<29.5?1:1)+(b>29.2&&b<29.5?.16*sin(PI*lin(29.2,29.5,b)):0); if(b>=30)x=0; double hit=b-28; S.cvX=KX;S.cvLen=max(x-.001,.0001);S.barH=.42*(1+.45*exp(-hit*7)*cos(hit*15))*(1+.5*smooth(29.6,29.98,b));S.barA=.85;S.bar=bar.data();S.barN=NF; if(b>=30)S.barH=0; s.cv.assign(4,-50.f);
  s.orbit(V3(0,0,0),0,0,200,VH/2/200);
  double land=b>30?exp(-(b-30)*6)*cos((b-30)*17)*.42:0, p=outBack((b-27.98)/.34,2.6), v=b>29.5&&b<30?sat((b-29.6)/.4)*.35:0, sc=b<30?p:1.25+.75*exp(-(b-30)*5.5)*cos((b-30)*13); V3 z(0,.85,1.5);
  if(b<30){ key(s,V3(-x-.0,z.y,z.z),1.0*sc,1+v,1-v*.4,0); key(s,V3(x,z.y,z.z),1.0*sc,1+v,1-v*.4,0); } else s.solid(z,scl(1-land,1+land,1)*rotZ(PI/4-PI/2*outBack((b-31)/.5,1.9))*scl(KEY*sc,KEY*sc,KEY*sc),VERM,.14);
  for(int i=0;i<10;i++){ double q=(b-28.02-i*.075)*SPB; if(q<=0)continue; double r=spring(q,2.1,.52); double X=(i-4.5)*.98+.15; double wv=b-30-fabs(X)/11; double j=wv>0?.20*exp(-wv*5)*sin(wv*12):0; char n[8]; snprintf(n,8,"c%d",i); s.decal(n,V3(X,-.64+j,1.6),rotZ(.10*(1-r)),.57,INK,2.05*(1-r)); }
  { double q=(b-29.0)*SPB; if(q>0)s.decal("sig",V3(0,-1.74,1.6),I3(),.20,INK,2.1*(1-spring(q,2.,.7))); }
}

// ---- driver --------------------------------------------------------------------------------------------------------------------------
static vector<uint8_t> readppm(const string&f,int&w,int&h){ FILE*p=fopen(f.c_str(),"rb"); if(!p)return{}; int m; if(fscanf(p,"P6 %d %d %d",&w,&h,&m)!=3){fclose(p);return{};} fgetc(p); vector<uint8_t> d(w*h*3); if(fread(d.data(),1,d.size(),p)!=d.size())d.clear(); fclose(p); return d; }
static void loadthumbs(const string&dir){ thumb.assign((size_t)NF*TW*TH*3,0);mini.assign((size_t)NF*MW*MH*3,0);bar.assign(NF*3,0); vector<char> ok(NF,0);
  pool.run(NF,[&](int f){ char n[32];snprintf(n,32,"/%04d.ppm",f);int w,h;auto d=readppm(dir+n,w,h);if(d.empty())return;ok[f]=1; auto box=[&](uint8_t*o,int W,int H){for(int y=0;y<H;y++)for(int x=0;x<W;x++){int x0=x*w/W,x1=max(x0+1,(x+1)*w/W),y0=y*h/H,y1=max(y0+1,(y+1)*h/H);for(int c=0;c<3;c++){int s=0;for(int j=y0;j<y1;j++)for(int i=x0;i<x1;i++)s+=d[(j*w+i)*3+c];o[(y*W+x)*3+c]=s/((x1-x0)*(y1-y0));}}};
    box(&thumb[(size_t)f*TW*TH*3],TW,TH);box(&mini[(size_t)f*MW*MH*3],MW,MH); double a[3]={0,0,0};for(int i=0;i<MW*MH;i++)for(int c=0;c<3;c++)a[c]+=s2l(mini[((size_t)f*MW*MH+i)*3+c]/255.);for(int c=0;c<3;c++)bar[f*3+c]=a[c]/(MW*MH); });
  for(int f=0;f<NF;f++)if(!ok[f]){ int g=f%600; for(int k=0;k<900&&!ok[g];k++)g=(g+1)%NF; if(!ok[g])break; memcpy(&thumb[(size_t)f*TW*TH*3],&thumb[(size_t)g*TW*TH*3],TW*TH*3);memcpy(&mini[(size_t)f*MW*MH*3],&mini[(size_t)g*MW*MH*3],MW*MH*3);for(int c=0;c<3;c++)bar[f*3+c]=bar[g*3+c]; }
  // the wall only shows the film so far (no spoilers): bars 7-8 borrow the pictures of bars 5-6, the barcode keeps every frame's true colour
  for(int f=675;f<NF;f++){memcpy(&thumb[(size_t)f*TW*TH*3],&thumb[(size_t)(f-225)*TW*TH*3],TW*TH*3);memcpy(&mini[(size_t)f*MW*MH*3],&mini[(size_t)(f-225)*MW*MH*3],MW*MH*3);} }
int main(int ac,char**av){ // film <assets> <outdir> <scale> <spp> <from> <to> <step> [thumbdir]
  string as=av[1],out=av[2];double sc=atof(av[3]);int spp=atoi(av[4]),f0=atoi(av[5]),f1=atoi(av[6]),st=atoi(av[7]);int W=(int)round(1920*sc/2)*2,H=(int)round(1080*sc/2)*2; maketab();
  { std::ifstream m(as+"/meta.txt");string n;int w,h;while(m>>n>>w>>h){Tex&t=T[n];t.w=w;t.h=h;t.d.resize(w*h);std::ifstream b(as+"/"+n+".bin",std::ios::binary);b.read((char*)t.d.data(),w*h*4);} }
  vector<int> todo; if(const char*L=getenv("FRAMES")){char*e=(char*)L;while(*e){todo.push_back(strtol(e,&e,10));while(*e==' ')e++;}} else for(int f=f0;f<f1;f+=st)todo.push_back(f);
  bool need=false;for(int f:todo)need|=f>=675; if(need)loadthumbs(ac>8?av[8]:out);
  Img im(W,H);vector<uint8_t>o; const double shutter=.55;
  for(int f:todo){ auto T0=std::chrono::steady_clock::now(); double b=f/(double)FPS/SPB, db=shutter/FPS/SPB; char fn[256];snprintf(fn,256,"%s/%04d.ppm",out.c_str(),f); double bloom=0; bool dn=true; auto rows=[&](const std::function<void(int,int)>&g){int R=8;pool.run((H+R-1)/R,[&](int k){g(k*R,min(H,(k+1)*R));});};
    auto zoom=[&]{ int n=max(spp,32); vector<ZoomU>U(n);for(int i=0;i<n;i++)zoomU(U[i],b+db*(i+.5)/n); rows([&](int a,int c){zoom_rows(U.data(),n,TAB.data(),W,H,a,c,NL,DIA,im.c.data());}); };
    if(b>=21&&b<24){ zoom(); dn=false; }
    else if(b>=26.9&&b<28){ sort2d(im,b,db,24); dn=false; }
    else { int n=spp; bool flat=b<3.7||b>=28||(b>=24&&b<24.55); if(flat){n=max(spp,24);dn=false;} if(b>13.55&&b<14.02)n=64; if(b>7.45&&b<8.02)n=max(n,40);
      if(b>=24&&b<28){ int fr=(int)floor(dispf(b)+1e-6); char p[256];snprintf(p,256,"%s/%04d.ppm",ac>8?av[8]:out.c_str(),fr);full=readppm(p,fullW,fullH);if(fullW<1280)full.clear(); }
      vector<Slice> s(n); pool.run(n,[&](int i){ double t=b+db*(i+.5)/n; Slice&x=s[i]; if(b<7.5)sceneA(x,min(t,7.4999)); else if(b<16)sceneBC(x,min(t,15.9999)); else if(b<21)sceneD(x,t); else if(b<28)sceneF(x,min(t,27.)); else sceneG(x,t); x.done(); });
      vector<SceneU> u(n);for(int i=0;i<n;i++)u[i]=s[i].S; if(b>=16&&b<21)bloom=.10;
      rows([&](int a,int c){render_rows(u.data(),n,TAB.data(),W,H,a,c,f+1,im.c.data(),im.a.data(),im.n.data());});
      if(dn)denoise(im); if(b>=16&&b<21)shafts(im,.5,.36,.46*(1-smooth(20.,20.6,b))); if(b>=19.58&&b<21)zoom(); }
    finish(im,o,bloom,f+1); FILE*p=fopen(fn,"wb");fprintf(p,"P6\n%d %d\n255\n",W,H);fwrite(o.data(),1,o.size(),p);fclose(p);
    printf("%d b=%.2f %.2fs\n",f,b,std::chrono::duration<double>(std::chrono::steady_clock::now()-T0).count());fflush(stdout); }
}
