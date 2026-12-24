import {
  buildLinkMassCatalog,
  DEFAULT_DESIGN_CONFIG,
  DEMO_WAYPOINTS,
  GEOMETRY_SPECS,
  getResolvedDimensions,
  JOINT_SPECS,
  PRESET_POSES,
  type RobotDesignConfig,
} from './specs';

/**
 * Generates a self-contained single-file HTML export pinned to Three.js 0.174.0
 * synchronized with the active robot geometry and mass configuration.
 */
export function buildStandaloneHtmlDocument(
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): string {
  const dims = getResolvedDimensions(config);
  const specsJson = JSON.stringify(
    JOINT_SPECS.map((s) => ({
      label: s.label,
      name: s.name.split(' (')[0],
      min: s.minDeg,
      max: s.maxDeg,
      vMax: s.maxSpeedDegPerSec,
      aMax: s.maxAccelDegPerSec2,
      rated: s.ratedTorqueNm,
    })),
  );
  const massesJson = JSON.stringify(
    buildLinkMassCatalog(GEOMETRY_SPECS.screenMass, config).map((m) => ({
      f: m.frameIndex,
      m: m.massKg,
      c: m.localCom,
    })),
  );
  const presetsHtml = PRESET_POSES.map(
    (p) => `<button class="btn" data-pose="${p.anglesDeg.join(',')}">${p.label}</button>`,
  ).join('\n          ');
  const waypointsJson = JSON.stringify(DEMO_WAYPOINTS);

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Manipulador 6 Eixos — Arquivo Único (Three.js 0.174.0)</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#dce0e7;color:#14171c;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  #canvas{width:100%;height:100%;display:block}
  .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
  .hud-top{position:fixed;top:18px;left:22px;pointer-events:none;z-index:10}
  .hud-top h1{margin:0;font-size:17px;font-weight:600;letter-spacing:-0.02em}
  .hud-top p{margin:3px 0 0;font-size:11.5px;color:rgba(20,23,28,0.62)}
  .dock-wrap{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);width:min(940px,95vw);z-index:20;display:flex;flex-direction:column;align-items:center;pointer-events:none}
  .toggle-btn{pointer-events:auto;margin-bottom:6px;padding:4px 12px;border-radius:8px 8px 3px 3px;border:1px solid rgba(20,23,28,0.14);background:rgba(246,247,249,0.96);font-size:11px;font-weight:500;cursor:pointer;color:#14171c}
  .dock{pointer-events:auto;width:100%;border-radius:12px;border:1px solid rgba(20,23,28,0.14);background:rgba(246,247,249,0.97);box-shadow:0 8px 28px rgba(15,20,28,0.12);overflow:hidden}
  .dock-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px;background:rgba(235,238,243,0.94);border-bottom:1px solid rgba(20,23,28,0.08);flex-wrap:wrap}
  .tabs,.actions{display:flex;gap:5px;flex-wrap:wrap;align-items:center}
  button.btn{padding:5px 10px;border-radius:6px;border:1px solid rgba(20,23,28,0.14);background:#fff;color:#14171c;font-size:11.5px;font-weight:500;cursor:pointer}
  button.btn:hover{border-color:rgba(20,23,28,0.3)}
  button.btn.active{background:#14171c;color:#fff;border-color:#14171c}
  button.btn.primary{background:#1f5eff;color:#fff;border-color:#1f5eff}
  .dock-body{padding:12px 16px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px 20px}
  .row-lbl{display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px}
  input[type=range]{width:100%;accent-color:#14171c;cursor:pointer}
  .hide{display:none!important}
</style>
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.174.0/examples/jsm/"
  }
}
</script>
</head>
<body>
<div class="hud-top">
  <h1>Manipulador Industrial 6 Eixos</h1>
  <p id="hudSubtitle">Base 87,05 cm (2× Ø340×44 · 240→200) · Degrau J4 (Z = 0) · Tela IMAX 70mm 5,005×3,50 m (8 mm) · 20 kg</p>
</div>
<div id="canvas"></div>

<div class="dock-wrap">
  <button id="toggleDock" class="toggle-btn">▾ Ocultar controles</button>
  <div id="dock" class="dock">
    <div class="dock-bar">
      <div class="tabs">
        <button class="btn active" data-tab="axes">Eixos</button>
        <button class="btn" data-tab="poses">Poses &amp; IK</button>
        <button class="btn" data-tab="eng">Engenharia</button>
      </div>
      <div class="actions">
        <button id="btnAxes" class="btn">Eixos</button>
        <button id="btnWorkspace" class="btn">Alcance 360°</button>
        <button id="btnDemo" class="btn">▶ Animar</button>
        <button id="btnResetCam" class="btn">Câmera</button>
      </div>
    </div>
    <div class="dock-body">
      <div id="panel-axes" class="grid"></div>
      <div id="panel-poses" class="hide">
        <div class="actions" style="margin-bottom:10px">
          <span style="font-size:11px;opacity:.6">Poses:</span>
          ${presetsHtml}
        </div>
        <div class="actions">
          <span style="font-size:11px;opacity:.6">Arrastar tela (IK):</span>
          <button class="btn active" data-ik="off">Desligado</button>
          <button class="btn" data-ik="translate">Mover</button>
          <button class="btn" data-ik="rotate">Girar</button>
          <span id="tcpReadout" class="mono" style="margin-left:auto;font-size:11px;opacity:.72"></span>
        </div>
      </div>
      <div id="panel-eng" class="hide" style="font-size:11.5px;line-height:1.5">
        <div id="engStats" class="mono" style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid rgba(20,23,28,0.1)"></div>
        <div><strong>Configuração exportada:</strong> Base ${dims.shoulderHeight.toFixed(2)} m (2× Ø340×44 mm, H/D = 12,94%) · Escala contínua 240→200→160→120 mm · Braços simétricos 1,00 + 1,00 m · Degrau em J4 fechado a 0,50 mm (Z = 0,000 m, J4 ±90°) · Punho 2× Ø170×22 mm · Tela IMAX 70mm 1,43:1 (5,005 × 3,50 m · 8 mm · 17,52 m²).</div>
        <div style="margin-top:4px"><strong>Estabilidade &amp; Alcance:</strong> Sub-placa oculta Ø560 mm com 8 chumbadores M16 10.9 (PCD Ø${Math.round(GEOMETRY_SPECS.anchorPCD * 1000)} mm). Cúpula 360° = flange (${dims.maxFlangeReachM.toFixed(2)} m); alcance até o centro da tela = ${dims.maxScreenReachM.toFixed(2)} m.</div>
      </div>
    </div>
  </div>
</div>

<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const DEG = Math.PI / 180, RAD = 180 / Math.PI, G = 9.80665;
const D1 = ${dims.shoulderHeight}, A2 = ${GEOMETRY_SPECS.upperArmLength}, A3 = ${GEOMETRY_SPECS.forearmLength}, D6 = ${dims.wristToFlange};
const D5X = ${dims.wristJ4ToJ5X}, D5Y = ${dims.wristJ4ToJ5Y}, D5Z = ${dims.j4StepZ};
const SC_T = ${GEOMETRY_SPECS.screenThickness}, SC_H = ${GEOMETRY_SPECS.screenHeight}, SC_W = ${GEOMETRY_SPECS.screenWidth}, PAYLOAD = ${GEOMETRY_SPECS.screenMass};
const REST = ${JSON.stringify(PRESET_POSES[0].anglesDeg)};
const BASE_R = ${GEOMETRY_SPECS.baseRadius}, BASE_H = ${GEOMETRY_SPECS.baseThickness}, J1_DRUM_H = ${GEOMETRY_SPECS.j1DrumHeight};
const R_J1 = ${GEOMETRY_SPECS.j1DrumRadius}, R_COL_BOT = ${GEOMETRY_SPECS.columnBaseRadius}, PAD_MARGIN = ${GEOMETRY_SPECS.jointPadMargin};
const COL_BOT = ${dims.columnBotY}, COL_H = ${dims.columnHeight}, FLANGE_THICK = ${dims.flangeThickness};
const R_FLANGE = ${dims.flangeRadius};
const R_J2 = ${GEOMETRY_SPECS.shoulderDrumRadius}, R_J3 = ${GEOMETRY_SPECS.elbowDrumRadius}, R_J5 = ${GEOMETRY_SPECS.wristDrumRadius}, R_WRIST = R_J5;
const FORE_DW = ${GEOMETRY_SPECS.forearmDrumWidth}, WRIST_DW = ${GEOMETRY_SPECS.wristDrumWidth};
const GAP = ${GEOMETRY_SPECS.jointSeamGap}, Z_OFF = ${GEOMETRY_SPECS.armOffsetZ}, Z_FORE = ${GEOMETRY_SPECS.forearmOffsetZ}, Z_WRIST = ${GEOMETRY_SPECS.wristOffsetZ};
const ANCHOR_R = ${GEOMETRY_SPECS.anchorRadius}, ANCHOR_N = ${GEOMETRY_SPECS.anchorCount}, ANCHOR_CAP = ${GEOMETRY_SPECS.anchorDesignPulloutN};
const SPECS = ${specsJson};
const MASSES = ${massesJson};
const WAYPOINTS = ${waypointsJson};

const clamp = (v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const mMul = (a,b) => { const o=new Array(16); for(let c=0;c<4;c++){const b0=b[c*4],b1=b[c*4+1],b2=b[c*4+2],b3=b[c*4+3]; o[c*4]=a[0]*b0+a[4]*b1+a[8]*b2+a[12]*b3; o[c*4+1]=a[1]*b0+a[5]*b1+a[9]*b2+a[13]*b3; o[c*4+2]=a[2]*b0+a[6]*b1+a[10]*b2+a[14]*b3; o[c*4+3]=a[3]*b0+a[7]*b1+a[11]*b2+a[15]*b3;} return o; };
const mT = (x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
const mRX = a=>{const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1];};
const mRY = a=>{const c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1];};
const mRZ = a=>{const c=Math.cos(a),s=Math.sin(a);return [c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1];};
const tfPt = (m,p)=>({x:m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],y:m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],z:m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]});
const tfDir = (m,d)=>({x:m[0]*d[0]+m[4]*d[1]+m[8]*d[2],y:m[1]*d[0]+m[5]*d[1]+m[9]*d[2],z:m[2]*d[0]+m[6]*d[1]+m[10]*d[2]});
const vSub = (a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const vDot = (a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const vDist = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

function segDist(p1,p2,p3,p4){
  const d1=vSub(p2,p1), d2=vSub(p4,p3), r=vSub(p1,p3);
  const a=vDot(d1,d1), e=vDot(d2,d2), f=vDot(d2,r);
  let s=0, t=0;
  if(a<=1e-8 && e<=1e-8) return vDist(p1,p3);
  if(a<=1e-8){ t=clamp(f/e,0,1); }
  else {
    const c=vDot(d1,r);
    if(e<=1e-8){ s=clamp(-c/a,0,1); }
    else {
      const b=vDot(d1,d2), den=a*e-b*b;
      s = den!==0 ? clamp((b*f-c*e)/den,0,1) : 0;
      t = (b*s+f)/e;
      if(t<0){ t=0; s=clamp(-c/a,0,1); }
      else if(t>1){ t=1; s=clamp((b-c)/a,0,1); }
    }
  }
  return Math.hypot(p1.x+d1.x*s-(p3.x+d2.x*t), p1.y+d1.y*s-(p3.y+d2.y*t), p1.z+d1.z*s-(p3.z+d2.z*t));
}

function fk(deg) {
  const [q1,q2,q3,q4,q5,q6] = deg.map(v=>v*DEG);
  const t1=mRY(q1), t2=mMul(t1,mMul(mT(0,D1,0),mRZ(-q2))), t3=mMul(t2,mMul(mT(0,A2,0),mRZ(-q3)));
  const t4=mMul(t3,mMul(mT(A3,0,Z_WRIST),mRZ(-q4))), t5=mMul(t4,mMul(mT(D5X,D5Y,D5Z),mRY(q5))), t6=mMul(t5,mRX(q6));
  const fl=mMul(t6,mT(D6,0,0)), cb=mMul(fl,mT(SC_T*0.5,0,0));
  const frames=[t1,t2,t3,t4,t5,t6];
  const axes=[tfDir(t1,[0,1,0]),tfDir(t2,[0,0,-1]),tfDir(t3,[0,0,-1]),tfDir(t4,[0,0,-1]),tfDir(t5,[0,1,0]),tfDir(t6,[1,0,0])];
  return { frames, fl, cb, axes, j3:tfPt(t3,[0,0,0]), j4:tfPt(t4,[0,0,0]), w:tfPt(t5,[0,0,0]), flange:tfPt(fl,[0,0,0]), cube:tfPt(cb,[0,0,0]) };
}
function screenMinY(m) {
  const hx=SC_T*0.5, hy=SC_H*0.5, hz=SC_W*0.5; let lo=Infinity;
  for(const sx of[-hx,hx])for(const sy of[-hy,hy])for(const sz of[-hz,hz]){ const y=m[1]*sx+m[5]*sy+m[9]*sz+m[13]; if(y<lo)lo=y; }
  return lo;
}
function hasCol(deg) {
  const f = fk(deg);
  const floorHit = screenMinY(f.cb) < -0.002 || f.w.y - R_WRIST < -0.002 || f.j3.y - R_J3 < -0.002 || f.flange.y - R_FLANGE < -0.002;
  if(floorHit) return true;
  const baseP1={x:0,y:BASE_H,z:0}, baseP2={x:0,y:Math.max(BASE_H+0.05,D1-0.08),z:0};
  const armBase=tfPt(f.frames[1],[0,0,Z_OFF]), armTop=tfPt(f.frames[1],[0,A2,Z_OFF]);
  const foreStart=tfPt(f.frames[2],[0,0,Z_FORE]), foreEnd=tfPt(f.frames[2],[A3,0,Z_FORE]);
  if(segDist(foreStart,foreEnd,baseP1,baseP2) < 0.2) return true;
  if(segDist(baseP1,{x:0,y:D1,z:0},f.cube,f.cube) < 0.22 && f.cube.y < D1+0.12) return true;
  if(segDist(armBase,armTop,f.cube,f.cube) < 0.16 && Math.abs(deg[2]) > 120) return true;
  if(Math.abs(deg[1]) > 45 && Math.abs(deg[2]) < 15 && f.j3.y < 0.22) return true;
  return false;
}
function rotErrVec(rt, rc){
  const re = [
    rt[0]*rc[0]+rt[1]*rc[1]+rt[2]*rc[2], rt[0]*rc[3]+rt[1]*rc[4]+rt[2]*rc[5], rt[0]*rc[6]+rt[1]*rc[7]+rt[2]*rc[8],
    rt[3]*rc[0]+rt[4]*rc[1]+rt[5]*rc[2], rt[3]*rc[3]+rt[4]*rc[4]+rt[5]*rc[5], rt[3]*rc[6]+rt[4]*rc[7]+rt[5]*rc[8],
    rt[6]*rc[0]+rt[7]*rc[1]+rt[8]*rc[2], rt[6]*rc[3]+rt[7]*rc[4]+rt[8]*rc[5], rt[6]*rc[6]+rt[7]*rc[7]+rt[8]*rc[8],
  ];
  const th = Math.acos(clamp((re[0]+re[4]+re[8]-1)*0.5,-1,1));
  if(th < 1e-6) return {x:0,y:0,z:0};
  const s = Math.abs(Math.sin(th))>1e-4 ? th/(2*Math.sin(th)) : 0.5;
  return {x:(re[7]-re[5])*s, y:(re[2]-re[6])*s, z:(re[3]-re[1])*s};
}
function solve6(A, b){
  const M=A.map((r,i)=>[...r,b[i]]);
  for(let c=0;c<6;c++){
    let pr=c, pv=Math.abs(M[c][c]);
    for(let r=c+1;r<6;r++) if(Math.abs(M[r][c])>pv){pv=Math.abs(M[r][c]);pr=r;}
    if(pv<1e-12) continue;
    if(pr!==c){const t=M[c];M[c]=M[pr];M[pr]=t;}
    for(let r=c+1;r<6;r++){const k=M[r][c]/M[c][c];for(let j=c;j<=6;j++)M[r][j]-=k*M[c][j];}
  }
  const x=[0,0,0,0,0,0];
  for(let i=5;i>=0;i--){let s=M[i][6];for(let j=i+1;j<6;j++)s-=M[i][j]*x[j];x[i]=Math.abs(M[i][i])>1e-12?s/M[i][i]:0;}
  return x;
}
function solveIK(pos, R, cur) {
  let q = cur.slice();
  for(let it=0;it<45;it++){
    const f = fk(q);
    const ep = vSub(pos, f.cube);
    const rc = [f.cb[0],f.cb[4],f.cb[8], f.cb[1],f.cb[5],f.cb[9], f.cb[2],f.cb[6],f.cb[10]];
    const er = rotErrVec(R, rc);
    const pErr = Math.hypot(ep.x,ep.y,ep.z), rErr = Math.hypot(er.x,er.y,er.z);
    if(pErr < 2e-4 && rErr < 1e-3) break;
    const lam = 0.018 + Math.min(0.18, pErr*0.25 + rErr*0.08), lam2 = lam*lam;
    const J = [[0,0,0,0,0,0],[0,0,0,0,0,0],[0,0,0,0,0,0],[0,0,0,0,0,0],[0,0,0,0,0,0],[0,0,0,0,0,0]];
    for(let j=0;j<6;j++){
      const pj=tfPt(f.frames[j],[0,0,0]), zj=f.axes[j], r=vSub(f.cube,pj);
      J[0][j]=zj.y*r.z-zj.z*r.y; J[1][j]=zj.z*r.x-zj.x*r.z; J[2][j]=zj.x*r.y-zj.y*r.x;
      J[3][j]=zj.x; J[4][j]=zj.y; J[5][j]=zj.z;
    }
    const A = Array.from({length:6},(_,r)=>Array.from({length:6},(_,c)=>{let s=0;for(let k=0;k<6;k++)s+=J[r][k]*J[c][k];return s+(r===c?lam2:0);}));
    const y = solve6(A, [ep.x,ep.y,ep.z,er.x,er.y,er.z]);
    const dq = [0,0,0,0,0,0]; let mx=0;
    for(let j=0;j<6;j++){let s=0;for(let r=0;r<6;r++)s+=J[r][j]*y[r];dq[j]=s;if(Math.abs(s)>mx)mx=Math.abs(s);}
    const sc = mx>0.25 ? 0.25/mx : 1;
    q = q.map((v,i)=>clamp(v+dq[i]*sc*RAD, SPECS[i].min, SPECS[i].max));
  }
  return q;
}

function buildFloorTexture() {
  const size = 2048, canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#cfd4dc'; ctx.fillRect(0,0,size,size);
  const c = size/2, ppm = size/12;
  ctx.strokeStyle = 'rgba(20,23,28,0.05)'; ctx.lineWidth = 1.5;
  for(let m=-6;m<=6;m+=0.5){ const p=c+m*ppm; ctx.beginPath(); ctx.moveTo(p,0); ctx.lineTo(p,size); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0,p); ctx.lineTo(size,p); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(20,23,28,0.1)'; ctx.lineWidth = 2;
  for(let m=-6;m<=6;m+=1){ const p=c+m*ppm; ctx.beginPath(); ctx.moveTo(p,0); ctx.lineTo(p,size); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0,p); ctx.lineTo(size,p); ctx.stroke(); }
  for(const ring of [
    { r:1.0, color:'rgba(20,23,28,0.16)', dash:[], label:'1,0 m', a:0.25 },
    { r:2.0, color:'rgba(20,23,28,0.16)', dash:[], label:'2,0 m', a:0.14 },
    { r:2.5, color:'rgba(31,94,255,0.34)', dash:[12,12], label:'2,5 m máx', a:0.04 },
  ]){
    ctx.save(); ctx.strokeStyle=ring.color; ctx.lineWidth=3; ctx.setLineDash(ring.dash);
    ctx.beginPath(); ctx.arc(c,c,ring.r*ppm,0,Math.PI*2); ctx.stroke(); ctx.restore();
    const lx=c+Math.cos(ring.a)*ring.r*ppm, ly=c+Math.sin(ring.a)*ring.r*ppm;
    ctx.fillStyle=ring.r===2.5?'rgba(31,94,255,0.72)':'rgba(20,23,28,0.48)';
    ctx.font='600 20px monospace'; ctx.textAlign='left'; ctx.fillText(ring.label,lx+12,ly+7);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildScreenFrontTexture() {
  const w = 1430, h = 1000, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const bg = ctx.createRadialGradient(w/2, h/2, h*0.1, w/2, h/2, w*0.65);
  bg.addColorStop(0, '#181c24'); bg.addColorStop(1, '#0e1116');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const b = 26; ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2; ctx.strokeRect(b, b, w-b*2, h-b*2);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1.5;
  for (const f of [1/3, 2/3]) { ctx.beginPath(); ctx.moveTo(w*f,b); ctx.lineTo(w*f,h-b); ctx.stroke(); ctx.beginPath(); ctx.moveTo(b,h*f); ctx.lineTo(w-b,h*f); ctx.stroke(); }
  const pad=54, tk=38; ctx.strokeStyle='rgba(255,255,255,0.34)'; ctx.lineWidth=2.5;
  for(const [cx,cy,dx,dy] of [[pad,pad,1,1],[w-pad,pad,-1,1],[pad,h-pad,1,-1],[w-pad,h-pad,-1,-1]]){ ctx.beginPath(); ctx.moveTo(cx+dx*tk,cy); ctx.lineTo(cx,cy); ctx.lineTo(cx,cy+dy*tk); ctx.stroke(); }
  const cx=w/2, cy=h/2; ctx.strokeStyle='rgba(255,255,255,0.22)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.arc(cx,cy,42,0,Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx-68,cy); ctx.lineTo(cx-16,cy); ctx.moveTo(cx+16,cy); ctx.lineTo(cx+68,cy); ctx.moveTo(cx,cy-68); ctx.lineTo(cx,cy-16); ctx.moveTo(cx,cy+16); ctx.lineTo(cx,cy+68); ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,0.72)'; ctx.font='600 44px monospace'; ctx.textAlign='center'; ctx.fillText('IMAX 70mm · 1,43 : 1', cx, cy+106);
  ctx.fillStyle='rgba(255,255,255,0.42)'; ctx.font='500 26px monospace'; ctx.fillText('5,005 × 3,500 m  ·  17,52 m²  ·  20 kg', cx, cy+150);
  ctx.fillStyle='rgba(255,255,255,0.34)'; ctx.font='500 22px monospace'; ctx.fillText('5,005 m', cx, b+36);
  ctx.save(); ctx.translate(b+36, cy); ctx.rotate(-Math.PI/2); ctx.fillText('3,500 m', 0, 0); ctx.restore();
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
function buildScreenBackTexture() {
  const w = 1430, h = 1000, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1f232b'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.065)'; ctx.lineWidth = 3;
  for(let i=1;i<6;i++){ ctx.beginPath(); ctx.moveTo(w/6*i,28); ctx.lineTo(w/6*i,h-28); ctx.stroke(); }
  for(let j=1;j<4;j++){ ctx.beginPath(); ctx.moveTo(28,h/4*j); ctx.lineTo(w-28,h/4*j); ctx.stroke(); }
  ctx.strokeStyle='rgba(255,255,255,0.14)'; ctx.lineWidth=3; ctx.strokeRect(28,28,w-56,h-56);
  const cx=w/2, cy=h/2, hp=(0.17/3.5)*h;
  ctx.strokeStyle='rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(cx,cy,hp*1.4,0,Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx,cy,hp*0.5,0,Math.PI*2); ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,0.45)'; ctx.font='600 22px monospace'; ctx.textAlign='center'; ctx.fillText('FIXAÇÃO CENTRAL J6 · Ø170 mm', cx, cy+hp*2.1);
  ctx.fillStyle='rgba(255,255,255,0.28)'; ctx.font='500 20px monospace'; ctx.fillText('5,005 × 3,50 m · IMAX 1,43:1 · 20 kg', cx, h-52);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function buildShadowTexture() {
  const size = 256, canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size/2,size/2,size*0.16,size/2,size/2,size*0.5);
  g.addColorStop(0,'rgba(12,16,24,0.58)'); g.addColorStop(0.55,'rgba(12,16,24,0.22)'); g.addColorStop(1,'rgba(12,16,24,0)');
  ctx.fillStyle = g; ctx.fillRect(0,0,size,size);
  return new THREE.CanvasTexture(canvas);
}

function buildAnodizedTextures(maxAniso) {
  const size = 256;
  const bC = document.createElement('canvas'); bC.width = bC.height = size;
  const rC = document.createElement('canvas'); rC.width = rC.height = size;
  const bCtx = bC.getContext('2d'), rCtx = rC.getContext('2d');
  const bImg = bCtx.createImageData(size, size), rImg = rCtx.createImageData(size, size);
  let a = 4219;
  const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < size * size; i++) {
    const gr = (rnd() + rnd()) * 0.5;
    const bv = Math.round(128 + (gr - 0.5) * 14);
    const rv = Math.round(86 + (gr - 0.5) * 12);
    const k = i * 4;
    bImg.data[k]=bImg.data[k+1]=bImg.data[k+2]=bv; bImg.data[k+3]=255;
    rImg.data[k]=rImg.data[k+1]=rImg.data[k+2]=rv; rImg.data[k+3]=255;
  }
  bCtx.putImageData(bImg,0,0); rCtx.putImageData(rImg,0,0);
  const bumpMap = new THREE.CanvasTexture(bC); bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping; bumpMap.anisotropy = maxAniso;
  const roughnessMap = new THREE.CanvasTexture(rC); roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping; roughnessMap.anisotropy = maxAniso;
  return { bumpMap, roughnessMap };
}

function applyUniformWorldUVs(src, tile = 0.22) {
  if (!src.getAttribute('normal')) src.computeVertexNormals();
  const geo = src.index ? src.toNonIndexed() : src;
  if (geo !== src) src.dispose();
  const pos = geo.getAttribute('position'), uvs = new Float32Array(pos.count * 2);
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    p0.fromBufferAttribute(pos, i); p1.fromBufferAttribute(pos, i+1); p2.fromBufferAttribute(pos, i+2);
    e1.subVectors(p1, p0); e2.subVectors(p2, p0); n.crossVectors(e1, e2);
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const idx = i + k, x = pos.getX(idx), y = pos.getY(idx), z = pos.getZ(idx);
      if (ax >= ay && ax >= az) { uvs[idx*2] = z/tile; uvs[idx*2+1] = y/tile; }
      else if (ay >= az) { uvs[idx*2] = x/tile; uvs[idx*2+1] = z/tile; }
      else { uvs[idx*2] = x/tile; uvs[idx*2+1] = y/tile; }
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

const mount = document.getElementById('canvas');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mount.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdce0e7);
scene.fog = new THREE.Fog(0xdce0e7, 18, 42);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(36, window.innerWidth/window.innerHeight, 0.1, 90);
camera.position.set(7.4, 3.2, 8.6);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0.55, 1.95, 0.1);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI*0.492;
orbit.minDistance = 1.6;
orbit.maxDistance = 24.0;
orbit.update();

scene.add(new THREE.HemisphereLight(0xf3f6fb, 0xbec5cf, 0.68));
const key = new THREE.DirectionalLight(0xfff5e6, 2.0);
key.position.set(5.8,8.2,5.2); key.castShadow = true; key.shadow.mapSize.set(2048,2048);
key.shadow.camera.near=1; key.shadow.camera.far=26;
key.shadow.camera.left=-6; key.shadow.camera.right=6; key.shadow.camera.top=6.2; key.shadow.camera.bottom=-1.8;
key.shadow.bias=-0.0004; key.shadow.normalBias=0.025; scene.add(key);
const fill = new THREE.DirectionalLight(0xd9e6f7, 0.82); fill.position.set(-5,3.2,2.6); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.86); rim.position.set(-2.5,4.5,-5); scene.add(rim);

const aniso = renderer.capabilities.getMaxAnisotropy();
const anodized = buildAnodizedTextures(aniso);
const matShell = new THREE.MeshPhysicalMaterial({ color:0xd6dae0, metalness:0.72, roughness:1.0, bumpMap:anodized.bumpMap, bumpScale:0.00028, roughnessMap:anodized.roughnessMap, clearcoat:0.06, clearcoatRoughness:0.48, envMapIntensity:1.05 });
const matScreenFront = new THREE.MeshStandardMaterial({ color:0xffffff, map:buildScreenFrontTexture(), metalness:0.08, roughness:0.78 });
const matScreenBack = new THREE.MeshStandardMaterial({ color:0xffffff, map:buildScreenBackTexture(), metalness:0.38, roughness:0.5 });
const matScreenEdge = new THREE.MeshStandardMaterial({ color:0x181c22, metalness:0.48, roughness:0.4 });

const floor = new THREE.Mesh(new THREE.PlaneGeometry(12,12), new THREE.MeshStandardMaterial({ color:0xffffff, map:buildFloorTexture(), roughness:0.84, metalness:0.02 }));
floor.rotation.x = -Math.PI/2; floor.receiveShadow = true; scene.add(floor);
const outerFloor = new THREE.Mesh(new THREE.RingGeometry(5.9,46,64), new THREE.MeshStandardMaterial({ color:0xcfd4dc, roughness:0.84, metalness:0.02 }));
outerFloor.rotation.x = -Math.PI/2; outerFloor.position.y = -0.002; scene.add(outerFloor);
const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.62,0.62), new THREE.MeshBasicMaterial({ map:buildShadowTexture(), transparent:true, opacity:0.58, depthWrite:false }));
shadowPlane.rotation.x = -Math.PI/2; shadowPlane.position.y = 0.003; scene.add(shadowPlane);

