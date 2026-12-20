'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { AlertCircle, Camera, ImagePlus, RefreshCw } from 'lucide-react';

interface FastQrScannerProps {
  active: boolean;
  onScan: (decodedText: string) => void;
  verifying?: boolean;
  verifyingLabel?: string;
  allowImageUpload?: boolean;
  hintText?: string;
}

export default function FastQrScanner({
  active,
  onScan,
  verifying = false,
  verifyingLabel = 'Verifying QR Code...',
  allowImageUpload = true,
  hintText = 'Point camera at the QR code on the student ID card.',
}: FastQrScannerProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const containerId = `spr-fast-qr-${reactId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lockedRef = useRef<boolean>(false);
  const onScanRef = useRef(onScan);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [scanningFile, setScanningFile] = useState(false);

  onScanRef.current = onScan;

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
      await inst.clear();
    } catch {
      // Ignore cleanup warnings from html5-qrcode
    }
  };

  const triggerScan = (decodedText: string) => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(40);
      } catch {}
    }
    // Fire callback immediately so server verification starts without waiting for camera teardown
    onScanRef.current(decodedText);
    void stopCamera();
  };

  const startCamera = async () => {
    await stopCamera();
    lockedRef.current = false;
    setCameraError(null);
    setUploadError(null);

    if (typeof document === 'undefined') return;
    const container = document.getElementById(containerId);
    if (!container) return;

    try {
      const qr = new Html5Qrcode(containerId, {
        verbose: false,
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      });
      scannerRef.current = qr;

      const config = {
        fps: 30,
        qrbox: (viewW: number, viewH: number) => {
          const size = Math.max(170, Math.floor(Math.min(viewW, viewH) * 0.78));
          return { width: size, height: size };
        },
        aspectRatio: 1.0,
        disableFlip: true,
        videoConstraints: {
          facingMode: 'environment',
          width: { ideal: 640 },
          height: { ideal: 640 },
        },
      };

      try {
        await qr.start({ facingMode: 'environment' }, config, triggerScan, () => {});
      } catch {
        const cameras = await Html5Qrcode.getCameras().catch(() => []);
        const cameraId = cameras && cameras.length > 0 ? cameras[0].id : undefined;
        if (cameraId) {
          await qr.start(cameraId, config, triggerScan, () => {});
        } else {
          await qr.start({ facingMode: 'user' }, config, triggerScan, () => {});
        }
      }
    } catch (err: any) {
      setCameraError(
        err?.message ||
          'Camera access is required to scan the QR code. Allow camera permission or upload a QR image below.'
      );
    }
  };

  useEffect(() => {
    if (!active) {
      stopCamera();
      lockedRef.current = false;
      return;
    }

    const raf = requestAnimationFrame(() => {
      startCamera();
    });

    return () => {
      cancelAnimationFrame(raf);
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, containerId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setScanningFile(true);
    try {
      // Stop live camera while decoding image file
      await stopCamera();
      const tempId = `${containerId}-file`;
      let tempEl = document.getElementById(tempId);
      if (!tempEl) {
        tempEl = document.createElement('div');
        tempEl.id = tempId;
        tempEl.style.display = 'none';
        document.body.appendChild(tempEl);
      }
      const decoder = new Html5Qrcode(tempId, {
        verbose: false,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      });
      try {
        const decodedText = await decoder.scanFile(file, false);
        await decoder.clear();
        tempEl.remove();
        lockedRef.current = false;
        await triggerScan(decodedText);
      } catch (err) {
        try {
          await decoder.clear();
        } catch {}
        tempEl.remove();
        throw err;
      }
    } catch {
      setUploadError('Could not detect a valid QR code in that image. Please try a clearer ID card QR image.');
      if (active) startCamera();
    } finally {
      setScanningFile(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative w-full max-w-[290px] aspect-square mx-auto rounded-3xl overflow-hidden bg-slate-950 border-2 border-sky-400/70 flex items-center justify-center shadow-inner">
        <div
          id={containerId}
          className="w-full h-full [&_video]:!w-full [&_video]:!h-full [&_video]:!object-cover [&_img]:!hidden"
        />

        {(verifying || scanningFile) && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center text-white space-y-2 z-20 p-4 text-center">
            <RefreshCw className="w-7 h-7 animate-spin text-sky-400" />
            <span className="text-xs font-bold tracking-wide">
              {scanningFile ? 'Reading QR Image...' : verifyingLabel}
            </span>
          </div>
        )}

        {cameraError && !verifying && (
          <div className="absolute inset-0 p-4 bg-slate-950/95 flex flex-col items-center justify-center text-center space-y-3 z-10">
            <AlertCircle className="w-8 h-8 text-amber-400" />
            <p className="text-[11px] text-slate-200 leading-relaxed">{cameraError}</p>
            <button
              type="button"
              onClick={startCamera}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Retry Camera</span>
            </button>
          </div>
        )}
      </div>

      {uploadError && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}

      <div className="flex flex-col items-center space-y-2">
        <p className="text-center text-[11px] text-slate-500">{hintText}</p>
        {allowImageUpload && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={verifying || scanningFile}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Upload QR Image / Screenshot</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
