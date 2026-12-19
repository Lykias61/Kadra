(() => {
  const $=id=>document.getElementById(id);
  const icons={
    aperture:'<circle cx="12" cy="12" r="9.4"/><path d="m12 2.6 5.1 8.8M20.1 7.3H10m10.1 9.4L15 7.9m-3 13.5-5.1-8.8m-3 4.1H14M3.9 7.3 9 16.1"/>',
    book:'<path d="M3 4.5c3.4-.6 6 .1 9 1.8 3-1.7 5.6-2.4 9-1.8v14c-3.5-.6-6 .1-9 1.8-3-1.7-5.5-2.4-9-1.8zM12 6.3v14"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
    upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
    camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
    image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.2"/><path d="m5 17 5-4 3 2 4-5 3 4"/>',
    terminal:'<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="m6 9 3 3-3 3m6 0h5"/>',
    spark:'<path d="m10 3 1.8 5.4L17 10l-5.2 1.7L10 17l-1.7-5.3L3 10l5.3-1.6zM18 15l.9 2.6 2.6.9-2.6.9L18 22l-.9-2.6-2.6-.9 2.6-.9z"/>',
    arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
    history:'<path d="M3.2 10A9 9 0 1 1 4 17M3 5v5h5M12 7v5l3 2"/>',
    undo:'<path d="M4 10h10a5 5 0 0 1 0 10M8 6l-4 4 4 4"/>',
    redo:'<path d="M20 10H10a5 5 0 0 0 0 10m6-14 4 4-4 4"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    check:'<circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6"/>'
  };
  const svg=n=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[n]+'</svg>';
  document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
  const canvas=$('picture'),ctx=canvas.getContext('2d');
  let original, entries=[], cursor=0, mode='result', filename='', active='', ticket=0, loading=false, job=false, limit=8, sequence=0;
  function element(tag,cls,txt) {
    const e=document.createElement(tag); if (cls) e.className=cls; if(txt!==undefined)e.textContent=txt; return e;
  }
  function feedback(message='',error=false) {
    $('feedback').hidden=!message; $('feedback').textContent=message; $('feedback').className=error ? 'error':'';
  }
  function draw() {
    if (!original) return;
    const current=entries[cursor].image;
    const im=mode==='original' ? original:current;
    const imageData=img=>new ImageData(img.data,img.width,img.height);
    ctx.putImageData(imageData(im),0,0);
    if (mode==='compare') {
      const x=Math.round(im.width*Number($('split').value)/100);
      if (x) ctx.putImageData(imageData(original),0,0,0,0,x,im.height);
      if (x>0 && x<im.width) {
        ctx.fillStyle='#fff'; ctx.fillRect(x-1,0,2,im.height);
      }
    }
    $('sliderrow').hidden=mode!=='compare';
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  }
  function controls() {
    const busy=loading || job || !original;
    $('upload').disabled=loading || job;
    $('apply').disabled=busy; $('export').disabled=busy;
    $('undo').disabled=busy || cursor===0; $('redo').disabled=busy || cursor===entries.length-1;
    document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=busy || (b.dataset.mode==='compare' && !entries[cursor].id));
    document.querySelectorAll('.sample').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===active)));
  }
  function render() {
    controls(); draw();
    const box=$('history'); box.replaceChildren();
    for (const e of entries.slice(0,cursor+1).reverse()) {
      const row=element('div','event'), body=element('div');
      body.append(element('em','',e.id ? e.command:'Özgün görüntü'));
      body.append(element('small','',e.id ? e.details.join(' → '):filename));
      row.append(element('b'),body); box.append(row);
    }
    box.scrollTop=0;
  }
  function setWorkingImage(source,width,height,name,id) {
    if (!width || !height) throw Error('Görüntü boyutu okunamadı.');
    const ratio=Math.min(1,1600/Math.max(width,height));
    const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    const surface=document.createElement('canvas'); surface.width=w; surface.height=h;
    const sc=surface.getContext('2d',{willReadFrequently:true}); sc.fillStyle='white';sc.fillRect(0,0,w,h);
    sc.drawImage(source,0,0,w,h);
    const data=sc.getImageData(0,0,w,h).data;
    original=Isleme.frame(w,h,data); entries=[{id:0,image:original}]; cursor=0; sequence=0; mode='result'; active=id;
    limit=Math.max(2,Math.min(12,Math.floor(64*1024*1024/data.byteLength)));
    canvas.width=w; canvas.height=h; filename=name;
    $('filename').textContent=name; $('dimensions').textContent=w+' × '+h+' px'; $('split').value=50;
    pickMode(false);
    feedback(ratio<1 ? 'Girdi '+width+' × '+height+' pikseldi. Çalışma görüntüsü '+w+' × '+h+' piksele ölçeklendi.' : '');
  }
  async function loadImage(src,name,id) {
    const my=++ticket; loading=true; pickMode(false); controls(); feedback();
    try {
      const img=new Image(); img.src=src; await img.decode(); if(my!==ticket)return;
      setWorkingImage(img,img.naturalWidth,img.naturalHeight,name,id);
    } catch(err) {
      if(my===ticket)feedback('Görüntü açılamadı. Geçerli bir PNG, JPEG veya WebP dosyası seçin.',true);
    } finally { if(my===ticket) {loading=false; render();} }
  }
  const settings={recolor:'colorSettings',contrast:'contrastSettings',kmeans:'clusterSettings'};
  let activeSetting='',picking=false;
  function pickMode(on) {
    picking=on;
    canvas.classList.toggle('picking',on);
    $('sampleColor').setAttribute('aria-pressed',String(on));
    $('sampleColor').textContent=on ? 'Seçimi iptal et':'Görüntüden kaynak seç';
  }
  function showSettings(type='') {
    pickMode(false);activeSetting=type;
    for (const [key,id] of Object.entries(settings)) $(id).hidden=key!==type;
    document.querySelectorAll('#presets button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===type)));
  }
  function useText(text) { showSettings();$('command').value=text; feedback(); $('command').focus(); }
  function writeSetting() {
    let command='';
    if (activeSetting==='recolor') {
      const from=$('sourceText').value.trim(), to=$('targetText').value.trim();
      const all=from.toLocaleLowerCase('tr')==='tüm görüntü';
      let custom=false;
      try {custom=Komut.readColor(to).startsWith('#');} catch { /* Allow incomplete input. */ }
      $('shadeOption').hidden=all || !custom;
      const verb=custom && $('keepLight').checked ? ' tonuna dönüştür':' yap';
      if (from && to) command=all ? 'Tüm görüntüyü '+to+' ile tonla' : from+' alanları '+to+verb;
    } else if(activeSetting==='contrast') {
      const input=$('contrastValue');
      if (input.value && input.validity.valid) {
        const v=input.valueAsNumber;
        command='Kontrastı %'+String(Math.abs(v)).replace('.',',')+($('contrastMode').value==='level'?' seviyesine ayarla':(v<0?' azalt':' artır'));
      }
    } else if(activeSetting==='kmeans') {
      const input=$('clusterValue');
      if(input.value && input.validity.valid) command='Renkleri '+input.valueAsNumber+' kümeye indir';
    }
    $('command').value=command;feedback();
  }
  function updateSwatch(side) {
    try { $(side+'Swatch').value=Komut.colorHex(Komut.readColor($(side+'Text').value)); }
    catch { /* A partial color name is valid while typing. */ }
  }
  for(const side of ['source','target']) {
    for(const name of Komut.colorNames) $(side+'Names').append(new Option(name));
    $(side+'Swatch').oninput=()=>{$(side+'Text').value=$(side+'Swatch').value;writeSetting();};
    $(side+'Text').oninput=()=>{updateSwatch(side);writeSetting();};
  }
  $('contrastValue').oninput=$('clusterValue').oninput=writeSetting;
  $('keepLight').onchange=writeSetting;
  function setContrastMode(level) {
    $('contrastMode').value=level?'level':'relative';
    $('contrastValue').min=level?'0':'-100';
    $('contrastHint').textContent=level?'%100 başlangıç kontrastıdır. Seviyeyi yeniden seçebilirsiniz.':'Artırmak için pozitif, azaltmak için negatif değer girin.';
  }
  $('contrastMode').onchange=()=>{
    const level=$('contrastMode').value==='level';
    const value=$('contrastValue').valueAsNumber;
    setContrastMode(level);
    if(Number.isFinite(value)) $('contrastValue').value=value+(level?100:-100);
    writeSetting();
  };
  $('command').oninput=()=>{showSettings();feedback();};
  const quick=[['Renk değiştir','recolor'],['Kontrast','contrast'],['Kenarları bul','sobel'],['Renkleri azalt','kmeans']];
  for (const [label,type] of quick) {
    const b=element('button','chip',label);b.dataset.type=type;b.setAttribute('aria-pressed','false');
    b.onclick=()=>{
      if(type==='sobel') {useText('Kenarları bul');return;}
      let step;
      try {
        const plan=Komut.parse($('command').value,entries[cursor]?.colorEdit?.from);
        if(plan.length===1 && plan[0].type===type) step=plan[0];
      } catch { /* Opening the controls also works with an empty command. */ }
      showSettings(type);
      if(step && type==='recolor') {
        $('sourceText').value=Komut.colorLabel(step.from);$('targetText').value=Komut.colorLabel(step.to);
        $('keepLight').checked=step.shaded;
        updateSwatch('source');updateSwatch('target');
      }
      if(step && type==='contrast') {setContrastMode(step.level!=null);$('contrastValue').value=step.level ?? step.amount;}
      if(step && type==='kmeans') $('clusterValue').value=step.k;
      writeSetting();
    };
    $('presets').append(b);
  }
  $('sampleColor').onclick=()=>{
    if(!original || job || loading) return;
    pickMode(!picking);mode='result';draw();
    feedback(picking ? 'Kaynak rengi almak için önizlemede bir piksele dokunun.':'');
  };
  canvas.onclick=e=>{
    if(!picking || !original || loading || job)return;
    const bounds=canvas.getBoundingClientRect(), im=entries[cursor].image;
    const x=Math.min(im.width-1,Math.max(0,Math.floor((e.clientX-bounds.left)*im.width/bounds.width)));
    const y=Math.min(im.height-1,Math.max(0,Math.floor((e.clientY-bounds.top)*im.height/bounds.height)));
    const i=(y*im.width+x)*4;
    $('sourceText').value=Komut.rgbToHex(im.data[i],im.data[i+1],im.data[i+2]);
    updateSwatch('source');pickMode(false);writeSetting();
  };
  let category='';
  for (const [group,command,note] of Komut.guide) {
    if(group!==category) { $('guideRows').append(element('h3','',group));category=group; }
    const b=element('button','guideitem');b.append(element('strong','',command),element('small','',note));
    b.onclick=()=>{$('guide').close();useText(command);};$('guideRows').append(b);
  }
  const descriptors=['Renk ve ton','Bölütleme ve kenarlar','Doku ve ayrıntı'];
  ORNEKLER.forEach((s,i)=>{
    const b=element('button','sample');b.dataset.id=s.id;
    const img=new Image();img.src=s.src;img.alt='';const label=element('span');
    label.append(element('strong','',s.name),element('small','',descriptors[i]));
    const check=element('i','check');check.innerHTML=svg('check');
    b.append(img,label,check);b.onclick=()=>{if(!job)loadImage(s.src,s.name,s.id);};$('samples').append(b);
  });
  $('apply').onclick=async()=>{
    if(!original || job || loading)return;
    const command=$('command').value.trim();
    job=true;controls();feedback();
    try {
      if(activeSetting==='contrast' && !$('contrastValue').checkValidity()) throw Error('Kontrast için −100 veya daha büyük bir yüzde girin.');
      if(activeSetting==='kmeans' && !$('clusterValue').checkValidity()) throw Error('Küme sayısı 1–4096 arasında bir tam sayı olmalı.');
      pickMode(false);
      const current=entries[cursor];
      const plan=Komut.parse(command,current.colorEdit?.from);
      if(plan.some(step=>step.type==='kmeans')) feedback('Renk kümeleri hesaplanıyor…');
      await new Promise(resolve=>setTimeout(resolve,15));
      const result=Isleme.execute(current.image,plan,current.colorEdit,current.adjustment);
      const edit=result.colorEdit;
      if (edit) {
        mode='result';
        if (!edit.selected) {
          feedback('Bu görüntüde “'+Komut.colorLabel(edit.from)+'” seçimine uyan piksel bulunamadı. Görüntü değişmedi.',true);
          return;
        }
        if (current.colorEdit?.from===edit.from && current.colorEdit.to===edit.to && current.colorEdit.shaded===edit.shaded) {
          feedback('Seçili alanlarda hedef renk zaten '+Komut.colorLabel(edit.to)+'.');
          return;
        }
      }
      entries.length=cursor+1;
      entries.push({id:++sequence,command,...result}); if(entries.length>limit)entries.shift();
      cursor=entries.length-1;mode='result';
      feedback(edit ? plan[0].name+' · '+edit.selected.toLocaleString('tr-TR')+' piksel renklendirildi.' : 'Uygulandı · '+plan.length+' işlem');
    } catch(err) {feedback(err.message,true);}
    finally { job=false;render(); }
  };
  $('command').onkeydown=e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter') { e.preventDefault();$('apply').click(); }
  };
  $('undo').onclick=()=>{if(cursor>0){cursor--;pickMode(false);mode='result';feedback();render();}};
  $('redo').onclick=()=>{if(cursor<entries.length-1){cursor++;pickMode(false);mode='result';feedback();render();}};
  $('help').onclick=()=>$('guide').showModal();$('closeGuide').onclick=()=>$('guide').close();
  $('guide').onclick=e=>{if(e.target===$('guide')){const r=$('guide').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('guide').close();}};
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{if(picking){pickMode(false);feedback();}mode=b.dataset.mode;draw();});
  $('split').oninput=draw;
  bindImagePicker(video=>{
    setWorkingImage(video,video.videoWidth,video.videoHeight,'Kamera fotoğrafı','');
    render();
  });
  $('file').onchange=async()=>{
    const f=$('file').files[0];$('file').value=''; if(!f || job)return;
    if (!['image/png','image/jpeg','image/webp'].includes(f.type)) {feedback('PNG, JPEG veya WebP seçin.',true);return;}
    if (f.size>20*1024*1024) {feedback('Dosya 20 MiB sınırını aşıyor.',true);return;}
    const url=URL.createObjectURL(f);
    try {await loadImage(url,f.name,'');} finally {URL.revokeObjectURL(url);}
  };
  $('export').onclick=()=>{
    const current=entries[cursor].image;
    const out=document.createElement('canvas');out.width=current.width;out.height=current.height;
    out.getContext('2d').putImageData(new ImageData(current.data,current.width,current.height),0,0);
    const downloadName=filename.replace(/\.[^.]+$/,'')+'-kadra.png';
    out.toBlob(blob=>{
      if(!blob){feedback('PNG üretilemedi.',true);return;}
      const url=URL.createObjectURL(blob), a=element('a');a.href=url;a.download=downloadName;
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    },'image/png');
  };
  loadImage(ORNEKLER[0].src,ORNEKLER[0].name,ORNEKLER[0].id);
})();
