import type { LLMVisionImage } from "../llm";

type VisionContentInput = {
  user: string;
  images?: LLMVisionImage[];
  supportsVision?: boolean;
  provider: string;
  stage?: string;
  logPrefix: string;
};

export type OpenAIUserContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

export type AnthropicUserContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | {
          type: "image";
          source: {
            type: "base64";
            media_type: string;
            data: string;
          };
        }
    >;

function shouldUseImages(input: VisionContentInput): boolean {
  const hasImages = input.images !== undefined && input.images.length > 0;
  if (hasImages && !input.supportsVision) {
    console.warn(
      `${input.logPrefix} ${input.provider} supportsVision=false,跳过 ${input.images!.length} 张图片 (stage=${input.stage ?? "?"})`,
    );
  }
  return input.supportsVision === true && hasImages;
}

export function buildOpenAIUserContent(input: VisionContentInput): OpenAIUserContent {
  if (!shouldUseImages(input)) return input.user;

  return [
    { type: "text", text: input.user },
    ...input.images!.map((img) => ({
      type: "image_url" as const,
      image_url: { url: `data:${img.contentType};base64,${img.dataBase64}` },
    })),
  ];
}

export function buildAnthropicUserContent(input: VisionContentInput): AnthropicUserContent {
  if (!shouldUseImages(input)) return input.user;

  return [
    { type: "text", text: input.user },
    ...input.images!.map((img) => ({
      type: "image" as const,
      source: {
        type: "base64" as const,
        media_type: img.contentType,
        data: img.dataBase64,
      },
    })),
  ];
}
