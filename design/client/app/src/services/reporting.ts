export type ProblemReportPayload = {
  issue: string;
  description: string;
  photo: File | null;
};

export type UnauthorizedOrderPayload = {
  confirmsUnauthorized: boolean;
  description: string;
};

export type ReportSubmitter<Payload> = (payload: Payload) => Promise<void>;

async function unavailable(): Promise<never> {
  throw new Error("Report submission is not connected in this preview.");
}

export const submitProblemReport: ReportSubmitter<ProblemReportPayload> =
  unavailable;

export const submitUnauthorizedOrderReport: ReportSubmitter<UnauthorizedOrderPayload> =
  unavailable;