const stripHiddenCaps = (src, dropPosY, dropNegY) => {
  if (!dropPosY && !dropNegY) return src;
  const g = src.index ? src.toNonIndexed() : src;
  if (g !== src) src.dispose();
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const kp = [], kn = [];
  for (let i = 0; i < p.count; i += 3) {
    const ny = (n.getY(i) + n.getY(i+1) + n.getY(i+2)) / 3;
    if ((dropPosY && ny > 0.99) || (dropNegY && ny < -0.99)) continue;
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      kp.push(p.getX(idx), p.getY(idx), p.getZ(idx));
      kn.push(n.getX(idx), n.getY(idx), n.getZ(idx));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(kn, 3));
  g.dispose();
  return out;
};
const addCyl = (parent, r, len, mat, segs=40, cast=true, dropPosY=false, dropNegY=false) => {
  const raw = stripHiddenCaps(new THREE.CylinderGeometry(r, r, len, segs), dropPosY, dropNegY);
  const m = new THREE.Mesh(mat === matShell ? applyUniformWorldUVs(raw) : raw, mat);
  m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
};
function makeSquareTaperedLink(r1, r2, len, pad1, pad2, segs=28) {
  const y1 = Math.min(pad1, len*0.42), y2 = Math.max(y1+0.02, len - Math.min(pad2, len*0.42));
  const pos=[], idx=[];
  const q=(p0,p1,p2,p3)=>{const b=pos.length/3; pos.push(...p0,...p1,...p2,...p3); idx.push(b,b+1,b+2,b,b+2,b+3);};
  for(const [ya,sa,yb,sb] of [[0,r1,y1,r1],[y1,r1,y2,r2],[y2,r2,len,r2]]){
    q([-sa,ya,sa],[sa,ya,sa],[sb,yb,sb],[-sb,yb,sb]);
    q([sa,ya,-sa],[-sa,ya,-sa],[-sb,yb,-sb],[sb,yb,-sb]);
    q([sa,ya,sa],[sa,ya,-sa],[sb,yb,-sb],[sb,yb,sb]);
    q([-sa,ya,-sa],[-sa,ya,sa],[-sb,yb,sb],[-sb,yb,-sb]);
  }
  const semi=(cy,r,a0)=>{
    const rs=pos.length/3;
    for(let k=0;k<=segs;k++){const a=a0+k/segs*Math.PI,px=Math.cos(a)*r,py=cy+Math.sin(a)*r; pos.push(px,py,r,px,py,-r);}
    for(let k=0;k<segs;k++){const i=rs+k*2; idx.push(i,i+1,i+3,i,i+3,i+2);}
    const fc=pos.length/3; pos.push(0,cy,r); const bc=pos.length/3; pos.push(0,cy,-r); const cs=pos.length/3;
    for(let k=0;k<=segs;k++){const a=a0+k/segs*Math.PI,px=Math.cos(a)*r,py=cy+Math.sin(a)*r; pos.push(px,py,r,px,py,-r);}
    for(let k=0;k<segs;k++){const i=cs+k*2; idx.push(fc,i,i+2, bc,i+3,i+1);}
  };
  semi(0,r1,Math.PI); semi(len,r2,0);
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); geo.setIndex(idx); geo.computeVertexNormals(); return applyUniformWorldUVs(geo);
}
function makeOneEndStadium(r, len, depth, curveSegments=24) {
  const sh = new THREE.Shape();
  sh.absarc(0, 0, r, Math.PI * 0.5, Math.PI * 1.5, false);
  sh.lineTo(len, -r); sh.lineTo(len, r); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments });
  geo.translate(0, 0, -depth * 0.5); geo.computeVertexNormals(); return applyUniformWorldUVs(geo);
}

