export function mountHeartParticleTheme(root){
  if(!root)return ()=>{};
  const canvas=root.querySelector('#heartParticleCanvas');
  const ctx=canvas?.getContext('2d',{alpha:false,desynchronized:true});
  if(!canvas||!ctx)return ()=>{};
  const TAU=Math.PI*2,rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
  const palette=[[37,143,255],[157,91,255],[255,76,174],[255,145,58],[34,222,205],[255,220,72]];
  const colors=palette.map(([r,g,b])=>({r,g,b}));
  const colorAt=seconds=>{
    const phase=seconds/15,slot=Math.floor(phase),mix=phase-slot,a=colors[slot%colors.length],b=colors[(slot+1)%colors.length];
    const t=mix*mix*(3-2*mix);
    return 'rgb('+Math.round(lerp(a.r,b.r,t))+','+Math.round(lerp(a.g,b.g,t))+','+Math.round(lerp(a.b,b.b,t))+')';
  };
  const heartPoint=t=>({x:16*Math.pow(Math.sin(t),3),y:-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))});
  let width=0,height=0,dpr=1,clock=0,last=0,raf=0,active=true,particles=[],ambient=[],color='',colorRgb=colors[0];
  const center={x:0,y:0};
  const scale=()=>Math.min(width,height)*.235/16;
  const target=()=>{const p=heartPoint(Math.random()*TAU),r=Math.sqrt(Math.random());return{x:p.x*r*.94,y:p.y*r*.94};};
  class Particle{
    constructor(){this.target=target();this.x=rand(0,width);this.y=rand(0,height);this.z=rand(-.6,.6);this.size=rand(.8,1.25);this.alpha=rand(.72,.88);this.phase=rand(0,TAU);this.angle=rand(0,TAU);this.orbit=rand(.4,1.25);}
    update(dt,beat){
      const k=scale(),pulse=1+beat*.045,z=1+this.z*.08;
      const tx=center.x+this.target.x*k*pulse*z,ty=center.y+this.target.y*k*pulse*z;
      this.angle+=dt*(.45+this.orbit*.3);
      const wobbleX=Math.sin(clock*2.1+this.phase)*1.8+Math.cos(clock*1.55+this.phase*1.7)*.7+Math.cos(this.angle)*this.orbit;
      const wobbleY=Math.cos(clock*1.55+this.phase*1.7)*1.8+Math.sin(clock*.85+this.phase*2.4)*.7+Math.sin(this.angle)*this.orbit;
      const follow=1-Math.exp(-dt*6.5);
      this.x=lerp(this.x,tx+wobbleX,follow);this.y=lerp(this.y,ty+wobbleY,follow);
      this.z=clamp(this.z+Math.sin(clock*.7+this.phase)*dt*.035,-.6,.6);
    }
    draw(){
      const twinkle=.96+.04*Math.sin(clock*1.5+this.phase);
      ctx.globalAlpha=this.alpha*twinkle;ctx.fillStyle=color;ctx.beginPath();ctx.arc(this.x,this.y,this.size*(1+this.z*.08),0,TAU);ctx.fill();
      ctx.globalAlpha=this.alpha*.07;ctx.beginPath();ctx.arc(this.x,this.y,this.size*2.1,0,TAU);ctx.fill();
    }
  }
  function resize(){
    const oldW=width,oldH=height;const rect=root.getBoundingClientRect();
    width=Math.max(1,Math.round(rect.width||innerWidth));height=Math.max(1,Math.round(rect.height||innerHeight));
    dpr=Math.min(devicePixelRatio||1,1.35);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    if(!particles.length){
      center.x=width/2;center.y=height/2;
      const count=width<700?900:1600;
      particles=Array.from({length:count},()=>new Particle());
      ambient=Array.from({length:36},()=>({x:rand(0,width),y:rand(0,height),r:rand(.45,1.1),phase:rand(0,TAU),speed:rand(5,14)}));
    }else{
      const sx=oldW?width/oldW:1,sy=oldH?height/oldH:1;
      for(const p of particles){p.x*=sx;p.y*=sy;}
      for(const p of ambient){p.x*=sx;p.y*=sy;}
      center.x=width/2;center.y=height/2;
    }
  }
  function drawAura(beat){
    const k=scale(),pulse=1+beat*.1;
    const glow=ctx.createRadialGradient(center.x,center.y,k*1.5,center.x,center.y,k*17*pulse);
    glow.addColorStop(0,'rgba('+colorRgb.r+','+colorRgb.g+','+colorRgb.b+',.13)');glow.addColorStop(.35,'rgba('+colorRgb.r+','+colorRgb.g+','+colorRgb.b+',.055)');glow.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=glow;ctx.fillRect(center.x-k*18,center.y-k*18,k*36,k*36);
  }
  function drawStreams(){
    ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle=color;ctx.lineWidth=1;
    for(let j=0;j<3;j++){
      ctx.beginPath();
      for(let i=0;i<56;i++){const t=i/55,angle=clock*.65*(j===1?-1:1)+t*TAU*1.7+j*2.1,r=scale()*(21-t*13),x=center.x+Math.cos(angle)*r,y=center.y+Math.sin(angle)*r*.7;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawEnergy(beat){
    ctx.save();ctx.globalAlpha=.075+beat*.025;ctx.strokeStyle=color;ctx.lineWidth=1;
    for(let i=0;i<2;i++){const r=scale()*(15+i*2)+Math.sin(clock*1.5+i)*2.5;ctx.beginPath();ctx.ellipse(center.x,center.y,r,r*.85,0,0,TAU);ctx.stroke();}
    ctx.restore();
  }
  function frame(ts){
    if(!active||!root.isConnected)return;
    if(document.hidden){last=0;return;}
    if(!last)last=ts;const dt=Math.min((ts-last)/1000,.033);last=ts;clock+=dt;
    const nextColor=colorAt(clock);if(nextColor!==color){color=nextColor;const phase=clock/15,slot=Math.floor(phase),mix=phase-slot,a=colors[slot%colors.length],b=colors[(slot+1)%colors.length],t=mix*mix*(3-2*mix);colorRgb={r:Math.round(lerp(a.r,b.r,t)),g:Math.round(lerp(a.g,b.g,t)),b:Math.round(lerp(a.b,b.b,t))};root.style.setProperty('--heart-particle-color',color);}
    const phase=clock*1.15,beat=Math.min(1,Math.pow(Math.max(0,Math.sin(phase)),12)+Math.pow(Math.max(0,Math.sin(phase-.72)),18)*.42);
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
    drawAura(beat);
    for(const p of ambient){p.phase+=dt*p.speed*.08;p.y-=dt*p.speed*.25;if(p.y<-4){p.y=height+4;p.x=rand(0,width);}ctx.globalAlpha=.18+.22*(.5+.5*Math.sin(p.phase));ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,TAU);ctx.fill();}
    for(const p of particles)p.update(dt,beat);
    drawStreams();drawEnergy(beat);
    for(const p of particles)p.draw();
    ctx.globalAlpha=1;raf=requestAnimationFrame(frame);
  }
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;
  const onVisibility=()=>{last=0;if(document.hidden){cancelAnimationFrame(raf);}else if(active){raf=requestAnimationFrame(frame);}};
  observer?.observe(root);window.addEventListener('resize',resize,{passive:true});document.addEventListener('visibilitychange',onVisibility);
  resize();raf=requestAnimationFrame(frame);
  return ()=>{active=false;cancelAnimationFrame(raf);observer?.disconnect();window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',onVisibility);particles.length=0;ambient.length=0;};
}
