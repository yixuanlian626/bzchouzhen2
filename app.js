// 确保页面加载完毕后再绑定事件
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
    // 检查 JSZip 是否加载成功
    if (typeof JSZip === 'undefined') {
      alert('JSZip 库未加载成功，请检查网络并刷新页面！');
      return;
    }

    const file = videoInput.files[0];
    if (!file) {
      alert('请先选择一个视频文件！');
      return;
    }
    
    const interval = parseFloat(intervalInput.value) || 1;
    
    // 切换 UI 状态
    startBtn.disabled = true;
    startBtn.textContent = "处理中...";
    downloadArea.classList.add('hidden');
    progressContainer.classList.remove('hidden');
    progressFill.style.width = '0%';
    statusEl.textContent = '正在加载视频 (如果视频较大，可能需要几秒)...';
    
    individualDownloads.querySelectorAll('.single-download-btn').forEach(el => el.remove());
    individualDownloads.classList.add('hidden');

    const video = document.createElement('video');
    video.src = URL.createObjectURL(file);
    video.muted = true;
    video.preload = 'auto';
    
    try {
      await new Promise((res, rej) => {
        video.onloadedmetadata = res;
        video.onerror = () => rej(new Error("无法解析此视频格式，请尝试转换为 MP4(H.264) 格式"));
        setTimeout(() => rej(new Error("加载视频超时，请检查视频文件")), 10000);
      });
    } catch (err) {
      alert(err.message);
      resetUI();
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');

    const duration = video.duration;
    let idx = 0;
    let groupImages = [];
    let subZipIndex = 0;
    
    const masterZip = new JSZip();
    const subZipBlobs = [];

    // 兼容性更强的 seek 方法
    async function seekTo(t) {
      return new Promise((res) => {
        if (Math.abs(video.currentTime - t) < 0.01) return res();
        
        let resolved = false;
        const onSeeked = () => {
          if (resolved) return;
          resolved = true;
          video.removeEventListener('seeked', onSeeked);
          res();
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = t;
        
        setTimeout(() => {
          if (!resolved) {
            resolved = true;
            video.removeEventListener('seeked', onSeeked);
            res(); 
          }
        }, 2000);
      });
    }

    async function flushGroup() {
      if (groupImages.length === 0) return;
      statusEl.textContent = `正在打包第 ${subZipIndex + 1} 个压缩包...`;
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
      const percent = (t / duration) * 100;
      progressFill.style.width = `${percent}%`;
      statusEl.textContent = `正在抽帧: 第 ${idx} 张 (${t.toFixed(1)}s / ${duration.toFixed(1)}s)`;

      try {
        await seekTo(t);
        ctx.drawImage(video, 0, 0);
        
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
        groupImages.push({ name: `${idx}.jpg`, blob });
        idx++;
        
        if (groupImages.length === 200) {
          await flushGroup();
        }
      } catch (e) {
        console.error("抽帧单帧出错:", e);
      }
    }
    
    await flushGroup();

    if (idx === 0) {
      alert("没有抽取到任何帧，请检查视频或间隔设置。");
      resetUI();
      return;
    }

    // 渲染单独下载按钮
    subZipBlobs.forEach(({ name, blob }) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.className = 'single-download-btn';
      a.textContent = `⬇️ 下载 ${name}`;
      individualDownloads.appendChild(a);
    });

    if (subZipBlobs.length > 1) {
      individualDownloads.classList.remove('hidden');
    }

    // 生成总压缩包
    progressFill.style.width = '100%';
    statusEl.textContent = '正在生成总下载包 (请稍候，不要关闭网页)...';
    
    try {
      const finalBlob = await masterZip.generateAsync({ type: 'blob' }, function (metadata) {
        statusEl.textContent = `正在压缩总包: ${metadata.percent.toFixed(0)}%`;
      });
      const downloadUrl = URL.createObjectURL(finalBlob);
      
      downloadAllBtn.onclick = function() {
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = "all_frames_zips.zip";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      };
      
    } catch (e) {
      console.error(e);
      alert("生成大压缩包失败，可能是视频太大导致内存不足，请直接下载单独的分包。");
    }

    resultText.textContent = `成功生成 ${idx} 张图片，共 ${subZipIndex} 个分包`;
    downloadArea.classList.remove('hidden');
    progressContainer.classList.add('hidden');
    
    resetUI();
  });

  function resetUI() {
    startBtn.disabled = false;
    startBtn.textContent = "🚀 开始抽帧并打包";
  }
});