function makeTaperedBaseColumn(rBot, rTop, height, padTop, segs=28) {
  const y1 = Math.max(0.04, height - padTop);
  const pos=[], idx=[];
  const q=(p0,p1,p2,p3)=>{const b=pos.length/3; pos.push(...p0,...p1,...p2,...p3); idx.push(b,b+1,b+2,b,b+2,b+3);};
  for(const [ya,sa,yb,sb] of [[0,rBot,y1,rTop],[y1,rTop,height,rTop]]){
    q([-sa,ya,sa],[sa,ya,sa],[sb,yb,sb],[-sb,yb,sb]);
    q([sa,ya,-sa],[-sa,ya,-sa],[-sb,yb,-sb],[sb,yb,-sb]);
    q([sa,ya,sa],[sa,ya,-sa],[sb,yb,-sb],[sb,yb,sb]);
    q([-sa,ya,-sa],[-sa,ya,sa],[-sb,yb,sb],[-sb,yb,-sb]);
  }
  const rs=pos.length/3;
  for(let k=0;k<=segs;k++){const a=k/segs*Math.PI,px=Math.cos(a)*rTop,py=height+Math.sin(a)*rTop; pos.push(px,py,rTop,px,py,-rTop);}
  for(let k=0;k<segs;k++){const i=rs+k*2; idx.push(i,i+1,i+3,i,i+3,i+2);}
  const fc=pos.length/3; pos.push(0,height,rTop); const bc=pos.length/3; pos.push(0,height,-rTop); const cs=pos.length/3;
  for(let k=0;k<=segs;k++){const a=k/segs*Math.PI,px=Math.cos(a)*rTop,py=height+Math.sin(a)*rTop; pos.push(px,py,rTop,px,py,-rTop);}
  for(let k=0;k<segs;k++){const i=cs+k*2; idx.push(fc,i,i+2, bc,i+3,i+1);}
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); geo.setIndex(idx); geo.computeVertexNormals(); return applyUniformWorldUVs(geo);
}

