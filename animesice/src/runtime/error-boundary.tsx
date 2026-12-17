import { Component, type ComponentType, type ErrorInfo, type ReactNode } from "react";

type FallbackProps = { error: Error & { digest?: string }; reset: () => void };

type Props = {
  resetKey: string;
  Fallback: ComponentType<FallbackProps>;
  children: ReactNode;
};

type State = { error: (Error & { digest?: string }) | null; prevKey: string };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, prevKey: this.props.resetKey };

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.prevKey) {
      return { error: null, prevKey: props.resetKey };
    }
    return null;
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (typeof console !== "undefined" && typeof console.error === "function") {
      console.error(error, info.componentStack);
    }
  }

  reset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      const { Fallback } = this.props;
      return <Fallback error={this.state.error} reset={this.reset} />;
    }
    return this.props.children;
  }
}
