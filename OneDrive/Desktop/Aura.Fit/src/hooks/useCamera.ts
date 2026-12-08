import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'ready'
  | 'permission_denied'
  | 'no_camera'
  | 'disconnected'
  | 'unsupported'
  | 'error';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export interface UseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  errorMessage: string | null;
  devices: CameraDeviceInfo[];
  selectedDeviceId: string | null;
  startCamera: (deviceId?: string | null) => Promise<boolean>;
  stopCamera: () => void;
  switchCamera: (deviceId: string) => Promise<void>;
  refreshDevices: () => Promise<void>;
}

export function useCamera(initialDeviceId: string | null = null): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [devices, setDevices] = useState<CameraDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(initialDeviceId);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.onended = null;
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = all
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      setDevices(videoInputs);
    } catch {
      // Ignore device enumeration errors prior to permission
    }
  }, []);

  const startCamera = useCallback(
    async (deviceId?: string | null): Promise<boolean> => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('unsupported');
        setErrorMessage(
          'Webcam access requires a modern Chrome, Edge, or Firefox browser over HTTPS or localhost.'
        );
        return false;
      }

      stopStream();
      setStatus('requesting');
      setErrorMessage(null);

      const targetDevice = deviceId !== undefined ? deviceId : selectedDeviceId;

      try {
        const videoConstraints: MediaTrackConstraints = {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
          ...(targetDevice ? { deviceId: { exact: targetDevice } } : { facingMode: 'user' }),
        };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        streamRef.current = stream;

        const activeTrack = stream.getVideoTracks()[0];
        if (activeTrack) {
          const settings = activeTrack.getSettings();
          if (settings.deviceId) {
            setSelectedDeviceId(settings.deviceId);
          }
          activeTrack.onended = () => {
            setStatus('disconnected');
            setErrorMessage(
              'Camera disconnected during session. Reconnect your webcam and click Retry Camera.'
            );
          };
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        await refreshDevices();
        setStatus('ready');
        return true;
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('permission_denied');
          setErrorMessage(
            'Camera permission was denied. Allow camera access in your browser address bar settings, then click Retry Camera.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatus('no_camera');
          setErrorMessage(
            'No webcam was detected on this device. Connect a camera and click Retry Camera.'
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setStatus('error');
          setErrorMessage(
            'Your camera is currently in use by another application (such as Zoom or Teams). Close it and retry.'
          );
        } else if (name === 'OverconstrainedError' && targetDevice) {
          // Selected camera no longer exists; retry with default camera
          setSelectedDeviceId(null);
          return startCamera(null);
        } else {
          setStatus('error');
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to start webcam stream.'
          );
        }
        return false;
      }
    },
    [refreshDevices, selectedDeviceId, stopStream]
  );

  const stopCamera = useCallback(() => {
    stopStream();
    setStatus('idle');
  }, [stopStream]);

  const switchCamera = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      await startCamera(deviceId);
    },
    [startCamera]
  );

  useEffect(() => {
    void refreshDevices();
    return () => {
      stopStream();
    };
  }, [refreshDevices, stopStream]);

  return {
    videoRef,
    status,
    errorMessage,
    devices,
    selectedDeviceId,
    startCamera,
    stopCamera,
    switchCamera,
    refreshDevices,
  };
}