// Unified 1:1 Square-Section Manipulator (240->200->160->120, H/D = 12.94% at both base & wrist)
const root = new THREE.Group(); scene.add(root);

const baseDisc = addCyl(root, BASE_R, BASE_H, matShell, 64, true, false, true); baseDisc.position.y = BASE_H*0.5;

const j1 = new THREE.Group(); root.add(j1);
const j1Drum = addCyl(j1, R_J1, J1_DRUM_H, matShell, 64); j1Drum.position.y = BASE_H + GAP + J1_DRUM_H*0.5;
const j1Col = new THREE.Mesh(makeTaperedBaseColumn(R_COL_BOT, R_J2, Math.max(0.08, COL_H), R_J2+PAD_MARGIN), matShell);
j1Col.castShadow = true; j1Col.receiveShadow = true; j1Col.position.set(0, COL_BOT, 0); j1.add(j1Col);

const j2 = new THREE.Group(); j2.position.set(0, D1, 0); j1.add(j2);
const upperArm = new THREE.Mesh(makeSquareTaperedLink(R_J2, R_J3, A2, R_J2+PAD_MARGIN, R_J3+PAD_MARGIN), matShell);
upperArm.castShadow = true; upperArm.receiveShadow = true; upperArm.position.set(0, 0, Z_OFF); j2.add(upperArm);

