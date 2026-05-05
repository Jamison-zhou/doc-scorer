-- User.force_logout_at: admin 重置密码或停用账号时写
-- middleware 校验 JWT.iat < force_logout_at 时强制让用户重新登录,避免「DB 已改但活跃 JWT 不感知」

ALTER TABLE "User" ADD COLUMN "force_logout_at" TIMESTAMP(3);
