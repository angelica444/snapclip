const socket = io();

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const resultImg = document.getElementById('resultImg');
const captureBtn = document.getElementById('captureBtn');
const downloadBtn = document.getElementById('downloadBtn');
const shareBtn = document.getElementById('shareBtn');
const filterSelect = document.getElementById('filterSelect');
const formatSelect = document.getElementById('formatSelect');
const actionButtons = document.getElementById('actionButtons');
const startRecord = document.getElementById('startRecord');
const stopRecord = document.getElementById('stopRecord');
const resultVideo = document.getElementById('resultVideo');
const downloadVideo = document.getElementById('downloadVideo');
const receivedImg = document.getElementById('receivedImg');

let mediaRecorder;
let recordedChunks = [];
let currentPhotoData = '';

// Start kamera
navigator.mediaDevices.getUserMedia({ video: true, audio: true })
  .then(stream => {
    video.srcObject = stream;
  })
  .catch(err => {
    alert('Tidak bisa akses kamera: ' + err.message);
  });

// Filter real-time
filterSelect.addEventListener('change', () => {
  video.style.filter = filterSelect.value === 'none' ? '' : filterSelect.value;
});

// Capture foto dengan layout
const countdownDisplay = document.getElementById('countdownDisplay');
const layoutSelect = document.getElementById('layoutSelect');

async function countdown() {
  countdownDisplay.style.display = 'block';
  for (let i = 3; i >= 1; i--) {
    countdownDisplay.textContent = i + ' ✨';
    await new Promise(r => setTimeout(r, 1000));
  }
  countdownDisplay.textContent = '📸';
  await new Promise(r => setTimeout(r, 300));
  countdownDisplay.style.display = 'none';
}

function captureFrame() {
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = video.videoWidth;
  tempCanvas.height = video.videoHeight;
  const ctx = tempCanvas.getContext('2d');
  ctx.translate(tempCanvas.width, 0);
  ctx.scale(-1, 1);
  if (filterSelect.value !== 'none') {
    ctx.filter = filterSelect.value;
  }
  ctx.drawImage(video, 0, 0);
  return tempCanvas;
}

captureBtn.addEventListener('click', async () => {
  const layout = layoutSelect.value;
  const format = formatSelect.value;
  captureBtn.disabled = true;

  let frames = [];
  const count = layout === 'grid' ? 4 : parseInt(layout);

  for (let i = 0; i < count; i++) {
    await countdown();
    frames.push(captureFrame());
    if (i < count - 1) await new Promise(r => setTimeout(r, 500));
  }

  // Gabungkan frame sesuai layout
  const fw = frames[0].width;
  const fh = frames[0].height;
  const outputCanvas = document.createElement('canvas');
  const ctx = outputCanvas.getContext('2d');

  if (layout === 'grid') {
    // 2x2 grid
    const padding = 10;
    outputCanvas.width = fw * 2 + padding * 3;
    outputCanvas.height = fh * 2 + padding * 3;
    ctx.fillStyle = '#1a0a1a';
    ctx.fillRect(0, 0, outputCanvas.width, outputCanvas.height);
    ctx.drawImage(frames[0], padding, padding);
    ctx.drawImage(frames[1], fw + padding * 2, padding);
    ctx.drawImage(frames[2], padding, fh + padding * 2);
    ctx.drawImage(frames[3], fw + padding * 2, fh + padding * 2);
  } else {
    // Strip vertikal
    const padding = 10;
    outputCanvas.width = fw + padding * 2;
    outputCanvas.height = fh * count + padding * (count + 1);
    ctx.fillStyle = '#1a0a1a';
    ctx.fillRect(0, 0, outputCanvas.width, outputCanvas.height);
    frames.forEach((frame, i) => {
      ctx.drawImage(frame, padding, padding + i * (fh + padding));
    });
  }

  currentPhotoData = outputCanvas.toDataURL(format);
  resultImg.src = currentPhotoData;
  actionButtons.style.display = 'flex';
  captureBtn.disabled = false;

  // Generate QR Code
  document.getElementById('qrcode').innerHTML = '';
  new QRCode(document.getElementById('qrcode'), {
    text: currentPhotoData,
    width: 120,
    height: 120
  });
});

// Download foto
downloadBtn.addEventListener('click', () => {
  const format = formatSelect.value;
  const ext = format.split('/')[1];
  const a = document.createElement('a');
  a.href = currentPhotoData;
  a.download = `snapclip-photo.${ext}`;
  a.click();
});

// Share foto via WebSocket
shareBtn.addEventListener('click', () => {
  socket.emit('share-photo', currentPhotoData);
  alert('Foto berhasil di-share ke browser lain!');
});

// Terima foto dari browser lain
socket.on('receive-photo', (data) => {
  receivedImg.src = data;
});

// Rekam video (dengan filter dan mirror dari canvas)
startRecord.addEventListener('click', () => {
  recordedChunks = [];

  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;

  const ctx = canvas.getContext('2d');
  let recording = true;

  function drawFrame() {
    if (!recording) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    if (filterSelect.value !== 'none') {
      ctx.filter = filterSelect.value;
    } else {
      ctx.filter = 'none';
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    requestAnimationFrame(drawFrame);
  }

  drawFrame();

  const canvasStream = canvas.captureStream(30);
const audioTracks = video.srcObject.getAudioTracks();
if (audioTracks.length > 0) {
  canvasStream.addTrack(audioTracks[0]);
}
  mediaRecorder = new MediaRecorder(canvasStream, {
    mimeType: 'video/webm;codecs=vp8'
  });

  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) recordedChunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    recording = false;
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    resultVideo.src = url;
    resultVideo.style.display = 'block';
    downloadVideo.href = url;
    downloadVideo.download = 'snapclip-video.webm';
    downloadVideo.style.display = 'inline-block';
  };

  mediaRecorder.start(100);
  startRecord.disabled = true;
  stopRecord.disabled = false;

  setTimeout(() => {
    if (mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      recording = false;
      startRecord.disabled = false;
      stopRecord.disabled = true;
    }
  }, 15000);
});

// Stop rekam manual
stopRecord.addEventListener('click', () => {
  if (mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
  }
  startRecord.disabled = false;
  stopRecord.disabled = true;
});