const j3 = new THREE.Group(); j3.position.set(0, A2, 0); j2.add(j3);
const forearm = new THREE.Mesh(makeSquareTaperedLink(R_J3, R_J5, A3, R_J3+PAD_MARGIN, R_J5+PAD_MARGIN), matShell);
forearm.castShadow = true; forearm.receiveShadow = true; forearm.rotation.z = -Math.PI/2; forearm.position.set(0, 0, Z_FORE); j3.add(forearm);

const j4 = new THREE.Group(); j4.position.set(A3, 0, Z_WRIST); j3.add(j4);
const j4Bridge = new THREE.Mesh(makeOneEndStadium(R_J5-0.0002, D5X, FORE_DW), matShell);
j4Bridge.castShadow = true; j4Bridge.receiveShadow = true; j4.add(j4Bridge);
const stepBar = new THREE.Mesh(applyUniformWorldUVs(new THREE.BoxGeometry(WRIST_DW, WRIST_DW-0.0004, Math.abs(D5Z))), matShell);
stepBar.position.set(D5X, 0, D5Z*0.5); stepBar.castShadow = true; stepBar.receiveShadow = true; j4.add(stepBar);
const j4OuterCap = addCyl(j4, R_J5, WRIST_DW, matShell, 32); j4OuterCap.position.set(D5X, 0, 0);
const j5Cap = addCyl(j4, R_J5, WRIST_DW, matShell, 36); j5Cap.position.set(D5X, 0, D5Z);

