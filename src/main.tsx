import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<{children: React.ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {error: null};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {error};
  }

  componentDidCatch(error: Error) {
    console.error('YMusic Web runtime error:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0c0c0e] p-6 text-center text-[#e6e6e8]">
          <div className="w-full max-w-md rounded-2xl border border-[#2c2c32] bg-[#141418] p-6 shadow-2xl">
            <h1 className="text-lg font-bold text-white">Đã xảy ra lỗi hiển thị</h1>
            <p className="mt-2 break-words font-mono text-xs text-rose-400">
              {this.state.error.message || String(this.state.error)}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-[#e11d48] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Tải lại trang
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.clear();
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="rounded-lg border border-[#2c2c32] bg-[#1c1c20] px-4 py-2 text-xs font-medium text-white hover:bg-[#26262c]"
              >
                Xóa cache &amp; Tải lại
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

(window as unknown as { __ymBooted?: boolean }).__ymBooted = true;

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
