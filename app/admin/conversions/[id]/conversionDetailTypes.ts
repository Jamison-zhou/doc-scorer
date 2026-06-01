export interface ConversionDetailRecord {
  id: string;
  run_id: string;
  status: string;
  output: unknown;
  error_message: string | null;
  created_at: Date;
  completed_at: Date | null;
  user: {
    name: string | null;
    email: string | null;
  } | null;
  run: {
    id: string;
    project_name: string | null;
    total_issues: number;
    file: {
      filename: string;
    } | null;
  } | null;
}

export interface ConversionGenerateRequest {
  url: string;
  method: "POST";
  body: {
    runId: string;
  };
}