const j5 = new THREE.Group(); j5.position.set(D5X, D5Y, D5Z); j4.add(j5);

const flangeSeamX = D6 - FLANGE_THICK - GAP;
const j5CylStart = flangeSeamX - FLANGE_THICK;
const j5St = new THREE.Mesh(makeOneEndStadium(R_J5, j5CylStart, WRIST_DW), matShell);
j5St.castShadow = true; j5St.receiveShadow = true; j5St.rotation.x = Math.PI / 2; j5.add(j5St);
const j5Cyl = addCyl(j5, R_FLANGE, FLANGE_THICK, matShell, 48);
j5Cyl.rotation.z = -Math.PI/2; j5Cyl.position.x = j5CylStart + FLANGE_THICK*0.5;

const j6 = new THREE.Group(); j5.add(j6);
const flange = addCyl(j6, R_FLANGE, FLANGE_THICK, matShell, 48, true, true, false);
flange.rotation.z = -Math.PI/2; flange.position.x = D6 - FLANGE_THICK*0.5;

const screen = new THREE.Mesh(new THREE.BoxGeometry(SC_T, SC_H, SC_W), [matScreenFront, matScreenBack, matScreenEdge, matScreenEdge, matScreenEdge, matScreenEdge]);
screen.position.x = D6 + SC_T*0.5; screen.castShadow = true; screen.receiveShadow = true; j6.add(screen);
const anchor = new THREE.Object3D(); anchor.position.copy(screen.position); j6.add(anchor);

