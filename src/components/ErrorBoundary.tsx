import { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, EmptyState } from './ui';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: undefined });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="stage grain flex min-h-screen items-center justify-center p-6">
          <EmptyState
            title="Something broke"
            body={
              <>
                This screen hit an unexpected error. Try again; if it keeps happening, reload the page.
                {import.meta.env.DEV && this.state.error && (
                  <span className="mt-4 block rounded-ctl border border-live/30 bg-live/10 px-3 py-2 text-left font-mono text-xs text-live">
                    {this.state.error.message}
                  </span>
                )}
              </>
            }
            action={
              <Button variant="primary" icon={<RefreshCw className="h-4 w-4" />} onClick={this.handleRetry}>
                Try again
              </Button>
            }
          />
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;