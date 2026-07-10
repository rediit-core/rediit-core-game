import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Rendered in place of `children` once an error is caught. */
  fallback: (error: Error, retry: () => void) => ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

// A failed `lazy()` chunk rejects during render. With no boundary above it React
// unmounts the entire tree, so one dead chunk blanks the whole site. This also
// catches WebGL context-creation failures on machines without GPU support.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Replace with the app's logger once one exists; never swallow silently.
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  private retry = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (error) return this.props.fallback(error, this.retry);
    return this.props.children;
  }
}

// A stale dynamic-import URL cannot be recovered by re-rendering — the module
// graph the tab is holding no longer exists on the server. Only a reload fixes
// it, so detect that case and offer the action that actually works.
export function isChunkLoadError(error: Error): boolean {
  return /dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(
    error.message,
  );
}

// Thrown by three.js when the browser refuses a WebGL context. Neither a retry
// nor a reload helps — the capability is absent — so the only honest action is
// to send the player to the 2D renderer.
export function isWebGLError(error: Error): boolean {
  return /WebGL context|WebGL is not available|WebGLRenderer/i.test(error.message);
}
