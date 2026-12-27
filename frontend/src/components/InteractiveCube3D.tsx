import { useEffect, useRef } from "react";
import createGlobe, { Arc, Marker } from "cobe";

export type CubeMode = "healthy" | "slow" | "flaky" | "dead";

interface InteractiveCube3DProps {
  mode?: CubeMode;
  className?: string;
}

const MODE_THEME: Record<
  CubeMode,
  { marker: [number, number, number]; arc: [number, number, number]; glow: [number, number, number]; speed: number }
> = {
  healthy: { marker: [0.07, 1.0, 0.6], arc: [0.0, 0.64, 1.0], glow: [0.16, 0.24, 0.3], speed: 0.0038 },
  slow: { marker: [1.0, 0.77, 0.24], arc: [1.0, 0.77, 0.24], glow: [0.3, 0.23, 0.1], speed: 0.0016 },
  flaky: { marker: [1.0, 0.5, 0.12], arc: [1.0, 0.5, 0.12], glow: [0.32, 0.16, 0.08], speed: 0.0052 },
  dead: { marker: [1.0, 0.13, 0.28], arc: [1.0, 0.13, 0.28], glow: [0.34, 0.08, 0.14], speed: 0.0006 },
};

// Simulated global webhook hub (Bengaluru) & receiver regions
const HUB: [number, number] = [12.9716, 77.5946];
const MARKERS: Marker[] = [
  { location: HUB, size: 0.065 }, // Bengaluru Hub
  { location: [19.076, 72.8777], size: 0.04 }, // Mumbai
  { location: [37.7749, -122.4194], size: 0.05 }, // San Francisco
  { location: [40.7128, -74.006], size: 0.05 }, // New York
  { location: [51.5074, -0.1278], size: 0.05 }, // London
  { location: [50.1109, 8.6821], size: 0.045 }, // Frankfurt
  { location: [1.3521, 103.8198], size: 0.045 }, // Singapore
  { location: [35.6762, 139.6503], size: 0.05 }, // Tokyo
  { location: [-33.8688, 151.2093], size: 0.045 }, // Sydney
];

const ARCS: Arc[] = [
  { from: HUB, to: [37.7749, -122.4194] },
  { from: HUB, to: [40.7128, -74.006] },
  { from: HUB, to: [51.5074, -0.1278] },
  { from: HUB, to: [50.1109, 8.6821] },
  { from: HUB, to: [1.3521, 103.8198] },
  { from: HUB, to: [35.6762, 139.6503] },
  { from: HUB, to: [-33.8688, 151.2093] },
];

/**
 * Imported 3D WebGL Globe powered by `cobe` (v2) showing live webhook delivery
 * arcs across global regions. Colors and spin react directly to Chaos/Circuit state.
 */
export default function InteractiveCube3D({ mode = "healthy", className = "" }: InteractiveCube3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<CubeMode>(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let width = canvas.offsetWidth || 440;
    let phi = 1.65;
    let pointerDown = false;
    let pointerX = 0;

    const initialTheme = MODE_THEME[modeRef.current];
    const globe = createGlobe(canvas, {
      devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      width: width * 2,
      height: width * 2,
      phi,
      theta: 0.28,
      dark: 1,
      diffuse: 1.3,
      mapSamples: 18000,
      mapBrightness: 6,
      baseColor: [0.08, 0.09, 0.11],
      markerColor: initialTheme.marker,
      glowColor: initialTheme.glow,
      arcColor: initialTheme.arc,
      arcWidth: 0.6,
      arcHeight: 0.28,
      markerElevation: 0.015,
      markers: MARKERS,
      arcs: ARCS,
    });

    const onResize = () => {
      if (!canvas) return;
      width = canvas.offsetWidth || 440;
      globe.update({ width: width * 2, height: width * 2 });
    };
    window.addEventListener("resize", onResize);

    const onPointerDown = (e: PointerEvent) => {
      pointerDown = true;
      pointerX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!pointerDown) return;
      const dx = e.clientX - pointerX;
      phi += dx * 0.008;
      pointerX = e.clientX;
    };
    const onPointerUp = () => {
      pointerDown = false;
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    let rafId = 0;
    let tick = 0;
    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop);
      tick += 0.012;
      const theme = MODE_THEME[modeRef.current];
      if (!pointerDown) {
        phi += theme.speed;
      }
      // Subtle animated travelling progress pulse along each webhook delivery arc
      const animatedArcs: Arc[] = ARCS.map((arc, i) => {
        const head = (tick + i * 0.22) % 1.35;
        const start = Math.max(0, head - 0.35);
        const end = Math.min(1, head);
        return { ...arc, progress: [start, end] };
      });
      globe.update({
        phi,
        markerColor: theme.marker,
        glowColor: theme.glow,
        arcColor: theme.arc,
        arcs: modeRef.current === "dead" ? ARCS.map((a) => ({ ...a, progress: [0, 0.12] })) : animatedArcs,
      });
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);
      globe.destroy();
    };
  }, []);

  return (
    <div className={`relative flex items-center justify-center select-none ${className}`}>
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        style={{ aspectRatio: "1 / 1", contain: "layout paint size" }}
        title="Drag to spin global webhook network · powered by cobe"
      />
    </div>
  );
}
