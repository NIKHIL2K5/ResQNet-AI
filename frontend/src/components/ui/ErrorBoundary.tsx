import React from 'react';
import { AlertOctagon } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  /** When this value changes (e.g. the route path) the boundary resets. */
  resetKey?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('UI render error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center shadow-rim-sm">
        <AlertOctagon className="mx-auto h-10 w-10 text-[#DC2626]" />
        <h2 className="mt-3 text-base font-bold text-[#12304A]">This view hit an unexpected error</h2>
        <p className="mt-2 break-words text-xs text-[#64748B]">{this.state.error.message}</p>
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#12304A] hover:bg-[#F8FAFC]"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }
}
