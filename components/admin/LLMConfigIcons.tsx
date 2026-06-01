const Ico = ({ d }: { d: string }) => (
  <svg
    className="icn"
    width={14}
    height={14}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: d }}
  />
);

export const LLM_CONFIG_ICONS = {
  add: <Ico d='<path d="M12 5v14M5 12h14"/>' />,
  refresh: <Ico d='<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15"/><path d="M4 20v-5h5"/>' />,
  edit: <Ico d='<path d="m14.7 6.3 3 3-9.4 9.4H5.3v-3z"/><path d="m12.5 8.5 3 3"/>' />,
  trash: <Ico d='<path d="M4 7h16"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M6 7v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7"/><path d="M10 11v6M14 11v6"/>' />,
  power: <Ico d='<path d="M12 4v8"/><path d="M7.5 7.5a7 7 0 1 0 9 0"/>' />,
};
