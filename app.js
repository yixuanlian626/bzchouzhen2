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

startBtn.onclick = async () => {
  const file = videoInput.files[0];
  if (!file) return alert('请先选择一个视频文件！');
  
  const interval = parseFloat(intervalInput.value) || 1;
  
  // UI 状态切换
  startBtn.disabled = true;
  downloadArea.classList.add('hidden');
  progressContainer.classList.remove('hidden');
  progressFill.style.width = '0%';
  statusEl.textContent = '正在加载视频...';
  
  // 清空上一次的下载列表
  individualDownloads.querySelectorAll('.single-download-btn').forEach(el => el.remove());
  individualDownloads.classList.add('hidden');

  const video = document.createElement('video');
  video.src = URL.createObjectURL(file);
  video.muted = true;
  
  try {
    await new Promise((res, rej) => {
      video.onloadedmetadata = res;
      video.onerror = () => rej(new Error("无法解析此视频格式"));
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
  const subZipBlobs = []; // 记录每个子 zip 的信息 { name, blob }

  async function seekTo(t) {
    return new Promise((res) => {
      video.onseeked = () => res();
      video.currentTime = t;
    });
  }

  async function flushGroup() {
    if (groupImages.length === 0) return;
    const zip = new JSZip();
    groupImages.forEach(({ name, blob }) => zip.file(name, blob));
    const blob = await zip.generateAsync({ type: 'blob' });
    
    const zipName = `frames_${subZipIndex * 200}.zip`;
    masterZip.file(zipName, blob); 
    subZipBlobs.push({ name: zipName, blob: blob }); // 保存用于单独下载
    
    subZipIndex++;
    groupImages = [];
  }

  for (let t = 0; t < duration; t += interval) {
    const percent = (t / duration) * 100;
    progressFill.style.width = `${percent}%`;
    statusEl.textContent = `正在抽帧: ${idx} 张 (${t.toFixed(1)}s / ${duration.toFixed(1)}s)`;

    await seekTo(t);
    ctx.drawImage(video, 0, 0);
    
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
    groupImages.push({ name: `${idx}.jpg`, blob });
    idx++;
    
    if (groupImages.length === 200) {
      await flushGroup();
    }
  }
  
  await flushGroup(); // 处理最后不满 200 张的包

  if (idx === 0) {
    alert("没有抽取到任何帧，请检查视频或间隔设置。");
    resetUI();
    return;
  }

  // 1. 渲染单独下载按钮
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

  // 2. 生成总的大压缩包
  progressFill.style.width = '100%';
  statusEl.textContent = '正在生成总下载包（可能需要几秒）...';
  
  const finalBlob = await masterZip.generateAsync({ type: 'blob' });
  const downloadUrl = URL.createObjectURL(finalBlob);
  
  // 3. 更新 UI 显示
  downloadAllBtn.href = downloadUrl;
  resultText.textContent = `成功生成 ${idx} 张图片，共 ${subZipIndex} 个分包`;
  downloadArea.classList.remove('hidden');
  progressContainer.classList.add('hidden');
  startBtn.disabled = false;
};

function resetUI() {
  startBtn.disabled = false;
  progressContainer.classList.add('hidden');
}
