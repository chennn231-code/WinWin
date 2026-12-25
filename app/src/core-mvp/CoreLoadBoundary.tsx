import { Component, type PropsWithChildren } from 'react';

export class CoreLoadBoundary extends Component<PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { void import('./telemetry').then(m=>m.recordClientFault('runtime','RENDER')).catch(()=>{}); }
  render() {
    return this.state.failed ? <main><h1>WinWin Core</h1><p role="alert">目前無法載入服務，請確認測試環境設定後重新載入。</p><button onClick={() => window.location.reload()}>重新載入</button></main> : this.props.children;
  }
}
