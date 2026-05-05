# 自定义头像目录

放在这个目录的图片可以通过 `User.avatar_url` 字段引用 (相对路径 `/avatars/<name>.png`)。

## 当前需要的头像

- `zhoujianhui.png` — 周剑辉的头像（黑白狼漫画风,用户提供）

## 怎么改某个用户的头像

```sql
UPDATE "User" SET avatar_url = '/avatars/<filename>.png' WHERE name = '<姓名>';
```

或在 admin /users 页面编辑用户时填 avatar_url 字段（待 UI 加）。