const addAx = (p, s, ox=0, oy=0) => { const a = new THREE.AxesHelper(s); a.position.set(ox,oy,0); a.visible = false; p.add(a); return a; };
const axs = [addAx(j1,0.45,0,0.02), addAx(j2,0.38), addAx(j3,0.32), addAx(j4,0.26), addAx(j5,0.24), addAx(anchor,0.6)];

// Closed 360° workspace dome
const wsGroup = new THREE.Group();
const outerR = A2 + A3 + D5X + D6;
const wsProfile = [];
for(let i=0;i<=48;i++){
  const theta = THREE.MathUtils.lerp(0.01, Math.PI*0.68, i/48);
  const r = outerR * Math.sin(theta), y = D1 + outerR * Math.cos(theta);
  if(y >= 0.01) wsProfile.push(new THREE.Vector2(Math.max(0.005, r), y));
}
const floorEdgeR = wsProfile[wsProfile.length-1].x;
wsProfile.push(new THREE.Vector2(floorEdgeR, 0.01), new THREE.Vector2(BASE_R, 0.01));
wsGroup.add(new THREE.Mesh(new THREE.LatheGeometry(wsProfile, 64, 0, Math.PI*2), new THREE.MeshPhysicalMaterial({ color:0x1f5eff, roughness:0.25, transparent:true, opacity:0.055, depthWrite:false, side:THREE.DoubleSide })));
const wsLineMat = new THREE.LineBasicMaterial({ color:0x1f5eff, transparent:true, opacity:0.3 });
for(const ring of [{ y:0.02, r:floorEdgeR }, { y:D1, r:outerR }, { y:D1+1.1, r:Math.sqrt(Math.max(0,outerR*outerR-1.1*1.1)) }, { y:D1+1.75, r:Math.sqrt(Math.max(0,outerR*outerR-1.75*1.75)) }]){
  if(ring.r<0.15) continue;
  const pts=[]; for(let i=0;i<=72;i++){ const a=(i/72)*Math.PI*2; pts.push(new THREE.Vector3(Math.cos(a)*ring.r,ring.y,Math.sin(a)*ring.r)); }
  wsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wsLineMat));
}
for(const az of [0, Math.PI/2, Math.PI, Math.PI*1.5]){
  const pts=[]; for(let i=0;i<=48;i++){ const theta=THREE.MathUtils.lerp(0,Math.PI*0.68,i/48); const r=outerR*Math.sin(theta), y=D1+outerR*Math.cos(theta); if(y<0.01) break; pts.push(new THREE.Vector3(Math.cos(az)*r,y,Math.sin(az)*r)); }
  wsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wsLineMat));
}
wsGroup.visible = false;
root.add(wsGroup);

const proxy = new THREE.Object3D(); scene.add(proxy);
const tc = new TransformControls(camera, renderer.domElement); tc.setSize(0.82); scene.add(tc.getHelper()); tc.detach();

let cur=REST.slice(), vel=[0,0,0,0,0,0], tgt=REST.slice(), demo=false, wp=1, hold=0, dragging=false, ikMode='off';

