// Scenes share a 600-unit short edge. Only the selected painter ships in each iframe.
export function buildThinkingTiles(tileArtifact) {
  return [
    ['night-drive', 'Night Drive', 'A neon road races toward a striped sunset beyond violet mountains.', drive],
    ['crane-valley', 'Crane Valley', 'A flock crosses a vermilion sun above drifting layers of ink mountains.', valley],
    ['moon-jellies', 'Moon Jellies', 'Translucent blue and violet jellyfish pulse through shafts of light.', ocean],
    ['event-horizon', 'Event Horizon', 'A black hole bends a blazing golden accretion disk against a field of stars.', eclipse],
    ['prism-knot', 'Prism Knot', 'A rotating sculptural ribbon woven from spectral filaments.', prism],
    ['synapse', 'Synapse', 'Signals cascade through a luminous network of connected neurons.', synapse],
    ['edge-runner', 'Edge Runner', 'A comet of light traces the perimeter of the tile.', edge],
    ['chromatic-tide', 'Chromatic Tide', 'Translucent waves of turquoise, blue and magenta flow over each other.', tide],
    ['warp-flight', 'Warp Flight', 'Fly through a field of stars with a gently banking vanishing point.', flight],
    ['flat-trace', 'Flat Trace', 'A single solid turquoise stroke laps a dark border without glow.', trace],
    ['pixel-julia', 'Pixel Julia', 'A shifting Julia fractal in crisp arcade pixels.', fractal],
    ['switchboard', 'Switchboard', 'Two-tone quarter circles rotate into new pathways.', paths],
    ['regatta', 'Regatta', 'Geometric sails cross a sea of moving cut-paper waves.', boats],
    ['paper-tunnel', 'Paper Tunnel', 'Dive into rotating nested layers of contrasting flat color.', tunnel],
  ].map(([key, name, description, paint]) => tileArtifact({
    slug: 'thinking-' + key, name, description, tags: ['thinking','aesthetic','ambient'],
    dataKeys: [], defaultData: {}, bgDark: '#040718', bgLight: '#040718',
    html: '<canvas id="scene" style="position:absolute;inset:0;width:100%;height:100%"></canvas>',
    js: '(' + animate.toString() + ')(' + paint.toString() + ', ' + (paint === tide ? 480 : 1280) + ');',
  }));
}

function animate(paint, maxEdge) {
  const canvas = document.getElementById('scene');
  const c = canvas.getContext('2d', {alpha:false});
  const {sin, cos, PI} = Math, tau = PI*2;
  let seed, w, h, elapsed = 0, last = -100;
  const rand = () => (seed = seed*16807 % 2147483647) / 2147483647;
  const ink = color => tones ? tones.map(color) : color;
  function gradient(g, colors) {
    colors.forEach((color,i) => g.addColorStop(i/(colors.length-1), ink(color)));
    return g;
  }
  const wash = (y,z,...colors) => gradient(c.createLinearGradient(0,y,0,z),colors);
  function rect(x,y,a,b,color) {
    c.fillStyle=ink(color); c.fillRect(x,y,a,b);
  }
  function oval(x,y,a,b,color) {
    c.beginPath(); c.ellipse(x,y,a,b,0,0,tau); c.fillStyle=ink(color); c.fill();
  }
  function glow(x,y,r,color) {
    rect(x-r,y-r,2*r,2*r,gradient(c.createRadialGradient(x,y,0,x,y,r),[color,color.slice(0,7)+'00']));
  }
  function line(color,size) {
    c.strokeStyle=ink(color); c.lineWidth=size; c.stroke();
  }
  function stars(t,n) {
    for(let i=0;i<n;i++){
      const x=rand()*w, y=rand()*h, a=rand()**6*1.6+.6;
      c.globalAlpha=.55+.4*sin(t*1.4+i);
      rect(x,y,a,a,'#dcf3ff');
      if(i%37===0) glow(x,y,10,'#80afff90');
    }
    c.globalAlpha=1;
  }
  function resize(){
    const scale=Math.min(devicePixelRatio,maxEdge/Math.max(innerWidth,innerHeight));
    canvas.width=Math.max(1,innerWidth*scale); canvas.height=Math.max(1,innerHeight*scale);
    const k=Math.min(canvas.width,canvas.height)/600;
    w=canvas.width/k; h=canvas.height/k;
    c.setTransform(k,0,0,k,0,0);
  }
  function frame(ms){
    requestAnimationFrame(frame);
    if(document.hidden || ms-last < (Math.max(canvas.width,canvas.height)<700 ? 65 : 32)) return;
    draw(ms);
  }
  function draw(ms){
    elapsed += Math.min(ms-last,150)*(tune.speed||100)/100000;
    last=ms; seed=7563;
    c.save();
    paint({c,w,h,ink,t:elapsed,sin,cos,tau,rand,rect,oval,glow,line,wash,stars});
    c.restore();
  }
  resize();
  draw(0);
  addEventListener('resize',()=>{resize();draw(performance.now());});
  startThinkingMotion(()=>requestAnimationFrame(frame));
}

