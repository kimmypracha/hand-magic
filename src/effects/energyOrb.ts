// GPU energy orb (white-hot core, bloom, lens streak, haze, wisps and sparks), and everything that
// happens to the room itself: dust, mirrors, smoke, and light from the other spells.
// One full-screen fragment shader drawn over the (optional) camera image.
import type { Cover, Pt } from "../lib/gestures";
import { CUT_H, CUT_W } from "../lib/person";

export const ORB_COLORS = {
  crimson: [1.0, 0.1, 0.16],
  ember: [1.0, 0.42, 0.08],
  azure: [0.18, 0.62, 1.0],
  violet: [0.62, 0.25, 1.0],
  emerald: [0.12, 1.0, 0.45],
} as const;
export type OrbColor = keyof typeof ORB_COLORS;

const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FS = `#version 300 es
precision highp float;
uniform vec2 uRes,uP,uOff,uDisp;uniform float uT,uPow,uChg,uVid,uZoom,uLit,uDust,uMir,uClo,uTime,uCut,uOpen,uShat;uniform float uVoid;uniform vec4 uHand[2],uArm[2],uReach[2],uWave;uniform vec3 uHole;uniform sampler2D uPer;uniform vec3 uCol;uniform sampler2D uTex;
out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
// Camera colours, dimmed and nearly grey so effects stand out.
vec3 tone(vec3 v){float l=dot(v,vec3(.3,.59,.11));
 vec3 c=mix(vec3(l),v,.35)*.42;
 return mix(c,vec3(.12,1.,.45)*l*.6+c*.25,uTime);}
vec2 spot(vec2 s){vec2 tc=(s-uOff)/uDisp;tc.x=1.-tc.x;return tc;}
vec3 cam(vec2 s){return tone(texture(uTex,spot(s)).rgb);}
// The snap. Returns the room; people crumble to ash, grain by grain, and blow away.
float leaving(vec2 s){return uDust*2.-fbm(s/uRes.y*6.)*.6-smoothstep(.15,.85,s.x/uRes.x)*.85-.12;}
float person(vec2 s){return uCut>.5?smoothstep(.35,.65,texture(uPer,spot(s)).a):1.;}
vec3 dusted(vec2 s){
 vec3 room=cam(s), behind=uCut>.5?tone(texture(uPer,spot(s)).rgb):vec3(.02,.012,.03);
 float me=person(s), g=leaving(s), grain=h(floor(s/(uRes.y/420.)));
 // Skin and clothes turn to ash just before they go.
 vec3 ash=vec3(.62,.5,.4)*(dot(room,vec3(.33))*1.5+.03)*(.55+.9*grain);
 room=mix(room,ash,me*smoothstep(-.22,-.03,g)*.9);
 room=mix(room,behind,me*smoothstep(-.02,.03,g+(grain-.5)*.12));
 // Flakes of two sizes drift up and away from where they came.
 for(int i=0;i<2;i++){float fi=float(i);
  vec2 cell=floor(s/(uRes.y/(300.-110.*fi)));float k=h(cell+fi*17.);
  for(int j=1;j<4;j++){float d=float(j)*.11+.05*k;
   vec2 from=s+vec2(-d*(.7+.6*k),d*(.35+.5*h(cell+3.)))*uRes.y+vec2(0.,sin(s.x*.02+uT*2.)*10.);
   float was=leaving(from), off=abs(was-d*.9);
   if(off<.055&&k>.80+.05*float(j)-.04*fi)room=mix(room,cam(from)*1.5*vec3(1.1,.92,.75)+vec3(.05,.03,.015),person(from)*(1.-float(j)*.2));}}
 return room+vec3(1.,.45,.12)*me*exp(-abs(g)*60.)*.22*step(.55,grain)*smoothstep(0.,.04,uDust);}
// The Void: darkness pours out of the person and swallows the room. Open hands push it further,
// a wave rolls out from a sweeping hand, and the person becomes a black shape with a cold rim.
float mipMask(vec2 s,float lod){return textureLod(uPer,spot(s),lod).a;}
vec3 voided(vec2 s,vec3 room,float t){
 vec2 u=s/uRes.y;
 // Near the person: the cut-out blurred more and more. Without one, a shape in the middle stands in.
 float near,me;
 if(uCut>.5){near=mipMask(s,2.)*.45+mipMask(s,3.5)*.45+mipMask(s,5.)*.55;me=person(s);}
 else{vec2 c=(s-vec2(.5*uRes.x,.95*uRes.y))/uRes.y;near=exp(-dot(c*vec2(1.6,1.),c*vec2(1.6,1.))*3.);me=smoothstep(.62,.7,near);}
 vec2 w=vec2(fbm(u*2.2+vec2(0.,t*.12)),fbm(u*2.2+vec2(4.1,-t*.1)));
 float smoke=fbm(u*3.+w*2.2-vec2(0.,t*.18));
 // Thickest round the person, thinning out to wisps and pockets of light at the edges of the room.
 float k=near*1.3+(smoke-.5)*.7+uVoid*.4-.75;
 for(int i=0;i<2;i++){float r=length(s-uReach[i].xy)/max(uReach[i].z,1.);
  k+=uReach[i].w*uVoid*(exp(-r*.3)*.8+exp(-r*.1)*.12);}
 if(uWave.w>.001){vec2 wc=uWave.xy;float r=length(s-wc)/uRes.y,R=uWave.z/uRes.y;
  float band=exp(-pow((r-R)/(.07+.1*smoke),2.));
  k+=uWave.w*(band*1.3+step(r,R)*.45);}
 float ink=smoothstep(-.03,.05,k);
 // Outside, the room stands out a little more, so the black creeping over it can be seen.
 room*=1.+.45*uVoid*(1.-ink);
 // Inside: black like spilled ink, with slow smoke only a shade lighter.
 vec3 deep=vec3(.004,.003,.01)+vec3(.03,.035,.075)*pow(smoke,3.)*1.4*smoothstep(.1,.6,k);
 room=mix(room,deep,ink);
 // Wisps break off the edge and drift.
 float wisp=exp(-abs(k-.02)*22.)*smoothstep(.45,.75,fbm(u*7.-t*.3));
 room*=1.-wisp*.6*uVoid;
 // The person: a black shape, its outline catching cold light.
 float rim=uCut>.5?clamp(abs(mipMask(s,1.)-mipMask(s,0.))*5.+me*(1.-me)*3.,0.,1.):0.;
 room=mix(room,vec3(.004,.004,.01)+room*.05,me*uVoid*.92)+vec3(.55,.68,1.)*rim*uVoid*.55;
 return room;}
// Through the portal: snowy mountains under the stars.
vec3 elsewhere(vec2 p,float t){
 float y=p.y, x=p.x*1.1+sin(t*.05)*.2;
 vec3 c=mix(vec3(.95,.5,.28),vec3(.16,.2,.46),smoothstep(-.25,.45,y));
 c=mix(c,vec3(.03,.05,.17),smoothstep(.3,1.,y));
 vec2 sc=floor(vec2(x,y)*42.);float st=h(sc);
 c+=step(.965,st)*smoothstep(.05,.5,y)*(.5+.5*sin(t*3.+st*90.))*exp(-dot(fract(vec2(x,y)*42.)-.5,fract(vec2(x,y)*42.)-.5)*30.);
 c+=vec3(1.,.95,.85)*(smoothstep(.135,.12,length(p-vec2(.38,.52)))*.9+.05/(length(p-vec2(.38,.52))+.12));
 for(int i=0;i<3;i++){float fi=float(i),u=x*(1.3+fi*.5)+fi*7.3;
  float ridge=.22-fi*.27+(fbm(vec2(u*1.7,fi*3.))-.5)*(1.-fi*.18)+abs(fract(u*.9)-.5)*.2;
  if(y<ridge){float depth=ridge-y, face=n(vec2(u*9.+depth*13.,depth*7.));
   vec3 rock=mix(vec3(.2,.2,.36),vec3(.035,.045,.1),fi*.5);
   vec3 snow=mix(vec3(.95,.72,.66),vec3(.34,.42,.66),smoothstep(.25,.7,face))*(1.-fi*.28);
   c=mix(rock,snow,smoothstep(.34+.12*fi,.0,depth+face*.2-.05));}}
 return c*.8;}
// Mirror dimension: space folds over itself three times, each fold turning a little, with light in the creases.
vec3 mirrored(vec2 s,float t){
 vec2 q=(s-.5*uRes)/uRes.y*2.1; float crease=0.,shade=1.;
 for(int i=0;i<3;i++){float fi=float(i),b=.42*sin(t*.16+fi*1.9)+.35*fi;
  q=mat2(cos(b),-sin(b),sin(b),cos(b))*q;
  crease+=(exp(-abs(q.x)*90.)+exp(-abs(q.y)*90.))*(1.-fi*.25);
  shade*=q.x*q.y>0.?1.:.8; // every other facet a bit darker, like cut glass
  q=abs(q)-vec2(.62,.4)/(1.+fi*.55);}
 vec2 src=abs(mod(q*.95+.5*uRes/uRes.y,2.*uRes/uRes.y)-uRes/uRes.y);
 return cam(uRes-src*uRes.y)*1.7*shade+vec3(1.,.62,.25)*crease*.4;}
// The mirror dimension breaks: cracks run out from the middle, then the pieces tumble towards you and fall.
// Each piece is a cell of an uneven grid. For every pixel, find the nearest piece that covers it.
vec2 site(vec2 c){return c+.5+(vec2(h(c),h(c+19.7))-.5)*.85;}
vec3 shattered(vec2 s,vec3 room,float t){
 const float N=5.; float unit=uRes.y/N; vec2 u=s/unit,mid=.5*uRes/unit;
 float crack=smoothstep(0.,.16,uShat),fall=max(0.,uShat-.14)*1.9,top=-1.,edge=9.; vec2 at=u; vec3 look=vec3(0.); bool hit=false;
 int cols=int(ceil(uRes.x/unit))+1;
 for(int j=-1;j<=int(N);j++)for(int i=-1;i<=cols;i++){
  vec2 c=vec2(float(i),float(j)),q0=site(c); float a=h(c+3.1),b=h(c+8.3);
  float tt=max(0.,fall-length(q0-mid)*.045-a*.28);
  vec2 away=normalize(q0-mid+.01);
  vec2 v=u-q0-away*tt*(1.4+2.2*b)-vec2(0.,tt*tt*8.-tt*1.5*a);
  float big=1.+tt*.7; if(dot(v,v)>1.7*big*big)continue;
  float turn=(b-.5)*tt*5.,tip=cos(tt*(2.+5.*a)),tilt=a*3.14159;
  v=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*v/big;
  // Tumbling: squashed along a slanted line as it turns edge-on.
  vec2 ax=vec2(cos(tilt),sin(tilt)); float along=dot(v,ax); v+=ax*(along/max(abs(tip),.07)-along);
  vec2 q=q0+v; float e=9.;
  for(int m=-1;m<=1;m++)for(int k=-1;k<=1;k++){if(m==0&&k==0)continue;
   vec2 q1=site(c+vec2(float(k),float(m)));e=min(e,dot(.5*(q0+q1)-q,normalize(q1-q0)));}
  float depth=tt+a*.01;
  if(e<0.||depth<top)continue;
  top=depth;edge=e;at=q;hit=true;look=vec3(tt,tip,a);}
 if(!hit)return room;
 float tt=look.x,moving=smoothstep(0.,.05,tt);
 // Once loose, each piece reflects from its own angle and catches the light as it turns.
 vec2 src=(at+(vec2(look.z,h(vec2(look.z,2.)))-.5)*.5*moving)*unit;
 vec3 glass=mix(cam(clamp(src,vec2(0.),uRes)),mirrored(src,t),uMir);
 float glint=pow(abs(sin(look.y*2.6+look.z*9.+dot(at,vec2(.5,.35)))),24.)*moving;
 float seen=step(length(at-mid),crack*length(mid)*1.15);
 float rim=exp(-edge*mix(70.,38.,moving))*seen;
 glass=glass*(1.+.35*moving*(look.z-.3))+vec3(.75,.88,1.)*(rim*(.8+.7*moving)+glint*.6)+vec3(.5,.65,.8)*.06*moving;
 return glass;}
// Chaos magic: red smoke that curls round the hands and trails behind them, fine threads of light, and a burning palm.
float seg(vec2 p,vec2 b){float k=clamp(dot(p,b)/max(dot(b,b),1e-4),0.,1.);return length(p-b*k);}
vec3 smoky(vec2 q,float body,float swirl,float t,float seed){
 if(body<.012)return vec3(0.);
 float a=swirl+t*.25; vec2 w=mat2(cos(a),-sin(a),sin(a),cos(a))*q+seed;
 vec2 warp=vec2(fbm(w*.9+vec2(t*.3,0.)),fbm(w*.9+vec2(5.2,1.3-t*.35)))-.5;
 vec2 m=w*1.15+warp*3.4; float f=fbm(m+vec2(0.,t*.4)),g=n(m*3.1+warp*5.-t*.9)*.6+n(m*6.7-t*1.3)*.4;
 float cloud=smoothstep(.3,.78,f),thread=exp(-abs(f-.5)*46.),fine=exp(-abs(g-.5)*24.)*smoothstep(.3,.6,f);
 vec3 rose=mix(uCol,vec3(1.,.62,.6),.55);
 vec3 deep=uCol*uCol;
 return deep*cloud*body*1.25+deep*body*.22+rose*thread*body*(.35+.95*body)+rose*fine*body*body*.6;}
vec3 hexed(vec2 fc,float t){
 vec3 c=vec3(0.),hot=mix(uCol,vec3(1.,.86,.84),.75);
 for(int i=0;i<2;i++){float k=uHand[i].w; if(k<.01)continue;
  vec2 q=(fc-uHand[i].xy)/uHand[i].z; float d=length(q); if(d>9.)continue;
  float seed=float(i)*13.7,beat=.85+.3*n(vec2(t*5.,seed));
  vec2 arm=uArm[i].xy*2.4,lag=uArm[i].zw/uHand[i].z;
  float da=seg(q,arm),dl=seg(q,lag);
  float body=max(max(exp(-d*d*.42),exp(-da*da*2.6)*.75),exp(-dl*dl*1.7)*.85*smoothstep(0.,.7,length(lag)));
  c+=k*smoky(q,body,2.2*exp(-d*.8)*(i==0?1.:-1.),t,seed);
  // The palm burns: off centre and uneven, not a neat ball.
  vec2 e=q+vec2(n(vec2(t*3.,seed))-.5,n(vec2(seed,t*3.))-.5)*.16; float r=length(e*vec2(1.,1.25))*(1.+.7*(fbm(q*2.6-t*.9+seed)-.5));
  c+=k*beat*(hot*exp(-r*r*9.)*1.7+uCol*exp(-r*r*2.2)*1.1+uCol*uCol*.12/(.3+d*d));}
 // Between the hands the power gathers: closer together, brighter.
 float both=min(uHand[0].w,uHand[1].w);
 if(both>.01){vec2 a=uHand[0].xy,ab=uHand[1].xy-a; float R=.5*(uHand[0].z+uHand[1].z),far=length(ab)/R;
  float close=both*smoothstep(8.5,2.,far); vec2 q=(fc-a-ab*.5)/R; float l=seg(fc-a,ab)/R;
  if(close>.01){
   float thick=exp(-l*l*mix(5.,1.5,close));
   c+=smoky(q,thick*close,1.4*exp(-length(q)*.6),t*1.3,41.);
   float r=length(q)*(1.+.6*(fbm(q*2.-t*1.1)-.5)),surge=close*(.85+.3*n(vec2(t*7.,3.)));
   c+=surge*(hot*exp(-r*r*3.2)*1.25+uCol*uCol*exp(-r*r*.6)*.9+mix(uCol,hot,.4)*exp(-abs(q.y)*13.)*exp(-abs(q.x)*.5)*.7);}}
 return c;}
void main(){
 vec2 fc=gl_FragCoord.xy, s=vec2(fc.x,uRes.y-fc.y);
 vec2 p=(fc-uP)/(uRes.y*uZoom); float d=length(p), P=uPow*(1.+uChg*.9), t=uT;
 vec3 bg=vec3(.02,.012,.03);
 if(uVid>.5){
  vec3 room=uDust>.001?dusted(s):cam(s);
  if(uShat>.001)room=shattered(s,room,t);
  else if(uMir>.001)room=mix(room,mirrored(s,t),uMir);
  if(uVoid>.001)room=voided(s,room,t);
  if(uClo>.001){
   // Copies step out to both sides, shimmering like a bad signal.
   for(int i=0;i<4;i++){float fi=float(i),side=mod(fi,2.)<.5?-1.:1.,far=1.+floor(fi*.5);
    float wob=.006*sin(s.y/uRes.y*40.+t*6.+fi*2.);
    vec2 g=s+vec2(side*far*(.19*uClo+wob),0.)*uRes.y;
    if(g.x<0.||g.x>uRes.x)continue;
    float scan=.75+.25*sin(s.y*1.4+t*20.);
    room=max(room,cam(g)*vec3(.45,1.6,.7)*(.95-.25*(far-1.))*uClo*scan);}
   room+=vec3(.02,.1,.04)*uClo;
  }
  // Chaos magic darkens the room, and throws red light on skin and clothes near the hands.
  float hex=max(uHand[0].w,uHand[1].w);
  if(hex>.01){float lit=0.;for(int i=0;i<2;i++){float q=length(fc-uHand[i].xy)/uHand[i].z;lit+=uHand[i].w*exp(-q*.55);}
   vec3 raw=texture(uTex,spot(s)).rgb; float l=dot(raw,vec3(.3,.59,.11));
   room=room*mix(1.,.42,hex)+uCol*uCol*l*lit*1.15+raw*lit*.1;}
  // Lightning lights up the room around it; between strikes the room is dark and blue.
  if(uLit>.01){vec3 raw=texture(uTex,spot(s)).rgb; float l=dot(raw,vec3(.3,.59,.11));
   room=mix(room,vec3(l)*uCol*.3,.45*min(1.,uLit*3.))+(uCol*.75+.25)*l*uLit*exp(-d*1.5)*1.15+uCol*uCol*.09*uLit*exp(-d*1.2);}
  bg=room;}
 bg+=uCol*.22*P*exp(-d*1.6);
 vec2 hp=vec2(s.x-uHole.x,uHole.y-s.y)/max(uHole.z,1.); float hr=length(hp);
 bg*=mix(1.,.55,smoothstep(.0,1.,length((fc/uRes)-.5)*1.4));
  if(uOpen>.001&&hr<1.15){
  float edge=.985+.025*(n(vec2(atan(hp.y,hp.x)*7.,t*5.))-.5);
  vec3 place=elsewhere(hp/mix(.45,1.,uOpen),t)+vec3(1.,.42,.1)*(exp((hr-1.)*9.)*.75);
  bg=mix(bg,place,smoothstep(edge,edge-.03,hr/max(uOpen,.001)));}
 vec3 e=vec3(0.);
 if(P>.004){
 vec2 q=p*3.2; float ang=t*.18; q=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*q;
 vec2 w=vec2(fbm(q+t*.15),fbm(q+vec2(5.2,1.3)-t*.12));
 float f=fbm(q*1.4+w*2.6+vec2(0.,-t*.35));
 float ridge=1.-smoothstep(.0,.045,abs(f-.5));
 float wis=ridge*exp(-d*8.)*smoothstep(.42,.08,d)*P*1.5;
 float smoke=smoothstep(.45,.85,f)*exp(-d*4.5)*P*.5;
 float core=(.011/(d+.012)+exp(-d*d*28.)*.9)*P;
 float hot=(exp(-d*d*700.)*2.2+exp(-d*d*120.)*.6)*P;
 float streak=exp(-abs(p.y)*110.)*exp(-abs(p.x)*2.6)*.9*P;
 float ring=exp(-pow((d-.16-.02*sin(t*1.3))*30.,2.))*.12*P;
 float sp=0.;
 for(int i=0;i<36;i++){float fi=float(i);float r=.05+.22*fract(h(vec2(fi,1.))+t*(.08+.1*h(vec2(fi,2.))));
  float a=6.2832*h(vec2(fi,3.))+t*(.5+h(vec2(fi,4.)));vec2 sp2=vec2(cos(a),sin(a))*r;
  sp+=exp(-dot(p-sp2,p-sp2)*42000.)*(1.-r/.27)*1.6;}
 sp*=P*1.4;
 vec2 cdir=(uRes*.5-uP)/(uRes.y*uZoom); float gh=0.;
 for(int k=1;k<4;k++){float kk=float(k)*.55;gh+=exp(-pow(length(p-cdir*kk*1.6)*(14.+float(k)*6.),2.))*.08;}
 gh*=P;
 e=uCol*(core*.9+streak+ring+wis+sp+gh+smoke)+vec3(1.)*(hot+core*core*.08)+vec3(1.,.85,.85)*streak*.35;}
 if(uHand[0].w+uHand[1].w>.01)e+=hexed(fc,t);
 vec3 c=bg+e; c=1.-exp(-c*1.25);
 c+=(h(fc+t)-.5)*.025;
 o=vec4(c,1.);
}`;

