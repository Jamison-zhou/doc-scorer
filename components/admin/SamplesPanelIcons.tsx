function Icon({ d }: { d: string }) {
  return (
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
}

export const SAMPLES_PANEL_ICONS = {
  refresh: (
    <Icon d='<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15"/><path d="M4 20v-5h5"/>' />
  ),
  plus: <Icon d='<path d="M12 5v14M5 12h14"/>' />,
};