const axesEl = document.getElementById('panel-axes');
SPECS.forEach((s,i)=>{
  const d = document.createElement('div');
  d.innerHTML = \`<div class="row-lbl"><span><b>\${s.label}</b> \${s.name}</span><span class="mono" id="val-\${i}">\${REST[i]}° · 0 N·m (0%)</span></div><input id="sl-\${i}" type="range" min="\${s.min}" max="\${s.max}" step="0.5" value="\${REST[i]}" />\`;
  axesEl.appendChild(d);
  d.querySelector('input').addEventListener('input', e=>{ demo=false; const c=tgt.slice(); c[i]=+e.target.value; if(!hasCol(c)) tgt=c; });
});

document.getElementById('toggleDock').onclick = () => {
  const dock = document.getElementById('dock'), hidden = dock.classList.toggle('hide');
  document.getElementById('toggleDock').textContent = hidden ? '▴ Mostrar controles' : '▾ Ocultar controles';
};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));
  ['axes','poses','eng'].forEach(id=>document.getElementById('panel-'+id).classList.toggle('hide',id!==b.dataset.tab));
});
document.querySelectorAll('[data-pose]').forEach(b=>b.onclick=()=>{
  demo=false; tgt=b.dataset.pose.split(',').map(Number);
  tgt.forEach((v,i)=>document.getElementById('sl-'+i).value=v);
});
document.getElementById('btnDemo').onclick = ()=>{ demo=!demo; const b=document.getElementById('btnDemo'); b.textContent=demo?'❚❚ Pausar':'▶ Animar'; b.classList.toggle('primary',demo); };
document.getElementById('btnResetCam').onclick = ()=>{ camera.position.set(7.4,3.2,8.6); orbit.target.set(0.55,1.95,0.1); };
document.getElementById('btnAxes').onclick = e=>{ const on=e.target.classList.toggle('active'); axs.forEach(a=>a.visible=on); };
document.getElementById('btnWorkspace').onclick = e=>{ wsGroup.visible=e.target.classList.toggle('active'); };
document.querySelectorAll('[data-ik]').forEach(b=>b.onclick=()=>{
  ikMode=b.dataset.ik;
  document.querySelectorAll('[data-ik]').forEach(x=>x.classList.toggle('active',x===b));
  if(ikMode==='off'){ tc.detach(); } else { demo=false; root.updateMatrixWorld(true); anchor.getWorldPosition(proxy.position); anchor.getWorldQuaternion(proxy.quaternion); tc.setMode(ikMode); tc.attach(proxy); }
});
tc.addEventListener('dragging-changed', e=>{ dragging=e.value; orbit.enabled=!dragging; });
tc.addEventListener('objectChange', ()=>{
  if(!dragging||ikMode==='off') return;
  if(proxy.position.y<0.06) proxy.position.y=0.06;
  const m = new THREE.Matrix4().makeRotationFromQuaternion(proxy.quaternion).elements;
  const R = [m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]];
  const res = solveIK(proxy.position, R, cur);
  if(!hasCol(res)){ cur=res.slice(); tgt=res.slice(); cur.forEach((v,i)=>document.getElementById('sl-'+i).value=v); }
});

window.onresize = ()=>{ camera.aspect=window.innerWidth/window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth,window.innerHeight); };

let sumTensionSq = 0;
for(let b=0;b<ANCHOR_N;b++){ const xBolt = ANCHOR_R*Math.cos((b+0.5)/ANCHOR_N*Math.PI*2); if(xBolt < -1e-4){ const d=BASE_R-xBolt; sumTensionSq += d*d; } }
const boltCapNm = ANCHOR_CAP * (sumTensionSq / (BASE_R + ANCHOR_R));

let last = performance.now();
function loop(now){
  requestAnimationFrame(loop);
  const dt = Math.min((now-last)/1000, 0.05); last = now;
  let maxT = 0;
  for(let i=0;i<6;i++){ const e=Math.abs(tgt[i]-cur[i]); if(e>0.03) maxT=Math.max(maxT, e/SPECS[i].vMax); }
  if(demo && !dragging){
    let done = true;
    for(let i=0;i<6;i++){
      const err = tgt[i]-cur[i];
      if(Math.abs(err)>0.2||Math.abs(vel[i])>0.5) done=false;
      const vSync = maxT>1e-4 ? Math.abs(err)/maxT : SPECS[i].vMax;
      const vDes = Math.sign(err)*Math.min(SPECS[i].vMax,vSync,Math.sqrt(2*SPECS[i].aMax*Math.abs(err)*0.78));
      vel[i] += clamp(vDes-vel[i],-SPECS[i].aMax*dt,SPECS[i].aMax*dt);
      cur[i] = clamp(cur[i]+vel[i]*dt,SPECS[i].min,SPECS[i].max);
    }
    if(done){ hold+=dt; if(hold>0.45){ hold=0; wp=(wp+1)%WAYPOINTS.length; tgt=WAYPOINTS[wp].slice(); } }
  } else if(!dragging){
    for(let i=0;i<6;i++){
      const err = tgt[i]-cur[i];
      const vSync = maxT>1e-4 ? Math.abs(err)/maxT : SPECS[i].vMax;
      const vDes = Math.sign(err)*Math.min(SPECS[i].vMax,vSync,Math.sqrt(2*SPECS[i].aMax*Math.abs(err)*0.78));
      vel[i] += clamp(vDes-vel[i],-SPECS[i].aMax*dt,SPECS[i].aMax*dt);
      cur[i] = clamp(cur[i]+vel[i]*dt,SPECS[i].min,SPECS[i].max);
    }
  }
  j1.rotation.y=cur[0]*DEG; j2.rotation.z=-cur[1]*DEG; j3.rotation.z=-cur[2]*DEG;
  j4.rotation.z=-cur[3]*DEG; j5.rotation.y=cur[4]*DEG; j6.rotation.x=cur[5]*DEG;

  const f = fk(cur);
  let totM=0, cx=0, cz=0;
  const wM = MASSES.map(it=>{ const p=it.f<0?{x:it.c[0],y:it.c[1],z:it.c[2]}:tfPt(f.frames[it.f],it.c); totM+=it.m; cx+=p.x*it.m; cz+=p.z*it.m; return {...it,p}; });
  const tip = totM*G*Math.hypot(cx/totM, cz/totM), freeCap = totM*G*BASE_R;
  const fsFree = tip>1e-3?freeCap/tip:99, fsAnc = tip>1e-3?(freeCap+boltCapNm)/tip:99;
  for(let i=0;i<6;i++){
    const pi=tfPt(f.frames[i],[0,0,0]), zi=f.axes[i]; let tau=0;
    for(const it of wM){ if(it.f<i) continue; const rx=it.p.x-pi.x,rz=it.p.z-pi.z,fy=it.m*G; tau+=zi.x*(-rz*fy)+zi.z*(rx*fy); }
    const absT=Math.abs(tau);
    document.getElementById('val-'+i).textContent=\`\${cur[i].toFixed(1)}° · \${Math.round(absT)} N·m (\${Math.round(absT/SPECS[i].rated*100)}%)\`;
  }
  document.getElementById('tcpReadout').textContent=\`TCP (\${f.cube.x.toFixed(2)}, \${f.cube.y.toFixed(2)}, \${f.cube.z.toFixed(2)}) m\`;
  document.getElementById('engStats').textContent=\`Massa: \${totM.toFixed(1)} kg · Tombamento: \${Math.round(tip)} N·m · FS base solta: \${fsFree>20?'>20':fsFree.toFixed(2)} · FS chumbadores: \${fsAnc>20?'>20':fsAnc.toFixed(2)}\`;
  document.getElementById('hudSubtitle').textContent=\`Base 87,05 cm (2× Ø340×44 · 240→200) · Degrau J4 (Z = 0) · Tela IMAX 70mm 5,005×3,50 m (8 mm) · 20 kg · FS \${fsAnc>20?'>20':fsAnc.toFixed(1)}\`;

  orbit.update();
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
</script>
</body>
</html>`;
}

export function downloadStandaloneHtml(
  config: RobotDesignConfig = DEFAULT_DESIGN_CONFIG,
): void {
  const html = buildStandaloneHtmlDocument(config);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `robo-6-eixos-base${config.baseVariant}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
