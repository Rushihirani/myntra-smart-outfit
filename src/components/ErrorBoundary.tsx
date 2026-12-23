import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FBFBFB] px-6 text-center text-[#111113]">
          <h1 className="font-editorial text-2xl font-bold tracking-[-0.02em]">
            Something went wrong
          </h1>
          <p className="mt-2 max-w-md text-sm text-[#5C5C66]">
            A temporary display error occurred. Reload the page to continue browsing Myntra Atelier.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 cursor-pointer bg-[#111113] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#C81E51]"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
