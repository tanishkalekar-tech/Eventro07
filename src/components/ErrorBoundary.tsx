import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  friendlyMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      friendlyMessage: "Something unexpected interrupted Eventro.",
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendlyMessage =
      "Something unexpected interrupted this view. Please reload to continue.";
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
      };
      if (parsed && parsed.operationType) {
        if (parsed.error?.toLowerCase().includes("permission")) {
          friendlyMessage =
            "Cloud sync permission check failed. Please sign in again with your verified Google account to access your saved events.";
        } else {
          friendlyMessage =
            "Could not reach cloud storage right now. Your local workspace is safe—reload to reconnect.";
        }
      }
    } catch {
      if (error.message && error.message.length < 180) {
        friendlyMessage = error.message;
      }
    }

    return {
      hasError: true,
      friendlyMessage,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("[Eventro ErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 text-slate-100">
          <div className="glass-card max-w-md w-full rounded-3xl p-7 text-center space-y-4 border-[#D97706]/45">
            <div className="w-12 h-12 rounded-2xl bg-[#D97706]/18 border border-[#D97706]/45 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-[#F4D6B0]" />
            </div>
            <h1 className="text-lg font-bold text-white">
              Workspace paused safely
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              {this.state.friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] to-[#D97706] hover:brightness-110 transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Eventro
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
