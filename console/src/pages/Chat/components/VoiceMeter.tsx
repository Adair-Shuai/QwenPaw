import { useEffect, useRef } from "react";

export function VoiceMeter({ stream }: { stream?: MediaStream }) {
  const icon = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!window.AudioContext) return;
    let disposed = false;
    let owned: MediaStream | undefined;
    let context: AudioContext | undefined;
    let timer: number | undefined;
    const release = () => {
      window.clearInterval(timer);
      owned?.getTracks().forEach((track) => track.stop());
      owned = undefined;
      void context?.close().catch(() => {});
      context = undefined;
    };
    const start = async () => {
      // Web Speech does not expose its microphone stream.
      if (!stream)
        owned = await navigator.mediaDevices.getUserMedia({ audio: true });
      const input = stream ?? owned;
      if (disposed || !input || !icon.current) return release();
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(input).connect(analyser);
      if (context.state === "suspended") await context.resume();
      if (disposed || !icon.current) return;
      const samples = new Float32Array(analyser.fftSize);
      const bars = icon.current.querySelectorAll("rect");
      const levels = [0, 0, 0, 0, 0];
      timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) energy += sample * sample;
        const rms = Math.sqrt(energy / samples.length);
        const level = Math.min(1, Math.sqrt(Math.max(0, rms - 0.003) * 8));
        levels.pop();
        levels.unshift(Math.max(level, levels[0] * 0.72));
        bars.forEach((bar, i) => {
          const height = 4 + levels[i] * (18 - Math.abs(i - 2) * 3);
          bar.setAttribute("height", String(height));
          bar.setAttribute("y", String(12 - height / 2));
        });
      }, 50);
    };
    // Meter failure must never interrupt dictation.
    void start().catch(release);
    return () => {
      disposed = true;
      release();
    };
  }, [stream]);

  return (
    <svg
      ref={icon}
      viewBox="0 0 24 24"
      width="1.2em"
      height="1.2em"
      fill="currentColor"
      aria-hidden="true"
    >
      {[6, 12, 18, 12, 6].map((height, i) => (
        <rect
          key={i}
          x={2 + i * 4.5}
          y={12 - height / 2}
          width="2.5"
          height={height}
          rx="1.25"
        />
      ))}
    </svg>
  );
}