function drive({ink,c,w,h,t,sin,cos,rect,oval,glow,line,wash,stars}){
  const x=w/2, y=h*.65;
  rect(0,0,w,h,wash(0,y,'#090526','#310855','#982075','#ff545d'));
  stars(t,320);
  glow(x,y-105,320,'#ff503cad');
  c.save();
  oval(x,y-111,tune.sun||160,tune.sun||160,wash(y-271,y+49,'#fff67d','#ff762f','#ff136c','#d300ac'));
  c.clip();
  for(let i=1;i<16;i++) rect(x-200,y-205+i*16,400,i*.85,'#740e5e');
  c.restore();
  for(let i=0;i<4;i++){
    c.beginPath();
    for(let u=-5;u<w+6;u+=4){
      const a=u+t*(3+3*i), d=Math.min(1,Math.abs(u-x)/300);
      const v=y-(1-i*.21)*(18+d*(105+42*sin(a*.027+i*6)+15*cos(a*.085)+7*sin(a*.21)));
      c.lineTo(u,v);
    }
    line('#ff66d08c',2);
    c.lineTo(w,y+1); c.lineTo(0,y+1);
    c.fillStyle=ink(['#932270','#5e1465','#300e51','#100930'][i]); c.fill();
  }
  rect(0,y,w,h-y,wash(y,h,'#740a75','#200736','#080824'));
  c.beginPath();
  for(let j=-36;j<=36;j++){c.moveTo(x+j*4,y);c.lineTo(x+j*(tune.lanes||150),h);}
  for(let j=0;j<20;j++){
    const v=y+(h-y)*((j+t*3)%20/20)**4;
    c.moveTo(0,v);c.lineTo(w,v);
  }
  line(wash(y,h,'#ff55aa','#c72aff','#426cff'),1.7);
  rect(0,y,w,2,'#ffadcd');
  glow(x,y,155,'#ff416387');
}

function valley({c,w,h,t,sin,cos,rand,rect,oval,line,wash}){
  rect(0,0,w,h,wash(0,h,'#edc7a2','#ffecd1','#90b4ae'));
  oval(w*.57,h*.34,tune.sun||110,tune.sun||110,wash(h*.15,h*.52,'#d62c28','#fc7344'));
  for(let i=0;i<35;i++) oval(w*((rand()+t*.005)%1),rand()*h*.55,rand()*165,rand()*2,'#fff1d655');
  for(let j=0;j<7;j++){
    const base=h*(.43+j*.095);
    c.beginPath();
    for(let x=-4;x<=w+4;x+=3){
      const a=x+t*(3+j*2)+j*791;
      const z=base+61*sin(a*.009)+29*sin(a*.026)+10*cos(a*.06)+5*cos(a*.15)+3*sin(a*.61);
      c.lineTo(x,z);
    }
    c.lineTo(w,h);c.lineTo(0,h);
    c.fillStyle=wash(base-95,base+90,['#c89981','#a98773','#798e84','#436e6c','#214c51','#102f3a','#071f2b'][j],j<5?'#ffeace':'#092133');
    c.fill();
  }
  for(let i=0;i<(tune.flock??13);i++){
    const x=w*.48+sin(t*.16)*w*.22-(i%2?1:-1)*i*22, y=h*.23+9*i+16*sin(i*35+t*.7);
    const s=1.2-i*.05, f=12*sin(t*3+i*.39);
    c.save();c.translate(x,y);c.scale(s,s);
    c.beginPath(); c.moveTo(-16,-f); c.quadraticCurveTo(-8,-7,0,1); c.quadraticCurveTo(7,-7,16,-f);
    line('#24242a',2);oval(0,1,4,1.6,'#24242a');c.restore();
  }
}

