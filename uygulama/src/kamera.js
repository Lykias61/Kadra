function bindImagePicker(useFrame) {
  const byId=id=>document.getElementById(id);
  const picker=byId('imagePicker'), video=byId('cameraPreview');
  const start=byId('startCamera'), capture=byId('takePhoto'), status=byId('cameraStatus');
  let generation=0;

  function releaseCamera() {
    generation++;
    const stream=video.srcObject;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      video.pause();
      video.srcObject=null;
    }
    video.hidden=true;
    capture.disabled=true;
    capture.hidden=true;
    start.disabled=false;
    start.hidden=false;
  }
  function closePicker() {
    releaseCamera();
    picker.close();
  }
  function showError(message) {
    releaseCamera();
    status.textContent=message;
  }
  byId('upload').onclick=()=>{
    status.textContent='';
    picker.showModal();
  };
  byId('closePicker').onclick=closePicker;
  picker.oncancel=event=>{event.preventDefault();closePicker();};
  picker.onclose=()=>{if (!picker.open && start.disabled) releaseCamera();};
  picker.onclick=event=>{
    if (event.target!==picker) return;
    const r=picker.getBoundingClientRect();
    if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) closePicker();
  };
  window.addEventListener('pagehide',()=>{if (picker.open) closePicker();});
  byId('chooseFile').onclick=()=>{
    closePicker();
    byId('file').click();
  };

  start.onclick=async()=>{
    if (!navigator.mediaDevices?.getUserMedia) {
      showError(window.isSecureContext
        ? 'Bu tarayıcı kameraya erişemiyor. Bir dosya seçebilir veya sayfayı başka bir tarayıcıda açabilirsiniz.'
        : 'Kamera için sayfayı HTTPS veya localhost üzerinden açın. Buradan dosya da seçebilirsiniz.');
      return;
    }
    const request=++generation;
    start.disabled=true;
    status.textContent='Kamera açılıyor. Tarayıcı sorarsa kamera erişimine izin verin.';
    try {
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1600}}
      });
      // Permission may arrive after the dialog was closed or a new request was made.
      if (request!==generation || !picker.open) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      video.srcObject=stream;
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended',()=>{
          if (request===generation) showError('Kamera bağlantısı kesildi. Kamerayı yeniden açabilir veya dosya seçebilirsiniz.');
        },{once:true});
      }
      video.hidden=false;start.hidden=true;capture.hidden=false;
      await video.play();
      if (request===generation) updateCapture();
    } catch (error) {
      if (request!==generation) return;
      const reasons={
        NotAllowedError:'Kamera izni verilmedi. Tarayıcı ve cihaz ayarlarından kameraya izin verip tekrar deneyebilirsiniz.',
        SecurityError:'Tarayıcı bu sayfanın kameraya erişimini engelliyor. Sayfayı doğrudan tarayıcıda açıp kamera iznini kontrol edin.',
        NotFoundError:'Kamera bulunamadı. Bir kamera bağlayabilir veya dosya seçebilirsiniz.',
        NotReadableError:'Kameraya erişilemedi. Kamerayı kullanan başka bir uygulama varsa kapatıp tekrar deneyin.'
      };
      showError(reasons[error.name] || 'Kamera açılamadı. Tekrar deneyebilir veya dosya seçebilirsiniz.');
    }
  };
  function updateCapture() {
    const ready=video.srcObject?.active && video.readyState>=HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth>0 && video.videoHeight>0;
    capture.disabled=!ready;
    if (ready) status.textContent='';
  }
  video.onloadeddata=video.onplaying=updateCapture;
  video.onerror=()=>{
    if (video.srcObject) showError('Kamera görüntüsü okunamadı. Kamerayı yeniden açabilirsiniz.');
  };
  capture.onclick=()=>{
    updateCapture();
    if (capture.disabled) return;
    try {
      useFrame(video);
      closePicker();
    } catch {
      showError('Fotoğraf alınamadı. Kamerayı yeniden açıp tekrar deneyebilirsiniz.');
    }
  };
}
