import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { parseDocument } from "@/lib/platform/docParser";
import { detectChangeMagnitude } from "@/lib/domain/changeDetector";
import {
  buildNoComparableTextPreflightResponse,
  buildPreflightError,
  buildPreflightSuccess,
  getPreflightFormBlocker,
  getPreflightRecommendation,
  getPreviousRunBlocker,
  type PreflightError,
  type PreflightOk,
} from "./preflightRouteModel";

export async function POST(req: Request): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<PreflightError>(buildPreflightError("UNAUTHORIZED"), { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json<PreflightError>(buildPreflightError("INVALID_MULTIPART"), { status: 400 });
  }

  const file = form.get("file");
  const rawPrevId = form.get("prev_run_id");
  const formBlocker = getPreflightFormBlocker(file, rawPrevId);
  if (formBlocker) return NextResponse.json<PreflightError>(formBlocker.body, { status: formBlocker.status });

  const prevRunId = rawPrevId as string;
  const newFile = file as File;
  const prevRun = await db.detectionRun.findUnique({
    where: { id: prevRunId },
    select: {
      id: true,
      user_id: true,
      status: true,
      extracted_text: true,
    },
  });

  const runBlocker = getPreviousRunBlocker(prevRun, session.user.id);
  if (runBlocker) return NextResponse.json<PreflightError>(runBlocker.body, { status: runBlocker.status });

  let newText: string;
  try {
    const buf = Buffer.from(await newFile.arrayBuffer());
    const parsed = await parseDocument(buf, newFile.name);
    newText = parsed.text;
  } catch (error) {
    console.error("[preflight] parseDocument failed:", error);
    return NextResponse.json<PreflightError>(
      buildPreflightError("PARSE_FAILED", "文件解析失败，请确认是有效的 .docx 文件"),
      { status: 400 },
    );
  }

  const oldText = prevRun?.extracted_text ?? "";
  if (oldText.trim().length < 50) {
    return NextResponse.json<PreflightOk>(buildNoComparableTextPreflightResponse());
  }

  const changeMagnitude = detectChangeMagnitude(oldText, newText);
  return NextResponse.json<PreflightOk>(
    buildPreflightSuccess(changeMagnitude, getPreflightRecommendation(changeMagnitude)),
  );
}
