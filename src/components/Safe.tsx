import { Component, type ReactNode } from 'react';

// renders nothing instead of taking the whole page down, e.g. for a duel doc someone wrote by hand
export class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