function ocean({c,w,h,t,sin,cos,tau,rand,rect,oval,line,wash,glow}){
  rect(0,0,w,h,wash(0,h,'#07577a','#02244b','#070525'));
  for(let i=0;i<14;i++){
    const x=rand()*w+40*sin(t*.32+i);
    c.beginPath();c.moveTo(x,0);c.lineTo(x+rand()*90,0);c.lineTo(x-150,h);c.lineTo(x-350,h);
    c.fillStyle=wash(0,h,'#7bffff14','#39aaff00');c.fill();
  }
  for(let i=0;i<180;i++){
    const r=rand()*2;
    oval(rand()*w,(rand()*h+h-t*(5+r*4)%h)%h,r,r,'#aeffff75');
  }
  c.globalCompositeOperation=tones?.light?'multiply':'lighter';
  for(const [i,u,v,k,col] of [[1,.13,.16,.38,'#659fff'],[2,.83,.27,.54,'#be63ff'],[3,.21,.68,.72,'#b363ff'],[4,.53,.39,1.22,'#2bebff']]){
    if(i<=4-(tune.count||4))continue;
    const p=t*2.4+i;
    c.save(); c.translate(w*u+28*sin(.46*t+i),h*v+22*sin(.65*t+i)+6*cos(p));
    c.rotate(.21*sin(.62*t+i)); c.scale(k,k);
    glow(0,0,177,col+'46');
    for(let a=-(tune.tentacles||12);a<=(tune.tentacles||12);a++){
      c.beginPath();
      for(let j=0;j<=32;j++){
        const y=j*(6+2*cos(a*41));
        c.lineTo(a*5.5+sin(y*.045-t*2+a*.42)*(4+y*.04)+y*.13*sin(t+y*.02),y);
      }
      line(wash(0,200,col+'a0',col+'00'),a%4?1:3.5);
    }
    c.scale(1+.095*sin(p),1-.11*sin(p));
    oval(0,0,90,19,col+'44');
    for(let a=-9;a<=9;a++){
      c.beginPath();c.moveTo(0,-79);c.bezierCurveTo(a*9,-78,a*10,-26,a*10,8*cos(a*.7));
      line(col+'4f',1.5);
    }
    c.beginPath();c.moveTo(-91,0);c.bezierCurveTo(-88,-106,88,-106,91,0);
    for(let a=90;a>=-90;a-=2)c.lineTo(a,5*cos(a*.42)+9*cos(a*.07));
    c.fillStyle=wash(-80,10,col+'b0',col+'28',col+'78');c.fill();line(col+'cc',2);
    for(let a=0;a<55;a++){
      const x=rand()*150-75;
      oval(x,-Math.sqrt(1-(x/90)**2)*rand()*68,1.5,1.2,col+'84');
    }
    c.restore();
  }
}

function eclipse({c,w,h,t,sin,cos,tau,rand,rect,oval,line,glow,stars}){
  rect(0,0,w,h,'#040412');stars(t,820);
  c.translate(w/2,h/2);c.rotate((tune.tilt??-15)*tau/360+.07*sin(t*.43));
  c.globalCompositeOperation=tones?.light?'multiply':'lighter';
  glow(0,0,355,'#ad3614a0');
  c.save();c.scale(1,.24);glow(0,0,690,'#ff561cce');c.restore();
  for(let i=0;i<490;i++){
    const r=131+rand()**2*112;
    const a=rand()*tau+t*(2-r*.006);
    c.beginPath();c.arc(0,0,r,a,a+rand()*2);
    line(i%3?'#ff590915':'#ffb9442b',rand()*2);
  }
  c.globalCompositeOperation='source-over';
  oval(0,0,130,130,'#030109');
  c.globalCompositeOperation=tones?.light?'multiply':'lighter';
  // A narrow foreground band crosses the shadow. The far disk stays behind it.
  c.save(); c.scale(1,.045);
  glow(0,0,660,'#ff7409d0'); glow(0,0,390,'#ffdb8aa0'); c.restore();
  for(let i=0;i<740;i++){
    const r=144+rand()**2*620;
    const a=rand()*tau+t*460/r;
    c.beginPath();c.ellipse(0,0,r,r*(tune.disk||5)/100,0,a,a+.15+rand()*.68);
    line(i%4?'#ff67142a':'#ffdc834d',rand()*2.6);
  }
  for(const size of [19,8,3,1]){
    c.beginPath();c.arc(0,0,131,0,tau);line(size>3?'#ff760b3a':'#ffca78bb',size);
  }
  glow(-141,4,80,'#ff8338d4');
}

