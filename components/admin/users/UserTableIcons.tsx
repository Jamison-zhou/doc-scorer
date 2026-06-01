import * as React from "react";

/* ============ icons (inline svg) ============ */
const Ico = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg
    className="icn"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);
export const I = {
  upload: <Ico d='<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>' />,
  plus:   <Ico d='<path d="M12 5v14M5 12h14"/>' />,
  key:    <Ico d='<circle cx="7.5" cy="14.5" r="3"/><path d="m10 12 9-9 2 2-2 2 1 1-1 1-1-1-1 1-1-1-1 1"/>' />,
  trash:  <Ico d='<path d="M4 7h16"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M6 7v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7"/><path d="M10 11v6M14 11v6"/>' />,
  copy:   <Ico d='<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>' />,
  x:      <Ico d='<path d="M6 6l12 12M6 18 18 6"/>' />,
};