export class EnergyOrb {
  private gl: WebGL2RenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture;
  private raf = 0;
  private t0 = performance.now();
  private dpr = 1;
  private pos = { x: 0, y: 0 };
  private target = { x: 0, y: 0 };
  private power = 0;
  private powerTarget = 1;
  private lit = 0;
  private litTarget = 0;
  private charge = 0;
  private chargeTarget = 0;
  private zoom = 1;
  private zoomTarget = 1;
  private room = { dust: 0, mirror: 0, shatter: 0, clones: 0, time: 0, void: 0 };
  private reach: { at: Pt; size: number; strength: number }[] = [];
  private wave: { at: Pt; radius: number; strength: number } | null = null;
  /** Chaos magic on each hand. `slow` follows the hand with a delay, so smoke trails behind it. */
  private chaos = [0, 1].map(() => ({ x: 0, y: 0, slow: { x: 0, y: 0 }, size: 80, arm: { x: 0, y: 1 }, grow: 0, on: false }));
  private hole: { x: number; y: number; r: number; open: number } | null = null;
  private cut: Uint8Array | null = null;
  private cutTex: WebGLTexture;
  private color: readonly number[] = ORB_COLORS.crimson;
  private video: HTMLVideoElement | HTMLCanvasElement | null = null;
  private cover: Cover = { ox: 0, oy: 0, dw: 1, dh: 1 };

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: false });
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, this.shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, this.shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link failed");
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const k of ["uRes", "uP", "uOff", "uDisp", "uT", "uPow", "uChg", "uVid", "uZoom", "uLit", "uCol", "uTex", "uDust", "uMir", "uClo", "uTime", "uCut", "uOpen", "uHole", "uPer", "uShat", "uHand", "uArm", "uVoid", "uReach", "uWave"]) {
      this.u[k] = gl.getUniformLocation(prog, k);
    }
    const texture = () => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };
    this.cutTex = texture();
    // The Void blurs the person's outline by reading smaller copies of it.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.tex = texture();
    this.resize();
    this.pos = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
    this.target = { ...this.pos };
  }

  private shader(type: number, src: string) {
    const s = this.gl.createShader(type)!;
    this.gl.shaderSource(s, src);
    this.gl.compileShader(s);
    if (!this.gl.getShaderParameter(s, this.gl.COMPILE_STATUS)) throw new Error(this.gl.getShaderInfoLog(s) ?? "shader error");
    return s;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(this.canvas.clientWidth * this.dpr);
    this.canvas.height = Math.round(this.canvas.clientHeight * this.dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Where the orb should be, in CSS pixels from the canvas's top-left. */
  setTarget(x: number, y: number) { this.target = { x, y }; }
  /** 1 shows the orb, 0 fades it out. */
  setPower(on: boolean) { this.powerTarget = on ? 1 : 0; }
  /** How brightly lightning at the target point lights the room, 0 to 1. */
  setLightning(flash: number) { this.litTarget = flash; }
  /** 1 while charging (pinch or mouse held). */
  setCharge(on: boolean) { this.chargeTarget = on ? 1 : 0; }
  /** Orb size: 1 is normal, 2 is twice as big. */
  setZoom(z: number) { this.zoomTarget = z; }
  setColor(c: OrbColor) { this.color = ORB_COLORS[c]; }
  /** Draw the camera behind the effect, laid out with `cover` (CSS pixels). */
  setVideo(v: HTMLVideoElement | HTMLCanvasElement | null, cover?: Cover) {
    this.video = v;
    if (cover) this.cover = cover;
  }

  /** What is happening to the room itself, each from 0 to 1. */
  setRoom(room: { dust: number; mirror: number; shatter: number; clones: number; time: number; void?: number }) { this.room = { void: 0, ...room }; }

  /** The Void: hands that push the darkness out, and a wave rolling across the room. */
  setVoid(reach: { at: Pt; size: number; strength: number }[], wave: { at: Pt; radius: number; strength: number } | null) {
    this.reach = reach;
    this.wave = wave;
  }

  /** Chaos magic round these hands (right, left), or null. `arm` points from the palm to the wrist. */
  setChaos(hands: ({ at: Pt; arm: Pt; size: number } | null)[]) {
    this.chaos.forEach((c, i) => {
      const h = hands[i];
      c.on = !!h;
      if (!h) return;
      if (c.grow < 0.02) Object.assign(c, { ...h.at, slow: { ...h.at }, size: h.size, arm: h.arm });
      const k = 0.4;
      c.x += (h.at.x - c.x) * k; c.y += (h.at.y - c.y) * k;
      c.size += (h.size - c.size) * 0.2;
      c.arm = { x: c.arm.x + (h.arm.x - c.arm.x) * k, y: c.arm.y + (h.arm.y - c.arm.y) * k };
    });
  }

  /** Put everything out at once, for when another magic takes over. */
  clear() {
    this.power = this.lit = this.powerTarget = this.litTarget = 0;
    for (const c of this.chaos) c.grow = 0;
  }

  /** Another place shows through this opening. */
  setHole(hole: { x: number; y: number; r: number; open: number } | null) { this.hole = hole; }
  /** Where people are and what is behind them, from PersonCutter. Null: everything is dust. */
  setCut(cut: Uint8Array | null) { this.cut = cut; }

  start() {
    const frame = (now: number) => {
      this.draw(now);
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  dispose() { cancelAnimationFrame(this.raf); }

  private draw(now: number) {
    const { gl, u, dpr } = this;
    const W = this.canvas.width, H = this.canvas.height;
    this.pos.x += (this.target.x - this.pos.x) * 0.35;
    this.pos.y += (this.target.y - this.pos.y) * 0.35;
    this.power += (this.powerTarget - this.power) * 0.08;
    this.lit += (this.litTarget - this.lit) * 0.4;
    this.charge += (this.chargeTarget - this.charge) * 0.12;
    for (const c of this.chaos) {
      c.grow += ((c.on ? 1 : 0) - c.grow) * 0.07;
      c.slow.x += (c.x - c.slow.x) * 0.075;
      c.slow.y += (c.y - c.slow.y) * 0.075;
    }
    this.zoom += (this.zoomTarget - this.zoom) * 0.25;
    const vid = this.video && (this.video instanceof HTMLCanvasElement || this.video.readyState >= 2) ? this.video : null;
    if (vid) {
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, vid);
    }
    if (this.cut && (this.room.dust > 0 || this.room.void > 0)) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.cutTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, CUT_W, CUT_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.cut);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1i(u.uPer, 1);
    gl.uniform1f(u.uCut, this.cut ? 1 : 0);
    gl.uniform1f(u.uOpen, this.hole?.open ?? 0);
    gl.uniform3f(u.uHole, (this.hole?.x ?? 0) * dpr, (this.hole?.y ?? 0) * dpr, (this.hole?.r ?? 1) * dpr);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform2f(u.uP, this.pos.x * dpr, H - this.pos.y * dpr);
    gl.uniform2f(u.uOff, this.cover.ox * dpr, this.cover.oy * dpr);
    gl.uniform2f(u.uDisp, this.cover.dw * dpr, this.cover.dh * dpr);
    gl.uniform1f(u.uT, (now - this.t0) / 1000);
    gl.uniform1f(u.uPow, this.power);
    gl.uniform1f(u.uLit, this.lit);
    gl.uniform1f(u.uChg, this.charge);
    gl.uniform1f(u.uZoom, this.zoom);
    gl.uniform1f(u.uVid, vid ? 1 : 0);
    gl.uniform1f(u.uDust, this.room.dust);
    gl.uniform1f(u.uMir, this.room.mirror);
    gl.uniform1f(u.uShat, this.room.shatter);
    // The shader's y goes up.
    gl.uniform4fv(u.uHand, this.chaos.flatMap((c) => [c.x * dpr, H - c.y * dpr, c.size * dpr, c.grow < 0.01 ? 0 : c.grow]));
    gl.uniform4fv(u.uArm, this.chaos.flatMap((c) => [c.arm.x, -c.arm.y, (c.slow.x - c.x) * dpr, (c.y - c.slow.y) * dpr]));
    gl.uniform1f(u.uClo, this.room.clones);
    gl.uniform1f(u.uVoid, this.room.void);
    const reach = [0, 1].flatMap((i) => { const r = this.reach[i]; return r ? [r.at.x * dpr, r.at.y * dpr, r.size * dpr, r.strength] : [0, 0, 1, 0]; });
    gl.uniform4fv(u.uReach, reach);
    const w = this.wave;
    gl.uniform4f(u.uWave, (w?.at.x ?? 0) * dpr, (w?.at.y ?? 0) * dpr, (w?.radius ?? 0) * dpr, w?.strength ?? 0);
    gl.uniform1f(u.uTime, this.room.time);
    gl.uniform3fv(u.uCol, this.color as number[]);
    gl.uniform1i(u.uTex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
