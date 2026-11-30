document.addEventListener('DOMContentLoaded', () => {
  const videoInput = document.getElementById('videoInput');
  const intervalInput = document.getElementById('interval');
  const startBtn = document.getElementById('startBtn');
  const progressContainer = document.getElementById('progressContainer');
  const progressFill = document.getElementById('progressFill');
  const statusEl = document.getElementById('status');
  const downloadArea = document.getElementById('downloadArea');
  const resultText = document.getElementById('resultText');
  const downloadAllBtn = document.getElementById('downloadAllBtn');
  const individualDownloads = document.getElementById('individualDownloads');

  startBtn.addEventListener('click', async () => {
    if (typeof JSZip === 'undefined') return alert('JSZip 未加载！');
    const file = videoInput.files[0];
    if (!file) return alert('请选择视频！');
    
    const interval = parseFloat(intervalInput.value) || 1;
    
    startBtn.disabled = true;
    startBtn.textContent = "处理中...";
    downloadArea.classList.add('hidden');
    progressContainer.classList.remove('hidden');
    progressFill.style.width = '0%';
    statusEl.textContent = '加载视频...';
    
    individualDownloads.querySelectorAll('.single-download-btn').forEach(el => el.remove());

    const video = document.createElement('video');
    video.src = URL.createObjectURL(file);
    video.muted = true;
    video.preload = 'auto';
    
    try {
      await new Promise((res, rej) => {
        video.onloadedmetadata = res;
        video.onerror = () => rej(new Error("视频格式不支持"));
      });
    } catch (err) {
      alert(err.message); return resetUI();
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d', { alpha: false }); // 禁用 alpha 通道提速

    const duration = video.duration;
    let idx = 0;
    let groupImages = [];
    let subZipIndex = 0;
    
    const masterZip = new JSZip();
    const subZipBlobs = [];

    // 高速 Seek 逻辑
    async function seekTo(t) {
      return new Promise((res) => {
        if (Math.abs(video.currentTime - t) < 0.05) return res();
        let resolved = false;
        const onSeeked = () => {
          if (resolved) return;
          resolved = true; video.removeEventListener('seeked', onSeeked); res();
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = t;
        setTimeout(() => { if (!resolved) { resolved = true; video.removeEventListener('seeked', onSeeked); res(); } }, 500);
      });
    }

    async function flushGroup() {
      if (groupImages.length === 0) return;
      statusEl.textContent = `压缩分包 ${subZipIndex + 1} 中...`;
      const zip = new JSZip();
      groupImages.forEach(({ name, blob }) => zip.file(name, blob));
      const blob = await zip.generateAsync({ type: 'blob' });
      
      const zipName = `frames_${subZipIndex * 200}.zip`;
      masterZip.file(zipName, blob); 
      subZipBlobs.push({ name: zipName, blob: blob });
      
      subZipIndex++;
      groupImages = [];
    }

    for (let t = 0; t < duration; t += interval) {
      progressFill.style.width = `${(t / duration) * 100}%`;
      statusEl.textContent = `抽帧: ${idx} 张 (${t.toFixed(1)}s)`;

      try {
        await seekTo(t);
        ctx.drawImage(video, 0, 0);
        
        // 质量降为 0.75，生成体积小一倍，速度快一倍
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.75));
        groupImages.push({ name: `${idx}.jpg`, blob });
        idx++;
        
        if (groupImages.length === 200) await flushGroup();
      } catch (e) { console.error(e); }
    }
    
    await flushGroup();
    if (idx === 0) { alert("未抽到任何帧"); return resetUI(); }

    // 渲染单独下载
    subZipBlobs.forEach(({ name, blob }) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; a.className = 'single-download-btn'; a.textContent = `⬇️ ${name}`;
      individualDownloads.appendChild(a);
    });
    if (subZipBlobs.length > 1) individualDownloads.classList.remove('hidden');

    // 生成总包
    progressFill.style.width = '100%';
    statusEl.textContent = '正在生成总压缩包...';
    
    try {
      const finalBlob = await masterZip.generateAsync({ type: 'blob' }, (meta) => {
        statusEl.textContent = `正在打包: ${meta.percent.toFixed(0)}%`;
      });
      const downloadUrl = URL.createObjectURL(finalBlob);
      
      // 解除绑定防止重复点击
      downloadAllBtn.onclick = null; 
      downloadAllBtn.onclick = () => {
        const a = document.createElement('a');
        a.href = downloadUrl; a.download = "all_frames_zips.zip";
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      };
    } catch (e) { alert("生成大包失败，请直接下载单独分包"); }

    resultText.textContent = `✅ 成功生成 ${idx} 张图片`;
    downloadArea.classList.remove('hidden');
    progressContainer.classList.add('hidden');
    resetUI();
  });

  function resetUI() {
    startBtn.disabled = false;
    startBtn.textContent = "🚀 开始抽帧";
  }
});
