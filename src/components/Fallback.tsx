import { Component, type ReactNode } from 'react'

/** If the 3D code cannot load or crashes, the flat drawing takes its place. */
export class Fallback extends Component<{ to: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.to : this.props.children }
}
