import { Component, type ReactNode } from 'react'
import { useStore } from '../state/store'

/**
 * Goes around the whole canvas, in the DOM tree. R3F rethrows there whatever goes wrong
 * in creating the WebGL context or drawing the scene; uncaught, React would unmount the
 * page, resume and all. This drops the page to the `none` tier instead, which shows the
 * still image.
 */
export class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    useStore.getState().setTier('none')
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
