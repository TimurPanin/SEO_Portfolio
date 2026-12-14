
(() => {
  const box=document.querySelector('#display3d'), canvas=document.querySelector('#world'), fallback=document.querySelector('#visualFallback');
  const T=window.THREE;
  if(!T||!canvas)return;
  try {
    // Look development: stage the visible bulb as the warm key, give it a larger
    // apparent source for soft penumbrae, then fill from an off-camera cool window.
    const grdW=232,grdH=144;const softShadow=new Float32Array(grdW*grdH),contactAO=new Float32Array(grdW*grdH);
    const blockers=[
      // x, z, half width, half depth, top, darkness, angle
      [2.48,.68,.175,.177,.263,.98,0],[2.64,.685,.092,.084,.17,.52,0],
      [2,-.51,.36,.33,.045,.58,0],[-.65,1.005,1.38,.55,.183,.98,-.095],
      [1.12,1.08,.255,.48,.186,.90,-.19],[-2.2,-1.62,.26,.23,.223,.88,0]
    ].map(a=>[...a,Math.cos(a[6]),Math.sin(a[6])]);
    const area=[[-.20,0],[-.10,-.15],[.10,-.15],[.20,0],[.10,.15],[-.10,.15],[0,0]];
    const clamp01=x=>Math.min(1,Math.max(0,x));
    const smooth=x=>{x=clamp01(x);return x*x*(3-2*x);};
    const ellipse=(qx,qz,k)=>{const a=qx*k[7]-qz*k[8],b=qx*k[8]+qz*k[7];return(a/k[2])**2+(b/k[3])**2;};
    for(let j=0;j<grdH;j++)for(let i=0;i<grdW;i++){
      const wx=-3.37+i/(grdW-1)*6.74,wz=-1.85+j/(grdH-1)*3.86;
      let ao=0,occ=0;
      for(const k of blockers){
        const e=ellipse(wx-k[0],wz-k[1],k);ao=Math.max(ao,k[5]*(1-smooth((e-.67)/1.21)));
      }
      for(const [sx,sz] of area){
        let lit=1;
        for(const k of blockers){
          const t=(k[4]+.055)/1.28;
          const px=wx+(1.82+sx-wx)*t,pz=wz+(-.06+sz-wz)*t;
          const e=ellipse(px-k[0],pz-k[1],k);
          lit*=1-k[5]*(1-smooth((e-.61)/.72))*.94;
        }
        occ+=lit/area.length;
      }
      softShadow[j*grdW+i]=occ;contactAO[j*grdW+i]=1-ao*.33;
    }
    function deckLighting(wx,wz){
      const x=Math.max(0,Math.min(grdW-1,Math.round((wx+3.37)/6.74*(grdW-1))));
      const z=Math.max(0,Math.min(grdH-1,Math.round((wz+1.85)/3.86*(grdH-1))));
      return z*grdW+x;
    }
    const tone=new Uint8ClampedArray(400);
    for(let i=0;i<tone.length;i++){
      // Preserve highlight color without driving all channels into white.
      const out=i<147?i:i<213?147+(i-147)*.87:204.42+48*(1-Math.exp(-(i-213)/57));
      tone[i]=out;
    }
    const grade=x=>tone[Math.min(399,Math.max(0,x|0))];

    const present=canvas.getContext('2d',{alpha:true}), buffer=document.createElement('canvas'), cc=buffer.getContext('2d',{alpha:true});
    if(!cc||!present)throw Error('Canvas 2D unavailable');
    let canvasWidth=1,canvasHeight=1,viewW=1,viewH=1,hi=false;
    const pxRatio=Math.min(devicePixelRatio||1,1.65);
    let solids=null, pixels=null, depthBuffer=null, lastScene=null; const sampled=new WeakMap(); let power=1,goal=1;
    const pyramid=new WeakMap();
    function screenMips(source){
      let levels=pyramid.get(source);if(levels)return levels;
      levels=[source];let last=source;
      while(last.width>16&&last.height>12){
        const next=document.createElement('canvas');next.width=Math.floor(last.width/2);next.height=Math.floor(last.height/2);
        const gc=next.getContext('2d',{alpha:false});gc.imageSmoothingEnabled=true;gc.imageSmoothingQuality='high';
        gc.drawImage(last,0,0,next.width,next.height);levels.push(next);last=next;
      }
      pyramid.set(source,levels);return levels;
    }
    function cachedPixels(tex){
      let buf=sampled.get(tex);
      if(!buf){buf=tex.getContext('2d').getImageData(0,0,tex.width,tex.height).data;sampled.set(tex,buf);}
      return buf;
    }
    const helperNormal=new T.Matrix3(), MV=new T.Matrix4(), MVP=new T.Matrix4();
    const P=new T.Vector3(); const worldNormal=new T.Vector3(), A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3();
    const sun=new T.Vector3(-.91,1.01,.70).normalize(),rim=new T.Vector3(.49,.65,-.87).normalize();
    function drawTex(tex,tri,uv){
      const sx0=uv[0],sy0=uv[1],sx1=uv[2],sy1=uv[3],sx2=uv[4],sy2=uv[5];
      const dx1=sx1-sx0,dy1=sy1-sy0,dx2=sx2-sx0,dy2=sy2-sy0,det=dx1*dy2-dx2*dy1;
      if(Math.abs(det)<.01)return;
      const ex1=tri[2]-tri[0],ey1=tri[3]-tri[1],ex2=tri[4]-tri[0],ey2=tri[5]-tri[1];
      const a=(ex1*dy2-ex2*dy1)/det,b=(ey1*dy2-ey2*dy1)/det,c=(dx1*ex2-dx2*ex1)/det,d=(dx1*ey2-dx2*ey1)/det;
      const cx=(tri[0]+tri[2]+tri[4])/3,cy=(tri[1]+tri[3]+tri[5])/3;
      cc.save();cc.beginPath();
      for(let i=0;i<6;i+=2){const x=tri[i]-cx,y=tri[i+1]-cy,len=Math.max(1,Math.hypot(x,y)),pad=1.0; if(i===0)cc.moveTo(tri[i]+x/len*pad,tri[i+1]+y/len*pad);else cc.lineTo(tri[i]+x/len*pad,tri[i+1]+y/len*pad);}
      cc.closePath();cc.clip();cc.transform(a,b,c,d,tri[0]-a*sx0-c*sy0,tri[1]-b*sx0-d*sy0);
      cc.drawImage(tex,0,0);cc.restore();
    }
    const renderer={
      capabilities:{getMaxAnisotropy:()=>1},
      setSize(w,h){
        viewW=w;viewH=h;
        const dw=Math.max(1,Math.round(w*pxRatio)),dh=Math.max(1,Math.round(h*pxRatio));
        if(canvas.width!==dw||canvas.height!==dh){canvas.width=dw;canvas.height=dh;}
      },
      detail(high){
        hi=high;
        const ss=high?Math.max(.88,Math.min(2.22,Math.sqrt(1760000/(viewW*viewH)))):Math.max(.70,Math.min(1.02,Math.sqrt(440000/(viewW*viewH))));
        const w=Math.max(1,Math.round(viewW*ss)),h=Math.max(1,Math.round(viewH*ss));
        if(buffer.width!==w||buffer.height!==h){buffer.width=w;buffer.height=h;}
        canvasWidth=w;canvasHeight=h;
        canvas.dataset.quality=high?'sharp':'motion';
        canvas.dataset.sampleWidth=w;
      },
      render(scene,camera){
        scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
        if(!solids||lastScene!==scene){lastScene=scene;solids=[];scene.traverse(o=>{if(o.isMesh&&!o.material.transparent)solids.push(o);});}
        cc.clearRect(0,0,canvasWidth,canvasHeight);
        const sw=canvasWidth,sh=canvasHeight;
        cc.save();cc.translate(sw*.50,sh*.77);cc.scale(1,.34);
        const g=cc.createRadialGradient(0,0,1,0,0,sw*.48);g.addColorStop(0,'#100d20a0');g.addColorStop(1,'#100d2000');cc.fillStyle=g;cc.fillRect(-sw*.5,-sw*.5,sw,sw);cc.restore();
        const tris=[]; if(!pixels||pixels.width!==sw||pixels.height!==sh){pixels=cc.createImageData(sw,sh);depthBuffer=new Float32Array(sw*sh);} pixels.data.fill(0);depthBuffer.fill(0);
        for(const o of solids){
          if((o.userData.hideForWires&&cableView)||(o.userData.artPanel&&!framedArt))continue;
          const p=o.geometry.getAttribute('position'), n=o.geometry.getAttribute('normal'), uv=o.geometry.getAttribute('uv'),ix=o.geometry.index,m=o.material;let img=m.map?.image,layer=null;
          helperNormal.getNormalMatrix(o.matrixWorld);
          MV.multiplyMatrices(camera.matrixWorldInverse,o.matrixWorld);
          MVP.multiplyMatrices(camera.projectionMatrix,MV);
          if(img&&o.userData.monitorSampling){
            const pp=o.geometry.parameters;
            const proj=(x,y)=>new T.Vector3(x,y,0).applyMatrix4(MVP);
            const c0=proj(-pp.width/2,-pp.height/2),c1=proj(pp.width/2,-pp.height/2),c2=proj(pp.width/2,pp.height/2),c3=proj(-pp.width/2,pp.height/2);
            const dist=(a,b)=>Math.hypot((a.x-b.x)*canvas.width*.5,(a.y-b.y)*canvas.height*.5);
            const pw=Math.max(2,(dist(c0,c1)+dist(c3,c2))*.5), ph=Math.max(2,(dist(c0,c3)+dist(c1,c2))*.5);
            const levels=screenMips(img);
            const lod=Math.max(0,Math.min(levels.length-1,Math.log2(Math.max(img.width/pw,img.height/ph))+.12));
            const lo=lod|0,blend=lod-lo;img=levels[lo];
            const next=levels[Math.min(levels.length-1,lo+1)];layer={next,blend};
            canvas.dataset.monitorLod=lod.toFixed(3);
          }
          const pos=[], wp=[]; const mw=o.matrixWorld;
          for(let i=0;i<p.count;i++){
            A.fromBufferAttribute(p,i);const z=A.z*MV.elements[10]+A.y*MV.elements[6]+A.x*MV.elements[2]+MV.elements[14];
            P.copy(A).applyMatrix4(mw);wp.push(P.x,P.y,P.z);A.applyMatrix4(MVP);pos.push((A.x*.5+.5)*sw, (.5-A.y*.5)*sh,z);
          }
          const limit=ix?ix.count:p.count;
          const col=m.color.clone().convertLinearToSRGB();
          for(let i=0;i<limit;i+=3){
            const va=ix?ix.getX(i):i,vb=ix?ix.getX(i+1):i+1,vc=ix?ix.getX(i+2):i+2,a=va*3,b=vb*3,c=vc*3;
            const x0=pos[a],y0=pos[a+1],x1=pos[b],y1=pos[b+1],x2=pos[c],y2=pos[c+1];
            if(pos[a+2]>-.105||pos[b+2]>-.105||pos[c+2]>-.105)continue;
            if((x1-x0)*(y2-y0)-(y1-y0)*(x2-x0)>=0)continue;
            const points=[x0,y0,x1,y1,x2,y2,-1/pos[a+2],-1/pos[b+2],-1/pos[c+2]];
            const depth=(pos[a+2]+pos[b+2]+pos[c+2])/3;
            if(img){const coords=[];for(const k of [va,vb,vc])coords.push(uv.getX(k)*img.width,(1-uv.getY(k))*img.height);tris.push([depth,points,null,img,coords,null,layer]);continue;}
            let gain=1; let warm=0, cool=0, edgeLight=0, wood=null, sheen=0;
            if(!m.isMeshBasicMaterial){
              worldNormal.fromBufferAttribute(n,va);B.fromBufferAttribute(n,vb);C.fromBufferAttribute(n,vc);worldNormal.add(B).add(C).applyMatrix3(helperNormal).normalize();
              gain=.375+.265*Math.max(0,worldNormal.dot(sun));
              edgeLight=.23*Math.max(0,worldNormal.dot(rim));
              cool+=.17*Math.max(0,worldNormal.dot(sun));
              const X=(wp[a]+wp[b]+wp[c])/3,Y=(wp[a+1]+wp[b+1]+wp[c+1])/3,Z=(wp[a+2]+wp[b+2]+wp[c+2])/3;
              const dx=1.82-X,dY=1.24-Y,dz=-.05-Z,ll=dx*dx+dY*dY+dz*dz;
              if(dY>0 && ll>.01 && o.userData.lampShade!==true){
                const radial=Math.sqrt(dx*dx+dz*dz)/(dY*1.41+.19);
                const cone=1-smooth((radial-.21)/1.09);
                warm=power*Math.min(1.09,2.52*cone*Math.max(0,(worldNormal.x*dx+worldNormal.y*dY+worldNormal.z*dz)/Math.sqrt(ll))/(1+ll));
              }
              const eq=(X+.4)**2+(Y-1.42)**2+(Z-.69)**2;
              if(Z>-.20)cool+=.235/(1+eq*1.84)*Math.max(.08,worldNormal.y*.93+worldNormal.z*.23);
              if(o.userData.textile){gain+=.09;cool+=.09*Math.max(0,worldNormal.z);}
              if(o.userData.lampShade)warm=power*(.23+.32*Math.max(0,-worldNormal.y));
              if(m.userData.mouseHi){
                const half=Math.max(0,worldNormal.x*.17+worldNormal.y*.86+worldNormal.z*.48);
                sheen=m.userData.mouseHi*15*half**11+Math.max(0,worldNormal.x*.48+worldNormal.y*.46-worldNormal.z*.75)**12*m.userData.mouseHi*8;
                gain+=.09;
              }
              if(o.userData.wood && worldNormal.y>.7)wood=[wp[a],wp[a+2],wp[b],wp[b+2],wp[c],wp[c+2]];
            }
            if(m.userData.keycapMatte){
              // Shade each face consistently, including both triangles of each bevel.
              const band=Math.floor(i/48);
              const side=Math.floor((i%48)/6);
              const sideFill=[.025,.010,-.015,-.020,.005,.025,.040,.045][side];
              const top= i>=144;
              gain=top?.85:[.55,.65,.76][band]+sideFill;
              cool=top?.10:.08;warm*=.09;edgeLight*=.12;
            }
            const pale=Math.max(0,gain-.84)*32;
            if(o.userData.deskFloor)wood=[wp[a],wp[a+2],wp[b],wp[b+2],wp[c],wp[c+2],2];
            if(o.userData.roomWall)wood=[wp[a],wp[a+1],wp[b],wp[b+1],wp[c],wp[c+1],3];
            if(o.userData.deskRug)wood=[wp[a],wp[a+2],wp[b],wp[b+2],wp[c],wp[c+2],4];
            if(o.userData.flankWall||o.userData.flankTrim)wood=[wp[a+2],wp[a+1],wp[b+2],wp[b+1],wp[c+2],wp[c+1],o.userData.flankWall?5:6];
            const cfun=(v,t,l,m)=>v*255*(gain+(wood?0:warm)*l+cool*m+edgeLight*m*.58)+pale+t*(1-gain)+(wood?0:warm)*l*22+sheen*m+edgeLight*m*13;
            const rgb=m.isMeshBasicMaterial?[Math.round(col.r*255),Math.round(col.g*255),Math.round(col.b*255)]:[grade(cfun(col.r,7,1.0,.62)),grade(cfun(col.g,11,.59,1.1)),grade(cfun(col.b,17,.30,1.48))];
            tris.push([depth,points,rgb,null,null,wood]);
          }
        }
        const rgba=pixels.data;const powerNow=power;
        for(const t of tris){
          const q=t[1],x0=q[0],y0=q[1],u1=q[2]-x0,v1=q[3]-y0,u2=q[4]-x0,v2=q[5]-y0;
          const area=u1*v2-v1*u2;if(Math.abs(area)<.00001)continue;
          const xmin=Math.max(0,Math.floor(Math.min(x0,q[2],q[4]))),xmax=Math.min(sw-1,Math.ceil(Math.max(x0,q[2],q[4]))),ymin=Math.max(0,Math.floor(Math.min(y0,q[3],q[5]))),ymax=Math.min(sh-1,Math.ceil(Math.max(y0,q[3],q[5])));
          let tex=t[3],map=null,tw=0,th=0,nextMap=null,tw2=0,th2=0;const lay=t[6];
          if(tex){tw=tex.width;th=tex.height;map=cachedPixels(tex);
            if(lay){tw2=lay.next.width;th2=lay.next.height;nextMap=cachedPixels(lay.next);}
          }
          const iz0=q[6],iz1=q[7],iz2=q[8], r=t[2]?.[0],g=t[2]?.[1],b=t[2]?.[2], uv=t[4], wood=t[5];
          for(let y=ymin;y<=ymax;y++){
            const Y=y+.5-y0,ii=y*sw;
            for(let x=xmin;x<=xmax;x++){
              const X=x+.5-x0,k1=(X*v2-Y*u2)/area,k2=(u1*Y-v1*X)/area,k0=1-k1-k2;
              if(k0<-.00001||k1<-.00001||k2<-.00001)continue;
              const z0=k0*iz0,z1=k1*iz1,z2=k2*iz2,z=z0+z1+z2,at=ii+x;
              if(depthBuffer[at]>=z)continue;
              const prevDepth=depthBuffer[at],out=at*4;depthBuffer[at]=z;
              if(!map){
                rgba[out+3]=255;
                if(wood){
                  const wx=(wood[0]*z0+wood[2]*z1+wood[4]*z2)/z,wz=(wood[1]*z0+wood[3]*z1+wood[5]*z2)/z;
                  if(wood[6]===2){
                    const dx=Math.abs(wx),dz=wz-.13;
                    const xFoot=Math.abs(dx-2.76),zFoot=Math.min(Math.abs(wz-1.46),Math.abs(wz+1.24));
                    const foot=1/(1+(xFoot*xFoot+zFoot*zFoot)*48);
                    const broad=1/(1+(dx*dx*.112+dz*dz*.24)**2*2.7);
                    const falloff=Math.max(0,Math.min(1,(8-dx)*.6,(7-Math.abs(wz))*.53));
                    const warmFloor=powerNow/(1+((wx-2.13)**2+(wz-.73)**2)*.28);
                    const pcShade=20/(1+((wx-1.95)**2+(wz-.76)**2)*7);
                    const coldPool=1/(1+((wx+3.7)**2*.14+(wz+.04)**2*.33));
                    const cabShade=19/(1+((wx+5.09)**2+(wz+.68)**2)*6);const cast=27*broad+24*foot+pcShade+cabShade;
                    const plank=Math.floor((wx+20)/.63),line=(wx+20)/.63-plank;
                    const grain=4.5*Math.sin(wx*3.0+wz*1.41)+1.1*Math.sin(wx*29.4+wz*.84)+(Math.sin(plank*22.2)+Math.cos(plank*3.7))*4.2;
                    const join=line<.014?5:0;
                    rgba[out]=r+47-cast+warmFloor*14+coldPool*4+grain-join;
                    rgba[out+1]=g+36-cast+warmFloor*8+coldPool*8+grain-join;
                    rgba[out+2]=b+19-cast+warmFloor*4+coldPool*12+grain*.8-join;
                    rgba[out+3]=Math.round(255*falloff);
                  }else if(wood[6]===4){
                    const dx=Math.abs(wx),kz=wz-.13,dlx=Math.abs(dx-2.76),dlz=Math.min(Math.abs(wz-1.46),Math.abs(wz+1.24));
                    const cast=29/(1+(dx*dx*.12+kz*kz*.28)**2*2.35)+28/(1+(dlx*dlx+dlz*dlz)*51)+19/(1+((wx-1.95)**2+(wz-.76)**2)*7);
                    const wv=2.2*Math.sin(wx*98)*Math.sin(wz*113)+1.55*Math.cos((wz+wx*.22)*119)+1.1*Math.sin(wx*22+wz*7);
                    const edge=Math.min(4.215-Math.abs(wx+.19),2.48-Math.abs(wz-.50));
                    const hem=edge<.083?12:edge<.14?4:0;
                    const warmth=powerNow*12/(1+((wx-2.3)**2+(wz-.64)**2)*.24);
                    const rugX=1/(1+((wx+3.6)**2*.27+(wz+.02)**2*.31));
                    rgba[out]=r+.9*wv+warmth+hem-cast;
                    rgba[out+1]=g+wv+warmth*.53+hem-cast+rugX*9;
                    rgba[out+2]=b+.8*wv+warmth*.26+hem*.85-cast+rugX*16;
                  }else if(wood[6]===3){
                    // Two broad pools on the wall; feathered edges rather than a whole-wall tint.
                    const rightD=(wx-1.90)**2*.69+(wz-.62)**2*.44;
                    const leftD=(wx+4.0)**2*.28+(wz-1.83)**2*.43;
                    const amber=powerNow/(1+rightD*rightD*.84), dusk=1/(1+leftD*leftD*.95);
                    const grain=Math.sin(wx*3.2+wz*1.15)*1.70+Math.cos(wx*5.2-wz*4.4)*.68+Math.sin(wx*22.2+wz*18.6)*.25;
                    const edge=smooth((6.74-Math.abs(wx))*3.6)*smooth((4.96-wz)*2.5);
                    const baseShadow=10/(1+(wz+2.81)**2*7);
                    rgba[out]=r+25+grain+amber*32+dusk*7-baseShadow;
                    rgba[out+1]=g+20+grain+amber*20+dusk*13-baseShadow;
                    rgba[out+2]=b+19+grain+amber*8+dusk*25-baseShadow;rgba[out+3]=Math.round(250*edge);
                  }else if(wood[6]===5||wood[6]===6){
                    const d=smooth((9.85-wx)*2.15),upper=smooth((4.96-wz)*1.8);
                    const soft=(1-smooth((wx+.72)*.26))*(1-smooth(Math.abs(wz-.68)*.32));
                    const grain=Math.cos(wx*3.2+wz*1.18)*1.45+Math.sin(wx*6.7-wz*4.4)*.55;
                    const join=11*(1-smooth((wx+3.37)*1.9))+9/(1+(wz+2.82)**2*7.5);
                    const trim=wood[6]===6;
                    rgba[out]=r+(trim?3:12)+soft*8+grain-join;
                    rgba[out+1]=g+(trim?4:11)+soft*9+grain-join;
                    rgba[out+2]=b+(trim?4:12)+soft*14+grain-join;
                    rgba[out+3]=Math.round(248*d*upper);
                  }else{
                  const grain=1.6*Math.sin(wz*107+Math.sin(wx*3.1)*.92)+1.9*Math.sin(wz*31+wx*.38);
                  const idx=deckLighting(wx,wz),ao=contactAO[idx],occ=softShadow[idx];
                  const X=(wx-1.82)/1.54,Z=(wz+.04)/1.36,d2=X*X+Z*Z;
                  const key=powerNow*occ/(1+d2*d2*3.2);
                  const fill=1/(1+((wx+2.05)**2*.27+(wz-.22)**2*.54));
                  const scr=1/(1+(wx+.44)**2*1.35+(wz-.49)**2*2.85);
                  const sideRgb=kbRGB?Math.max(0,1-Math.abs(wz-.95)*2.1)*Math.max(0,1-Math.min(Math.abs(wx+.65-1.39),Math.abs(wx+.65+1.39))*7)*8:0;
                  rgba[out]=grade((r+grain+fill*9+scr*3)*ao+key*127+sideRgb*.55);
                  rgba[out+1]=grade((g+grain+fill*14+scr*10)*ao+key*78+sideRgb*.56);
                  rgba[out+2]=grade((b+grain*.72+fill*24+scr*16)*ao+key*36+sideRgb);
                  }
                }else{rgba[out]=r;rgba[out+1]=g;rgba[out+2]=b;}
                continue;
              }
              const nx=(uv[0]*z0+uv[2]*z1+uv[4]*z2)/z,ny=(uv[1]*z0+uv[3]*z1+uv[5]*z2)/z;
              const sx=Math.max(0,Math.min(tw-1,Math.floor(nx))),sy=Math.max(0,Math.min(th-1,Math.floor(ny))),idx=(sy*tw+sx)*4;
              if(lay){
                const x=Math.min(tw-1.00001,Math.max(0,nx-.5)),y=Math.min(th-1.00001,Math.max(0,ny-.5));
                const X2=Math.min(tw2-1.00001,Math.max(0,nx/tw*tw2-.5)),Y2=Math.min(th2-1.00001,Math.max(0,ny/th*th2-.5));
                const ix=x|0,iy=y|0,jx=X2|0,jy=Y2|0,at1=(iy*tw+ix)*4,at2=(jy*tw2+jx)*4;
                const f=x-ix,g=y-iy,f2=X2-jx,g2=Y2-jy,stay=1-lay.blend,other=lay.blend;
                const aa=(1-f)*(1-g)*stay,bb=f*(1-g)*stay,cc0=(1-f)*g*stay,dd=f*g*stay;
                const ee=(1-f2)*(1-g2)*other,ff=f2*(1-g2)*other,gg=(1-f2)*g2*other,hh=f2*g2*other;
                for(let z=0;z<3;z++){
                  const a=at1+z,b=at2+z;
                  rgba[out+z]=map[a]*aa+map[a+4]*bb+map[a+tw*4]*cc0+map[a+tw*4+4]*dd+
                    nextMap[b]*ee+nextMap[b+4]*ff+nextMap[b+tw2*4]*gg+nextMap[b+tw2*4+4]*hh;
                }
                rgba[out+3]=255;continue;
              }
              if(hi&&sx<tw-1&&sy<th-1&&map[idx+3]===255&&map[idx+7]===255&&map[idx+tw*4+3]===255&&map[idx+tw*4+7]===255){
                const fx=Math.max(0,Math.min(1,nx-sx)),fy=Math.max(0,Math.min(1,ny-sy));
                const wa=(1-fx)*(1-fy),wb=fx*(1-fy),wc=(1-fx)*fy,wd=fx*fy,step=tw*4;
                for(let c=0;c<3;c++)rgba[out+c]=map[idx+c]*wa+map[idx+4+c]*wb+map[idx+step+c]*wc+map[idx+step+4+c]*wd;
                rgba[out+3]=255;continue;
              }
              const aa=map[idx+3]/255;
              if(aa<.10){depthBuffer[at]=prevDepth;continue;}
              if(aa>=.995||!rgba[out+3]){rgba[out]=map[idx];rgba[out+1]=map[idx+1];rgba[out+2]=map[idx+2];rgba[out+3]=Math.round(aa*255);}
              else{rgba[out]=Math.round(map[idx]*aa+rgba[out]*(1-aa));rgba[out+1]=Math.round(map[idx+1]*aa+rgba[out+1]*(1-aa));rgba[out+2]=Math.round(map[idx+2]*aa+rgba[out+2]*(1-aa));}
            }
          }
        }
        cc.putImageData(pixels,0,0);
        present.clearRect(0,0,canvas.width,canvas.height);
        present.imageSmoothingEnabled=true;present.imageSmoothingQuality=hi?'high':'low';
        present.drawImage(buffer,0,0,canvasWidth,canvasHeight,0,0,canvas.width,canvas.height);
      }
    };
    const scene=new T.Scene();
    const camera=new T.PerspectiveCamera(36,1,.1,65);
    const group=new T.Group();scene.add(group);
    const focus=new T.Vector3(-.40,-.33,-.01);
    let angle=.47,targetAngle=.47,pitch=.21,targetPitch=.21,dist=9.8,baseDist=9.8,zoom=0,zoomTarget=0,frame=0;
    const soften=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const standard=(color,rough=.7,metal=0)=>new T.MeshStandardMaterial({color,roughness:rough,metalness:metal});
    const cream=standard(0xc8c6b4,.43,.2),darkShell=standard(0x8e9287,.45,.18),outer=standard(0x3e4543,.52,.18),graphite=standard(0x222b2b,.72),legs=standard(0x252730,.48,.22), metal=standard(0x87858a,.46,.36), keys=standard(0xa6a39c,.72), accentKey=standard(0xa86d43,.65), desk=standard(0x79604a,.79), detail=standard(0x8c6b51,.54);
    const color=(x)=>new T.MeshBasicMaterial({color:x});
    function roundGeom(w,h,d,r){
      const shape=new T.Shape(),x=-w/2,y=-h/2;
      shape.moveTo(x+r,y);shape.lineTo(x+w-r,y);shape.quadraticCurveTo(x+w,y,x+w,y+r);shape.lineTo(x+w,y+h-r);shape.quadraticCurveTo(x+w,y+h,x+w-r,y+h);shape.lineTo(x+r,y+h);shape.quadraticCurveTo(x,y+h,x,y+h-r);shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y);
      const g=new T.ExtrudeGeometry(shape,{depth:Math.max(.001,d-.04),bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.02,bevelThickness:.02,curveSegments:6});g.translate(0,0,-(d-.04)/2);return g;
    }
    function add(g,m,x,y,z,parent=group,shadow=true){
      const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=shadow;o.receiveShadow=true;parent.add(o);return o;
    }
    const slab=(w,h,d,x,y,z,m,p=group,r=.06)=>add(roundGeom(w,h,d,r),m,x,y,z,p);
    const cube=(w,h,d,x,y,z,m,p=group)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,p);
    let hem=new T.HemisphereLight(0xc5cfff,0x5d4456,2.4); scene.add(hem);
    let key=new T.DirectionalLight(0xffe6ca,3.8);key.position.set(-4,7,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-4.5;key.shadow.camera.right=4.5;key.shadow.camera.top=5;key.shadow.camera.bottom=-4.5;key.shadow.normalBias=.026;key.shadow.bias=-.0002;scene.add(key);
    let back=new T.DirectionalLight(0x9084fa,2.2);back.position.set(5,2,-5);scene.add(back);
    let faceLig=new T.PointLight(0xffac7d,.9,6);faceLig.position.set(2.15,1.1,2.4);scene.add(faceLig);
    slab(6.6,.19,3.72,0,-.17,.08,desk,group,.09).userData.wood=true;
    cube(6.58,.024,3.73,0,-.157,0.08,detail).userData.wood=true;
    // Thin 16:9 panel on a two-link desktop monitorArm. The clamp wraps the rear desk edge.
    // Four square-tube uprights in two welded frames, fixed under the wood top.
    const deskFeet=new T.Group();group.add(deskFeet);
    const steelLeg=standard(0x474952,.63,.24),cornerLeg=standard(0x57585f,.55,.18),rubberFoot=standard(0x23252c,.82),braceSteel=standard(0x353942,.61,.24);
    const floorY=-2.811, spreadX=2.76, zFront=1.46, zRear=-1.24;
    for(const dir of [-1,1]){
      const x=dir*spreadX;
      for(const z of [zFront,zRear]){
        slab(.191,2.52,.194,x,-1.49,z,steelLeg,deskFeet,.028);
        slab(.227,.075,.233,x,-2.774,z,rubberFoot,deskFeet,.028);
        slab(.33,.041,.33,x,-.256,z,cornerLeg,deskFeet,.047);
      }
      cube(.178,.117,2.705,x,-2.632,(zFront+zRear)*.5,steelLeg,deskFeet);
      cube(.182,.111,2.713,x,-.33,(zFront+zRear)*.5,braceSteel,deskFeet);
    }
    cube(5.43,.123,.119,0,-.339,-1.19,braceSteel,deskFeet);
    const floor=new T.PlaneGeometry(16,14,2,2);
    floor.rotateX(-Math.PI*.5);
    add(floor,color(0x343038),0,floorY,0,scene,false).userData.deskFloor=true;

    const monitorPivot=new T.Group();monitorPivot.position.set(-.49,1.66,-.42);monitorPivot.rotation.y=.035;group.add(monitorPivot);
    const mon=new T.Group();mon.rotation.x=-.028;monitorPivot.add(mon);
    const shellGraphite=standard(0x282e36,.48),rearPoly=standard(0x383e47,.65),frontTrim=standard(0x151b20,.47),edgeSeal=standard(0x0d1217,.54),jointSteel=standard(0x4c5258,.43),cableRubber=standard(0x181a20,.66),bracketSatin=standard(0x343b44,.49);
    slab(3.43,1.97,.077,0,0,-.02,shellGraphite,mon,.037);
    slab(3.40,1.925,.025,0,.006,.020,frontTrim,mon,.028);
    slab(3.41,.054,.021,0,-.959,.024,rearPoly,mon,.014);
    slab(3.365,1.899,.019,0,.019,.034,edgeSeal,mon,.023);
    slab(1.79,1.03,.15,0,-.09,-.117,rearPoly,mon,.145);
    slab(.57,.48,.082,0,-.014,-.232,bracketSatin,mon,.043);
    const screwMat=standard(0x777e84,.43);
    for(const x of [-.182,.182])for(const y of [-.14,.14]){
      const screw=add(new T.CylinderGeometry(.026,.026,.014,14),screwMat,x,y,-.278,mon,false);screw.rotation.x=Math.PI/2;
    }
    for(let i=0;i<14;i++)cube(.052,.012,.014,-.58+i*.088,.280,-.192,edgeSeal,mon);
    for(let i=0;i<4;i++)cube(.048,.019,.019,.94+i*.09,-.993,-.019,cableRubber,mon);
    cube(.035,.008,.006,1.55,-.962,.076,color(0x9debd4),mon);
    // Small webcam from the reference, with a privacy-shutter body and glass lens.
    slab(.32,.08,.11,0,1.017,-.015,bracketSatin,mon,.023);
    slab(.43,.170,.111,0,1.125,-.019,jointSteel,mon,.077);
    slab(.383,.115,.029,0,1.125,.037,frontTrim,mon,.054);
    const lens=add(new T.CylinderGeometry(.038,.038,.019,24),standard(0x2a3749,.34),0,1.124,.059,mon);lens.rotation.x=Math.PI/2;
    const lensGlint=add(new T.SphereGeometry(.010,10,8),color(0x6698a2),-.010,1.133,.068,mon,false);
    add(new T.SphereGeometry(.008,10,8),color(0x6ab5a4),.129,1.124,.061,mon,false);
    const v=(x,y,z)=>new T.Vector3(x,y,z);
    const monitorArm=new T.Group();group.add(monitorArm);
    const j0=v(-2.20,.238,-1.62), j1=v(-1.77,1.185,-1.22), j2=v(-.72,1.615,-.83), j3=v(-.495,1.646,-.665);
    function linkArm(a,b,w,d,m,dx=0,dz=0){
      const c=a.clone().add(b).multiplyScalar(.5),axis=b.clone().sub(a);
      const seg=slab(w,axis.length()+.085,d,c.x+dx,c.y,c.z+dz,m,monitorArm,.059);
      seg.quaternion.setFromUnitVectors(v(0,1,0),axis.normalize());return seg;
    }
    function hinge(a,r,axis=v(0,0,1)){
      const med=add(new T.CylinderGeometry(r,r,.187,28),jointSteel,a.x,a.y,a.z,monitorArm);
      med.quaternion.setFromUnitVectors(v(0,1,0),axis.clone().normalize());
      const c=a.clone().addScaledVector(axis,.094);
      const cap=add(new T.CylinderGeometry(r*.68,r*.66,.029,26),frontTrim,c.x,c.y,c.z,monitorArm);
      cap.quaternion.copy(med.quaternion);
      const screw=add(new T.CylinderGeometry(r*.21,r*.21,.014,13),screwMat,c.x+axis.x*.017,c.y+axis.y*.017,c.z+axis.z*.017,monitorArm);
      screw.quaternion.copy(med.quaternion);
    }
    slab(.52,.079,.40,j0.x,-.036,-1.56,bracketSatin,monitorArm,.055);
    slab(.38,.329,.123,j0.x,-.183,-1.813,frontTrim,monitorArm,.045);
    slab(.34,.057,.27,j0.x,-.306,-1.737,jointSteel,monitorArm,.035);
    add(new T.CylinderGeometry(.065,.065,.186,18),jointSteel,j0.x,-.378,-1.68,monitorArm);
    add(new T.CylinderGeometry(.104,.104,.038,20),cableRubber,j0.x,-.467,-1.68,monitorArm);
    add(new T.CylinderGeometry(.116,.137,.256,27),bracketSatin,j0.x,.109,j0.z,monitorArm);
    linkArm(j0,j1,.263,.173,bracketSatin);
    linkArm(j1,j2,.236,.153,bracketSatin);
    linkArm(j2,j3,.205,.140,shellGraphite);
    hinge(j0,.144);hinge(j1,.130);hinge(j2,.107,v(0,1,0));
    // Cable follows the monitorArm rather than floating through the panel.
    const cable=new T.CatmullRomCurve3([
      v(-.40,1.27,-.595),v(-.43,1.16,-.71),v(-.627,1.36,-.87),
      v(-.93,1.50,-.94),v(-1.67,1.08,-1.30),v(-1.92,.74,-1.42),
      v(-2.16,.21,-1.73),v(-2.24,-.05,-1.85),v(-2.26,-.43,-1.88)
    ]);
    add(new T.TubeGeometry(cable,35,.019,7,false),cableRubber,0,0,0,monitorArm,false);

    const c=document.createElement('canvas');c.width=1536;c.height=896;
    const ctx=c.getContext('2d');ctx.scale(2,2);

    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const screenObject=add(new T.PlaneGeometry(3.314,1.864,5,4),new T.MeshBasicMaterial({map:tex,toneMapped:false}),0,.018,.071,mon,false);
    screenObject.userData.monitorSampling=true;
    let texRev=0;
    function renderScreen(i){
      const p=CONTENT.projects[i],rev=++texRev;
      const draw=(img)=>{
        if(rev!==texRev)return;
        const g=ctx.createLinearGradient(0,0,768,448);g.addColorStop(0,'#4c6676');g.addColorStop(1,'#293d4b');ctx.fillStyle=g;ctx.fillRect(0,0,768,448);
        ctx.fillStyle='#334955';ctx.fillRect(0,422,768,26);ctx.font='14px monospace';ctx.fillStyle='#f0e9dc';ctx.fillText('▦  РАБОЧИЙ СТОЛ',15,440);
        const icons=['CL','SH','AT','DL','1C'];
        for(let j=0;j<icons.length;j++){let y=24+j*73;ctx.fillStyle=j===i?'#e1fac5':'#b2d1bd';ctx.fillRect(23,y,39,34);ctx.strokeStyle='#e2f5e5';ctx.strokeRect(23,y,39,34);ctx.fillStyle='#143332';ctx.font='700 18px monospace';ctx.fillText(icons[j],31,y+23);ctx.fillStyle='#f0fff2';ctx.font='12px system-ui';ctx.fillText(CONTENT.projects[j].name.split(' ')[0],21,y+49,73);}
        ctx.fillStyle='#d4c9b8';ctx.fillRect(114,37,588,360);ctx.fillStyle='#40566a';ctx.fillRect(117,40,582,27);ctx.fillStyle='#f7f9ed';ctx.font='600 16px monospace';ctx.fillText(p.name,127,59,535);ctx.fillText('×',683,58);
        if(img){const ratio=Math.max(582/img.width,326/img.height);ctx.save();ctx.beginPath();ctx.rect(117,68,582,326);ctx.clip();ctx.drawImage(img,117,68,img.width*ratio,img.height*ratio);ctx.restore();}
        else{ctx.fillStyle='#263536';ctx.fillRect(117,68,582,326);ctx.fillStyle='#c7f7a8';ctx.font='13px monospace';ctx.fillText('ИНТЕРАКТИВНЫЙ МАКЕТ',143,114);ctx.fillStyle='#f9f8ee';ctx.font='700 36px system-ui';ctx.fillText(p.sample?.[1]||p.name,143,189,523);ctx.font='17px monospace';ctx.fillStyle='#bdd2c5';ctx.fillText(p.sample?.[2]||'',143,225,500);ctx.fillText('Нажмите, чтобы открыть',143,314);}
        sampled.delete(c);pyramid.delete(c);queue();
      };
      draw(null);
      if(i>=0&&i<5){const img=new Image();img.onload=()=>{if(img.naturalWidth&&img.naturalHeight)draw(img);};img.src=i===4?ONEC_PREVIEW:i===2?ATLAS_PREVIEW:i===3?DL_PREVIEW:i===1?SHORTS_PREVIEW:CONTENT.pics[0];}
    }
    window.renderScreen=renderScreen;
    // Compact Flame keyboard, modeled from top, side and underside reference views.
    const kb=new T.Group();kb.rotation.y=-.095;kb.position.set(-.65,-.048,1.005);group.add(kb);
    const kbBody=standard(0x282e37,.65),kbFrame=standard(0x383e47,.58),kbPlate=standard(0x222933,.84),kbSilver=standard(0x8c9197,.49),kbGray=standard(0xa6a7a4,.66),kbDark=standard(0x3b414d,.77),kbRubber=standard(0x13181f,.82),kbKnob=standard(0x303743,.65);
    kbGray.userData.keycapMatte=true;kbDark.userData.keycapMatte=true;
    const kbW=2.72,kbD=1.12,unit=.158, row1=-.425, rowStep=.172;
    const kbLights=[], kbPalette=[0xff427a,0xff4966,0xff725f,0xffb960,0xc0e672,0x68e8a4,0x46dfeb,0x4caafa,0x9069fa,0xd66cf2];
    let kbRGB=true;
    function kbLed(hex){const tint=new T.Color(hex).convertLinearToSRGB();tint.lerp(new T.Color().setRGB(.12,.14,.18),.37).convertSRGBToLinear();const m=color(hex);m.color.copy(tint);kbLights.push([m,tint]);return m;}
    const kbZones=kbPalette.map(kbLed), kbRing=kbLed(0x9169ff);
    function kbToggle(){kbRGB=!kbRGB;for(const [m,c] of kbLights)m.color.copy(kbRGB?c:new T.Color(0x31343c));document.querySelector('#kbLight').setAttribute('aria-pressed',String(kbRGB));document.querySelector('#kbLight').textContent=kbRGB?'RGB вкл.':'RGB выкл.';queue();}
    document.querySelector('#kbLight').onclick=kbToggle;
    function roundedBlock(w,d,h,cut=.03,taper=0){
      const ps=[],ii=[],rings=[[0,-h/2],[.02,-h/2+.011],[taper,h/2-.012],[taper+.014,h/2]];
      for(let [inset,y] of rings){
        inset=Math.min(inset,w*.30,d*.30);
        const x=w/2-inset,z=d/2-inset,r=Math.min(cut,x*.55,z*.55);
        for(const [a,b] of [[-x+r,-z],[x-r,-z],[x,-z+r],[x,z-r],[x-r,z],[-x+r,z],[-x,z-r],[-x,-z+r]])ps.push(a,y,b);
      }
      for(let j=0;j<3;j++)for(let k=0;k<8;k++){const a=j*8+k,b=j*8+(k+1)%8;ii.push(a,a+8,b,b,a+8,b+8);}
      // The loop runs clockwise on x-z, which is a down-facing normal.
      for(let k=1;k<7;k++)ii.push(0,k,k+1,24,24+k+1,24+k);
      const gg=new T.BufferGeometry();gg.setAttribute('position',new T.Float32BufferAttribute(ps,3));gg.setIndex(ii);gg.computeVertexNormals();return gg;
    }
    const blk=(w,d,h,x,y,z,m,r=.031,t=0)=>add(roundedBlock(w,d,h,r,t),m,x,y,z,kb,false);
    blk(kbW,kbD,.126,0,.039,0,kbBody,.053);
    blk(kbW-.029,kbD-.034,.049,0,.113,0,kbFrame,.049);
    blk(kbW-.071,kbD-.076,.019,0,.142,0,kbPlate,.046);
    // Silver bottom rim and the recessed edge strips at both ends.
    for(const dir of [-1,1]){
      const x=dir*(kbW/2-.026);
      blk(.041,.77,.038,x,.024,-.115,kbSilver,.012);
      for(let j=0;j<13;j++){
        const z=-.473+j*.055;
        const col=kbZones[(dir>0?4+j%6:9-(j%6))];
        blk(.022,.058,.019,x+dir*.016,.053,z,col,.004);
      }
      for(let j=0;j<3;j++){
        const z=-.403+j*.385;
        blk(.098,.118,.016,x-dir*.070,-.027,z,kbRubber,.022);
      }
      for(let j=0;j<10;j++){
        const x2=dir*(.235+j*.105);
        blk(.066,.040,.012,x2,-.027,-.436,kbZones[Math.min(9,Math.floor((x2+1.35)/2.70*10))],.012);
      }
    }
    for(let i=0;i<8;i++)blk(2.31,.014,.014,0,-.027,.055+i*.051,kbRubber,.005);
    blk(.635,.243,.012,.08,-.028,-.170,standard(0x263039,.8),.025);
    // Double-shot style caps. Layout derived from the pictured top view, not a generic grid.
    const pair=(latin,ru)=>latin.split(' ').map((v,i)=>[v,1,ru.split(' ')[i]]);
    const seq=(a,b)=>Array.from({length:b-a+1},(_,i)=>['F'+(a+i),1,'',a===5]);
    const rows=[
      [['Esc',1,'',1],['',.18],...seq(1,4),['',.15],...seq(5,8),['',.15],...seq(9,12),['',.08],['◈',1,'',1]],
      [['~ Ё',1,'',1],...Array.from({length:10},(_,i)=>[String((i+1)%10),1,'']),['−',1],['+',1],['backspace',2,'',1],['Ins',1,'',1]],
      [['Tab',1.50,'',1],...pair('Q W E R T Y U I O P','Й Ц У К Е Н Г Ш Щ З'),['[',1,'Х'],[']',1,'Ъ'],['\\',1.50,'',1],['Del',1,'',1]],
      [['Caps',1.75,'',1],...pair('A S D F G H J K L','Ф Ы В А П Р О Л Д'),[';',1,'Ж'],['”',1,'Э'],['↵',2.25,'',1],['PgUp',1,'',1]],
      [['⇧ Shift',2.25,'',1],...pair('Z X C V B N M','Я Ч С М И Т Ь'),[',',1,'Б'],['.',1,'Ю'],['/',1,'.'],['⇧',1.75,'',1],['↑',1,'',1],['PgDn',1,'',1]],
      [['Ctrl',1.25,'',1],['⊞',1.25,'',1],['Alt',1.25,'',1],['⎯',6.25,'',1],['Alt',1,'',1],['Fn',1,'',1],['Ctrl',1,'',1],['←',1,'',1],['↓',1,'',1],['→',1,'',1]]
    ];
    const glyph=document.createElement('canvas');glyph.width=2048;glyph.height=1536;
    const gctx=glyph.getContext('2d');gctx.scale(2,2);const lp=[],lu=[],li=[];
    let n=0;
    function labelQuad(x,y,z,w,h,cell,flip=false){
      const du=1/16,dv=1/12,uc=(cell%16)*du,vc=1-Math.floor(cell/16)*dv,n=lp.length/3,px=1/glyph.width,py=1/glyph.height;
      lp.push(x-w/2,y,z-h/2, x+w/2,y,z-h/2, x+w/2,y,z+h/2,x-w/2,y,z+h/2);
      lu.push(uc+px,vc-py,uc+du-px,vc-py,uc+du-px,vc-dv+py,uc+px,vc-dv+py);
      if(flip)li.push(n,n+1,n+2,n,n+2,n+3);else li.push(n,n+2,n+1,n,n+3,n+2);
    }
    const arrowAngle=new Map([['→',0],['↓',Math.PI/2],['←',Math.PI],['↑',-Math.PI/2]]);
    function drawKeyArrow(x,y,angle,length=12){
      gctx.save();gctx.translate(x,y);gctx.rotate(angle);
      gctx.strokeStyle=gctx.fillStyle;gctx.lineWidth=3.5;gctx.lineCap='round';gctx.lineJoin='round';
      gctx.beginPath();gctx.moveTo(-length,0);gctx.lineTo(length,0);
      gctx.moveTo(length-8,-7);gctx.lineTo(length,0);gctx.lineTo(length-8,7);gctx.stroke();
      gctx.restore();
    }
    for(let j=0;j<rows.length;j++){
      let u=0;
      for(const [name,count,ru,isDark] of rows[j]){
        const mid=u+count/2;u+=count;if(!name)continue;
        const x=(mid-8)*unit,z=row1+j*rowStep,y=.192+(5-j)*.0042,w=count*unit-.017;
        const zone=Math.max(0,Math.min(9,Math.floor(mid/16*10)));
        blk(w+.003,.146,.008,x,.154,z,kbZones[zone],.010);
        const cap=blk(w,.140,.069+(5-j)*.002,x,y,z,isDark?kbDark:kbGray,.019,.016);
        const gx=n%16*64,gy=Math.floor(n/16)*64;
        gctx.fillStyle=isDark?['#ffb0be','#ffb9b6','#ffd8c0','#ffe3bd','#e8f4c9','#c9fff0','#c7fffa','#bbddff','#d6c9ff','#ebd1ff'][zone]:'#fffdf1';
        gctx.font='700 '+(name.length>3?17:23)+'px system-ui';gctx.textBaseline='top';
        if(name==='⎯'){gctx.fillRect(gx+19,gy+27,26,4);}
        else if(name==='backspace')drawKeyArrow(gx+32,gy+31,Math.PI,14);
        else if(arrowAngle.has(name))drawKeyArrow(gx+32,gy+31,arrowAngle.get(name));
        else if(name==='Tab'){
          gctx.font='700 21px system-ui';gctx.textAlign='center';gctx.fillText('Tab',gx+32,gy+19,50);gctx.textAlign='start';
        }
        else{gctx.fillText(name,gx+8,gy+9,50);if(ru){gctx.font='700 21px system-ui';gctx.fillText(ru,gx+31,gy+31,26);}}
        labelQuad(x,y+(.069+(5-j)*.002)*.5+.0015,z,name==='⎯'?.29:Math.min(.109,w-.034),.108,n++);
      }
    }
    const cell=176;gctx.fillStyle='#c2cbd5';gctx.font='bold 15px system-ui';gctx.fillText('Flame',7,11*64+10,52);gctx.font='7px monospace';gctx.fillText('KEYBOARD',7,11*64+30,52);gctx.fillText('USB-C',7,11*64+43,52);
    labelQuad(.08,-.035,-.171,.33,.15,cell,true);
    const labelGeo=new T.BufferGeometry();
    labelGeo.setAttribute('position',new T.Float32BufferAttribute(lp,3));labelGeo.setAttribute('uv',new T.Float32BufferAttribute(lu,2));labelGeo.setIndex(li);labelGeo.computeVertexNormals();
    add(labelGeo,new T.MeshBasicMaterial({map:new T.CanvasTexture(glyph)}),0,0,0,kb,false);
    // Volume dial with a knurled edge and light ring.
    const knobX=1.169,knobZ=-.427,kbDial=new T.Group();kbDial.position.set(knobX,.164,knobZ);kb.add(kbDial);
    add(new T.CylinderGeometry(.094,.094,.015,26),kbRing,0,.001,0,kbDial,false);
    add(new T.CylinderGeometry(.074,.077,.061,30),kbKnob,0,.036,0,kbDial,false);
    add(new T.CylinderGeometry(.067,.071,.008,30),kbFrame,0,.069,0,kbDial,false);
    for(let i=0;i<30;i++){const a=i/30*2*Math.PI;const rib=cube(.005,.051,.011,Math.sin(a)*.075,.034,Math.cos(a)*.075,kbRubber,kbDial);rib.rotation.y=a;}
    // The top dial mark is a physical inlay, independent of the RGB ring.
    const dialTick=cube(.011,.002,.024,.021,.074,-.039,color(0xc5c0b9),kbDial);
    dialTick.rotation.y=-.49;
    const portZ=-kbD*.5;const connector=blk(.096,.018,.041,0,.062,portZ-.005,kbSilver,.006);
    blk(.068,.022,.021,0,.063,portZ-.015,kbRubber,.006);

    const mouse=new T.Group();mouse.position.set(1.12,-.070,1.08);mouse.rotation.y=-.19;mouse.scale.setScalar(.76);group.add(mouse);
    const mat=(c,hi=.0)=>{const m=standard(c,.52);m.userData.mouseHi=hi;return m;};
    const lower=mat(0x22262b,.22),topCase=mat(0x303235,1.10),clickL=mat(0x333539,.72),clickR=mat(0x303235,.72),seamM=mat(0x101215,.12),trim=mat(0x454b50,.56),grip=mat(0x2b2e31,.12),pad=mat(0x272b2f,.6);
    const cyan=color(0x44cdec), mouseLens=mat(0x4d565d,.76), switchOn=color(0x94b75d);
    // z, left width, right width, height at shoulders, height at crown.
    const stations=[
      [-.62,.045,.047,.076,.085],[-.599,.178,.185,.102,.127],[-.548,.258,.269,.116,.165],
      [-.442,.298,.307,.135,.224],[-.294,.282,.299,.160,.306],[-.143,.259,.289,.184,.384],
      [.044,.271,.309,.196,.433],[.211,.305,.345,.190,.421],[.365,.309,.346,.166,.372],
      [.489,.271,.302,.129,.295],[.570,.189,.203,.087,.179],[.617,.034,.038,.045,.065]
    ];
    function prof(z,j){
      let i=0;while(i<stations.length-2&&z>stations[i+1][0])i++;
      const a=stations[i],b=stations[i+1],A=stations[Math.max(0,i-1)],B=stations[Math.min(stations.length-1,i+2)];
      const l=b[0]-a[0],t=Math.max(0,Math.min(1,(z-a[0])/l));const m1=(b[j]-A[j])/(b[0]-A[0]),m2=(B[j]-a[j])/(B[0]-a[0]);
      return (2*t**3-3*t*t+1)*a[j]+(t**3-2*t*t+t)*l*m1+(-2*t**3+3*t*t)*b[j]+(t**3-t*t)*l*m2;
    }
    const front=-.62, rear=.617;
    const width=(z,u)=>prof(z,u<0?1:2);
    const topAt=(z,u)=>prof(z,3)+(prof(z,4)-prof(z,3))*Math.pow(Math.max(0,1-u*u),.54)*(1-.065*u);
    const pos=(z,u,dy=0)=>new T.Vector3(u*width(z,u),topAt(z,u)+dy,z);
    const posAbs=(x,z,dy=0)=>pos(z,x/width(z,x),dy);
    function surface(h,w,fn,mat,flip=false){
      const ps=[],ii=[];for(let j=0;j<=h;j++)for(let k=0;k<=w;k++)ps.push(...fn(j/h,k/w).toArray());
      for(let j=0;j<h;j++)for(let k=0;k<w;k++){const a=j*(w+1)+k,b=a+w+1; if(flip)ii.push(a,a+1,b,a+1,b+1,b);else ii.push(a,b,a+1,a+1,b,b+1);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setIndex(ii);g.computeVertexNormals();
      return add(g,mat,0,0,0,mouse,false);
    }
    // The front key plates and palm shell are separate meshes on the same smooth profile.
    const keyRear=u=>-.152+.113*Math.abs(u)**.95;
    const seam=.0055;
    const arcU=k=>Math.sin((k-.5)*Math.PI)*.9995;
    surface(31,28,(j,k)=>{
      const u=arcU(k),z=keyRear(u)+seam+(rear-keyRear(u)-seam)*j;return pos(z,u);
    },topCase);
    // Dark support closes the seam beneath the separate plates.
    surface(4,28,(j,k)=>{
      const u=arcU(k),z=keyRear(u)+.040*(j-.5);return pos(z,u,-.006);
    },seamM);
    surface(25,24,(j,k)=>{
      const u=arcU(k),z=front+(keyRear(u)+seam-front)*j;
      return pos(z,u,-.024*Math.pow(1-Math.abs(u),.42));
    },seamM);
    const channelW=z=>.044+.014*(1-smooth(Math.abs(z+.392)/.18));
    const keyInner=(z,dir)=>Math.min(.78,channelW(z)/width(z,dir));
    const keyZ=(j,u)=>front+.008+(keyRear(u)-seam-front-.008)*j;
    for(const dir of [-1,1]){
      surface(23,16,(j,k)=>{
        const t=dir<0?1-k:k;
        const z0=front+.008+(-.150-front-.008)*j;
        const inner=keyInner(z0,dir);
        const u=dir*(inner+(.9995-inner)*Math.sin(t*Math.PI/2));
        return pos(keyZ(j,u),u,.004*(1-Math.abs(u)));
      },dir<0?clickL:clickR);
    }
    // Sidewall, rolling into a slightly narrower, almost flat floor.
    for(const dir of [-1,1]){
      surface(30,7,(j,k)=>{const z=front+(rear-front)*j,top=prof(z,3),ww=width(z,dir);return new T.Vector3(dir*ww*(.81+.19*Math.sin(k*Math.PI/2)),.017+(top-.017)*k,z);},lower,dir>0);
    }
    // Shaped rubber inserts follow the lower part of both sidewalls.
    for(const dir of [-1,1]){
      surface(25,6,(j,k)=>{
        const z=-.49+j*.94,edge=Math.sin(Math.PI*j)**.53;
        const t=.14+k*(.22+.37*edge);
        return new T.Vector3(dir*(width(z,dir)*(.81+.19*Math.sin(t*Math.PI/2))+.002),.017+(prof(z,3)-.017)*t,z);
      },grip,dir>0);
    }
    surface(30,2,(j,k)=>{const z=front+(rear-front)*j,u=k*2-1;return new T.Vector3(u*width(z,u)*.82,.017,z);},lower,true);
    for(const [z,flip] of [[front,false],[rear,true]]){
      surface(3,8,(j,k)=>{const u=k*2-1,high=topAt(z,u);return new T.Vector3(u*width(z,u)*(.82+.18*j),.017+(high-.017)*j,z);},lower,flip);
    }
    const outline=(arr,r,material)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(arr),Math.max(5,arr.length*2),r,6,false),material,0,0,0,mouse,false);
    // A very fine body joint keeps the upper shell visually separate from the lower rim.
    for(const side of [-1,1]){
      outline(Array.from({length:24},(_,i)=>{const z=front+.012+i*(rear-front-.024)/23;return new T.Vector3(side*width(z,side)*1.002,prof(z,3)-.021,z)}),.0017,seamM);
    }
    function underOval(rx,rz,cx,cz,y,material){
      const g=new T.CircleGeometry(1,30);g.rotateX(Math.PI/2);g.scale(rx,1,rz);return add(g,material,cx,y,cz,mouse,false);
    }
    // Recessed scroll channel and a small front bridge, as on the top reference.
    const wellMat=mat(0x191c20,.22),bridgeMat=mat(0x24272b,.68),treadMat=mat(0x44484c,.27);
    surface(20,12,(j,k)=>{
      const z=front+.009+(-.136-front-.009)*j;
      const taper=z>-.180?1-.53*smooth((z+.180)/.045):1;
      return posAbs((k*2-1)*Math.min(channelW(z)-.002,width(z,1)*.72)*taper,z,-.013);
    },wellMat);
    surface(7,8,(j,k)=>{
      const z=front+.013+(.092*j),xx=(k*2-1)*Math.min(.043,width(z,1)*.67);
      return posAbs(xx,z,.001);
    },bridgeMat);
    const wheelZ=-.423,wheelY=topAt(wheelZ,0)-.019;
    function roll(w,r,material,x=0){const g=new T.CylinderGeometry(r,r,w,36);g.rotateZ(Math.PI/2);return add(g,material,x,wheelY,wheelZ,mouse,false);}
    roll(.093,.076,grip);roll(.011,.077,cyan,0);
    for(let i=0;i<30;i++){
      const a=i/30*Math.PI*2;
      for(const x of [-.025,.025]){
        const tread=cube(.031,.0028,.006,x,wheelY+Math.cos(a)*.075,wheelZ+Math.sin(a)*.075,treadMat,mouse);tread.rotation.x=a;
      }
    }
    // Key sits inside a tapered, rounded rectangular pocket rather than a round ring.
    const dpiZ=-.196;
    function dpiWidth(t){return (.027+.004*t)*Math.sin(Math.PI*t)**.48;}
    surface(12,10,(j,k)=>posAbs((k*2-1)*dpiWidth(j),dpiZ+.107*(j-.5),-.002),seamM);
    surface(10,9,(j,k)=>posAbs((k*2-1)*dpiWidth(j)*.72,dpiZ+.078*(j-.5),.004+.005*(1-j)),mat(0x34363a,1.15));
    // One recessed pocket, with two convex thumb caps and an oblique split.
    const thumbCap=mat(0x2d3034,1.56), thumbLip=mat(0x24262a,.53);
    function thumbFace(z,y,depth){
      const t=Math.max(0,Math.min(1,(y-.017)/(prof(z,3)-.017)));
      const x=-width(z,-1)*(.81+.19*Math.sin(t*Math.PI/2))-depth;
      return new T.Vector3(x,y,z);
    }
    const thumbStart=-.327, thumbEnd=.219;
    function thumbY(z,k){
      const t=clamp01((z-thumbStart)/(thumbEnd-thumbStart));
      const end=Math.min(t,1-t);
      const rounded=Math.sqrt(1-(1-Math.min(1,end/.10))**2);
      const h=(.081+.019*t)*(.44+.56*rounded);
      const mid=prof(z,3)-.031-(.081+.019*t)*.50;
      return mid+h*(k-.5);
    }
    surface(33,8,(j,k)=>{
      const z=thumbStart+(thumbEnd-thumbStart)*j;
      return thumbFace(z,thumbY(z,k),.005);
    },seamM);
    for(const dir of [-1,1]){
      const divider=k=>-.039+.029*(1-k);
      const draw=(matl,inset,bulge)=>surface(21,10,(j,k)=>{
        const vv=inset+k*(1-2*inset);
        const mid=divider(vv)+dir*(.007+inset*.020);
        const left=dir<0?thumbStart+.009+inset*.020:mid;
        const right=dir<0?mid:thumbEnd-.009-inset*.020;
        const z=left+(right-left)*j;
        const convex=Math.sin(Math.PI*k)**.72*(.77+.23*Math.sin(Math.PI*j));
        return thumbFace(z,thumbY(z,vv),.007+bulge*convex);
      },matl);
      draw(thumbLip,.043,.003);
      draw(thumbCap,.088,.014);
    }
    // Open G silhouette, projected onto the palm surface.
    const Gz=.264,Gx=-.011;
    surface(26,3,(j,k)=>{const a=Math.PI*(.50+j),r=.049+k*.027;return posAbs(Gx+r*Math.cos(a),Gz+r*Math.sin(a),.0027);},cyan);
    const logoRect=(x0,x1,z0,z1)=>surface(2,4,(j,k)=>posAbs(Gx+x0+(x1-x0)*k,Gz+z0+(z1-z0)*j,.003),cyan);
    logoRect(.003,.073,-.005,.020);logoRect(.049,.073,.018,.052);
    // Curved front/rear skates, center lens, switch and round weight cover.
    const skateMat=mat(0x515459,.67), underPlate=mat(0x3c4044,.37);
    function skate(cz,rx,rz,a0,a1,w,y,material){
      surface(27,3,(j,k)=>{const a=a0+(a1-a0)*j,r=1-w*k;return new T.Vector3(Math.cos(a)*rx*r,y,cz+Math.sin(a)*rz*r);},material,false);
    }
    skate(-.300,.249,.247,3.55,5.87,.30,.010,skateMat);
    skate(.262,.245,.295,.00,Math.PI,.26,.010,skateMat);
    underOval(.157,.165,0,.264,.012,seamM);underOval(.149,.156,0,.264,.009,underPlate);
    underOval(.039,.039,0,.374,.007,seamM);
    underOval(.053,.081,0,-.061,.012,trim);underOval(.034,.059,0,-.061,.008,seamM);underOval(.015,.026,0,-.064,.006,mouseLens);
    underOval(.022,.035,-.145,-.079,.009,seamM);underOval(.013,.015,-.145,-.087,.006,switchOn);
    // Recessed Micro-USB port with a dark opening rather than a protruding plug.
    cube(.073,.029,.006,0,.046,front-.002,seamM,mouse);
    cube(.051,.015,.006,0,.046,front-.005,trim,mouse);
    cube(.044,.009,.006,0,.046,front-.008,seamM,mouse);

    const inspectScene=new T.Scene(), inspectCam=new T.PerspectiveCamera(36,1,.04,20);
    const mouseCopy=mouse.clone(true);mouseCopy.position.set(0,0,0);mouseCopy.rotation.set(0,0,0);mouseCopy.scale.setScalar(1);inspectScene.add(mouseCopy);
    let inspecting=false,inspectType="",backSide=false,keyboardCopy=null;
    const mouseHUD=document.querySelector('#mouseHUD'),mouseFlip=document.querySelector('#mouseFlip'),mouseInspect=document.querySelector('#mouseInspect'),mouseExit=document.querySelector('#mouseExit');
    function inspectMouse(turnOn,type="mouse"){
      if(turnOn&&cableView)toggleWire(false);inspecting=turnOn;inspectType=turnOn?type:"";
      if(turnOn){
        if(type==="keyboard"&&!keyboardCopy){keyboardCopy=kb.clone(true);keyboardCopy.position.set(0,0,0);keyboardCopy.rotation.set(0,0,0);}
        inspectScene.clear();inspectScene.add(type==="keyboard"?keyboardCopy:mouseCopy);lastScene=null;
      }
      document.querySelector('#kbLight').hidden=!(turnOn&&type==="keyboard");
      box.classList.toggle('inspecting',inspecting);
      mouseHUD.hidden=!inspecting;
      document.querySelector('#sceneTitle').textContent=inspecting?(type==='keyboard'?'Клавиатура Flame':'Мышь G703 Lightspeed'):'Мой рабочий стол';
      backSide=false;mouseFlip.textContent='Показать низ';mouseFlip.setAttribute('aria-pressed','false');
      targetAngle=inspecting?(inspectType==="keyboard"?-.24:-.64):.47;targetPitch=inspecting?(inspectType==="keyboard"?.86:.65):.21;
      if(soften){angle=targetAngle;pitch=targetPitch;}
      queue();
    }
    mouseInspect.hidden=false;
    const kbInspect=document.querySelector('#kbInspect');
    kbInspect.hidden=false;kbInspect.onclick=()=>{inspectMouse(true,'keyboard');box.scrollIntoView({block:'nearest'});mouseExit.focus({preventScroll:true});};
    mouseInspect.onclick=()=>{inspectMouse(true);box.scrollIntoView({block:'nearest'});mouseExit.focus({preventScroll:true});};
    mouseExit.onclick=()=>{const trigger=inspectType==="keyboard"?kbInspect:mouseInspect;inspectMouse(false);trigger.focus({preventScroll:true});};
    mouseFlip.onclick=()=>{
      backSide=!backSide;mouseFlip.textContent=backSide?'Показать верх':'Показать низ';mouseFlip.setAttribute('aria-pressed',String(backSide));
      targetPitch=backSide?-1.12:.72;queue();
    };
    addEventListener('keydown',e=>{if(e.key==='Escape'&&inspecting&&!document.querySelector('#viewer').open){inspectMouse(false);}});
    // Warm desk lamp with a solid geometric shade and an emissive underside.
    const lamp=new T.Group();lamp.position.set(2.0,0,-.51);group.add(lamp);
    add(new T.CylinderGeometry(.31,.36,.065,32),legs,0,.011,0,lamp);
    add(new T.CylinderGeometry(.035,.035,1.39,14),metal,-.03,.69,-.042,lamp);
    const arm=add(new T.CylinderGeometry(.031,.031,.58,14),metal,-.13,1.34,.12,lamp);arm.rotation.x=1.1;arm.rotation.z=.45;
    const shade=add(new T.CylinderGeometry(.17,.37,.31,32,1,true),standard(0xd8a879,.76),-.18,1.38,.40,lamp);
    shade.userData.lampShade=true;
    const lensMat=color(0xffdcab);
    add(new T.CylinderGeometry(.35,.34,.025,32),lensMat,-.18,1.221,.40,lamp,false);
    add(new T.SphereGeometry(.062,16,12),lensMat,-.18,1.205,.40,lamp,false);
    const switchMat=color(0xffa45d);
    add(new T.SphereGeometry(.025,12,8),switchMat,.15,.046,.289,lamp,false);
    const tea=new T.Group();tea.position.set(2.48,0,.68);group.add(tea);
    add(new T.CylinderGeometry(.26,.26,.033,24),standard(0x806758),0,-.04,0,tea);
    add(new T.CylinderGeometry(.171,.134,.285,24,1,true),standard(0x9ea88d,.82),0,.115,0,tea);
    add(new T.TorusGeometry(.164,.019,7,24),standard(0xa6ad8f),0,.255,0,tea).rotation.x=-Math.PI/2;
    add(new T.CylinderGeometry(.156,.151,.013,24),standard(0x5f3723),0,.217,0,tea);
    add(new T.TorusGeometry(.105,.026,7,22),standard(0xa6ad8f),.174,.135,0,tea);
    const tempL=new T.Color(),tempS=new T.Color(),lensDark=new T.Color(0x55514b),lensLit=new T.Color(0xffe7bb),lampDark=new T.Color(0x463b37),lampLit=new T.Color(0xffa75e);
    window.setSceneLamp=(on)=>{goal=on?1:0;queue();};
    // Compact tower under the right side, with a vented front and rear I/O.
    const wireSet=new T.Group();group.add(wireSet);
    const tower=new T.Group();tower.position.set(1.95,-1.943,.76);wireSet.add(tower);
    const pcCase=standard(0x282e36,.65), pcLip=standard(0x444a56,.48), pcDeep=standard(0x141920,.68), pcGlass=standard(0x2a3743,.34), pcSlot=standard(0x464e59,.56), pcMetal=standard(0x6a7280,.52);
    slab(.842,1.66,1.27,0,0,0,pcCase,tower,.054);
    slab(.805,1.596,.043,0,0,.659,pcDeep,tower,.041);
    slab(.798,1.57,.051,0,0,-.661,pcLip,tower,.040);
    slab(.048,1.445,1.084,.433,.039,.028,pcGlass,tower,.043);
    slab(.052,1.497,.89,-.43,.017,.106,pcCase,tower,.038);
    for(const x of [-.283,.283])for(const z of [-.415,.446]){
      slab(.144,.058,.192,x,-.835,z,pcDeep,tower,.033);
    }
    const fanHue=[0x6799ab,0x758cac,0x756b98].map(color);
    for(let i=0;i<3;i++){
      const fy=.475-.451*i;
      const frame=add(new T.TorusGeometry(.164,.019,8,32),fanHue[i],0,fy,.695,tower,false);
      const inner=add(new T.CylinderGeometry(.151,.151,.016,24),pcDeep,0,fy,.687,tower,false);inner.rotation.x=Math.PI/2;
      for(let j=0;j<7;j++){
        const a=j*2*Math.PI/7,s=cube(.048,.084,.013,Math.sin(a)*.081,fy+Math.cos(a)*.081,.699,pcLip,tower);s.rotation.z=-a-.48;
      }
      const hub=add(new T.CylinderGeometry(.046,.048,.025,19),pcSlot,0,fy,.712,tower,false);hub.rotation.x=Math.PI/2;
    }
    for(const x of [-.32,-.28,.28,.32])cube(.013,1.39,.015,x,.04,.681,pcSlot,tower);
    for(let i=0;i<9;i++)cube(.53,.015,.013,0,.78-i*.037,-.696,pcDeep,tower);
    cube(.222,.423,.014,-.234,.394,-.696,pcDeep,tower);
    for(let i=0;i<5;i++)cube(.102,.032,.014,-.229,.548-i*.067,-.709,pcMetal,tower);
    for(let i=0;i<6;i++)cube(.53,.023,.013,-.009,.143-i*.064,-.698,pcDeep,tower);
    cube(.193,.097,.022,.066,-.109,-.705,pcSlot,tower);
    cube(.167,.051,.030,.066,-.109,-.724,pcDeep,tower);
    cube(.253,.173,.027,.073,-.668,-.705,pcDeep,tower);
    cube(.153,.090,.026,.067,-.674,-.724,pcMetal,tower);
    cube(.095,.012,.042,.183,.839,.490,pcDeep,tower);
    cube(.022,.012,.027,.271,.835,.49,color(0xc0ebe4),tower);
    const dc = {
      display:v(-.18,1.257,-.607), monPower:v(-.46,1.23,-.619),
      videoPC:v(2.016,-2.052,.008), pcPower:v(2.017,-2.617,.008),
      lampPower:v(2.055,-.017,-.80),
      wall:v(3.21,-1.82,-3.260), stripFeed:v(-.33,-1.97,-3.18)
    };
    // A real opening and a wider rear plane replace the nearby solid cutaway wall.
    const room=new T.Group();scene.add(room);
    const roomZ=-3.37,X0=-4.86,W=2.40,Y0=1.77,H=3.12;
    const leftX=X0-W/2,rightX=X0+W/2, bottomY=Y0-H/2,topY=Y0+H/2;
    const wallL=-6.66,wallR=6.66,wallB=floorY-.02,wallT=4.96;
    const plaster=color(0x5c5b52),rail=standard(0x82705c,.76),reveal=standard(0xb3a38b,.82);
    function wallPart(a,b,c,d){
      const o=add(new T.PlaneGeometry(b-a,d-c,3,3),plaster,(a+b)*.5,(c+d)*.5,roomZ,room,false);o.userData.roomWall=true;
    }
    wallPart(wallL,leftX,wallB,wallT);wallPart(rightX,wallR,wallB,wallT);
    wallPart(leftX,rightX,wallB,bottomY);wallPart(leftX,rightX,topY,wallT);
    cube(13.32,.134,.046,0,floorY+.076,roomZ+.031,rail,room);
    // Window jambs, sill and upright between panes, kept matte so the screen wins.
    const windowFrame=standard(0xb9a382,.74),frameLiner=standard(0x5a6870,.62),frameWood=standard(0x826b52,.77);
    for(const dir of [-1,1]){
      cube(.135,H+.17,.257,X0+dir*(W*.5-.035),Y0,roomZ-.051,reveal,room);
      cube(W+.09,.12,.258,X0,Y0+dir*(H*.5-.027),roomZ-.048,windowFrame,room);
      cube(.045,H-.20,.063,X0+dir*(W*.5-.121),Y0,roomZ-.198,frameLiner,room);
    }
    cube(.067,H-.16,.112,X0,Y0,roomZ-.178,frameWood,room);
    cube(W-.19,.041,.087,X0,Y0-.33,roomZ-.186,frameWood,room);
    slab(W+.26,.112,.44,X0,bottomY+.015,roomZ+.095,windowFrame,room,.028);
    cube(.028,.14,.030,X0+.105,Y0-.72,roomZ-.112,windowFrame,room);
    // A painted distant dusk layer, behind actual 3D window geometry.
    const landscape=document.createElement('canvas');landscape.width=576;landscape.height=752;
    const lc=landscape.getContext('2d'), sky=lc.createLinearGradient(0,0,0,752);
    sky.addColorStop(0,'#1d334e');sky.addColorStop(.38,'#48677d');sky.addColorStop(.76,'#8794a2');sky.addColorStop(1,'#c9ac85');
    lc.fillStyle=sky;lc.fillRect(0,0,576,752);
    const haze=lc.createRadialGradient(385,570,3,385,570,420);haze.addColorStop(0,'#e1ba95a0');haze.addColorStop(.43,'#a8a6ac39');haze.addColorStop(1,'#59597900');lc.fillStyle=haze;lc.fillRect(0,0,576,752);
    let seed=2179;const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
    for(let i=0;i<32;i++){const x=8+rand()*556,y=10+rand()*405;lc.fillStyle=i%8?'#dce4ed56':'#e3e1cf9d';lc.beginPath();lc.arc(x,y,.51+rand()*.65,0,Math.PI*2);lc.fill();}
    const slopes=[
      [514,26,76,'#576d80'],[557,23,41,'#3b5567'],[603,25,48,'#2c495b'],[662,19,30,'#263f4c']
    ];
    for(let k=0;k<slopes.length;k++){
      const [base,a,b,shade]=slopes[k];lc.fillStyle=shade;lc.beginPath();lc.moveTo(0,752);
      for(let x=0;x<=584;x+=8){const y=base+Math.sin(x*.012+k*1.6)*a*.54+Math.sin(x*.006+k*.53)*b*.48+Math.sin(x*.026+k*5)*a*.20;lc.lineTo(x,y);}
      lc.lineTo(576,752);lc.closePath();lc.fill();
    }
    for(let i=0;i<48;i++){
      const x=35+rand()*494,y=618+rand()*64;lc.fillStyle=i%3?'#d2aa7798':'#e4be8b';lc.fillRect(x,y,1+rand()*2.2,1.05);
    }
    add(new T.PlaneGeometry(W+.43,H+.53,4,4),new T.MeshBasicMaterial({map:new T.CanvasTexture(landscape)}),X0,Y0,roomZ-.37,room,false);
    // One curtain drawn to the side: real folds, opaque enough to feel tactile.
    const curtainMat=standard(0xcbbaa4,.91),curtainRod=standard(0x6a6255,.71);
    const drapeWest=new T.Group();room.add(drapeWest);
    const rod=add(new T.CylinderGeometry(.026,.026,W+.64,12),curtainRod,X0,topY+.20,roomZ+.453,room,false);rod.rotation.z=Math.PI/2;
    for(const dir of [-1,1]){
      const x=X0+dir*(W*.5+.228);
      const bracket=add(new T.CylinderGeometry(.017,.017,.427,10),curtainRod,x,topY+.20,roomZ+.242,room,false);bracket.rotation.x=Math.PI/2;
      cube(.087,.095,.037,x,topY+.20,roomZ+.039,curtainRod,room);
    }
    function linen(a,b,phase){
      const ps=[],ii=[],cols=29,rows=21;
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const s=i/cols,t=j/rows,wave=Math.sin(s*Math.PI*8+phase+t*.73);
        const x=a+(b-a)*s+Math.sin(t*2.9)*.105*(s-.48)+.062*Math.sin(t*3.00);
        const y=topY+.13-(topY+.13-floorY-.125)*t+.040*wave*t**7;
        const z=roomZ+.479+wave*(.052+.026*t)+Math.cos(s*28+phase)*.018*(1-t);
        ps.push(x,y,z);
      }
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const q=j*(cols+1)+i,w=q+cols+1;ii.push(q,w,q+1,q+1,w,w+1);
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setIndex(ii);g.computeVertexNormals();
      const mesh=add(g,curtainMat,0,0,0,drapeWest,false);mesh.userData.textile=true;
    }
    linen(leftX-.20,leftX+.39,.5);
    for(let i=0;i<6;i++)add(new T.TorusGeometry(.031,.006,5,12),curtainRod,leftX-.15+i*.097,topY+.184,roomZ+.453,room,false).rotation.y=Math.PI/2;
    // A quiet wool zone with visible floor around it; not a wall-to-wall surface.
    const rugG=new T.PlaneGeometry(8.43,4.96,4,3);rugG.rotateX(-Math.PI/2);
    add(rugG,color(0x766e60),-.19,floorY+.010,.50,scene,false).userData.deskRug=true;
    // Low oak cabinet by the window, out of the cable run.
    const cabinet=new T.Group();cabinet.position.set(-5.09,floorY,-.68);cabinet.rotation.y=.035;room.add(cabinet);
    const oak=standard(0x936f50,.79),oakFace=standard(0xa78865,.74),legOak=standard(0x746052,.74),pullBrown=standard(0x4c4940,.47);
    const caseW=1.30,caseD=.88;
    slab(caseW,1.016,caseD,0,.608,0,oak,cabinet,.037);
    slab(caseW+.062,.088,caseD+.059,0,1.151,0,oakFace,cabinet,.041);
    for(const x of [-.50,.50])for(const z of [-.303,.303]){
      const foot=add(new T.CylinderGeometry(.055,.032,.141,10),legOak,x,.071,z,cabinet);
      foot.rotation.z=x*.087;foot.rotation.x=z*.12;
    }
    const cardTex=document.createElement('canvas');cardTex.width=224;cardTex.height=340;
    const cctx=cardTex.getContext('2d'),woodWash=cctx.createLinearGradient(0,0,224,340);
    woodWash.addColorStop(0,'#84664d');woodWash.addColorStop(.58,'#997a5c');woodWash.addColorStop(1,'#886e56');
    cctx.fillStyle=woodWash;cctx.fillRect(0,0,224,340);let pseed=987;
    const wr=()=>((pseed=(pseed*1664525+1013904223)>>>0)/4294967296);
    for(let i=0;i<70;i++){
      cctx.strokeStyle=i%4?'#dfb89a13':'#3e2d2429';cctx.lineWidth=.55+wr();const y=wr()*340;
      cctx.beginPath();cctx.moveTo(-2,y);cctx.bezierCurveTo(76,y+4.4*wr(),156,y-3.5*wr(),228,y+4.7*wr());cctx.stroke();
    }
    const oakGrain=new T.MeshBasicMaterial({map:new T.CanvasTexture(cardTex)});
    for(let i=0;i<2;i++){
      const y=.365+i*.51;
      slab(caseW-.117,.436,.075,0,y,.442,oakFace,cabinet,.025);
      add(new T.PlaneGeometry(caseW-.165,.406,3,2),oakGrain,0,y,.496,cabinet,false);
      slab(.263,.036,.047,0,y+.024,.522,pullBrown,cabinet,.015);
      for(const x of [-.090,.090])cube(.026,.034,.031,x,y+.024,.502,legOak,cabinet);
    }
    // Pot base sits exactly on the top surface (1.195 units above the floor).

    // Single substantial plant, rather than a collection of small ornaments.
    const plant=new T.Group();plant.position.set(-.065,1.195,.021);plant.scale.setScalar(.78);cabinet.add(plant);
    const potMat=standard(0x9c6d54,.86),potEdge=standard(0xb28972,.71),soil=standard(0x393328,.93),stem=standard(0x627254,.84);
    add(new T.CylinderGeometry(.323,.222,.57,28,2),potMat,0,.305,0,plant);
    add(new T.CylinderGeometry(.338,.335,.072,28),potEdge,0,.581,0,plant);
    add(new T.CylinderGeometry(.299,.298,.012,26),soil,0,.617,0,plant);
    const potSaucer=add(new T.CylinderGeometry(.335,.331,.040,27),potEdge,0,.022,0,plant);
    const leafCols=[0x46654f,0x557851,0x6e8660,0x3e604f,0x526d4d,0x7d9166].map(c=>standard(c,.74));
    for(let i=0;i<19;i++){
      const a=i*2.399963,reach=.24+.37*(.5+.5*Math.sin(i*1.8)),h=.86+(i%7)*.151+rand()*.26;
      const end=v(Math.sin(a)*reach,h,Math.cos(a)*reach),next=end.clone().add(v(Math.sin(a)*(.26+rand()*.17),.12+rand()*.10,Math.cos(a)*(.28+rand()*.18)));
      const bent=new T.CatmullRomCurve3([v(0,.61,0),v(end.x*.3,h*.69+.25,end.z*.33),end.clone(),next]);
      add(new T.TubeGeometry(bent,8,.009,5,false),stem,0,0,0,plant,false);
      const positions=[],indices=[],n=12,d=next.clone().sub(end);
      const normal=new T.Vector3(-d.z,.20,d.x).normalize();
      for(let j=0;j<=n;j++){
        const t=j/n,q=end.clone().lerp(next,t),w=(.105+.022*(i%3))*Math.sin(Math.PI*t)**.88;
        q.y+=.074*Math.sin(Math.PI*t);
        for(let l=-1;l<=1;l++){const z=q.clone().addScaledVector(normal,l*w);z.y-=Math.abs(l)*w*.36;positions.push(z.x,z.y,z.z);}
      }
      for(let j=0;j<n;j++)for(let k=0;k<2;k++){const a=j*3+k,b=a+3;indices.push(a,b,a+1,a+1,b,b+1,a,a+1,b,a+1,b+1,b);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
      const facets=g.toNonIndexed();facets.computeVertexNormals();add(facets,leafCols[i%leafCols.length],0,0,0,plant,false);
    }
    plant.traverse(o=>{if(o.isMesh)o.userData.hideForWires=true;});

    // Side walls are single-sided, like a dollhouse: fronting the room but not hiding it while orbiting.
    const flankMat=color(0x5d665f), sideDepth=13.22, sideStart=roomZ, sideEnd=sideStart+sideDepth;
    for(const dir of [-1,1]){
      const x=dir*6.66;
      const walled=add(new T.PlaneGeometry(sideDepth,wallT-wallB,14,7),flankMat,x,(wallT+wallB)*.5,(sideStart+sideEnd)*.5,room,false);
      walled.rotation.y=-dir*Math.PI/2;walled.userData.flankWall=true;
      const skirt=add(new T.PlaneGeometry(sideDepth,.128,3,1),color(0x80766a),x-dir*.012,floorY+.076,(sideStart+sideEnd)*.5,room,false);
      skirt.rotation.y=-dir*Math.PI/2;skirt.userData.flankTrim=true;
    }
    // One low-contrast print: original, restrained contour drawing that nods to the desk mat.
    const painting=new T.Group();painting.position.set(3.45,2.1,roomZ+.08);room.add(painting);
    let framedArt=true;
    const artInk=document.createElement('canvas');artInk.width=512;artInk.height=600;
    const artCtx=artInk.getContext('2d'), paper=artCtx.createLinearGradient(0,0,512,600);
    paper.addColorStop(0,'#b3a68e');paper.addColorStop(1,'#9b917d');artCtx.fillStyle=paper;artCtx.fillRect(0,0,512,600);
    artCtx.save();artCtx.beginPath();artCtx.rect(43,47,426,472);artCtx.clip();
    artCtx.fillStyle='#777b6d';artCtx.fillRect(43,47,426,472);
    artCtx.lineWidth=4.0;
    for(let i=0;i<12;i++){
      const radius=27+19.2*i;artCtx.strokeStyle=i%4===0?'#a0a18a':'#929580';artCtx.beginPath();
      for(let j=0;j<=155;j++){
        const a=j/155*Math.PI*2;
        const r=radius*(1+.16*Math.cos(a*3+1.24)+.08*Math.sin(a*5-.93)+.027*Math.cos(a*7+i*.071));
        const x=236+Math.cos(a)*r*1.03+Math.sin(a*2)*28;
        const y=299+Math.sin(a)*r*.84+Math.cos(a*2-.5)*18;
        if(!j)artCtx.moveTo(x,y);else artCtx.lineTo(x,y);
      }
      artCtx.stroke();
    }
    artCtx.restore();
    artCtx.fillStyle='#585b50';artCtx.font='600 13px system-ui';artCtx.letterSpacing='2px';artCtx.fillText('ЛИНИИ РЕЛЬЕФА',45,558);
    const artFace=new T.MeshBasicMaterial({map:new T.CanvasTexture(artInk)});
    const woodFrame=standard(0x665540,.81),printShadow=standard(0x4c4940,.83);
    cube(1.47,1.67,.035,.037,-.047,-.050,printShadow,painting);
    slab(1.47,1.69,.085,0,0,.005,woodFrame,painting,.021);
    add(new T.PlaneGeometry(1.355,1.57,2,2),artFace,0,0,.065,painting,false);
    painting.traverse(o=>{if(o.isMesh){o.userData.artPanel=true;o.userData.hideForWires=true;}});
    const artButton=document.querySelector('#artView');
    artButton.hidden=false;
    artButton.onclick=()=>{framedArt=!framedArt;artButton.textContent=framedArt?'Скрыть постер':'Показать постер';artButton.setAttribute('aria-pressed',String(framedArt));queue();};

    const socketZ=roomZ;
    const wallPlate=slab(.34,.34,.047,dc.wall.x,dc.wall.y,socketZ+.067,standard(0xb9a894,.78),wireSet,.044);
    const wallFace=add(new T.CylinderGeometry(.125,.125,.023,24),standard(0x796f63,.85),dc.wall.x,dc.wall.y,socketZ+.102,wireSet,false);wallFace.rotation.x=Math.PI/2;
    const plugWall=slab(.176,.173,.076,dc.wall.x,dc.wall.y,dc.wall.z+.037,pcDeep,wireSet,.026);
    const stripX=-1.05,stripY=-1.97,stripZ=socketZ+.126;
    const strip=slab(1.41,.205,.211,stripX,stripY,stripZ,standard(0xd0c8b7,.78),wireSet,.049);
    const plugX=[stripX-.377,stripX-.068,stripX+.244],plugNodes=[];
    for(const x of [...plugX,stripX+.493]){
      const cup=add(new T.CylinderGeometry(.079,.081,.020,19),standard(0x706b61,.7),x,stripY,stripZ+.106,wireSet,false);cup.rotation.x=Math.PI/2;
      for(const pin of [-.026,.026])cube(.015,.017,.014,x+pin,stripY,stripZ+.126,pcDeep,wireSet);
      if(plugX.includes(x))plugNodes.push(v(x,stripY-.006,stripZ+.175));
    }
    const stripeSwitch=cube(.091,.059,.030,stripX-.628,stripY,stripZ+.116,color(0xbd4c4a),wireSet);
    for(const x of [stripX-.47,stripX+.47])slab(.10,.24,.084,x,stripY,socketZ+.050,pcSlot,wireSet,.017);
    const wireKinds={video:0x55d7f0,screenPower:0xf4c86d,pcPower:0xf4c86d,lamp:0xf4c86d,mains:0xff9f65,usb:0xa8c39b};
    const wMats={};for(const [k,c] of Object.entries(wireKinds)){wMats[k]=color(0x343542);}
    // Slim channel on the wall; only a short tail is exposed at each end.
    const mainsCover=slab(3.21,.055,.060,1.43,-2.083,socketZ+.091,standard(0x8c8272,.86),wireSet,.016);mainsCover.userData.hideForWires=true;
    const wpts=(coords)=>coords.map(p=>Array.isArray(p)?v(...p):p.clone());
    function lineCable(id,coords,r=.022){
      const curve=new T.CatmullRomCurve3(wpts(coords),false,'centripetal');return add(new T.TubeGeometry(curve,Math.max(28,coords.length*7),r,7,false),wMats[id],0,0,0,wireSet,false);
    }
    function wirePlug(at,w,h,d){
      slab(w,h,d,at.x,at.y,at.z,pcDeep,wireSet,.017);
    }
    wirePlug(dc.display,.101,.056,.082);wirePlug(dc.monPower,.068,.071,.091);
    wirePlug(dc.videoPC,.123,.064,.092);wirePlug(dc.pcPower,.123,.097,.110);
    for(const p of plugNodes)wirePlug(p,.114,.102,.115);
    lineCable('video',[dc.display,[-.27,1.15,-.79],[-.50,1.27,-.88],[-.98,1.48,-1.015],[-1.69,1.08,-1.32],[-2.00,.64,-1.51],[-2.25,.04,-1.69],[-2.24,-.323,-1.665],[-1.65,-.39,-1.71],[-.50,-.39,-1.71],[.75,-.39,-1.71],[1.99,-.42,-1.68],[2.12,-.71,-1.52],[2.08,-1.62,-.69],[2.02,-2.034,-.14],dc.videoPC],.025);
    lineCable('screenPower',[dc.monPower,[-.50,1.10,-.82],[-.72,1.25,-.94],[-1.05,1.40,-1.057],[-1.74,1.025,-1.37],[-2.07,.59,-1.55],[-2.30,-.02,-1.74],[-2.31,-.362,-1.717],[-1.69,-.45,-1.755],[-.59,-.45,-1.744],[-1.88,-.43,-2.17],[-1.55,-.66,-2.92],[-1.440,-1.36,-3.037],[-1.435,-1.83,-3.037],[-1.429,-2.025,-2.978],plugNodes[0]],.022);
    lineCable('pcPower',[dc.pcPower,[1.99,-2.67,-.23],[1.91,-2.67,-.52],[1.58,-2.34,-.74],[1.35,-1.68,-1.23],[1.89,-2.26,-1.16],[1.63,-1.71,-2.27],[1.38,-1.20,-3.03],[.80,-1.19,-3.04],[-.46,-1.20,-3.043],[-.944,-1.43,-3.035],[-1.105,-1.815,-3.037],[-1.119,-2.042,-2.986],plugNodes[1]],.026);
    lineCable('lamp',[dc.lampPower,[2.06,-.035,-1.06],[1.95,-.035,-1.52],[1.65,-.15,-1.78],[1.72,-.45,-1.75],[.79,-.47,-1.76],[-.51,-.47,-1.76],[-.72,-.64,-2.44],[-.79,-1.27,-3.063],[-.805,-1.82,-3.051],[-.807,-2.034,-2.999],plugNodes[2]],.020);
    lineCable('mains',[dc.stripFeed,[-.236,-1.986,-3.218],[-.19,-2.058,-3.273],[.02,-2.083,-3.286],[.67,-2.083,-3.286],[1.84,-2.083,-3.286],[2.98,-2.083,-3.286],[3.127,-2.031,-3.242],[3.21,-1.91,-3.176],v(dc.wall.x,dc.wall.y,dc.wall.z+.063)],.021);
    // Keyboard USB sits in the rear connector, then joins the cable tray.
    const usbDesk=kb.localToWorld(v(0,.068,-kbD*.5-.031));
    lineCable('usb',[usbDesk,[-.72,.016,.25],[-.83,-.016,-.71],[-.93,-.068,-1.73],[-.31,-.35,-1.68],[.82,-.408,-1.66],[1.90,-.43,-1.61],[1.823,-.71,-1.46],[1.73,-1.33,-.74],[1.721,-1.544,-.17],[1.721,-1.535,.039]],.016);
    for(const x of [-1.6,-.52,.56,1.74])cube(.072,.070,.116,x,-.389,-1.721,pcLip,wireSet);

    let cableView=false,cableFocus='all';
    const wireButton=document.querySelector('#wireView'),wireInfo=document.querySelector('#wireInfo'),tags3d=document.querySelector('#wireTags');
    const wireLegend=wireInfo.querySelectorAll('[data-wire]');
    const labels3d=[['wirePC',v(2.07,-1.34,.04)],['wireStrip',v(stripX,stripY,stripZ+.137)],['wireWall',v(3.21,-1.82,-3.08)],['wireMonitor',v(-.29,1.30,-.62)]];
    function wireColors(){
      for(const [id,m] of Object.entries(wMats)){
        const family=id==='video'?'video':id==='usb'?'usb':'power';
        const hex=cableView&&(cableFocus==='all'||family===cableFocus)?wireKinds[id]:0x343542;
        m.color.setHex(hex);
      }
      for(const b of wireLegend)b.setAttribute('aria-pressed',String(b.dataset.wire===cableFocus));
      queue();
    }
    function toggleWire(on){
      if(on&&inspecting)inspectMouse(false);
      cableView=on;cableFocus='all';syncRange();
      wireButton.setAttribute('aria-pressed',String(on));
      wireButton.textContent=on?'Вернуться к столу':'Показать проводку';
      wireInfo.hidden=!on;tags3d.hidden=!on;
      document.querySelector('#sceneTitle').textContent=on?'Проводка':'Мой рабочий стол';
      box.classList.toggle('wiring',on);
      targetAngle=on?1.66:.47;targetPitch=on?.19:.21;
      wireColors();
    }
    wireButton.hidden=false;
    wireButton.onclick=()=>{toggleWire(!cableView);if(cableView)box.scrollIntoView({block:'nearest'});};
    for(const b of wireLegend)b.onclick=()=>{cableFocus=b.dataset.wire;wireColors();};
    addEventListener('keydown',e=>{if(e.key==='Escape'&&cableView&&!document.querySelector('#viewer').open)toggleWire(false);});

    // Physical shadows plus soft ambient contact under the floating display table.
    const shadowC=document.createElement('canvas');shadowC.width=shadowC.height=128;
    const sc=shadowC.getContext('2d'),sg=sc.createRadialGradient(64,64,5,64,64,62);sg.addColorStop(0,'rgba(9,8,19,.78)');sg.addColorStop(1,'rgba(9,8,19,0)');sc.fillStyle=sg;sc.fillRect(0,0,128,128);
    const sh=add(new T.PlaneGeometry(8.7,5.3),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowC),transparent:true,depthWrite:false}),0,-.38,.13,scene,false);sh.rotation.x=-Math.PI/2;
    const camLimits=()=>{
      if(inspecting){targetPitch=Math.max(-1.38,Math.min(1.38,targetPitch));return;}
      if(cableView){targetAngle=Math.max(.96,Math.min(1.83,targetAngle));targetPitch=Math.max(.13,Math.min(.43,targetPitch));return;}
      targetAngle=Math.max(-.86,Math.min(.86,targetAngle));
      targetPitch=Math.max(.13,Math.min(.42,targetPitch));
    };

    function paint(){
      frame=0;syncRange();const k=soften?1:.24;power+=(goal-power)*(soften?1:.28);lensMat.color.copy(tempL.copy(lensDark).lerp(lensLit,power));switchMat.color.copy(tempS.copy(lampDark).lerp(lampLit,power));angle+=(targetAngle-angle)*k;pitch+=(targetPitch-pitch)*k;zoom+=(zoomTarget-zoom)*k;
      const framing=baseDist+.53*Math.sin(angle)**2;dist=framing+(3.54-framing)*zoom;
      const t=(cableView?new T.Vector3(.26,-.32,-.33):focus.clone()).lerp(new T.Vector3(-.46,1.68,-.36),zoom);
      const az=angle*(1-zoom),el=pitch*(1-zoom);
      camera.position.set(t.x+Math.sin(az)*Math.cos(el)*dist,t.y+Math.sin(el)*dist,t.z+Math.cos(az)*Math.cos(el)*dist);
      camera.lookAt(t);
      const unsettled=Math.abs(targetAngle-angle)+Math.abs(targetPitch-pitch)+Math.abs(zoomTarget-zoom)+Math.abs(goal-power);
      const moving=!soften&&(unsettled>.006||!!gesture?.moved);
      renderer.detail(!moving);
      if(inspecting){
        const dd=inspectType==="keyboard"?Math.max(3.43,5.75/inspectCam.aspect):Math.max(2.27,2.1/inspectCam.aspect), cos=Math.cos(pitch);
        inspectCam.position.set(Math.sin(angle)*cos*dd,.12+Math.sin(pitch)*dd,Math.cos(angle)*cos*dd);
        inspectCam.lookAt(0,.12,0);renderer.render(inspectScene,inspectCam);
      }else renderer.render(scene,camera);
      canvas.dataset.orbit=angle.toFixed(5);canvas.dataset.tilt=pitch.toFixed(5);
      const wp=dc.wall.clone().project(camera),sp=new T.Vector3(stripX,stripY,stripZ+.137).project(camera);
      canvas.dataset.socketX=(wp.x+1)/2;canvas.dataset.socketY=(1-wp.y)/2;
      canvas.dataset.stripX=(sp.x+1)/2;canvas.dataset.stripY=(1-sp.y)/2;
      const pr=screenObject.getWorldPosition(new T.Vector3()).project(camera);
      const bloomNode=document.querySelector('#practicalBloom');
      const steamNode=document.querySelector('#cupSteam');
      if(!inspecting&&!cableView){
        const sp=tea.localToWorld(new T.Vector3(0,.27,0)).project(camera);
        steamNode.style.left=((sp.x+1)*50)+'%';steamNode.style.top=((1-sp.y)*50)+'%';
        steamNode.style.opacity=Math.max(0,.74-zoom*1.35).toFixed(3);
      }else steamNode.style.opacity='0';
      if(!inspecting){
        const bp=lamp.localToWorld(new T.Vector3(-.18,1.215,.40)).project(camera);
        bloomNode.style.left=((bp.x+1)*50)+'%';bloomNode.style.top=((1-bp.y)*50)+'%';
        bloomNode.style.opacity=(power*(1-zoom)*.60).toFixed(3);
      }else bloomNode.style.opacity='0';
      const ap=j1.clone().project(camera);
      for(const [key,x,z] of [['left',-2.76,1.46],['right',2.76,1.46]]){
        const fp=new T.Vector3(x,floorY,z).project(camera);canvas.dataset[key+'FootX']=(fp.x+1)/2;canvas.dataset[key+'FootY']=(1-fp.y)/2;
      }canvas.dataset.armX=(ap.x+1)/2;canvas.dataset.armY=(1-ap.y)/2;
      canvas.dataset.hitX=(pr.x+1)/2;canvas.dataset.hitY=(1-pr.y)/2;
      const lp=shade.getWorldPosition(new T.Vector3()).project(camera);
      canvas.dataset.lampX=(lp.x+1)/2;canvas.dataset.lampY=(1-lp.y)/2;
      if(!inspecting){
        const mp=mouse.localToWorld(new T.Vector3(0,.23,.17)).project(camera);
        canvas.dataset.mouseX=(mp.x+1)/2;canvas.dataset.mouseY=(1-mp.y)/2;
        const kk=kb.localToWorld(new T.Vector3(-.25,.211,0)).project(camera);
        canvas.dataset.kbX=(kk.x+1)/2;canvas.dataset.kbY=(1-kk.y)/2;
      }
      if(cableView){
        for(const [id,anchor] of labels3d){
          const p=anchor.clone().project(camera),el=document.querySelector('#'+id);
          const x=Math.min(.91,Math.max(.09,(p.x+1)*.5)),y=Math.min(.93,Math.max(.07,(1-p.y)*.5));
          el.style.left=(x*100).toFixed(2)+'%';el.style.top=(y*100).toFixed(2)+'%';
        }
      }
      if(unsettled>.004)queue();
    }
    function queue(){if(!frame)frame=requestAnimationFrame(paint);}
    function fit(){
      const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;
      camera.aspect=w/h;inspectCam.aspect=w/h;inspectCam.updateProjectionMatrix();focus.x=w<520?-.17:-.40;baseDist=Math.max(11.9,(w<520?15.42:14.4)/camera.aspect);
      camera.updateProjectionMatrix();renderer.setSize(w,h,false);queue();
    }
    fit();if(window.ResizeObserver)new ResizeObserver(fit).observe(box);else addEventListener('resize',fit);
    box.classList.add('rendered');fallback.hidden=true;
    const armView=document.querySelector('#armView');armView.hidden=false;
    armView.onclick=()=>{
      if(inspecting)inspectMouse(false);
      if(cableView)toggleWire(false);const side=armView.getAttribute('aria-pressed')!=='true';
      targetAngle=side?-.86:.47;targetPitch=.22;queue();
      armView.setAttribute('aria-pressed',String(side));
      armView.textContent=side?'Вернуть вид спереди':'Вид сбоку';
      box.scrollIntoView({block:'nearest'});
    };
    document.querySelector('#rendererLabel').textContent='3D-обзор';
    renderScreen(0);
    window.zoomScene=(cb)=>{if(cableView)toggleWire(false);if(inspecting)inspectMouse(false);zoomTarget=1;queue();setTimeout(cb,285);};
    window.resetZoom=()=>{zoomTarget=0;queue();};
    const ray=new T.Raycaster();
    function hits(ev){
      const r=canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((ev.clientX-r.left)/r.width*2-1,1-(ev.clientY-r.top)/r.height*2),camera);
      const screenHit=ray.intersectObject(screenObject,false)[0];
      const lampHit=ray.intersectObject(lamp,true)[0];
      const mouseHit=ray.intersectObject(mouse,true)[0],keyHit=ray.intersectObject(kb,true)[0];
      return {screenHit,lampHit,mouseHit,keyHit};
    }
    canvas.addEventListener('click',ev=>{
      if(inspecting){
        if(inspectType==="keyboard"){
          const r=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2((ev.clientX-r.left)/r.width*2-1,1-(ev.clientY-r.top)/r.height*2),inspectCam);
          const hit=ray.intersectObject(keyboardCopy,true)[0];
          if(hit&&Math.hypot(hit.point.x-knobX,hit.point.z-knobZ)<.097&&hit.point.y>.164)kbToggle();
        }
        return;
      }
      const {screenHit:hit,lampHit,mouseHit,keyHit}=hits(ev);
      const near=Math.min(hit?.distance??Infinity,lampHit?.distance??Infinity,mouseHit?.distance??Infinity,keyHit?.distance??Infinity);
      if(lampHit?.distance===near){toggleLamp();return;}
      if(mouseHit?.distance===near){inspectMouse(true);return;}
      if(keyHit?.distance===near){inspectMouse(true,"keyboard");return;}
      if(hit){const j=Math.floor(((1-hit.uv.y)*448-20)/73);
        if(hit.uv.x<.12&&j>=0&&j<5){select(j);window.enterStudio();}else window.enterDesktop();
      }
    });
    canvas.addEventListener('pointermove',ev=>{
      if(!ev.buttons&&ev.pointerType==='mouse'){const h=inspecting?{}:hits(ev);canvas.classList.toggle('lamp-hover',!!(h.lampHit||h.mouseHit||h.keyHit||h.screenHit));}
    });
    canvas.addEventListener('pointerleave',()=>canvas.classList.remove('lamp-hover'));
    const range=document.querySelector('#sceneAngle');
    const syncRange=()=>{
      range.disabled=cableView;
      const n=Math.max(-49,Math.min(49,Math.round(targetAngle*180/Math.PI)));range.value=String(n);
      const note=n===0?'Прямо':Math.abs(n)+'° '+(n<0?'влево':'вправо');
      if(range.getAttribute('aria-valuetext')!==note)range.setAttribute('aria-valuetext',note);
    };
    range.addEventListener('input',()=>{
      if(cableView)return;targetAngle=Number(range.value)*Math.PI/180;camLimits();syncRange();queue();
    });
    syncRange();
    let gesture=null;
    box.addEventListener('pointerdown',ev=>{
      if(!ev.isPrimary||ev.button!==0)return;
      gesture={id:ev.pointerId,x:ev.clientX,y:ev.clientY,a:targetAngle,p:targetPitch,moved:false};
    });
    box.addEventListener('pointermove',ev=>{
      if(!gesture||gesture.id!==ev.pointerId)return;
      const dx=ev.clientX-gesture.x,dy=ev.clientY-gesture.y;
      if(!gesture.moved){if(Math.hypot(dx,dy)<8)return;if(ev.pointerType==='touch'&&Math.abs(dy)>Math.abs(dx)*1.25){gesture=null;return;}gesture.moved=true;box.setPointerCapture(ev.pointerId);}
      targetAngle=gesture.a-dx*.007;targetPitch=gesture.p+dy*.005;camLimits();queue();
    });
    let blockClick=false;
    box.addEventListener('pointercancel',()=>{gesture=null;queue();});
    box.addEventListener('pointerup',ev=>{
      if(!gesture||gesture.id!==ev.pointerId)return;
      if(gesture.moved){blockClick=true;setTimeout(()=>{blockClick=false;},0);}
      gesture=null;queue();
    });
    box.addEventListener('click',ev=>{if(blockClick){ev.preventDefault();ev.stopPropagation();}},true);
    for(const button of document.querySelectorAll('[data-orbit]')){
      button.addEventListener('click',()=>{const v=button.dataset.orbit;armView.setAttribute('aria-pressed','false');armView.textContent='Вид сбоку';if(v==='reset'&&cableView)toggleWire(false);if(v==='reset'){targetAngle=inspecting?(inspectType==="keyboard"?-.24:-.64):.47;targetPitch=inspecting?(inspectType==="keyboard"?.86:.65):.21;if(inspecting){backSide=false;mouseFlip.textContent='Показать низ';mouseFlip.setAttribute('aria-pressed','false');}}else targetAngle+=Number(v);camLimits();queue();});
    }
  } catch(err){console.warn('3D недоступно, включён статичный экран',err);}
})();
