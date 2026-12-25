// Canvas adaptation of Aceternity UI's Background Cubes Grid (Manu Arora).
// https://ui.aceternity.com/components/background-cubes-grid
(() => {
 const canvas=document.querySelector('#cubes');
 const ctx=canvas.getContext('2d');
 if (!ctx) return;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let tiles=[],size,cols,rows,height,velocity,frame,until=0,last=0;
 function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio);
 canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
 size=Math.max(16,Math.min(31,w/48));cols=Math.ceil(w/size)+6;rows=Math.ceil(h/(size*.56))+10;
 height=new Float32Array(cols*rows);velocity=height.slice();tiles=[];
 for(let j=2;j<rows-2;j++)for(let i=2;i<cols-2;i++){
 if((i+j)%2)continue;
 const x=(i-3)*size,y=(j-5)*size*.56;
 const edge=Math.abs(x/w-.5)*2;
 const t=y/h+edge**2*.46;
 const crest=Math.exp(-(((t-.97+.035*Math.sin(x/w*13))/.105)**2));
 const alpha=Math.min(1,Math.max(0,(t-.65)*3.1,edge**3*.37,y/h*.13));
 const noise=(Math.sin(i*231+j*64)*.5+.5);
 tiles.push({x,y,k:j*cols+i,alpha,rise:crest*(.45+.55*noise),noise});
 }
 draw();
 }
 function face(color,...points){
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
 ctx.fill();
 }
 function draw(){
 ctx.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
 const light=document.documentElement.dataset.theme==='light';
 const a=size-.8,b=a*.56;
 for(const {x,y,k,alpha,rise,noise} of tiles){
 if(alpha<.015)continue;
 const wave=Math.tanh(height[k]),v=y-size*(rise*.98+wave),g=Math.min(1,rise*.8+Math.abs(wave));
 ctx.globalAlpha=Math.min(1,alpha+Math.abs(wave)*.32);
 const tone=light?91-g*30:8+noise*4+g*42;
 face(`hsl(229 70% ${tone*.48}%)`,x-a,v,x,v+b,x,v+b+size*2,x-a,v+size*2);
 face(`hsl(219 78% ${tone*.69}%)`,x+a,v,x,v+b,x,v+b+size*2,x+a,v+size*2);
 face(`hsl(${226-17*g} ${30+g*67}% ${tone}%)`,x-a,v,x,v-b,x+a,v,x,v+b);
 }
 }
 function animate(now){
 if(now-last<25){frame=requestAnimationFrame(animate);return}
 last=now;
 for(const {k} of tiles){
 const edges=height[k-cols-1]+height[k-cols+1]+height[k+cols-1]+height[k+cols+1];
 const corners=height[k-2]+height[k+2]+height[k-2*cols]+height[k+2*cols];
 velocity[k]=(velocity[k]+.17*(4*edges+corners-20*height[k])/6)*.9;
 }
 for(const {k} of tiles)height[k]=(height[k]+velocity[k])*.95;
 if(now<until)frame=requestAnimationFrame(animate);
 else {frame=0;height.fill(0);velocity.fill(0)}
 draw();
 }
 canvas.parentElement.addEventListener('pointermove',event=>{
 if(motion.matches||event.pointerType==='touch')return;
 const rect=canvas.getBoundingClientRect();
 const x=event.clientX-rect.left,y=event.clientY-rect.top;
 for(const tile of tiles){
 const distance=((tile.x-x)**2+(tile.y-y)**2)/size**2;
 if(distance<5)velocity[tile.k]=.35*Math.exp(-distance*.6);
 }
 until=performance.now()+1500;
 if(!frame)frame=requestAnimationFrame(animate);
 });
 new ResizeObserver(resize).observe(canvas);
 new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
})();
