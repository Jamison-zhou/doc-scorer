export interface ConversionListItem {
  id: string;
  run_id: string;
  status: string;
  created_at: Date;
  completed_at: Date | null;
  error_message: string | null;
  user: {
    id: string;
    name: string | null;
    email: string | null;
  } | null;
  run: {
    project_name: string | null;
    file: {
      filename: string;
    } | null;
  } | null;
}

export interface ConversionListResult {
  items: ConversionListItem[];
  total: number;
  totalPages: number;
}

export interface ConversionStatusMeta {
  label: string;
  bg: string;
  fg: string;
}
