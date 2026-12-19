const Isleme = (() => {
  const language = typeof module === 'undefined' ? Komut : require('./komut.js');
  const clip = x => Math.max(0, Math.min(255, Math.round(x)));
  function frame(w,h,data) { return {width:w,height:h,data:data || new Uint8ClampedArray(w*h*4)}; }
  function gray(im) {
    const a=new Uint8Array(im.width*im.height);
    for (let p=0;p<a.length;p++) {
      const i=4*p;
      a[p]=clip(0.299*im.data[i]+0.587*im.data[i+1]+0.114*im.data[i+2]);
    }
    return a;
  }
  function mono(im,a) {
    const out=frame(im.width,im.height);
    for (let p=0;p<a.length;p++) {
      const i=p*4;
      out.data[i]=out.data[i+1]=out.data[i+2]=a[p]; out.data[i+3]=255;
    }
    return out;
  }
  // Replicate the nearest border pixel for intensity filters.
  function neighborhood(w,h) {
    const xs=Int32Array.from({length:w+2},(_,i)=>Math.max(0,Math.min(w-1,i-1)));
    const ys=Int32Array.from({length:h+2},(_,i)=>w*Math.max(0,Math.min(h-1,i-1)));
    return {xs,ys};
  }
  function smooth(im, sharpen) {
    const {width:w,height:h,data}=im, out=frame(w,h);
    const {xs,ys}=neighborhood(w,h);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i=4*(y*w+x);
      for (let c=0;c<3;c++) {
        let sum=0;
        for (let dy=0;dy<3;dy++) for (let dx=0;dx<3;dx++)
          sum+=data[4*(ys[y+dy]+xs[x+dx])+c]*(dx===1 ? 2:1)*(dy===1 ? 2:1);
        const blur=sum/16;
        out.data[i+c]=clip(sharpen ? 2*data[i+c]-blur:blur);
      }
      out.data[i+3]=255;
    }
    return out;
  }
  function localMap(im,lbp) {
    const {width:w,height:h}=im, a=gray(im), out=new Uint8Array(a.length);
    const {xs,ys}=neighborhood(w,h);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const p=y*w+x, a0=ys[y], a1=ys[y+1], a2=ys[y+2], l=xs[x], m=x, r=xs[x+2];
      if (lbp) {
        const n=[a0+l,a0+m,a0+r,a1+r,a2+r,a2+m,a2+l,a1+l];
        let code=0;
        for (let j=0;j<8;j++) if (a[n[j]]>=a[p]) code+=1<<j;
        out[p]=code;
      } else {
        const gx=a[a0+r]+2*a[a1+r]+a[a2+r]-a[a0+l]-2*a[a1+l]-a[a2+l];
        const gy=a[a2+l]+2*a[a2+m]+a[a2+r]-a[a0+l]-2*a[a0+m]-a[a0+r];
        out[p]=clip(Math.hypot(gx,gy));
      }
    }
    return mono(im,out);
  }
  function otsu(im) {
    const a=gray(im), hist=new Uint32Array(256);
    let sum=0;
    for (const v of a) { hist[v]++; sum+=v; }
    let n0=0, s0=0, best=-1, threshold=a[0];
    for (let t=0;t<255;t++) {
      n0+=hist[t]; s0+=t*hist[t];
      const n1=a.length-n0;
      if (!n0 || !n1) continue;
      const delta=s0/n0-(sum-s0)/n1, score=n0*n1*delta*delta;
      if (score>best) { best=score; threshold=t; }
    }
    for (let i=0;i<a.length;i++) a[i]=a[i]>threshold ? 255:0;
    return {image:mono(im,a),detail:'T = '+threshold,threshold};
  }
  function morph(im, opening) {
    const {width:w,height:h,data}=im;
    const a=new Uint8Array(w*h);
    for (let p=0;p<a.length;p++) {
      const i=4*p, v=data[i];
      if ((v!==0 && v!==255) || data[i+1]!==v || data[i+2]!==v)
        throw Error('Morfoloji için ikili maske gerekir. “Otsu ile eşikle, ardından maskeyi aç” komutunu deneyin.');
      a[p]=v;
    }
    // Outside the finite image is background in both stages.
    function pass(input,erode) {
      const out=new Uint8Array(input.length);
      for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
        let value=erode ? 255:0;
        windowScan: for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
          const xx=x+dx, yy=y+dy;
          const v=(xx>=0 && xx<w && yy>=0 && yy<h) ? input[yy*w+xx]:0;
          if ((erode && !v) || (!erode && v)) { value=v; break windowScan; }
        }
        out[y*w+x]=value;
      }
      return out;
    }
    return mono(im,pass(pass(a,opening),!opening));
  }
  const tones=Object.entries(language.colors);
  function hsv(r,g,b) {
    const max=Math.max(r,g,b), min=Math.min(r,g,b), delta=max-min;
    let h=0;
    if (delta) {
      if (max===r) h=60*((g-b)/delta);
      else if (max===g) h=60*(2+(b-r)/delta);
      else h=60*(4+(r-g)/delta);
    }
    return [(h+360)%360, max ? delta/max:0, max/255];
  }
  function recolor(im, step) {
    const out=frame(im.width,im.height,new Uint8ClampedArray(im.data));
    const channels=hex=>hex.slice(1).match(/../g).map(part=>parseInt(part,16));
    const targetRGB=channels(language.colorHex(step.to));
    const sourceRGB=step.from.startsWith('#') ? channels(step.from):null;
    const exactTarget=step.to.startsWith('#');
    const angle=language.colors[step.to]?.[1];
    // Keep the full precision of the family hue until the last RGB rounding.
    const h6=angle/60, mid=1-Math.abs(h6%2-1);
    const basis=exactTarget ? null:[[1,mid,0],[mid,1,0],[0,1,mid],[0,mid,1],[mid,0,1],[1,0,mid]][Math.floor(h6)];
    let selected=0;
    for (let i=0;i<out.data.length;i+=4) {
      const r=im.data[i],g=im.data[i+1],b=im.data[i+2];
      if (step.from==='tum') {
        const light=(0.299*r+0.587*g+0.114*b)/255;
        for(let c=0;c<3;c++) out.data[i+c]=clip(targetRGB[c]*light);
        selected++;
        continue;
      }
      const [h,s,v]=hsv(r,g,b);
      if (sourceRGB) {
        if (dist(r,g,b,sourceRGB)>45*45) continue;
      } else {
        if (s<0.30 || v<0.12) continue;
        let nearest='', distance=Infinity;
        for (const [name,[,angle]] of tones) {
          const d=Math.abs(h-angle), circular=Math.min(d,360-d);
          if (circular<distance) {nearest=name; distance=circular;}
        }
        if (nearest!==step.from || distance>30) continue;
      }
      selected++;
      for (let c=0;c<3;c++) {
        if(exactTarget) out.data[i+c]=step.shaded ? clip(targetRGB[c]*v):targetRGB[c];
        else if(sourceRGB && s<0.30) out.data[i+c]=clip(targetRGB[c]*v);
        else out.data[i+c]=clip(255*v*(1-s+s*basis[c]));
      }
    }
    return {image:out,selected,detail:selected.toLocaleString('tr-TR')+' piksel seçildi'};
  }
  const dist=(r,g,b,v)=>(r-v[0])**2+(g-v[1])**2+(b-v[2])**2;
  function nearest(centers,r,g,b) {
    let index=0, best=Infinity;
    for (let c=0;c<centers.length;c++) {
      const d=dist(r,g,b,centers[c]);
      if (d<best) {index=c; best=d;}
    }
    return index;
  }
  // Exact nearest neighbor in 3-D RGB; equal distances go to the earliest center.
  function centerLookup(centers) {
    if (centers.length<=24) return (r,g,b)=>nearest(centers,r,g,b);
    function build(indices,depth) {
      if (!indices.length) return null;
      const axis=depth%3;
      indices.sort((a,b)=>centers[a][axis]-centers[b][axis] || a-b);
      const mid=indices.length>>1, index=indices[mid];
      return {axis,index,rgb:centers[index],left:build(indices.slice(0,mid),depth+1),right:build(indices.slice(mid+1),depth+1)};
    }
    const root=build(centers.map((_,i)=>i),0);
    return (r,g,b)=>{
      let best=Infinity,index=0;
      function visit(node) {
        if (!node) return;
        const delta=dist(r,g,b,node.rgb);
        if (delta<best || (delta===best && node.index<index)) {best=delta;index=node.index;}
        const channel=node.axis===0 ? r : (node.axis===1 ? g:b);
        const gap=channel-node.rgb[node.axis];
        visit(gap<=0 ? node.left:node.right);
        if (gap*gap<=best) visit(gap<=0 ? node.right:node.left);
      }
      visit(root);
      return index;
    };
  }
  function quantize(im,k) {
    const d=im.data, count=d.length/4, samples=[];
    const n=Math.min(language.maxClusters,count);
    for (let j=0;j<n;j++) {
      const i=4*Math.floor(j*count/n);
      samples.push([d[i],d[i+1],d[i+2]]);
    }
    // First sampled pixel, then the sample farthest from its nearest center.
    const centers=[samples[0].slice()];
    const minimum=new Float64Array(n).fill(Infinity);
    while (centers.length<k) {
      let best=0, far=null;
      const newest=centers[centers.length-1];
      for (let j=0;j<n;j++) {
        const rgb=samples[j], delta=Math.min(minimum[j],dist(rgb[0],rgb[1],rgb[2],newest));
        minimum[j]=delta;
        if (delta>best) { best=delta; far=rgb; }
      }
      if (!far) break;
      centers.push(far.slice());
    }
    let iterations=0;
    while (iterations<12) {
      iterations++;
      const sums=centers.map(()=>[0,0,0,0]);
      const closest=centerLookup(centers);
      for (const [r,g,b] of samples) {
        const a=sums[closest(r,g,b)]; a[0]+=r; a[1]+=g; a[2]+=b; a[3]++;
      }
      let move=0;
      for (let c=0;c<centers.length;c++) {
        const [r,g,b,n]=sums[c];
        if (!n) continue;
        const next=[r/n,g/n,b/n];
        move=Math.max(move,dist(...next,centers[c])); centers[c]=next;
      }
      if (move<=1) break;
    }
    const out=frame(im.width,im.height);
    const closest=centerLookup(centers), used=new Set();
    for (let i=0;i<d.length;i+=4) {
      const c=centers[closest(d[i],d[i+1],d[i+2])];
      for (let j=0;j<3;j++) out.data[i+j]=clip(c[j]);
      used.add((out.data[i]<<16)|(out.data[i+1]<<8)|out.data[i+2]);
      out.data[i+3]=255;
    }
    return {image:out, iterations, centers:centers.length,colorCount:used.size,detail:centers.length+' merkez · '+iterations+' yineleme · '+used.size+' farklı renk'};
  }
  function apply(im,step) {
    const {type}=step;
    if (type==='recolor') return recolor(im,step);
    if (type==='otsu') return otsu(im);
    if (type==='kmeans') return quantize(im,step.k);
    let image;
    if (type==='gray') image=mono(im,gray(im));
    else if (type==='blur' || type==='sharpen') image=smooth(im,type==='sharpen');
    else if (type==='sobel' || type==='lbp') image=localMap(im,type==='lbp');
    else if (type==='open' || type==='close') image=morph(im,type==='open');
    else if (['negative','brightness','contrast'].includes(type)) {
      image=frame(im.width,im.height);
      for (let i=0;i<im.data.length;i+=4) {
        for (let c=0;c<3;c++) {
          const v=im.data[i+c];
          if (type==='negative') image.data[i+c]=255-v;
          if (type==='brightness') image.data[i+c]=clip(v+255*step.amount/100);
          if (type==='contrast') image.data[i+c]=clip(128+(v-128)*(1+step.amount/100));
        }
        image.data[i+3]=255;
      }
    } else throw Error('Bilinmeyen işlem.');
    return {image, detail:''};
  }
  function execute(input,steps,previousColorEdit=null,previousAdjustment=null) {
    let image=input;
    const details=[];
    let colorEdit=null,adjustment=null;
    for (const step of steps) {
      const singleRecolor=steps.length===1 && step.type==='recolor';
      // Revising the destination of the last recolor uses that edit's source pixels.
      // This also keeps other regions that originally had the last destination color intact.
      let source=singleRecolor && previousColorEdit?.from===step.from ? previousColorEdit.source : image;
      if (steps.length===1 && (step.type==='kmeans' || step.type==='contrast')) {
        const base=previousAdjustment?.type===step.type ? previousAdjustment.source : input;
        adjustment={type:step.type,source:base};
        if (step.type==='kmeans' || step.level!=null) source=base;
      }
      const result=apply(source,step);
      if (singleRecolor) colorEdit={from:step.from,to:step.to,shaded:step.shaded,source,selected:result.selected};
      image=result.image;
      details.push([step.name,result.detail].filter(Boolean).join(' · '));
    }
    return {image,details,colorEdit,adjustment};
  }
  return {frame,gray,apply,execute};
})();
if (typeof module !== 'undefined') module.exports=Isleme;