function prism({c,w,h,t,sin,cos,tau,rect,line,glow}){
  rect(0,0,w,h,'#060419');glow(w*.4,h*.52,380,'#34286caa');
  c.translate(w/2,h/2);
  c.scale(Math.min(1.6,w/630),1);
  c.rotate(.18*sin(t*.45));
  c.globalCompositeOperation=tones?.light?'multiply':'lighter';
  for(let i=0;i<(tune.strands||128);i++){
    const a=i*tau/(tune.strands||128);
    c.beginPath();
    for(let j=0;j<=156;j++){
      const v=j*tau/156, f=3*v+t*.55, r=172+69*cos(f)+43*cos(a+(tune.twists||5)*v-t*.8);
      const z=76*sin(f)+46*sin(a+(tune.twists||5)*v-t*.8);
      c.lineTo(r*cos(2*v),r*sin(2*v)*.69+z);
    }
    line(tones ? tones.ramp[Math.round(135+70*sin(a+t*.5))]+'57' : 'hsla('+(185+105*sin(a+t*.5)+28*sin(t*.32))+',98%,59%,.34)',1.25);
  }
}

function synapse({c,w,h,t,sin,cos,rand,rect,oval,line,wash,glow}){
  rect(0,0,w,h,wash(0,h,'#040825','#062139','#100929'));
  glow(w*.7,h*.6,420,'#49268d66');
  c.globalCompositeOperation=tones?.light?'multiply':'lighter';
  // Connect adjacent layers and delay each wavefront by one layer.
  const layers=tune.layers||7, rows=tune.nodes||6;
  let previous=[];
  for(let i=0;i<layers;i++){
    const nodes=[], n=rows+(i%3)-1;
    const color=i<layers*.5?'#22eaff':'#a172ff';
    const phase=t*1.45-i;
    for(let j=0;j<n;j++){
      const x=w*(.075+.85*i/(layers-1))+16*sin(t*.7+j*8+i);
      const y=h*(j+.5)/n+19*cos(t*.6+i*23+j);
      nodes.push({x,y});
      for(const p of previous){
        if(Math.abs(p.y-y)>190) continue;
        const active=rand()>.5;
        c.beginPath();c.moveTo(p.x,p.y);c.lineTo(x,y);
        line(active?color+'54':color+'24',1.4);
        const u=(phase+1001)%3;
        if(active && u<1){
          const a=p.x+(x-p.x)*u, b=p.y+(y-p.y)*u;
          c.beginPath();c.moveTo(p.x,p.y);c.lineTo(a,b);line(color+'ac',2);
          glow(a,b,19,color+'bc');oval(a,b,3,3,'#ffffff');
        }
      }
      const intensity=Math.max(0,cos(phase*2.094))**6;
      glow(x,y,26+intensity*34,color+'90');
      oval(x,y,5+intensity*4,5+intensity*4,color);
      oval(x,y,3,3,'#f0ffff');
      c.beginPath();c.arc(x,y,10+intensity*8,0,Math.PI*2);line(color+'88',1.2);
    }
    previous=nodes;
  }
}

function edge({c,w,h,t,rect,line,glow}){
  rect(0,0,w,h,'#030715');
  const d=(tune.width||9)/2+2, a=w-2*d,b=h-2*d, length=2*(a+b);
  function point(s){
    s=(s+length)%length;
    if(s<a)return [d+s,d];
    if(s<a+b)return [w-d,d+s-a];
    if(s<2*a+b)return [w-d-(s-a-b),h-d];
    return [d,h-d-(s-2*a-b)];
  }
  c.beginPath();c.rect(d,d,a,b);line('#172955',4);
  c.globalCompositeOperation=tones?.light?'multiply':'lighter';c.lineCap='round';
  const head=(t/4.5%1)*length;
  for(let i=0;i<100;i++){
    const u=i/100, pos=head-length*(tune.length||45)/100*(1-u);
    const [x,y]=point(pos);
    if(i%3===0)glow(x,y,95,'#144eff24');
    const [x2,y2]=point(pos+length*(tune.length||45)/10000);
    c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);
    line(tones ? tones.ramp[70+i]+Math.round(u*255).toString(16).padStart(2,'0') : 'hsla('+(292-116*u)+',100%,60%,'+u+')',tune.width||9);
    line(tones ? tones.colors[3]+Math.round(u**5*255).toString(16).padStart(2,'0') : 'rgba(255,255,255,'+u**5+')',(tune.width||9)*.42);
  }
  const [x,y]=point(head);
  glow(x,y,135,'#147cff9c');glow(x,y,45,'#5cffffeb');
}

