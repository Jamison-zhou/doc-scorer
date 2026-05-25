interface UserProfileFields {
  email: string | null;
  phone: string | null;
  last_login_at: Date | string | null;
  created_at: Date | string;
}

function fmtFull(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

export function ProfileReadonlyCard({ user }: { user: UserProfileFields }) {
  const rows = [
    { label: "邮箱", value: user.email ? <span className="mono">{user.email}</span> : <span className="muted-2">未绑定</span> },
    { label: "手机号", value: user.phone ? <span className="mono">{user.phone}</span> : <span className="muted-2">未绑定</span> },
    {
      label: "最近登录",
      value: <span className="mono tnum">{user.last_login_at ? fmtFull(user.last_login_at) : "—"}</span>,
    },
    { label: "创建时间", value: <span className="mono tnum">{fmtFull(user.created_at)}</span> },
  ];

  return (
    <div className="at-card">
      <div className="at-card-eyebrow" style={{ marginBottom: 14 }}>
        PROFILE · 个人信息
      </div>

      <dl className="me-field-list">
        {rows.map((row) => (
          <div key={row.label} className="me-field-row">
            <dt className="me-field-label">{row.label}</dt>
            <dd className="me-field-value">{row.value}</dd>
          </div>
        ))}
      </dl>

      <p className="me-footnote">邮箱、手机号由管理员维护;角色与每日配额见上方账号区与用量区块。</p>
    </div>
  );
}
