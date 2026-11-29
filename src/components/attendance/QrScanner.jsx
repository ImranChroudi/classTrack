import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Camera, CameraOff, ScanLine } from 'lucide-react'
import { Button } from '../ui'
import { extractToken } from '../../lib/publicApi'

export function QrScanner({ onResult, disabled = false, label = 'Scan with camera' }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const frameRef = useRef(0)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState(null)

  const stop = () => {
    cancelAnimationFrame(frameRef.current)
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setScanning(false)
  }

  useEffect(() => stop, [])

  const tick = () => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      const width = video.videoWidth
      const height = video.videoHeight
      if (width && height) {
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d', { willReadFrequently: true })
        context.drawImage(video, 0, 0, width, height)
        const image = context.getImageData(0, 0, width, height)
        const result = jsQR(image.data, width, height, { inversionAttempts: 'dontInvert' })
        if (result?.data) {
          const token = extractToken(result.data)
          stop()
          onResult(token)
          return
        }
      }
    }
    frameRef.current = requestAnimationFrame(tick)
  }

  const start = async () => {
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser does not expose a camera API. Paste the code instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      setScanning(true)
      requestAnimationFrame(() => {
        if (!videoRef.current) return
        videoRef.current.srcObject = stream
        videoRef.current.play().then(() => {
          frameRef.current = requestAnimationFrame(tick)
        })
      })
    } catch (mediaError) {
      setError(
        mediaError?.name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow it in your browser settings or paste the code.'
          : 'No camera was available. Paste the session code instead.',
      )
      setScanning(false)
    }
  }

  return (
    <div className="qr-scanner">
      {scanning ? (
        <div className="scanner-view">
          <video ref={videoRef} muted playsInline aria-label="Camera preview" />
          <div className="scanner-frame" aria-hidden="true">
            <span className="corner tl" />
            <span className="corner tr" />
            <span className="corner bl" />
            <span className="corner br" />
          </div>
          <canvas ref={canvasRef} className="sr-only" />
          <button type="button" className="btn btn-secondary btn-sm scanner-stop" onClick={stop}>
            <CameraOff size={14} /> Stop camera
          </button>
        </div>
      ) : (
        <div className="scanner-idle">
          <span className="scanner-icon">
            <ScanLine size={22} />
          </span>
          <div className="grow">
            <div className="small strong">Point your camera at the session QR</div>
            <div className="xs muted">The code is displayed by your teacher on the attendance screen.</div>
          </div>
          <Button size="sm" variant="primary" icon={Camera} onClick={start} disabled={disabled}>
            {label}
          </Button>
        </div>
      )}
      {error ? <div className="field-error" style={{ marginTop: 8 }}>{error}</div> : null}
    </div>
  )
}
