"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ComponentProps, type ReactNode } from "react";

const Fallback = () => <div className="globe-wrap globe-static" aria-hidden="true" />;
const GlobeView = dynamic(() => import("./GlobeView"), { ssr: false, loading: () => <div className="globe-wrap globe-loading">🌍…</div> });

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

/** If the 3D fails (old phone, browser inside an app), only the globe goes: the search keeps working. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Fallback /> : this.props.children;
  }
}

export default function SafeGlobe(props: ComponentProps<typeof GlobeView>) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => setOk(hasWebGL()), []);
  if (ok === null) return <div className="globe-wrap globe-loading">🌍…</div>;
  return ok ? <Guard><GlobeView {...props} /></Guard> : <Fallback />;
}
