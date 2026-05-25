import { z } from "zod";

export const PASSWORD_MIN_MESSAGE = "密码至少 8 位且含字母+数字";

export const passwordSchema = z
  .string()
  .min(8, PASSWORD_MIN_MESSAGE)
  .max(128, "密码过长")
  .regex(/(?=.*[A-Za-z])(?=.*\d)/, PASSWORD_MIN_MESSAGE);

export const optionalPasswordSchema = passwordSchema.optional();
