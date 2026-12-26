import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected application error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F3EE] text-[#171A18] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DED9CE] rounded-lg p-8">
            <h2 className="font-display text-xl font-semibold text-[#171A18] mb-2">
              Governance View Interrupted
            </h2>
            <p className="text-sm text-[#4A504B] mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-sm font-medium bg-[#143D2B] text-[#F5F3EE] rounded hover:bg-[#103022] transition-colors"
            >
              Restore Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
