// Race-start cutscene, adapted from the supplied PreRaceCutscene scene.
// It is started/stopped by the game flow so the race state and multiplayer handoff remain authoritative.
window.PreRaceCutscene = (() => {
  const PAL = {
    void:'#000000', tissueBase:'#180c12', tissueMid:'#24111b', tissueSoft:'#2e1622',
    ridgeRim:'#3a1c2b', mote:'#462234', white:'#ffffff', shadow:'#2b2433',
    gold:'#ffe680', goldDark:'#7a661c'
  };
  const FONT = {
    A:['01110','10001','10001','11111','10001','10001','10001'], B:['11110','10001','10001','11110','10001','10001','11110'],
    C:['01110','10001','10000','10000','10000','10001','01110'], E:['11111','10000','10000','11110','10000','10000','11111'],
    F:['11111','10000','10000','11110','10000','10000','10000'], H:['10001','10001','10001','11111','10001','10001','10001'],
    I:['01110','00100','00100','00100','00100','00100','01110'], K:['10001','10010','10100','11000','10100','10010','10001'],
    L:['10000','10000','10000','10000','10000','10000','11111'], M:['10001','11011','10101','10101','10001','10001','10001'],
    N:['10001','11001','10101','10011','10001','10001','10001'], O:['01110','10001','10001','10001','10001','10001','01110'],
    P:['11110','10001','10001','11110','10000','10000','10000'], R:['11110','10001','10001','11110','10100','10010','10001'],
    S:['01111','10000','10000','01110','00001','00001','11110'], T:['11111','00100','00100','00100','00100','00100','00100'],
    U:['10001','10001','10001','10001','10001','10001','01110'], W:['10001','10001','10001','10101','10101','11011','10001'],
    Y:['10001','10001','01010','00100','00100','00100','00100'], 1:['00100','01100','00100','00100','00100','00100','01110'],
    2:['01110','10001','00001','00110','01000','10000','11111'], 3:['11110','00001','00001','01110','00001','00001','11110'],
    '!':['00100','00100','00100','00100','00100','00000','00100']
  };

  let canvas, ctx, lightCanvas, lightCtx;
  let PIXEL_SIZE = 3, vw = 0, vh = 0, active = false, raf = 0, last = 0;
  const state = { time:0, released:false, flashAlpha:0, shake:0, camX:0, barH:0, squeeze:0, countdownStep:0, done:false, paused:false, goRequested:false, sperms:[], particles:[], waves:[], motes:[] };
  let audioCtx = null, callbacks = {};

  function unlockAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  }
  function sfxBuildup() {
    if (!audioCtx) return;
    const t = audioCtx.currentTime, osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(58,t); osc.frequency.exponentialRampToValueAtTime(175,t+.45);
    g.gain.setValueAtTime(.01,t); g.gain.linearRampToValueAtTime(.08,t+.42); g.gain.exponentialRampToValueAtTime(.001,t+.5);
    osc.connect(g); g.connect(audioCtx.destination); osc.start(t); osc.stop(t+.52);
  }
  function sfxFlashBurst() {
    if (!audioCtx) return;
    const t = audioCtx.currentTime, osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(190,t); osc.frequency.exponentialRampToValueAtTime(42,t+.35);
    g.gain.setValueAtTime(.16,t); g.gain.exponentialRampToValueAtTime(.001,t+.38);
    osc.connect(g); g.connect(audioCtx.destination); osc.start(t); osc.stop(t+.4);
    const size = Math.floor(audioCtx.sampleRate*.45), buf = audioCtx.createBuffer(1,size,audioCtx.sampleRate), data = buf.getChannelData(0);
    for(let i=0;i<size;i++) data[i]=Math.random()*2-1;
    const noise=audioCtx.createBufferSource(), filter=audioCtx.createBiquadFilter(), ng=audioCtx.createGain();
    noise.buffer=buf; filter.type='bandpass'; filter.frequency.setValueAtTime(950,t); filter.frequency.exponentialRampToValueAtTime(240,t+.45); filter.Q.value=1.4;
    ng.gain.setValueAtTime(.14,t); ng.gain.exponentialRampToValueAtTime(.001,t+.45);
    noise.connect(filter); filter.connect(ng); ng.connect(audioCtx.destination); noise.start(t);
  }
  function sfxBeep(go) {
    if (!audioCtx) return;
    const t=audioCtx.currentTime, osc=audioCtx.createOscillator(), g=audioCtx.createGain();
    osc.type='square'; osc.frequency.setValueAtTime(go?784:440,t);
    if(go) osc.frequency.exponentialRampToValueAtTime(1046,t+.14);
    g.gain.setValueAtTime(.06,t); g.gain.exponentialRampToValueAtTime(.001,t+(go?.22:.09));
    osc.connect(g); g.connect(audioCtx.destination); osc.start(t); osc.stop(t+.24);
  }
  function wrapAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a< -Math.PI)a+=Math.PI*2;return a;}
  function createSperm(name,isRacer,slotIdx){
    const x=6,y=vh*.5,spine=[]; for(let i=0;i<24;i++)spine.push({x:x-i*1.25,y});
    return {name,isRacer,slotIdx,x,y,vx:0,vy:0,angle:0,angularVel:0,phase:Math.random()*Math.PI*2,effort:.9,alpha:0,visualAngle:0,anchorX:x,anchorY:y,spine,gridX:vw*.36+(isRacer?(slotIdx%2)*-14:50+Math.random()*90),gridY:vh*.5+(isRacer?(slotIdx-2)*16:(Math.random()-.5)*(vh*.42))};
  }
  function play(options = {}) {
    if (!canvas) return;
    callbacks = options.callbacks || {};
    const rosterNames = Array.isArray(options.racers) ? options.racers : [];
    state.time=0; state.released=false; state.flashAlpha=0; state.shake=0; state.camX=0; state.barH=0; state.squeeze=0; state.countdownStep=0; state.done=false; state.paused=false; state.goRequested=false; state.particles=[]; state.waves=[];
    const names=rosterNames.length ? rosterNames.slice(0,7).map((name,i)=>String(name||`RACER ${i+1}`).toUpperCase().replace(/[^A-Z!0-9 ]/g,'').trim().slice(0,8)||`RACER ${i+1}`) : ['YOU','ALPHA','BLINK','COMET','FLASH'];
    state.sperms=[];
    for(let i=0;i<names.length;i++)state.sperms.push(createSperm(names[i],true,i));
    for(let i=0;i<14;i++)state.sperms.push(createSperm('',false,i));
    state.motes=[];
    for(let i=0;i<110;i++)state.motes.push({x:Math.random()*(vw*2.2),y:Math.random()*vh,p:Math.random()*Math.PI*2});
    unlockAudio(); sfxBuildup();
    active=true; canvas.style.display='block'; last=performance.now();
    cancelAnimationFrame(raf); raf=requestAnimationFrame(render);
  }
  function resize(){
    if(!canvas)return;
    const minDim=Math.min(window.innerWidth,window.innerHeight); PIXEL_SIZE=minDim<620?2:3;
    vw=Math.max(120,Math.ceil(window.innerWidth/PIXEL_SIZE)); vh=Math.max(110,Math.ceil(window.innerHeight/PIXEL_SIZE));
    canvas.width=vw; canvas.height=vh; lightCanvas.width=vw; lightCanvas.height=vh; ctx.imageSmoothingEnabled=false;
  }
  function stepSperm(s,targetX,targetY,effortTarget,dt,forceAngleRight=false){
    const dx=targetX-s.x,dy=targetY-s.y,dist=Math.hypot(dx,dy); s.effort+=(effortTarget-s.effort)*(1-Math.exp(-5*dt));
    let desiredAngle=s.angle;
    if(forceAngleRight&&dist<14)desiredAngle=0; else if(dist>4)desiredAngle=Math.atan2(dy,dx);
    const diff=wrapAngle(desiredAngle-s.angle); s.angularVel+=(diff*18-s.angularVel*6)*dt; s.angle=wrapAngle(s.angle+s.angularVel*dt);
    s.phase+=(12+s.effort*15)*dt; const thrust=(35+s.effort*95)*(1+.14*Math.cos(s.phase*2));
    s.vx+=Math.cos(s.angle)*thrust*dt; s.vy+=Math.sin(s.angle)*thrust*dt; const drag=Math.exp(-3.8*dt); s.vx*=drag; s.vy*=drag; s.x+=s.vx*dt; s.y+=s.vy*dt;
    const wallPad=vh*.22; if(s.y<wallPad){s.y=wallPad;s.vy=Math.abs(s.vy)*.4;} if(s.y>vh-wallPad){s.y=vh-wallPad;s.vy=-Math.abs(s.vy)*.4;}
    s.visualAngle=s.angle+Math.sin(-s.phase+.45)*.1; s.anchorX=s.x-Math.cos(s.visualAngle)*2.8; s.anchorY=s.y-Math.sin(s.visualAngle)*2.8;
    const stiff=1-Math.exp(-16*dt); let px=s.anchorX,py=s.anchorY,dxP=-Math.cos(s.visualAngle),dyP=-Math.sin(s.visualAngle);
    for(let i=0;i<s.spine.length;i++){const n=s.spine[i],w=Math.max(.18,.72-i/s.spine.length*.5);n.x+=(px+dxP*1.25-n.x)*stiff*w;n.y+=(py+dyP*1.25-n.y)*stiff*w;let sx=n.x-px,sy=n.y-py,len=Math.hypot(sx,sy);if(len<.0001){sx=dxP;sy=dyP;len=1;}dxP=sx/len;dyP=sy/len;n.x=px+dxP*1.25;n.y=py+dyP*1.25;px=n.x;py=n.y;}
  }
  function step(dt){
    if(state.paused)return;
    state.time+=dt; const t=state.time;
    const targetBar=t<4.5?Math.min(18,vh*.09):0; state.barH+=(targetBar-state.barH)*(1-Math.exp(-4.5*dt));
    state.shake=Math.max(0,state.shake-dt*8); state.flashAlpha=Math.max(0,state.flashAlpha-dt*2.1);
    if(t<.52){state.squeeze=t/.52*14+Math.sin(t*42)*3;state.shake=.6;}else state.squeeze*=Math.exp(-7*dt);
    if(t>=.52&&!state.released){
      state.released=true;state.flashAlpha=1;state.shake=4.6;sfxFlashBurst();
      state.waves.push({x:14,y:vh*.5,r:4,maxR:vw*.65,alpha:1},{x:14,y:vh*.5,r:2,maxR:vw*.42,alpha:.85});
      state.sperms.forEach((s,idx)=>{s.alpha=1;const spread=(Math.random()-.5)*.85,jetSpeed=(s.isRacer?210:180)+Math.random()*140;s.x=12+(idx%3)*4;s.y=vh*.5+(Math.random()-.5)*14;s.vx=Math.cos(spread)*jetSpeed;s.vy=Math.sin(spread)*jetSpeed;s.angle=spread;s.effort=1.4;for(let k=0;k<s.spine.length;k++){s.spine[k].x=s.x-(k+1)*1.1;s.spine[k].y=s.y;}});
      for(let i=0;i<65;i++){const a=(Math.random()-.5)*1.15,sp=70+Math.random()*210;state.particles.push({x:10,y:vh*.5+(Math.random()-.5)*16,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:.4+Math.random()*.5,color:i%4===0?PAL.gold:PAL.white});}
    }
    if(state.released){
      const isSprint=t>=4.55;
      state.sperms.forEach(s=>{
        if(!s.isRacer&&t>1.8)s.alpha=Math.max(0,s.alpha-1.2*dt);
        if(isSprint)stepSperm(s,vw*1.4,s.gridY,1.15,dt,true);
        else if(t<1.35){stepSperm(s,s.gridX+25,s.gridY,1.35,dt,false);if(Math.random()<.35)state.particles.push({x:s.anchorX,y:s.anchorY,vx:-Math.cos(s.angle)*20,vy:-Math.sin(s.angle)*20,life:.25,color:PAL.white});}
        else stepSperm(s,s.gridX,s.gridY,.32,dt,true);
      });
    }
    const countdownTimes=[2.55,3.22,3.88];
    if(state.countdownStep<3&&t>=countdownTimes[state.countdownStep]){state.countdownStep++;sfxBeep(false);if(callbacks.onCountdown)callbacks.onCountdown(state.countdownStep);}
    if(t>=4.55&&state.countdownStep===3&&!state.goRequested){state.goRequested=true;const canGo=!callbacks.onGo||callbacks.onGo()!==false;if(canGo){state.countdownStep=4;sfxBeep(true);state.done=true;}else{state.paused=true;state.goRequested=false;}}
    const targetCamX=t<.52?0:Math.min(vw*.22,(t-.52)*28); state.camX+=(targetCamX-state.camX)*(1-Math.exp(-3.5*dt));
    for(let i=state.particles.length-1;i>=0;i--){const p=state.particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.exp(-3*dt);p.vy*=Math.exp(-3*dt);p.life-=dt;if(p.life<=0)state.particles.splice(i,1);}
    for(let i=state.waves.length-1;i>=0;i--){const w=state.waves[i];w.r+=160*dt;w.alpha-=1.2*dt;if(w.alpha<=0||w.r>=w.maxR)state.waves.splice(i,1);}
  }
  function plotDisk(cx,cy,r,color){ctx.fillStyle=color;const px=Math.round(cx),py=Math.round(cy);if(r<=.6){ctx.fillRect(px,py,1,1);return;}const rc=Math.ceil(r),r2=r*r;for(let dy=-rc;dy<=rc;dy++)for(let dx=-rc;dx<=rc;dx++)if(dx*dx+dy*dy<=r2)ctx.fillRect(px+dx,py+dy,1,1);}
  function drawEntranceCanal(camX,time){
    const topPts=[],botPts=[],stepX=10;
    for(let x=-20;x<=vw+120;x+=stepX){const u=x/vw,cy=vh*.5+Math.sin(u*5)*vh*.08,widen=u>.56?(u-.56)*120:0,pinchZone=Math.exp(-Math.pow((x-14)/28,2)),pinch=pinchZone*(vh*.22+state.squeeze),openChamber=x>55?Math.min(vh*.08,(x-55)*.15):0,pillow=Math.sin(x*.045)*7+Math.cos(x*.09)*3,hw=Math.max(4,vh*.28+widen+openChamber-pinch+pillow);topPts.push({x,y:Math.max(8,cy-hw)});botPts.push({x,y:Math.min(vh-8,cy+hw)});}
    function trace(pts){ctx.moveTo(pts[0].x-camX,pts[0].y);for(let i=0;i<pts.length-1;i++){const xc=(pts[i].x+pts[i+1].x)*.5-camX,yc=(pts[i].y+pts[i+1].y)*.5;ctx.quadraticCurveTo(pts[i].x-camX,pts[i].y,xc,yc);}ctx.lineTo(pts.at(-1).x-camX,pts.at(-1).y);}
    ctx.fillStyle=PAL.tissueBase;ctx.beginPath();ctx.moveTo(-40,-20);trace(topPts);ctx.lineTo(vw+40,-20);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(-40,vh+20);trace(botPts);ctx.lineTo(vw+40,vh+20);ctx.closePath();ctx.fill();
    ctx.strokeStyle=PAL.ridgeRim;ctx.lineWidth=1.5;ctx.beginPath();trace(topPts);ctx.stroke();ctx.beginPath();trace(botPts);ctx.stroke();
    ctx.fillStyle=PAL.mote;for(const m of state.motes){const x=m.x-camX+Math.sin(time+m.p)*1.5,y=m.y+Math.cos(time*.9+m.p)*1.5;if(x>=0&&x<vw&&y>=0&&y<vh)ctx.fillRect(Math.round(x),Math.round(y),1,1);}
  }
  function drawSperm(s,camX){
    if(s.alpha<=.02)return;const sx=s.x-camX,sy=s.y;if(sx< -45||sx>vw+45)return;ctx.save();ctx.globalAlpha=s.alpha;ctx.fillStyle=PAL.white;
    const ca=Math.cos(-s.visualAngle),sa=Math.sin(-s.visualAngle),recoil=Math.sin(-s.phase+.45)*.3,hx=sx-Math.sin(s.visualAngle)*recoil,hy=sy+Math.cos(s.visualAngle)*recoil;
    for(let py=Math.floor(hy-5);py<=Math.ceil(hy+5);py++)for(let px=Math.floor(hx-5);px<=Math.ceil(hx+5);px++){const dx=px-hx,dy=py-hy,lx=dx*ca-dy*sa,ly=dx*sa+dy*ca,nx=lx/3.7;if(nx< -1||nx>1)continue;const ny=ly/(2.4*(1-.16*nx));if(nx*nx+ny*ny<=1)ctx.fillRect(px,py,1,1);}
    const amp=2.3+s.effort*1.9,pts=[{x:s.anchorX-camX,y:s.anchorY}];for(let i=0;i<s.spine.length;i++){const n=s.spine[i],p=i===0?{x:s.anchorX,y:s.anchorY}:s.spine[i-1];let tx=n.x-p.x,ty=n.y-p.y,len=Math.hypot(tx,ty)||1;tx/=len;ty/=len;const u=(i+1)/s.spine.length,wave=Math.sin(u*9-s.phase)*amp*Math.pow(u,1.18);pts.push({x:n.x-camX-ty*wave,y:n.y+tx*wave});}
    for(let i=0;i<pts.length-1;i++){const p=pts[i],q=pts[i+1],steps=Math.max(2,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)*3));for(let k=0;k<=steps;k++){const f=k/steps,u=(i+f)/(pts.length-1),r=u<.18?.95-u/.18*.45:.5;plotDisk(p.x+(q.x-p.x)*f,p.y+(q.y-p.y)*f,r,PAL.white);}}ctx.restore();
  }
  function drawBitmapText(text,cx,cy,scale,color,shadowColor=PAL.shadow){
    const width=(text.length*6-1)*scale,sx=Math.round(cx-width*.5),sy=Math.round(cy-7*scale*.5);
    for(let i=0;i<text.length;i++){const glyph=FONT[text[i]];if(!glyph)continue;for(let r=0;r<7;r++)for(let c=0;c<5;c++){if(glyph[r][c]!=='1')continue;const x=sx+(i*6+c)*scale,y=sy+r*scale;if(shadowColor){ctx.fillStyle=shadowColor;ctx.fillRect(x,y+scale,scale,scale);}ctx.fillStyle=color;ctx.fillRect(x,y,scale,scale);}}
  }
  function render(now){
    if(!active)return;const dt=Math.min((now-last)/1000,.05);last=now;step(dt);const t=state.time,sx=state.shake>.05?(Math.random()-.5)*state.shake*2:0,sy=state.shake>.05?(Math.random()-.5)*state.shake*2:0,camX=state.camX+sx;
    ctx.fillStyle=PAL.void;ctx.fillRect(0,0,vw,vh);ctx.save();ctx.translate(0,sy);drawEntranceCanal(camX,t);
    lightCtx.globalCompositeOperation='source-over';lightCtx.fillStyle=`rgba(0,0,0,${Math.max(.1,1-state.flashAlpha)})`;lightCtx.fillRect(0,0,vw,vh);lightCtx.globalCompositeOperation='destination-out';
    function punch(x,y,r,a=1){if(x+r<0||x-r>vw)return;const g=lightCtx.createRadialGradient(x,y,2,x,y,r);g.addColorStop(0,`rgba(0,0,0,${a})`);g.addColorStop(.55,`rgba(0,0,0,${.55*a})`);g.addColorStop(1,'rgba(0,0,0,0)');lightCtx.fillStyle=g;lightCtx.beginPath();lightCtx.arc(x,y,r,0,Math.PI*2);lightCtx.fill();}
    const portalGlow=t<.52?26+t/.52*28:Math.max(0,65-(t-.52)*30);if(portalGlow>2)punch(12-camX,vh*.5,portalGlow);
    for(const s of state.sperms)if(s.alpha>.05)punch(s.x-camX,s.y,s.isRacer?42:24,s.alpha);ctx.drawImage(lightCanvas,0,0);
    ctx.globalCompositeOperation='lighter';if(portalGlow>2){const pg=ctx.createRadialGradient(10-camX,vh*.5,2,10-camX,vh*.5,portalGlow);pg.addColorStop(0,'rgba(255,255,255,.75)');pg.addColorStop(.5,'rgba(255,230,128,.25)');pg.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=pg;ctx.beginPath();ctx.arc(10-camX,vh*.5,portalGlow,0,Math.PI*2);ctx.fill();}
    for(const s of state.sperms){if(s.alpha<=.05)continue;const x=s.x-camX,g=ctx.createRadialGradient(x,s.y,1,x,s.y,20);g.addColorStop(0,`rgba(255,255,255,${.32*s.alpha})`);g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,s.y,20,0,Math.PI*2);ctx.fill();}ctx.globalCompositeOperation='source-over';
    for(const w of state.waves){ctx.strokeStyle=`rgba(255,255,255,${w.alpha})`;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(Math.round(w.x-camX),Math.round(w.y),Math.round(w.r),0,Math.PI*2);ctx.stroke();}
    for(const p of state.particles){ctx.fillStyle=p.color;ctx.fillRect(Math.round(p.x-camX),Math.round(p.y),1,1);}for(const s of state.sperms)drawSperm(s,camX);
    if(t>1.9&&t<4.8){state.sperms.filter(s=>s.isRacer).forEach((s,i)=>{if(s.name)drawBitmapText(s.name,s.x-camX,s.y-9,1,i===0?PAL.gold:PAL.white,null);});}
    if(state.countdownStep>0&&t<5.3){const labels=['','3','2','1','SWIM!'],go=state.countdownStep===4;drawBitmapText(labels[state.countdownStep],vw*.5,vh*.24,go?3:4,go?PAL.gold:PAL.white);}
    ctx.restore();if(state.flashAlpha>.01){ctx.fillStyle=`rgba(255,255,255,${state.flashAlpha})`;ctx.fillRect(0,0,vw,vh);}if(state.barH>.5){const bar=Math.round(state.barH);ctx.fillStyle=PAL.void;ctx.fillRect(0,0,vw,bar);ctx.fillRect(0,vh-bar,vw,bar);}raf=requestAnimationFrame(render);
  }
  function init(targetCanvas){canvas=targetCanvas;ctx=canvas.getContext('2d',{alpha:false});lightCanvas=document.createElement('canvas');lightCtx=lightCanvas.getContext('2d');canvas.style.display='none';window.addEventListener('resize',resize);resize();}
  function resume(){if(!active)return;state.paused=false;state.goRequested=false;last=performance.now();}
  function stop(){active=false;state.paused=false;cancelAnimationFrame(raf);if(canvas){canvas.style.display='none';ctx.clearRect(0,0,canvas.width,canvas.height);}}
  init(document.getElementById('preRaceCutsceneCanvas'));
  return { play, resume, stop, isDone:()=>state.done };
})();
