import type { ReactNode } from 'react';

/** Secondary explanation stays available without competing with the task. */
export function PrototypeNote({children,label='展示說明'}:{children:ReactNode;label?:string}) {
  return <details className="v2-explanation"><summary>{label}</summary><div>{children}</div></details>;
}
