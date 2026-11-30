const videoInput = document.getElementById('videoInput');
const intervalInput = document.getElementById('interval');
const startBtn = document.getElementById('startBtn');
const statusEl = document.getElementById('status');
const downloadsEl = document.getElementById('downloads');

startBtn.onclick = async () => {
  const file = videoInput.files[0];
  if (!file) return alert('请选择视频');
  const interval = parseFloat(intervalInput.value) || 1;
  downloadsEl.innerHTML = '';
  statusEl.textContent = '加载视频...';

  const video = document.createElement('video');
  video.src = URL.createObjectURL(file);
  video.muted = true;
  await new Promise((res, rej) => {
    video.onloadedmetadata = res;
    video.onerror = rej;
  });

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');

  const duration = video.duration;
  let idx = 0;
  let group = [];
  let zipIndex = 0;
  const zipFiles = [];

  async function seekTo(t) {
    return new Promise((res) => {
      video.onseeked = () => res();
      video.currentTime = t;
    });
  }

  async function flushGroup() {
    if (group.length === 0) return;
    const zip = new JSZip();
    group.forEach(({ name, blob }) => zip.file(name, blob));
    const blob = await zip.generateAsync({ type: 'blob' });
    zipFiles.push({ name: `frames_${zipIndex * 200}.zip`, blob });
    zipIndex++;
    group = [];
  }

  for (let t = 0; t < duration; t += interval) {
    statusEl.textContent = `抽帧 ${idx}（${t.toFixed(1)}s / ${duration.toFixed(1)}s）`;
    await seekTo(t);
    ctx.drawImage(video, 0, 0);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
    group.push({ name: `${idx}.jpg`, blob });
    idx++;
    if (group.length === 200) await flushGroup();
  }
  await flushGroup();

  statusEl.textContent = `完成：共 ${idx} 帧，${zipFiles.length} 个 zip`;
  zipFiles.forEach(({ name, blob }) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.textContent = `下载 ${name}`;
    downloadsEl.appendChild(a);
    downloadsEl.appendChild(document.createElement('br'));
  });
};