function tide({c,w,h,t,sin,cos,rect,wash}){
  rect(0,0,w,h,wash(0,h,'#15063c','#5225b1','#0a0c50'));
  const colors=['#f63399','#ff8965','#a72cfa','#4650ff','#0df6ec','#0499ea','#4142d6','#fe49b2'];
  for(let i=0;i<(tune.waves||8);i++){
    const mid=h*(.12+i*.86/(tune.waves||8)), f=t*(.45+i*.035)+i*.91;
    // Stack soft, illuminated folds with independent wavelengths and drift.
    for(let j=0;j<8;j++){
      c.beginPath();c.moveTo(0,h);
      for(let x=0;x<=w+8;x+=8){
        const v=x/w;
        c.lineTo(x,mid+(tune.amplitude||80)*sin(v*5+f)+38*cos(v*8-t*.6+i*.5)+j*5);
      }
      c.lineTo(w,h);c.closePath();
      c.fillStyle=wash(mid-100,mid+180,colors[i%colors.length]+'44',colors[i%colors.length]+'70','#07053659');
      c.fill();
    }
  }
}

function flight({c,w,h,t,rand,sin,cos,tau}){
  const colors=tones?.colors || ['#080b14','#0078d4','#00b7c3','#f8fafc'];
  c.fillStyle=colors[0]; c.fillRect(0,0,w,h);
  const drift=(tune.drift??3)/100;
  c.translate(w*(.5+drift*sin(t*.45)),h*(.5+drift*cos(t*.65)));
  const progress=t*.17%1;
  for(let i=0;i<(tune.count||550);i++){
    const a=rand()*tau, z=(rand()+1-progress)%1;
    const k=rand()*124+2, r=k/(z+.012);
    const x=cos(a), y=sin(a);
    const size=Math.max(1,Math.round((tune.size||3)*(.4+r/320)));
    const color=colors[i%5<3?3:1+i%2];
    if(tune.streak){
      const back=k/(z+.012+tune.streak*.001);
      c.beginPath();c.moveTo(x*back,y*back);c.lineTo(x*r,y*r);
      c.strokeStyle=color;c.lineWidth=size;c.stroke();
    }else{
      c.fillStyle=color;c.fillRect(Math.round(x*r),Math.round(y*r),size,size);
    }
  }
}

function trace({c,w,h,t}){
  const width=tune.width||14, fraction=(tune.length||28)/100, d=width/2;
  const length=2*(w+h-4*d);
  c.fillStyle=tones?.colors[0]||'#091522';c.fillRect(0,0,w,h);
  c.beginPath();c.rect(d,d,w-2*d,h-2*d);
  c.lineWidth=width;c.strokeStyle=tones?.ramp[36]||'#183344';c.stroke();
  c.setLineDash([length*fraction,length*(1-fraction)]);
  c.lineDashOffset=-(t/4%1)*length;
  c.strokeStyle=tones?.colors[2]||'#48f5c2';c.stroke();
}

function fractal({c,w,h,t,cos,sin}){
  // Evaluate the Julia set on a small integer grid, then scale without filtering.
  const cell=tune.pixel||7, depth=tune.depth||38;
  const nx=Math.round(w/cell), ny=Math.round(h/cell);
  const buffer=fractal.buffer || (fractal.buffer=document.createElement('canvas'));
  if(buffer.width!==nx || buffer.height!==ny){
    buffer.width=nx;buffer.height=ny;
    fractal.image=buffer.getContext('2d').createImageData(nx,ny);
  }
  const pixels=fractal.image.data;
  const palette=tones ? Array.from({length:11},(_,i)=>parseInt(tones.ramp[i*25].slice(1),16)) : [0x080b22,0x161340,0x34246f,0x6731ad,0xb33aae,0xfc6077,0xffbd68,0xfff4ab,0x63f6dc,0x159db0,0x185484];
  const a=-.74+.063*cos(t*.49), b=.17+.085*sin(t*.57);
  const u=cos(t*.13),v=sin(t*.13);
  for(let j=0,p=0;j<ny;j++) for(let i=0;i<nx;i++){
    const dx=(i-nx/2)*cell*.00386,dy=(j-ny/2)*cell*.00386;
    let x=dx*u-dy*v,y=dy*u+dx*v,n=0;
    while(n<depth && x*x+y*y<4){
      const next=x*x-y*y+a;
      y=2*x*y+b;x=next;n++;
    }
    const color=n===depth?(tones?palette[0]:0x05071d):palette[n%palette.length];
    pixels[p++]=color>>16; pixels[p++]=(color>>8)&255; pixels[p++]=color&255; pixels[p++]=255;
  }
  buffer.getContext('2d').putImageData(fractal.image,0,0);
  c.imageSmoothingEnabled=false;
  c.drawImage(buffer,0,0,w,h);
}

