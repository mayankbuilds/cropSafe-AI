const CLIENT_MAX_IMAGE_BYTES = 900_000;
const MAX_IMAGE_DIMENSION_PX = 1280;
const JPEG_QUALITY = 0.82;
const MAX_ATTACHMENTS = 4;

/** @param {string} rawType */
function normalizeMimeType(rawType) {
  const base = (String(rawType || '').split(';')[0] ?? '').trim().toLowerCase();
  if (base === 'image/jpg') {
    return 'image/jpeg';
  }
  if (base === 'audio/mp3') {
    return 'audio/mpeg';
  }
  return base;
}

/**
 * @param {Blob} file
 * @param {string} mimeType
 * @returns {Promise<{ mimeType: string, dataUrl: string }>}
 */
function readAsDataUrl(file, mimeType) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ mimeType, dataUrl: String(reader.result) });
    reader.readAsDataURL(file);
  });
}

/**
 * Compress oversized images client-side while preserving small files and audio/PDFs.
 * @param {File} file
 * @returns {Promise<{ mimeType: string, dataUrl: string }>}
 */
export async function compressImageIfNeeded(file) {
  const mime = normalizeMimeType(file.type);
  if (!mime.startsWith('image/') || file.size <= CLIENT_MAX_IMAGE_BYTES) {
    return readAsDataUrl(file, mime);
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, MAX_IMAGE_DIMENSION_PX / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(url);
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ mimeType: 'image/jpeg', dataUrl: canvas.toDataURL('image/jpeg', JPEG_QUALITY) });
        return;
      }
      readAsDataUrl(file, mime).then(resolve);
    };
    img.src = url;
  });
}

/**
 * Wire file input and browser voice recording controls.
 * @param {{ fileInput: HTMLInputElement | null, voiceBtn: HTMLButtonElement | null, formStatus: HTMLElement | null, state: import('./types.js').AppState }} ctx
 */
export function bindMediaControls({ fileInput, voiceBtn, formStatus, state }) {
  fileInput?.addEventListener('change', async () => {
    state.attachments = [];
    const files = Array.from(fileInput.files || []).slice(0, MAX_ATTACHMENTS);
    for (const file of files) {
      const { mimeType, dataUrl } = await compressImageIfNeeded(file);
      state.attachments.push({ name: file.name, mimeType, base64Data: dataUrl });
    }
    if (state.attachments.length > 0 && formStatus) {
      formStatus.textContent = `${state.attachments.length} file(s) attached and ready.`;
    }
  });

  voiceBtn?.addEventListener('click', async () => {
    if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
      state.mediaRecorder.stop();
      voiceBtn.textContent = 'Record Voice Note';
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      if (formStatus) {
        formStatus.textContent = 'Voice recording unavailable in this browser.';
      }
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    state.audioChunks = [];
    const recorder = new MediaRecorder(stream);
    state.mediaRecorder = recorder;
    recorder.ondataavailable = (e) => state.audioChunks.push(e.data);
    recorder.onstop = async () => {
      const blob = new Blob(state.audioChunks, { type: 'audio/webm' });
      const { dataUrl } = await readAsDataUrl(blob, 'audio/webm');
      state.attachments.push({ name: 'voice.webm', mimeType: 'audio/webm', base64Data: dataUrl });
      if (formStatus) {
        formStatus.textContent = 'Voice note attached.';
      }
    };
    recorder.start();
    voiceBtn.textContent = 'Stop Recording';
  });
}
