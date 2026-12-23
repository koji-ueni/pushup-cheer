import { FaceDetector, FilesetResolver } from '@mediapipe/tasks-vision';

export class PushupFaceTracker {
  constructor({ downRatio = 1.3, onDown, onRep, onStateChange } = {}) {
    this.downRatio = downRatio;
    this.onDown = onDown;
    this.onRep = onRep;
    this.onStateChange = onStateChange;

    this.detector = null;
    this.isInitializing = false;
    this.resetSession();
  }

  async init() {
    if (this.detector || this.isInitializing) return;
    this.isInitializing = true;
    try {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      this.detector = await FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.45,
      });
    } catch (err) {
      // Fallback to CPU delegate if GPU fails
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      this.detector = await FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.45,
      });
    } finally {
      this.isInitializing = false;
    }
  }

  setDownRatio(ratio) {
    this.downRatio = ratio;
  }

  resetSession() {
    this.baselineSize = null;
    this.calibSamples = [];
    this.smoothSize = null;
    this.smoothBox = null;
    this.phase = 'CALIBRATING'; // CALIBRATING | UP | DOWN
    this.ratio = 1.0;
    this.lastRepTime = 0;
  }

  recalibrate() {
    this.baselineSize = null;
    this.calibSamples = [];
    this.phase = 'CALIBRATING';
    this.ratio = 1.0;
    this.onStateChange?.({ phase: this.phase, ratio: 1.0, hasFace: Boolean(this.smoothBox) });
  }

  detectVideoFrame(video, timestampMs) {
    if (!this.detector || video.readyState < 2) return null;
    const result = this.detector.detectForVideo(video, timestampMs);
    const detections = result?.detections || [];
    if (detections.length === 0) {
      this.onStateChange?.({ phase: this.phase, ratio: this.ratio, hasFace: false });
      return null;
    }

    // Pick largest face
    let best = detections[0];
    let bestArea = 0;
    for (const d of detections) {
      const b = d.boundingBox;
      const area = b.width * b.height;
      if (area > bestArea) {
        bestArea = area;
        best = d;
      }
    }

    const b = best.boundingBox;
    return this.processBox({
      x: b.originX,
      y: b.originY,
      width: b.width,
      height: b.height,
    });
  }

  processBox(rawBox) {
    const alpha = 0.35;
    if (!this.smoothBox) {
      this.smoothBox = { ...rawBox };
    } else {
      this.smoothBox = {
        x: this.smoothBox.x + (rawBox.x - this.smoothBox.x) * alpha,
        y: this.smoothBox.y + (rawBox.y - this.smoothBox.y) * alpha,
        width: this.smoothBox.width + (rawBox.width - this.smoothBox.width) * alpha,
        height: this.smoothBox.height + (rawBox.height - this.smoothBox.height) * alpha,
      };
    }

    const size = Math.sqrt(this.smoothBox.width * this.smoothBox.height);
    this.smoothSize = this.smoothSize === null ? size : this.smoothSize + (size - this.smoothSize) * 0.4;

    if (this.baselineSize === null) {
      this.calibSamples.push(this.smoothSize);
      if (this.calibSamples.length >= 10) {
        const sum = this.calibSamples.reduce((a, b) => a + b, 0);
        this.baselineSize = sum / this.calibSamples.length;
        this.phase = 'UP';
      }
      this.ratio = 1.0;
      this.onStateChange?.({ phase: this.phase, ratio: this.ratio, hasFace: true });
      return this.smoothBox;
    }

    this.ratio = this.smoothSize / this.baselineSize;
    const upRatio = 1 + (this.downRatio - 1) * 0.38;
    const now = performance.now();

    if (this.phase === 'UP') {
      // Gentle baseline drift correction when staying near UP
      if (this.ratio < 1.06 && this.ratio > 0.85) {
        this.baselineSize = this.baselineSize * 0.992 + this.smoothSize * 0.008;
      }
      if (this.ratio >= this.downRatio) {
        this.phase = 'DOWN';
        this.onDown?.(this.ratio);
      }
    } else if (this.phase === 'DOWN') {
      if (this.ratio <= upRatio && now - this.lastRepTime > 450) {
        this.phase = 'UP';
        this.lastRepTime = now;
        this.onRep?.();
      }
    }

    this.onStateChange?.({ phase: this.phase, ratio: this.ratio, hasFace: true });
    return this.smoothBox;
  }
}