function paths({c,w,h,t,rect,line,tau}){
  const size=tune.size||120;
  rect(0,0,w,h,'#102736');
  for(let y=0;y<h;y+=size) for(let x=0;x<w;x+=size){
    const i=x/size,j=y/size;
    const phase=t*.72+(i+j)*.16;
    const f=Math.min(1,phase%1*2.6);
    const turns=Math.floor(phase)+f*f*(3-2*f)+(i*7+j*11+i*j)%3;
    c.save();c.translate(x+size/2,y+size/2);c.scale(size/120,size/120);c.rotate(turns*tau/4);
    for(let k=0;k<2;k++){
      c.beginPath();c.arc(-60,-60,60,0,tau/4);
      line((i+j)%3===0?'#ff6945':(i+j)%3===1?'#ffca51':'#71e2ca',(tune.width||30)*1.2);
      c.rotate(tau/2);
    }
    c.restore();
  }
}

function boats({ink,c,w,h,t,rect,oval,sin,cos}){
  rect(0,0,w,h,'#ff8b67');
  oval(w*.69,h*.36,119,119,'#ffe49c');
  for(let i=0;i<6;i++) {
    const x=(i*349+t*(9+i))%(w+300)-150;
    rect(x,55+i*28,70+i*14,5,'#ffc88e');
  }
  function shape(color,points){
    c.beginPath(); for(const [x,y] of points)c.lineTo(x,y);
    c.closePath();c.fillStyle=ink(color);c.fill();
  }
  const colors=['#295782','#397fa0','#62c7ba','#188b96','#0e6179','#093a5b','#072b46'];
  for(let i=0;i<7;i++){
    const y=h*(.5+i*.081);
    if(i===2 || i===4){
      const k=(i===2?.56:1)*(tune.scale||100)/100, x=(w*(i===2?.73:.3)+t*(i===2?23:39)+135)%(w+270)-135;
      c.save();c.translate(x,y+(tune.amplitude||14)*sin(t*1.6+i));c.rotate(.045*cos(t*1.6));c.scale(k,k);
      shape('#fff4cf',[[-88,-32],[0,-253],[0,-32]]);
      shape('#ef463c',[[9,-32],[9,-201],[92,-32]]);
      shape('#112743',[[-113,-22],[117,-22],[74,16],[-79,16]]);
      c.restore();
    }
    c.beginPath();c.moveTo(0,h);
    for(let x=0;x<=w+5;x+=5)c.lineTo(x,y+(tune.amplitude||14)*sin(x*.017+t*1.6+i)+8*sin(x*.033-t));
    c.lineTo(w,h);c.fillStyle=ink(colors[i]);c.fill();
    for(let j=0;j<8;j++)rect((j*197+t*28+i*71)%(w+80)-80,y+26,34+j*3,3,'#87d9c7');
  }
}

function tunnel({ink,c,w,h,t,tau,sin,cos,rect}){
  const palette=['#19254c','#3156b9','#199eb5','#5fe2c1','#fff2b2','#ffb342','#ff6146','#bb2969','#622c8c'];
  rect(0,0,w,h,palette[0]);
  const progress=t*.85;
  c.translate(w/2,h/2);
  for(let i=0;i<32;i++){
    const level=i-progress%1, r=Math.hypot(w,h)*.88*Math.pow(.81,level);
    const a=level*(tune.twist??11)*tau/360+t*.4, drift=Math.min(1,r/180);
    c.beginPath();
    for(let j=0;j<(tune.sides||6);j++){
      const v=j*tau/(tune.sides||6)+a;
      c.lineTo(r*cos(v)+62*drift*sin(a),r*sin(v)+54*drift*cos(a));
    }
    c.closePath();c.fillStyle=ink(palette[(i-Math.floor(progress)%9+9)%9]);c.fill();
  }
}
