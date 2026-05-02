import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { err: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { err: null };

  static getDerivedStateFromError(err: Error): State {
    return { err };
  }

  override componentDidCatch(err: Error, info: ErrorInfo) {
    console.error('NABIZ PANEL:', err, info.componentStack);
  }

  override render() {
    if (this.state.err) {
      return (
        <div className="min-h-screen bg-black px-6 py-10 font-mono text-[12px] text-[#a0a0a0]">
          <p className="text-[10px] uppercase tracking-[0.25em] text-[#5a5a5a]">Hata</p>
          <pre className="mt-4 whitespace-pre-wrap border border-[rgba(255,255,255,0.12)] bg-[#050505] p-4 text-[#c8a060]">
            {this.state.err.message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
